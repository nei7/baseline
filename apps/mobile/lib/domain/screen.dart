/// The time the phone was in use, on its way from what Android remembers to the days the server
/// takes (packages/shared/src/schemas/screen.ts).
///
/// Android writes down what happens on the phone: the screen came on, the lock screen went away, a
/// screen of an app came to the front. UsageReader.kt hands that over as it is. What it means is
/// said only here: the server takes the days ready, so these rules have no version in TypeScript.
///
/// The phone is in use while its screen is on and its lock screen is not shown, the home screen
/// included. So the time is a little more than the apps add up to, and the texts say so.
library;

import 'dart:math';
import 'dart:typed_data';

import 'package:timezone/timezone.dart' as tz;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'signals.dart';

/// The most the server takes: days in one request, and times in use and apps in one day.
const maxScreenDays = 31;
const maxScreenSessions = 3000;
const maxScreenApps = 300;

const _daySec = 86400;
const _hourSec = 3600;

/// The clock of a place changes, and its day begins, on a quarter of an hour of the world's time.
const _quarterSec = 900;

/// The longest id and name of an app the server takes.
const _longestId = 200;
const _longestName = 100;

/// What happened, by the numbers Android has for it (UsageEvents.Event). The phone is asked for
/// these and no others. Android also says that a screen stopped (23) and that the phone started
/// (27). The first adds nothing to the screen having left the front. The second comes with the
/// moment of the first unlock, just before or just after the unlock itself, so nothing can be
/// read from it.
enum UsageKind {
  /// A screen of an app came to the front, or left it.
  resumed(1),
  paused(2),

  /// The screen came on, or went dark.
  screenOn(15),
  screenOff(16),

  /// The lock screen came up, or went away. A phone without a lock says neither.
  lockShown(17),
  lockHidden(18),

  /// The phone was switched off. Android writes it down when the phone starts again, with the last
  /// moment it remembers. Android 9 does not.
  shutdown(26);

  const UsageKind(this.number);
  final int number;

  static final _numbered = {for (final kind in values) kind.number: kind};
}

/// What Android remembers, as UsageReader.kt hands it over. An event is a moment, what happened
/// and the screen it happened to. They lie side by side, because there are tens of thousands.
class UsageRecords {
  const UsageRecords({required this.at, required this.kinds, required this.screens, this.screenNames = const [], this.names = const {}, this.homes = const {}});

  /// The moments, in milliseconds.
  final Int64List at;

  /// What happened at each: the number of a [UsageKind].
  final Int32List kinds;

  /// The screen it happened to: its place in [screenNames].
  final Int32List screens;

  /// The screens the events name, each once, as `package/class`. What the phone did itself comes
  /// from the package `android` and has no class.
  final List<String> screenNames;

  /// What the person sees under the icon of an app, by its package. A package without an icon is not here.
  final Map<String, String> names;

  /// The screens that are a home screen. A package may have other screens that are not.
  final Set<String> homes;
}

/// From one moment to another, in seconds.
typedef _Span = (int from, int to);

/// A screen, by its place in [UsageRecords.screenNames], and how long it was in front.
typedef _Front = (int screen, int from, int to);

/// The days [records] tell whole, as the server takes them: every day after the one of the
/// earliest event, up to the day of [readAt], on the clock of [zone]. Android has forgotten how
/// the day of its earliest event began, so that day is never sent. A day without events is one on
/// which nobody used the phone.
List<ScreenDayInput> screenDays(UsageRecords records, {required DateTime readAt, required tz.Location zone}) {
  if (records.at.isEmpty) return const [];
  final now = readAt.millisecondsSinceEpoch ~/ 1000;
  final (today, soFar) = _clockAt(now, zone);
  final first = addDays(_clockAt(records.at.reduce(min) ~/ 1000, zone).$1, 1);
  final oldest = addDays(today, 1 - maxScreenDays);
  final days = {
    for (var date = first < oldest ? oldest : first; date <= today; date = addDays(date, 1))
      // At midnight there is nothing to say about the new day yet.
      if (date < today || soFar > 0) date: _Day(date < today ? _daySec : soFar),
  };

  final (used, fronts) = _read(records, now);
  for (final (from, to) in used) {
    final (date, second) = _clockAt(from, zone);
    days[date]?.began.add(second);
    for (final (date, at, end) in _onClock(from, to, zone)) {
      days[date]?.sessions.add((at, end));
    }
  }
  for (final day in days.values) {
    day.settle();
  }
  final named = _named(records.names);
  final apps = [for (final screen in records.screenNames) _appOf(screen, records.homes, named)];
  for (final (screen, from, to) in _whileUsed(fronts, used)) {
    final app = apps[screen];
    if (app == null) continue;
    for (final (date, at, end) in _onClock(from, to, zone)) {
      days[date]?.count(app, at, end);
    }
  }
  return [for (final MapEntry(key: date, value: day) in days.entries) day.toSend(date, named)];
}

