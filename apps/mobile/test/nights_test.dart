/// Nights a strap left in Health Connect: which records make a night, what the server is told, and
/// what is shown of them.
library;

import 'dart:convert';
import 'dart:math';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/nights.dart';
import 'package:baseline/features/nights/nights_card.dart';
import 'package:baseline/features/nights/nights_store.dart';
import 'package:baseline/features/settings/settings_page.dart';
import 'package:baseline/features/today/checkin_card.dart';
import 'package:baseline/features/today/today_store.dart';
import 'package:baseline/i18n/day_names.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:baseline/widgets/line_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:timezone/timezone.dart' as tz;

import 'support/app.dart';

const _edge = 'wtf.openstrap.openstrap_edge';
const _watch = 'com.example.watch';
const _warsaw = Duration(hours: 1);

/// `17 22:10` in December 2026, UTC.
DateTime _at(String dayAndTime) => DateTime.parse('2026-12-${dayAndTime.replaceFirst(' ', 'T')}:00Z');

/// Stages one after another from [start], each with its minutes.
List<StageSpan> _stages(DateTime start, List<(SleepStage, int)> stages) {
  var at = start;
  return [for (final (stage, minutes) in stages) (stage: stage, start: at, end: at = at.add(Duration(minutes: minutes)))];
}

SleepSession _sleep(String from, String to, {String source = _edge, String? modified, Duration offset = _warsaw, List<(SleepStage, int)> stages = const []}) =>
    SleepSession(source: source, start: _at(from), end: _at(to), offset: offset, modified: _at(modified ?? to), stages: _stages(_at(from), stages));

Sample _sample(String at, double value, {String source = _edge}) => Sample(source: source, at: _at(at), offset: _warsaw, value: value);

Map<LocalDate, NightInput> _nights(
  List<SleepSession> sleep, {
  List<Sample> restingHr = const [],
  List<Sample> hrv = const [],
  List<Sample> breaths = const [],
}) => nightsFrom(HealthRecords(sleep: sleep, restingHr: restingHr, hrv: hrv, breaths: breaths), _edge);

Night _known(LocalDate date, NightInput night) => Night.fromJson({...night.toJson(), 'date': date, 'updatedAt': '2026-12-18T08:00:00.000Z'});

