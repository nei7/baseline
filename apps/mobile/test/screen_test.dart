/// The time the phone was in use: from the events Android remembers to the days the server takes.
library;

import 'dart:typed_data';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/screen.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:timezone/data/latest_all.dart' as zones;
import 'package:timezone/timezone.dart' as tz;

import 'support/fake_usage.dart';

const _mail = 'com.example.mail/com.example.mail.Inbox';
const _maps = 'com.example.maps/com.example.maps.Map';
const _home = 'com.example.home/com.example.home.Launcher';
const _names = {'com.example.mail': 'Poczta', 'com.example.maps': 'Mapy'};

/// Three days one after another. Android remembers the first one from its middle on.
const _first = '2026-03-01';
const _day = '2026-03-02';
const _next = '2026-03-03';

UsageEvent _on(DateTime at) => (at, UsageKind.screenOn, ofPhone);
UsageEvent _off(DateTime at) => (at, UsageKind.screenOff, ofPhone);
UsageEvent _locked(DateTime at) => (at, UsageKind.lockShown, ofPhone);
UsageEvent _unlocked(DateTime at) => (at, UsageKind.lockHidden, ofPhone);
UsageEvent _shutDown(DateTime at) => (at, UsageKind.shutdown, ofPhone);
UsageEvent _front(DateTime at, String screen) => (at, UsageKind.resumed, screen);
UsageEvent _left(DateTime at, String screen) => (at, UsageKind.paused, screen);