/// When the phone was in use and which screen was in front, in seconds, before any clock. What is
/// still going on at [now] ends there.
(List<_Span>, List<_Front>) _read(UsageRecords records, int now) {
  final used = <_Span>[];
  final fronts = <_Front>[];
  // Unknown until an event says it. A phone without a lock never says whether it is locked.
  bool? lit, locked;
  int? since;
  var (front, frontSince, before) = (-1, 0, 0);

  void endUse(int at) {
    if (since case final from? when at > from) used.add((from, at));
    since = null;
  }

  void endFront(int at) {
    if (front >= 0 && at > frontSince) fronts.add((front, frontSince, at));
    front = -1;
  }

  // Android gives them in order, and everything below counts on it.
  for (final index in sortedBy(Iterable<int>.generate(records.at.length), (a, b) => records.at[a].compareTo(records.at[b]))) {
    final at = records.at[index] ~/ 1000;
    final kind = UsageKind._numbered[records.kinds[index]];
    switch (kind) {
      case UsageKind.resumed:
        endFront(at);
        (front, frontSince) = (records.screens[index], at);
      case UsageKind.paused:
        // The next screen may come to the front before this one says that it left.
        if (records.screens[index] == front) endFront(at);
      case UsageKind.screenOn:
        // A screen that comes on twice belongs to a phone that started again without saying so,
        // as Android 9 does. The last that is known of it is the event before.
        if (lit == true) {
          endUse(before);
          endFront(before);
          locked = null;
        }
        lit = true;
      case UsageKind.screenOff:
        lit = false;
      case UsageKind.lockShown || UsageKind.lockHidden:
        // Until now nothing said that this phone has a lock screen, and the time in use that began
        // with its screen alone was a guess. It has one, so that time never was: a phone that has
        // just started shows its lock screen a moment after its screen.
        if (locked == null) since = null;
        locked = kind == UsageKind.lockShown;
      case UsageKind.shutdown:
        endFront(at);
        (lit, locked) = (null, null);
      case null:
        continue;
    }
    if (lit == true && locked != true) {
      since ??= at;
    } else {
      endUse(at);
    }
    before = at;
  }
  endUse(now);
  endFront(now);
  return (used, fronts);
}

/// The parts of [fronts] in which the phone was in use. Both come in order.
Iterable<_Front> _whileUsed(List<_Front> fronts, List<_Span> used) sync* {
  var first = 0;
  for (final (screen, from, to) in fronts) {
    while (first < used.length && used[first].$2 <= from) {
      first++;
    }
    for (var index = first; index < used.length && used[index].$1 < to; index++) {
      yield (screen, max(from, used[index].$1), min(to, used[index].$2));
    }
  }
}

/// The day a moment belongs to on the clock of [zone], and the seconds since its midnight.
(LocalDate, int) _clockAt(int second, tz.Location zone) {
  final local = tz.TZDateTime.fromMillisecondsSinceEpoch(zone, second * 1000);
  return (dateOf(local), local.hour * _hourSec + local.minute * 60 + local.second);
}