void main() {
  setUpAll(prepare);

  group('which sleep is the night of a day', () {
    test('it belongs to the day the person woke up on, with the minutes of its stages', () {
      final nights = _nights(
        [
          _sleep(
            '17 22:10',
            '18 05:40',
            stages: [
              (SleepStage.awake, 10),
              (SleepStage.light, 200),
              (SleepStage.deep, 80),
              (SleepStage.rem, 95),
              (SleepStage.awakeInBed, 5),
              (SleepStage.light, 45),
            ],
          ),
        ],
        restingHr: [_sample('18 02:00', 52)],
        hrv: [_sample('18 02:00', 64.23)],
        breaths: [_sample('18 02:00', 14.06)],
      );
      // 22:10 to 5:40 is 7 h 30 min. The last quarter of an hour has no stage: it counts as nothing.
      expect(nights.map((date, night) => MapEntry(date, night.toJson())), {
        '2026-12-18': {
          'startedAt': '2026-12-17T22:10:00.000Z',
          'endedAt': '2026-12-18T05:40:00.000Z',
          'asleepMin': 420,
          'deepMin': 80,
          'remMin': 95,
          'lightMin': 245,
          'restingHr': 52,
          'hrvMs': 64.2,
          'breathsPerMin': 14.1,
          'source': _edge,
        },
      });
    });

    test('the day is that of the clock where the person woke up', () {
      expect(_nights([_sleep('17 18:00', '17 23:30')]).keys, ['2026-12-18']);
      expect(_nights([_sleep('17 18:00', '17 23:30', offset: Duration.zero)]).keys, ['2026-12-17']);
      expect(_nights([_sleep('17 22:00', '18 04:30', offset: const Duration(hours: -5))]).keys, ['2026-12-17']);
    });

    test('getting up for a while does not make two nights of one', () {
      final nights = _nights([_sleep('17 21:00', '18 01:00'), _sleep('18 02:30', '18 05:30')]);
      expect(nights.keys, ['2026-12-18']);
      expect(nights.values.single.asleepMin, 7 * 60);
      expect((nights.values.single.startedAt, nights.values.single.endedAt), ('2026-12-17T21:00:00.000Z', '2026-12-18T05:30:00.000Z'));
    });

    test('of two sleeps that ended on a day the longer one is the night, and a nap is none', () {
      expect(_nights([_sleep('17 22:00', '18 05:00'), _sleep('18 11:00', '18 14:30')]).values.single.asleepMin, 7 * 60);
      expect(_nights([_sleep('17 22:00', '18 01:30'), _sleep('18 04:00', '18 10:00')]).values.single.startedAt, '2026-12-18T04:00:00.000Z');
      expect(_nights([_sleep('18 12:00', '18 14:59')]), isEmpty);
    });

    test('a night that was worked out again counts once, as it was written last', () {
      final nights = _nights([
        _sleep('17 22:00', '18 05:00', modified: '18 06:00', stages: [(SleepStage.light, 420)]),
        _sleep('17 22:20', '18 05:10', modified: '18 09:00', stages: [(SleepStage.light, 300), (SleepStage.deep, 90)]),
        _sleep('17 22:00', '18 05:00', modified: '18 07:00', stages: [(SleepStage.light, 400)]),
      ]);
      expect(nights.values.single.asleepMin, 390);
      expect(nights.values.single.startedAt, '2026-12-17T22:20:00.000Z');
    });

    test('without stages the whole time counts, and nothing is said about stages', () {
      final whole = _nights([_sleep('17 22:00', '18 05:00')]).values.single;
      expect((whole.asleepMin, whole.deepMin, whole.remMin, whole.lightMin), (420, null, null, null));
      final plain = _nights([
        _sleep('17 22:00', '18 05:00', stages: [(SleepStage.sleeping, 200), (SleepStage.awake, 20), (SleepStage.sleeping, 200)]),
      ]).values.single;
      expect((plain.asleepMin, plain.deepMin, plain.remMin, plain.lightMin), (400, null, null, null));
      // Told apart, a stage that did not come up took no time.
      final noRem = _nights([
        _sleep('17 22:00', '18 05:00', stages: [(SleepStage.light, 300), (SleepStage.deep, 60)]),
      ]).values.single;
      expect((noRem.deepMin, noRem.remMin, noRem.lightMin), (60, 0, 300));
    });

    test('a night on which nobody slept, and one longer than a day, are no nights', () {
      expect(
        _nights([
          _sleep('17 22:00', '18 05:00', stages: [(SleepStage.awake, 420)]),
        ]),
        isEmpty,
      );
      expect(_nights([_sleep('16 22:00', '17 22:00')]), hasLength(1));
      expect(
        _nights([
          SleepSession(source: _edge, start: _at('16 22:00'), end: _at('17 22:00').add(const Duration(seconds: 1)), offset: _warsaw, modified: _at('18 08:00')),
        ]),
        isEmpty,
      );
    });

    test('numbers are those of the same app, from that sleep, and possible', () {
      final nights = _nights(
        [_sleep('17 22:00', '18 05:00')],
        hrv: [
          _sample('18 01:00', 60),
          _sample('18 02:00', 70.1),
          _sample('18 03:00', 0),
          _sample('18 02:00', 200, source: _watch),
          _sample('18 12:00', 120),
        ],
        breaths: [_sample('18 03:00', 90)],
        restingHr: [_sample('18 11:00', 51), _sample('17 11:00', 80)],
      );
      final night = nights.values.single;
      expect((night.hrvMs, night.breathsPerMin), (65.1, null));
      // The resting heart rate may be written down at another hour of the day.
      expect(night.restingHr, 51);
    });

    test('the app with the most nights comes first', () {
      final records = HealthRecords(
        sleep: [
          _sleep('17 22:00', '18 05:00', source: _watch),
          for (final day in ['15', '16', '17']) _sleep('$day 00:00', '$day 06:00'),
          _sleep('17 13:00', '17 13:30', source: 'com.example.naps'),
          _sleep('17 22:00', '18 05:00', source: ''),
        ],
      );
      expect(nightSources(records), [_edge, _watch]);
    });

    test('whatever the records are, the server can take the nights', () {
      final random = Random(18);
      DateTime moment(int minutes) => _at('01 00:00').add(Duration(seconds: minutes * 60 + random.nextInt(60)));
      for (var round = 0; round < 300; round++) {
        final sleep = <SleepSession>[];
        for (var n = random.nextInt(12); n >= 0; n--) {
          final start = moment(random.nextInt(6 * 1440));
          final length = Duration(seconds: 60 + random.nextInt(random.nextInt(8) == 0 ? 100000 : 33000));
          final end = start.add(length);
          // As Android keeps them: one after another, with holes, never beyond the sleep itself.
          final stages = <StageSpan>[];
          var at = start;
          while (round.isEven && at.isBefore(end)) {
            final next = at.add(Duration(seconds: 30 + random.nextInt(4000)));
            final until = next.isAfter(end) ? end : next;
            if (random.nextInt(5) > 0) stages.add((stage: SleepStage.values[random.nextInt(SleepStage.values.length)], start: at, end: until));
            at = until;
          }
          sleep.add(
            SleepSession(
              source: _edge,
              start: start,
              end: end,
              offset: Duration(hours: random.nextInt(27) - 12),
              modified: moment(random.nextInt(9999)),
              stages: stages,
            ),
          );
        }
        List<Sample> samples(double most) => [
          for (var n = 0; n < 20; n++) Sample(source: _edge, at: moment(random.nextInt(6 * 1440)), offset: _warsaw, value: random.nextDouble() * most),
        ];
        final nights = nightsFrom(HealthRecords(sleep: sleep, restingHr: samples(260), hrv: samples(500), breaths: samples(80)), _edge);
        for (final night in nights.values) {
          final seconds = DateTime.parse(night.endedAt).difference(DateTime.parse(night.startedAt)).inSeconds;
          expect(seconds, inInclusiveRange(1, maxNightMinutes * 60));
          expect(night.asleepMin, inInclusiveRange(1, (seconds / 60).ceil()));
          for (final part in [night.deepMin, night.remMin, night.lightMin]) {
            expect(part ?? 0, inInclusiveRange(0, night.asleepMin + 1));
          }
          for (final (value, (least, most)) in [(night.restingHr, restingHrRange), (night.hrvMs, hrvRange), (night.breathsPerMin, breathsRange)]) {
            if (value != null) expect(value, inInclusiveRange(least, most));
          }
        }
      }
    });
  });

  group('what the server is told', () {
    final measured = _nights([
      for (final day in ['15', '16', '18']) _sleep('$day 00:00', '$day 06:00'),
    ]);
    List<Night> known() => [for (final MapEntry(:key, :value) in measured.entries) _known(key, value)];

    test('nothing when it knows the same', () {
      // No nights on the phone may mean that the strap is gone, and is no reason to take any back.
      for (final changes in [nightChanges(known(), measured), nightChanges(known(), const {})]) {
        expect(changes.save, isEmpty);
        expect(changes.remove, isEmpty);
      }
    });

    test('the nights that are new or different', () {
      final before = known()..removeLast();
      before[0] = before[0].copyWith(remMin: 70);
      expect(nightChanges(before, measured).save.keys, ['2026-12-15', '2026-12-18']);
      // Another app may have measured the same night.
      expect(nightChanges([for (final night in known()) night.copyWith(source: _watch)], measured).save.keys, measured.keys);
    });

    test('a number Android no longer lets the app read stays as the server knows it', () {
      final before = [for (final night in known()) night.copyWith(restingHr: 52, hrvMs: 64, breathsPerMin: 14.2)];
      expect(nightChanges(before, measured).save, isEmpty);
      // Also when the rest of the night is written anew.
      before[0] = before[0].copyWith(asleepMin: 300);
      final MapEntry(key: date, value: night) = nightChanges(before, measured).save.entries.single;
      expect((date, night.asleepMin, night.restingHr, night.hrvMs, night.breathsPerMin), ('2026-12-15', 360, 52, 64, 14.2));
      // Those of another app were measured in another way.
      final other = nightChanges([for (final night in before) night.copyWith(source: _watch)], measured).save.values;
      expect(other.map((night) => night.restingHr), everyElement(isNull));
    });

    test('a night the app took back goes, and those from before it are not touched', () {
      final gone = [
        for (final (date, source) in [('2026-12-14', _edge), ('2026-12-17', _edge), ('2026-12-19', _watch)])
          _known(date, measured['2026-12-15']!).copyWith(source: source),
      ];
      final changes = nightChanges([...known(), ...gone], measured);
      expect(changes.save, isEmpty);
      expect(changes.remove, ['2026-12-17']);
      expect(withChanges([...known(), ...gone], changes, '').map((night) => night.date), [
        '2026-12-14',
        '2026-12-15',
        '2026-12-16',
        '2026-12-18',
        '2026-12-19',
      ]);
    });

    test('what changed is shown in its place', () {
      final shown = withChanges(known()..removeAt(1), nightChanges(known()..removeAt(1), measured), '2026-12-18T09:00:00.000Z');
      expect(shown.map((night) => (night.date, night.asleepMin)), [('2026-12-15', 360), ('2026-12-16', 360), ('2026-12-18', 360)]);
    });
  });

  group('the nights of this phone', () {
    late Phone phone;
    late LocalDate today;

    /// What the server has, by day.
    final kept = <String, Object?>{};
    NightsStore store() => phone.container.read(nightsProvider);
    Iterable<String> sent() => phone.server.log.where((line) => !line.startsWith('GET ') && line.contains('/nights'));

    Future<void> start() async {
      phone = await Phone.start(_serverWith(kept..clear()));
      today = phone.container.read(sessionProvider).today();
      phone.health.records = HealthRecords(
        sleep: [
          for (final ago in [2, 1, 0]) _nightOn(addDays(today, -ago)),
        ],
        apps: const {_edge: 'Edge'},
      );
    }

    test('are not read until the person says so, whatever Android allows', () async {
      await start();
      phone.health.allows = true;
      await store().load();
      expect((store().here, store().loaded), (false, true));
      expect(store().nights, isEmpty);
      expect(phone.health.reads, isEmpty);
      phone.container.dispose();
    });

    test('are read once allowed, sent once, and leave no copy on the phone', () async {
      await start();
      expect(await store().switchOn(), isTrue);
      expect(sent(), [
        for (final ago in [2, 1, 0]) 'PUT /api/v1/nights/${addDays(today, -ago)}',
      ]);
      expect(store().nights.map((night) => night.date), [addDays(today, -2), addDays(today, -1), today]);
      expect((store().here, store().source, store().found), (true, _edge, 3));
      expect(store().sources, {_edge: 'Edge'});
      final (from, to) = phone.health.reads.single;
      expect(clockIn(zoneNamed('Europe/Warsaw'), from), '12:00');
      expect(to.difference(from).inHours, inInclusiveRange(daysRead * 24 - 13, daysRead * 24 + 13));

      await store().load();
      expect(sent(), hasLength(3));
      expect(store().nightOf(today)!.asleepMin, 420);
      expect(await phone.container.read(localDbProvider).all(), isEmpty);

      // After the app is closed and opened it goes on by itself.
      await phone.restart();
      await store().load();
      expect((store().here, store().found, sent().length), (true, 3, 3));
      phone.container.dispose();
    });

    test('are not touched when the person, or Android, says no', () async {
      await start();
      phone.health.agrees = false;
      expect(await store().switchOn(), isFalse);
      expect(phone.container.read(deviceProvider).health, isFalse);
      expect(phone.health.reads, isEmpty);

      phone.health.agrees = true;
      await store().switchOn();
      expect(phone.health.reads, hasLength(1));
      // Taken back in the settings of Android.
      phone.health.allows = false;
      await store().load();
      expect((store().here, phone.health.reads.length, store().nights.length), (false, 1, 3));
      phone.container.dispose();
    });

    test('changed by the app they come from, they change on the server too', () async {
      await start();
      await store().switchOn();
      phone.server.requests.clear();
      phone.health.records = HealthRecords(sleep: [_nightOn(addDays(today, -2)), _nightOn(today, deep: 100)], apps: const {_edge: 'Edge'});
      await store().load();
      expect(sent(), ['PUT /api/v1/nights/$today', 'DELETE /api/v1/nights/${addDays(today, -1)}']);
      expect(kept.keys, unorderedEquals([addDays(today, -2), today]));
      expect(store().nights.map((night) => night.deepMin), [80, 100]);
      phone.container.dispose();
    });

    test('are there without a connection, and go to the server when it is back', () async {
      await start();
      await store().switchOn();
      phone.server
        ..requests.clear()
        ..online = false;
      phone.health.records = HealthRecords(sleep: [_nightOn(addDays(today, -1)), _nightOn(today, deep: 100)]);
      await phone.restart();
      await store().load();
      expect(store().nights.map((night) => night.date), [addDays(today, -1), today]);
      expect((store().errorKey, phone.container.read(outboxProvider).pending), (null, 0));

      phone.server.online = true;
      await store().load();
      expect(sent(), ['PUT /api/v1/nights/$today']);
      expect(store().nights, hasLength(3));
      phone.container.dispose();
    });

    test('without a connection and without reading there is nothing to show', () async {
      await start();
      phone.server.online = false;
      await store().load();
      expect((store().loaded, store().errorKey), (false, 'errors.network'));
      phone.container.dispose();
    });

    test('a phone that fails to read them says so, and shows what the server has', () async {
      await start();
      await store().switchOn();
      phone.health.fails = true;
      await store().load();
      expect((store().unreadable, store().nights.length, sent().length), (true, 3, 3));
      phone.health.fails = false;
      await store().load();
      expect(store().unreadable, isFalse);
      phone.container.dispose();
    });

    test('the day is asked for again when a night may have kept a habit', () async {
      await start();
      await phone.container.read(todayProvider).load();
      Iterable<String> days() => phone.server.log.where((line) => line == 'GET /api/v1/today');
      expect(days(), hasLength(1));
      await store().switchOn();
      expect(days(), hasLength(2));
      await store().load();
      expect(days(), hasLength(2));
      phone.container.dispose();
    });

    test('come from the app the person chose', () async {
      await start();
      phone.health.records = HealthRecords(
        sleep: [
          ...phone.health.records.sleep,
          _nightOn(addDays(today, -1), source: _watch),
          _nightOn(today, source: _watch, deep: 60),
        ],
        apps: const {_edge: 'Edge', _watch: 'Zegarek'},
      );
      await store().switchOn();
      expect(store().source, _edge);
      expect(store().sources.values, ['Edge', 'Zegarek']);
      await store().choose(_watch);
      expect((store().source, store().found, store().nightOf(today)!.source), (_watch, 2, _watch));
      // The one night only the strap has stays.
      expect(store().nights.map((night) => night.source), [_edge, _watch, _watch]);

      // A choice outlives a week without that watch.
      phone.health.records = HealthRecords(sleep: [_nightOn(today)], apps: const {_edge: 'Edge'});
      phone.server.requests.clear();
      await phone.restart();
      await store().load();
      expect((store().source, store().found), (_watch, 0));
      expect(sent(), isEmpty);
      expect(store().sources, {_watch: _watch, _edge: 'Edge'});

      await store().switchOff();
      expect((store().here, phone.container.read(deviceProvider).healthSource), (false, null));
      phone.container.dispose();
    });

    test('stop being read for whoever logs in next', () async {
      await start();
      await store().switchOn();
      final device = phone.container.read(deviceProvider);
      await leaveNothing(null, device);
      expect((device.health, device.healthSource), (false, null));
      phone.container.dispose();
    });
  });

  group('on the screen', () {
    testWidgets('last night stands on the first screen and fills in the check-in', (tester) async {
      final kept = <String, Object?>{};
      final checkins = <Json>[];
      final phone = await openAt(tester, '/mind', _serverWith(kept, checkins: checkins));
      final today = phone.container.read(sessionProvider).today();
      for (var ago = 0; ago <= 12; ago++) {
        kept[addDays(today, -ago)] = _stored(addDays(today, -ago), asleepMin: ago == 0 ? 431 : 400 + ago * 5);
      }
      phone.container.read(routerProvider).go('/');
      await settle(tester);
      expect(find.text('${t('nights.last')}: 7 h 11 min'), findsOneWidget);
      expect(find.textContaining('Zwykle 6\u00A0h\u00A051\u00A0min – 7\u00A0h\u00A035\u00A0min'), findsOneWidget);
      expect(find.textContaining('Tętno spoczynkowe 52/min · HRV 64 ms'), findsOneWidget);

      // The mood is saved alone; the hours wait in the form until the person saves them.
      await tap(tester, find.bySemanticsLabel(t('checkin.moods.4')));
      expect((checkins.single['mood'], checkins.single['sleepHours']), (4, null));
      final hours = find.descendant(of: find.byType(CheckinCard), matching: find.byType(NumberBox));
      expect(tester.widget<NumberBox>(hours).value, 7.2);
      expect(find.text(t('checkin.sleepMeasured')), findsOneWidget);
      await tester.enterText(find.descendant(of: hours, matching: find.byType(TextField)), '8');
      await settle(tester);
      expect(find.text(t('checkin.sleepMeasured')), findsNothing);
      await tap(tester, find.widgetWithText(Btn, t('common.save')));
      expect((checkins.last['mood'], checkins.last['sleepHours']), (4, 8));
      // Another face later leaves what was saved.
      await tap(tester, find.bySemanticsLabel(t('checkin.moods.5')));
      expect((checkins.last['mood'], checkins.last['sleepHours']), (5, 8));
      await close(tester, phone);
    });

    testWidgets('one night at a time, next to the usual, and the weeks as a chart', (tester) async {
      final kept = <String, Object?>{};
      final phone = await openAt(tester, '/mind', _serverWith(kept));
      final today = phone.container.read(sessionProvider).today();
      for (var ago = 0; ago <= 12; ago++) {
        kept[addDays(today, -ago)] = _stored(addDays(today, -ago), asleepMin: ago == 0 ? 431 : 420, hrvMs: ago == 1 ? null : 64.2);
      }
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      expect(find.text(capitalised(weekdayDayMonth(today))), findsOneWidget);
      expect(find.text('23:00 – 07:00'), findsOneWidget);
      for (final text in ['7 h 11 min', '64 ms', '52/min', '14,1/min', 'Zwykle 7\u00A0h', 'Zwykle 64\u00A0ms', '1 h 20 min', t('nights.usualNote')]) {
        expect(find.text(text), findsOneWidget, reason: text);
      }
      expect(tester.widget<LineChart>(find.byType(LineChart)).series.single.points.last.value, 7.2);

      bool leads(String key) => tester.widget<IconBtn>(find.byWidgetPredicate((widget) => widget is IconBtn && widget.label == t(key))).onPressed != null;
      expect((leads('nights.previous'), leads('nights.next')), (true, false));
      await tap(tester, find.byTooltip(t('nights.previous')));
      expect(find.text(capitalised(weekdayDayMonth(addDays(today, -1)))), findsOneWidget);
      expect(find.text('64 ms'), findsNothing);
      await tap(tester, find.byTooltip(t('nights.next')));
      expect(find.text(capitalised(weekdayDayMonth(today))), findsOneWidget);

      await tap(tester, find.text(t('nights.short.hrv')));
      expect(tester.widget<LineChart>(find.byType(LineChart)).series.single.points, hasLength(12));
      await tap(tester, find.text(t('nights.evidence.title')));
      expect(find.text(t('nights.evidence.hrv')), findsOneWidget);
      expect(find.text(content.source('miller2022').citation), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('a person without nights learns where they come from', (tester) async {
      final phone = await openAt(tester, '/mind/sleep', _serverWith({}));
      expect(find.text(t('nights.emptyTitle')), findsOneWidget);
      await tap(tester, find.widgetWithText(Btn, t('nav.settings')));
      expect(find.byType(NightsCard), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('the settings switch reading on, say what was found, and take a no for an answer', (tester) async {
      final kept = <String, Object?>{};
      final phone = await openAt(tester, '/settings', _serverWith(kept));
      final today = phone.container.read(sessionProvider).today();
      final card = find.byType(NightsCard);
      Finder inCard(Finder what) => find.descendant(of: card, matching: what);
      expect(inCard(find.text(t('health.howTo'))), findsOneWidget);
      // Even a tall phone does not hold all the settings.
      await tester.ensureVisible(card);
      await settle(tester);

      phone.health.agrees = false;
      await tap(tester, inCard(find.byType(Switch)));
      expect(tester.widget<Switch>(inCard(find.byType(Switch))).value, isFalse);
      expect(phone.health.asked, 1);
      expect(find.text(t('health.denied')), findsOneWidget);
      await tap(tester, find.text(t('health.settings')));
      expect(phone.health.settingsOpened, 1);

      phone.health
        ..agrees = true
        ..records = HealthRecords(sleep: [_nightOn(today), _nightOn(addDays(today, -1))], apps: const {_edge: 'Edge'});
      await tap(tester, inCard(find.byType(Switch)));
      expect(tester.widget<Switch>(inCard(find.byType(Switch))).value, isTrue);
      expect(inCard(find.text('Edge: 2 noce z ostatnich 30 dni')), findsOneWidget);
      expect(inCard(find.text(t('health.howTo'))), findsNothing);
      expect(inCard(find.byType(Choice<String>)), findsNothing);
      expect(kept, hasLength(2));

      phone.health.records = HealthRecords(
        sleep: [
          ...phone.health.records.sleep,
          _nightOn(today, source: _watch, deep: 60),
        ],
        apps: const {_edge: 'Edge', _watch: 'Zegarek'},
      );
      await begin(tester, phone.container.read(nightsProvider).load);
      tester.widget<Choice<String>>(inCard(find.byType(Choice<String>))).onChanged(_watch);
      await settle(tester);
      expect(inCard(find.text('Zegarek: 1 noc z ostatnich 30 dni')), findsOneWidget);

      phone.health.fails = true;
      await begin(tester, phone.container.read(nightsProvider).load);
      expect(inCard(find.byType(Unreadable)), findsOneWidget);

      await tap(tester, inCard(find.byType(Switch)));
      expect(tester.widget<Switch>(inCard(find.byType(Switch))).value, isFalse);
      await close(tester, phone);
    });

    testWidgets('an older Android is told plainly that it cannot', (tester) async {
      final phone = await openAt(tester, '/mind', _serverWith({}));
      phone.health.exists = false;
      phone.container.read(routerProvider).go('/settings');
      await settle(tester);
      expect(find.text(t('health.unavailable')), findsOneWidget);
      expect(find.descendant(of: find.byType(NightsCard), matching: find.byType(Switch)), findsNothing);
      await close(tester, phone);
    });
  });
}

/// The night that ended on a day: from eleven to seven by the clock in Warsaw, seven hours of it asleep.
SleepSession _nightOn(LocalDate date, {String source = _edge, int deep = 80}) {
  final zone = zoneNamed('Europe/Warsaw');
  final (start, end) = (momentOf(addDays(date, -1), '23:00', zone), momentOf(date, '07:00', zone));
  return SleepSession(
    source: source,
    start: start,
    end: end,
    offset: tz.TZDateTime.from(end, zone).timeZoneOffset,
    modified: end,
    stages: _stages(start, [(SleepStage.light, 250), (SleepStage.deep, deep), (SleepStage.rem, 90)]),
  );
}

Json _stored(LocalDate date, {required int asleepMin, double? hrvMs = 64.2}) {
  final zone = zoneNamed('Europe/Warsaw');
  return {
    'date': date,
    'startedAt': momentOf(addDays(date, -1), '23:00', zone).toIso8601String(),
    'endedAt': momentOf(date, '07:00', zone).toIso8601String(),
    'asleepMin': asleepMin,
    'deepMin': 80,
    'remMin': 97,
    'lightMin': 254,
    'restingHr': 52.4,
    'hrvMs': hrvMs,
    'breathsPerMin': 14.06,
    'source': _edge,
    'updatedAt': '2026-12-18T08:00:00.000Z',
  };
}

/// A server that keeps the nights and the check-ins it is sent.
Map<String, Object?> _serverWith(Map<String, Object?> kept, {List<Json>? checkins}) {
  final saved = checkins ?? [];
  String dateIn(http.Request request) => request.url.pathSegments.last;
  const start = LevelProgress(level: 1, xp: 0, intoLevel: 0, levelSpan: 100, fraction: 0);
  return {
    'GET /api/v1/nights': (http.Request _) => {
      'items': [for (final date in kept.keys.toList()..sort()) kept[date]],
    },
    'PUT /api/v1/nights/*': (http.Request request) =>
        kept[dateIn(request)] = {...jsonDecode(request.body) as Json, 'date': dateIn(request), 'updatedAt': '2026-12-18T08:00:00.000Z'},
    'DELETE /api/v1/nights/*': (http.Request request) {
      kept.remove(dateIn(request));
      return {'date': dateIn(request)};
    },
    'GET /api/v1/today': (http.Request request) => Today(
      date: request.url.queryParameters['date']!,
      mode: DayMode.normal,
      checkin: saved.isEmpty ? null : Checkin.fromJson({...saved.last, 'date': request.url.queryParameters['date'], 'updatedAt': '2026-12-18T08:00:00.000Z'}),
      habits: const [],
      progress: const Progress(
        overall: start,
        areas: AreaLevels(strength: start, nutrition: start, mind: start, organisation: start),
      ),
    ).toJson(),
    'PUT /api/v1/checkins/*': (http.Request request) {
      saved.add(jsonDecode(request.body) as Json);
      return <String, Object?>{};
    },
    'GET /api/v1/journal': {'items': <Object>[]},
    'GET /api/v1/checkins': {'items': <Object>[]},
  };
}