/// Seconds since midnight.
int _clock(String time) {
  final parts = [...time.split(':').map(int.parse), 0];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

List<(int, int)> _sessions(ScreenDayInput day) => [for (final Stretch(:at, :seconds) in day.sessions) (at, seconds)];

/// The hours that have something, with what they have.
Map<int, int> _hours(List<int> hours) => {
  for (final (hour, value) in hours.indexed)
    if (value > 0) hour: value,
};
Map<String, Map<int, int>> _apps(ScreenDayInput day) => {for (final app in day.apps) app.name: _hours(app.seconds)};

/// What the server refuses, said again after packages/shared/src/schemas/screen.ts.
void _expectTaken(List<ScreenDayInput> days) {
  expect(days.length, lessThanOrEqualTo(31));
  expect({for (final day in days) day.date}.length, days.length);
  void expectHours(List<int> hours) {
    expect(hours.length, 24);
    expect(hours.every((value) => value >= 0 && value <= 3600), isTrue, reason: '$hours');
  }

  for (final day in days) {
    expect(day.until, inInclusiveRange(1, 86400));
    expectHours(day.unlocks);
    expect(day.sessions.length, lessThanOrEqualTo(3000));
    var end = 0;
    for (final Stretch(:at, :seconds) in day.sessions) {
      expect(at, inInclusiveRange(0, 86399));
      expect(seconds, inInclusiveRange(1, 86400));
      expect(at, greaterThanOrEqualTo(end), reason: 'over the one before it on ${day.date}');
      end = at + seconds;
    }
    expect(end, lessThanOrEqualTo(day.until));
    expect(day.apps.length, lessThanOrEqualTo(300));
    expect({for (final app in day.apps) app.id}.length, day.apps.length);
    for (final app in day.apps) {
      expect(app.id.trim().length, inInclusiveRange(1, 200));
      expect(app.name.trim().length, inInclusiveRange(1, 100));
      expectHours(app.seconds);
    }
  }
}

void main() {
  zones.initializeTimeZones();
  final warsaw = zoneNamed('Europe/Warsaw');

  /// A moment on the clock of Warsaw.
  DateTime at(LocalDate day, String time) {
    final clock = _clock(time);
    return tz.TZDateTime(warsaw, toUtc(day).year, toUtc(day).month, toUtc(day).day, clock ~/ 3600, clock % 3600 ~/ 60, clock % 60);
  }

  /// The days of what the phone remembers, read at noon of [_next] unless said otherwise. Whatever
  /// they are, the server has to take them.
  Map<LocalDate, ScreenDayInput> daysOf(List<UsageEvent> events, {DateTime? readAt, Map<String, String> names = _names, Set<String> homes = const {_home}}) {
    final days = screenDays(
      usageRecords(events, names: names, homes: homes),
      readAt: readAt ?? at(_next, '12:00'),
      zone: warsaw,
    );
    _expectTaken(days);
    return {for (final day in days) day.date: day};
  }

  /// A phone with a lock, lying locked since the middle of the first day.
  final lying = [_off(at(_first, '12:00')), _locked(at(_first, '12:00'))];

  group('the phone is in use', () {
    test('from the unlock until its screen goes dark', () {
      final days = daysOf([
        ...lying,
        _on(at(_day, '08:00:00')),
        _unlocked(at(_day, '08:00:05')),
        _off(at(_day, '08:10:05')),
        _locked(at(_day, '08:10:05')),
        // A look at the lock screen is not use.
        _on(at(_day, '09:00:00')),
        _off(at(_day, '09:00:20')),
      ]);
      expect(_sessions(days[_day]!), [(_clock('08:00:05'), 600)]);
      expect(_hours(days[_day]!.unlocks), {8: 1});
      expect(days[_day]!.until, 86400);
    });

    test('twice when the screen goes dark and comes back before the phone locks', () {
      final days = daysOf([
        ...lying,
        _on(at(_day, '08:00:00')),
        _unlocked(at(_day, '08:00:05')),
        _off(at(_day, '08:05:00')),
        _on(at(_day, '08:05:03')),
        _off(at(_day, '08:07:00')),
        _locked(at(_day, '08:07:05')),
      ]);
      expect(_sessions(days[_day]!), [(_clock('08:00:05'), 295), (_clock('08:05:03'), 117)]);
      expect(_hours(days[_day]!.unlocks), {8: 2});
    });

    test('whenever its screen is on, when it has no lock', () {
      final days = daysOf([
        _on(at(_first, '12:00')),
        _off(at(_first, '12:01')),
        _on(at(_day, '07:00')),
        _off(at(_day, '07:30')),
        _on(at(_day, '21:59:50')),
        _off(at(_day, '22:00:10')),
      ]);
      expect(_sessions(days[_day]!), [(_clock('07:00'), 1800), (_clock('21:59:50'), 20)]);
      expect(_hours(days[_day]!.unlocks), {7: 1, 21: 1});
    });

    test('not before an event says so', () {
      // The screen may have been on all along: nobody said.
      final days = daysOf([_front(at(_first, '12:00'), _mail), _left(at(_day, '10:00'), _mail), _locked(at(_day, '10:00'))]);
      expect(days[_day]!.sessions, isEmpty);
      expect(days[_day]!.apps, isEmpty);
    });

    test('in the order of the moments, whatever the order they are handed over in', () {
      final events = [...lying, _on(at(_day, '08:00:00')), _unlocked(at(_day, '08:00:05')), _front(at(_day, '08:00:06'), _mail), _off(at(_day, '08:10:05'))];
      final days = daysOf(events.reversed.toList());
      expect(_sessions(days[_day]!), [(_clock('08:00:05'), 600)]);
      expect(_apps(days[_day]!), {
        'Poczta': {8: 599},
      });
    });

    test('whatever else Android says', () {
      final events = [...lying, _on(at(_day, '08:00:00')), _unlocked(at(_day, '08:00:05')), _off(at(_day, '08:10:05'))];
      final known = usageRecords(events);
      // A screen that stopped, and something Android may say one day.
      final more = UsageRecords(
        at: Int64List.fromList([...known.at, at(_day, '08:05').millisecondsSinceEpoch, at(_day, '08:06').millisecondsSinceEpoch]),
        kinds: Int32List.fromList([...known.kinds, 23, 99]),
        screens: Int32List.fromList([...known.screens, 0, 0]),
        screenNames: known.screenNames,
      );
      final days = screenDays(more, readAt: at(_next, '12:00'), zone: warsaw);
      expect(_sessions(days.first), [(_clock('08:00:05'), 600)]);
    });
  });

  group('an app', () {
    test('has the time it was in front, hour by hour, and the home screen is not one', () {
      final days = daysOf([
        ...lying,
        _on(at(_day, '08:00:00')),
        _unlocked(at(_day, '08:00:00')),
        _front(at(_day, '08:00:00'), _home),
        _left(at(_day, '08:00:10'), _home),
        _front(at(_day, '08:00:10'), _mail),
        // The next one says that it came before this one says that it left.
        _front(at(_day, '08:20:00'), _maps),
        _left(at(_day, '08:20:01'), _mail),
        _left(at(_day, '09:10:00'), _maps),
        _front(at(_day, '09:10:00'), _home),
        _off(at(_day, '09:15:00')),
        _locked(at(_day, '09:15:00')),
      ]);
      expect(_sessions(days[_day]!), [(_clock('08:00'), 4500)]);
      expect(_apps(days[_day]!), {
        'Mapy': {8: 2400, 9: 600},
        'Poczta': {8: 1190},
      });
      expect([for (final app in days[_day]!.apps) app.id], ['com.example.maps', 'com.example.mail']);
    });

    test('counts only while the phone is in use', () {
      // The camera over the lock screen, and an app left open when the screen went dark.
      final days = daysOf([
        ...lying,
        _on(at(_day, '10:00:00')),
        _front(at(_day, '10:00:02'), _maps),
        _left(at(_day, '10:01:00'), _maps),
        _off(at(_day, '10:01:01')),
        _on(at(_day, '11:00:00')),
        _unlocked(at(_day, '11:00:00')),
        _front(at(_day, '11:00:00'), _mail),
        _off(at(_day, '11:05:00')),
        _locked(at(_day, '11:05:00')),
        _on(at(_day, '13:00:00')),
        _unlocked(at(_day, '13:00:00')),
        _left(at(_day, '13:00:30'), _mail),
        _off(at(_day, '13:00:30')),
      ]);
      expect(_sessions(days[_day]!), [(_clock('11:00'), 300), (_clock('13:00'), 30)]);
      expect(_apps(days[_day]!), {
        'Poczta': {11: 300, 13: 30},
      });
    });

    test('in front over midnight belongs to both days, and the phone was unlocked once', () {
      final days = daysOf([
        _locked(at('2026-02-28', '12:00')),
        _on(at(_first, '23:50:00')),
        _unlocked(at(_first, '23:50:00')),
        _front(at(_first, '23:50:00'), _mail),
        _left(at(_day, '00:20:00'), _mail),
        _off(at(_day, '00:20:00')),
        _locked(at(_day, '00:20:00')),
      ]);
      expect(_sessions(days[_first]!), [(_clock('23:50'), 600)]);
      expect(_hours(days[_first]!.unlocks), {23: 1});
      expect(_apps(days[_first]!), {
        'Poczta': {23: 600},
      });
      expect(_sessions(days[_day]!), [(0, 1200)]);
      expect(_hours(days[_day]!.unlocks), isEmpty);
      expect(_apps(days[_day]!), {
        'Poczta': {0: 1200},
      });
    });

    test('without a name under an icon is none, and its time is time in use all the same', () {
      const keys = 'com.example.keys/com.example.keys.Input';
      const blank = 'com.example.blank/com.example.blank.Main';
      const long = 'com.example.long/com.example.long.Main';
      final days = daysOf(
        [
          ...lying,
          _on(at(_day, '08:00')),
          _unlocked(at(_day, '08:00')),
          _front(at(_day, '08:00'), keys),
          _front(at(_day, '08:10'), blank),
          _front(at(_day, '08:20'), long),
          _front(at(_day, '08:30'), '${'a' * 201}/Main'),
          _off(at(_day, '08:40')),
        ],
        names: {'com.example.blank': '  ', 'com.example.long': ' ${'ż' * 120} ', 'a' * 201: 'Za długie'},
      );
      expect(_sessions(days[_day]!), [(_clock('08:00'), 2400)]);
      expect(_apps(days[_day]!), {
        'ż' * 100: {8: 600},
      });
    });

    test('is not the home screen of a package that has other screens', () {
      // The settings of Android answer as a home screen too: with the one that waits for the phone to be unlocked.
      const waiting = 'com.android.settings/com.android.settings.FallbackHome';
      const settings = 'com.android.settings/com.android.settings.Settings';
      final days = daysOf(
        [
          ...lying,
          _on(at(_day, '08:00')),
          _unlocked(at(_day, '08:00')),
          _front(at(_day, '08:00'), waiting),
          _front(at(_day, '08:01'), settings),
          _off(at(_day, '08:05')),
        ],
        names: const {'com.android.settings': 'Ustawienia'},
        homes: const {waiting, _home},
      );
      expect(_apps(days[_day]!), {
        'Ustawienia': {8: 240},
      });
    });

    test('is left out when a day has more of them than the server takes: the least used ones', () {
      var moment = at(_day, '08:00');
      final events = [...lying, _on(moment), _unlocked(moment)];
      final names = <String, String>{};
      for (var number = 1; number <= 310; number++) {
        events.add(_front(moment, 'com.example.app$number/Main'));
        names['com.example.app$number'] = 'Aplikacja $number';
        moment = moment.add(Duration(seconds: number));
      }
      events.add(_off(moment));
      final day = daysOf(events, names: names)[_day]!;
      expect(day.apps.length, maxScreenApps);
      expect(day.apps.first.name, 'Aplikacja 310');
      expect({for (final app in day.apps) app.name}.intersection({for (var number = 1; number <= 10; number++) 'Aplikacja $number'}), isEmpty);
    });
  });

  group('a phone that started again', () {
    test('was in use until it went off, and not while it showed its lock screen for the first time', () {
      final days = daysOf([
        ...lying,
        _on(at(_day, '08:00:00')),
        _unlocked(at(_day, '08:00:05')),
        _front(at(_day, '08:00:06'), _mail),
        // Written down by Android when it starts, with the last moment it remembers.
        _shutDown(at(_day, '08:30:00')),
        _on(at(_day, '08:31:00')),
        _locked(at(_day, '08:31:04')),
        _unlocked(at(_day, '08:32:00')),
        _front(at(_day, '08:32:01'), _mail),
        _off(at(_day, '08:40:00')),
        _locked(at(_day, '08:40:00')),
      ]);
      expect(_sessions(days[_day]!), [(_clock('08:00:05'), 1795), (_clock('08:32:00'), 480)]);
      expect(_hours(days[_day]!.unlocks), {8: 2});
      expect(_apps(days[_day]!), {
        'Poczta': {8: 1794 + 479},
      });
    });

    test('is in use from its start on, when it has no lock', () {
      final days = daysOf([
        _on(at(_first, '12:00')),
        _off(at(_first, '12:01')),
        _on(at(_day, '08:00')),
        _shutDown(at(_day, '08:30')),
        _on(at(_day, '08:31')),
        _off(at(_day, '08:40')),
      ]);
      expect(_sessions(days[_day]!), [(_clock('08:00'), 1800), (_clock('08:31'), 540)]);
    });

    test('without saying so was last in use at the event before, as on Android 9', () {
      final days = daysOf([
        ...lying,
        _on(at(_day, '08:00:00')),
        _unlocked(at(_day, '08:00:05')),
        _front(at(_day, '08:00:06'), _mail),
        _front(at(_day, '08:20:00'), _maps),
        // No word of the screen going dark: it comes on a second time.
        _on(at(_day, '08:31:00')),
        _locked(at(_day, '08:31:04')),
        _unlocked(at(_day, '08:32:00')),
        _front(at(_day, '08:32:01'), _maps),
        _off(at(_day, '08:40:00')),
      ]);
      expect(_sessions(days[_day]!), [(_clock('08:00:05'), 1195), (_clock('08:32:00'), 480)]);
      expect(_apps(days[_day]!), {
        'Poczta': {8: 1194},
        'Mapy': {8: 479},
      });
    });
  });

  group('the days', () {
    test('begin after the one of the earliest event, which Android has forgotten the beginning of', () {
      final events = [_on(at(_day, '10:00')), _unlocked(at(_day, '10:00')), _off(at(_day, '10:30')), _locked(at(_day, '10:30'))];
      // A phone that remembers only today has nothing to say.
      expect(daysOf(events, readAt: at(_day, '18:00')), isEmpty);
      expect(daysOf(events).keys, [_next]);
      expect(daysOf([]), isEmpty);
    });

    test('have the one that is going on, as far as the moment of reading', () {
      final days = daysOf([
        ...lying,
        _on(at(_day, '09:00:00')),
        _unlocked(at(_day, '09:00:10')),
        _front(at(_day, '09:00:10'), _mail),
      ], readAt: at(_day, '09:30:00'));
      expect(days.keys, [_day]);
      expect(days[_day]!.until, _clock('09:30'));
      expect(_sessions(days[_day]!), [(_clock('09:00:10'), 1790)]);
      expect(_apps(days[_day]!), {
        'Poczta': {9: 1790},
      });
    });

    test('do not have the one that began this second', () {
      expect(daysOf(lying, readAt: at(_next, '00:00:00')).keys, [_day]);
      expect(daysOf(lying, readAt: at(_next, '00:00:01'))[_next]!.until, 1);
    });

    test('without an event are days on which nobody used the phone', () {
      final days = daysOf(lying, readAt: at('2026-03-05', '12:00'));
      expect(days.keys, [_day, _next, '2026-03-04', '2026-03-05']);
      expect(days[_next]!.until, 86400);
      expect([...days[_next]!.sessions, ...days[_next]!.apps, ..._hours(days[_next]!.unlocks).keys], isEmpty);
    });

    test('are no more than the server takes at once: the last ones', () {
      final days = daysOf([_locked(at('2026-01-01', '12:00'))], readAt: at('2026-03-05', '12:00'));
      expect(days.length, maxScreenDays);
      expect((days.keys.first, days.keys.last), ('2026-02-03', '2026-03-05'));
    });

    test('are told only as far as the server takes, when the phone was in use too many times', () {
      var moment = at(_day, '06:00:00');
      final events = [_on(at(_first, '12:00')), _off(at(_first, '12:01'))];
      for (var number = 0; number < maxScreenSessions + 5; number++) {
        events.addAll([_on(moment), _off(moment.add(const Duration(seconds: 2)))]);
        moment = moment.add(const Duration(seconds: 4));
      }
      final day = daysOf(events)[_day]!;
      expect(day.sessions.length, maxScreenSessions);
      expect(day.until, _clock('06:00:00') + maxScreenSessions * 4);
      expect(day.unlocks.reduce((a, b) => a + b), maxScreenSessions);
    });
  });

  group('when the clocks change', () {
    test('forward, the hour that never came has nothing', () {
      // 29 March 2026: after 01:59:59 comes 03:00:00.
      const day = '2026-03-29';
      final days = daysOf([
        _locked(DateTime.utc(2026, 3, 27, 12)),
        _on(DateTime.utc(2026, 3, 29, 0, 50)),
        _unlocked(DateTime.utc(2026, 3, 29, 0, 50)),
        _front(DateTime.utc(2026, 3, 29, 0, 50), _mail),
        _off(DateTime.utc(2026, 3, 29, 1, 10)),
        _locked(DateTime.utc(2026, 3, 29, 1, 10)),
      ], readAt: DateTime.utc(2026, 3, 30, 12));
      expect(_sessions(days[day]!), [(_clock('01:50'), 600), (_clock('03:00'), 600)]);
      expect(_hours(days[day]!.unlocks), {1: 1});
      expect(_apps(days[day]!), {
        'Poczta': {1: 600, 3: 600},
      });
    });

    test('back, the hour that came twice is one', () {
      // 25 October 2026: after 02:59:59 comes 02:00:00 again.
      const day = '2026-10-25';
      final days = daysOf([
        _locked(DateTime.utc(2026, 10, 23, 12)),
        // From 02:10 to 02:20 the first time, and from 02:15 to 02:40 the second.
        _on(DateTime.utc(2026, 10, 25, 0, 10)),
        _unlocked(DateTime.utc(2026, 10, 25, 0, 10)),
        _front(DateTime.utc(2026, 10, 25, 0, 10), _mail),
        _off(DateTime.utc(2026, 10, 25, 0, 20)),
        _locked(DateTime.utc(2026, 10, 25, 0, 20)),
        _on(DateTime.utc(2026, 10, 25, 1, 15)),
        _unlocked(DateTime.utc(2026, 10, 25, 1, 15)),
        _front(DateTime.utc(2026, 10, 25, 1, 15), _mail),
        _off(DateTime.utc(2026, 10, 25, 1, 40)),
        _locked(DateTime.utc(2026, 10, 25, 1, 40)),
      ], readAt: DateTime.utc(2026, 10, 26, 12));
      expect(_sessions(days[day]!), [(_clock('02:10'), 1800)]);
      expect(_hours(days[day]!.unlocks), {2: 2});
      expect(_apps(days[day]!), {
        'Poczta': {2: 2100},
      });
    });

    test('back, an hour has no more than its seconds', () {
      const day = '2026-10-25';
      // From 01:30 to 03:30, with the hour between them twice: three hours of use.
      final days = daysOf([
        _locked(DateTime.utc(2026, 10, 23, 12)),
        _on(DateTime.utc(2026, 10, 24, 23, 30)),
        _unlocked(DateTime.utc(2026, 10, 24, 23, 30)),
        _front(DateTime.utc(2026, 10, 24, 23, 30), _mail),
        _off(DateTime.utc(2026, 10, 25, 2, 30)),
        _locked(DateTime.utc(2026, 10, 25, 2, 30)),
      ], readAt: DateTime.utc(2026, 10, 26, 12));
      expect(_sessions(days[day]!), [(_clock('01:30'), 7200)]);
      expect(_apps(days[day]!), {
        'Poczta': {1: 1800, 2: 3600, 3: 1800},
      });
    });

    test('back, a reading in the hour that came twice goes no further than the clock', () {
      const day = '2026-10-25';
      // In use from 02:40 to 02:50 the first time, read at 02:10 the second.
      final days = daysOf([
        _locked(DateTime.utc(2026, 10, 23, 12)),
        _on(DateTime.utc(2026, 10, 25, 0, 40)),
        _unlocked(DateTime.utc(2026, 10, 25, 0, 40)),
        _off(DateTime.utc(2026, 10, 25, 0, 50)),
        _locked(DateTime.utc(2026, 10, 25, 0, 50)),
      ], readAt: DateTime.utc(2026, 10, 25, 1, 10));
      expect(days[day]!.until, _clock('02:10'));
      expect(days[day]!.sessions, isEmpty);
      expect(_hours(days[day]!.unlocks), isEmpty);
    });
  });
}