/// A stretch of time as the clock of the person showed it: the day, and from when to when in
/// seconds since its midnight. It is more than one piece where the clock did not run on: over
/// midnight, and when the clocks change.
Iterable<(LocalDate, int, int)> _onClock(int from, int to, tz.Location zone) sync* {
  LocalDate? day;
  var (at, end) = (0, 0);
  for (var start = from; start < to;) {
    final next = min(to, (start ~/ _quarterSec + 1) * _quarterSec);
    final (date, second) = _clockAt(start, zone);
    if (date != day || second != end) {
      if (day != null) yield (day, at, end);
      (day, at, end) = (date, second, second);
    }
    end += next - start;
    start = next;
  }
  if (day != null) yield (day, at, end);
}

/// What the apps are called, by their packages: those with a name under an icon that the server
/// has room for.
Map<String, String> _named(Map<String, String> names) => {
  for (final MapEntry(key: package, value: label) in names.entries)
    if (label.trim() case final name when name.isNotEmpty && package.isNotEmpty && package.length <= _longestId)
      package: name.length <= _longestName ? name : name.substring(0, _longestName),
};

/// The app a screen belongs to: its package. A home screen is no app, and neither is what has no
/// name under an icon, such as a keyboard or a part of Android. Time on them is time in use all the same.
String? _appOf(String screen, Set<String> homes, Map<String, String> named) {
  final package = screen.split('/').first;
  return homes.contains(screen) || !named.containsKey(package) ? null : package;
}

/// A day on the clock of the person, as it fills up. Times are seconds since its midnight.
class _Day {
  _Day(this.until);

  /// How far into the day the reading goes.
  int until;

  /// When the phone was in use, from and to.
  var sessions = <_Span>[];

  /// When each time in use began. One that was going on at midnight began the day before.
  final began = <int>[];

  /// The seconds each app was in front in each hour, by its package.
  final apps = <String, List<int>>{};

  /// Puts the times in use in order, none over another: an hour that came twice, when the clocks
  /// went back, is one. A day with more of them than the server takes is told only as far as the
  /// first one left out.
  void settle() {
    final apart = <_Span>[];
    for (final (at, end) in sortedBy(sessions, (a, b) => a.$1.compareTo(b.$1))) {
      if (apart.isNotEmpty && at < apart.last.$2) {
        apart.last = (apart.last.$1, max(apart.last.$2, end));
      } else {
        apart.add((at, end));
      }
    }
    if (apart.length > maxScreenSessions) until = min(until, apart[maxScreenSessions].$1);
    sessions = [
      for (final (at, end) in apart)
        if (at < until) (at, min(end, until)),
    ];
  }

  /// An app was in front from [at] to [end]. Only as far as the reading goes.
  void count(String app, int at, int end) {
    final to = min(end, until);
    if (to <= at) return;
    final hours = apps[app] ??= List.filled(hoursInDay, 0);
    for (var from = at; from < to;) {
      final next = min(to, (from ~/ _hourSec + 1) * _hourSec);
      hours[from ~/ _hourSec] += next - from;
      from = next;
    }
  }

  ScreenDayInput toSend(LocalDate date, Map<String, String> named) {
    final unlocks = List.filled(hoursInDay, 0);
    for (final second in began) {
      if (second < until) unlocks[second ~/ _hourSec]++;
    }
    // The most used first: those stay when there are more than the server takes.
    final most = sortedBy(apps.entries, (a, b) => _sum(b.value) - _sum(a.value)).take(maxScreenApps);
    return ScreenDayInput(
      date: date,
      until: until,
      unlocks: _withinHour(unlocks),
      sessions: [for (final (at, end) in sessions) Stretch(at: at, seconds: end - at)],
      apps: [for (final MapEntry(key: id, value: hours) in most) ScreenAppInput(id: id, name: named[id]!, seconds: _withinHour(hours))],
    );
  }
}

int _sum(List<int> hours) => hours.fold(0, (sum, seconds) => sum + seconds);

/// An hour has no more seconds than 3600 on the clock, also the one that came twice.
List<int> _withinHour(List<int> hours) => [for (final seconds in hours) min(seconds, _hourSec)];
