/// Nights that straps and watches left in Health Connect: which records make a night, what the
/// server is told, with the app open and closed, and what is shown of them.
library;

import 'dart:convert';
import 'dart:math';

import 'package:baseline/api/problem.dart';
import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/night_detail.dart';
import 'package:baseline/domain/nights.dart';
import 'package:baseline/features/nights/night_sync.dart';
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
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:timezone/timezone.dart' as tz;

import 'support/app.dart';
import 'support/fake_server.dart';
import 'support/night_server.dart';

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

/// The night as the server gives it back.
Night _known(NightInput night, {String tracker = _edge}) => Night.fromJson({...night.toJson(), 'tracker': tracker, 'updatedAt': '2026-12-18T08:00:00.000Z'});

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
          'date': '2026-12-18',
          'startedAt': '2026-12-17T22:10:00.000Z',
          'endedAt': '2026-12-18T05:40:00.000Z',
          'asleepMin': 420,
          'deepMin': 80,
          'remMin': 95,
          'lightMin': 245,
          'restingHr': 52,
          'hrvMs': 64.2,
          'breathsPerMin': 14.1,
          // A letter for each half a minute, from 22:10 on.
          'stages': '${'a' * 20}${'l' * 400}${'d' * 160}${'r' * 190}${'a' * 10}${'l' * 90}${'-' * 30}',
        },
      });
    });

    group('the timeline of a night', () {
      /// A sleep with its stages one after another from its beginning, each with its seconds. One that
      /// is null is a hole: nothing was told of that time.
      SleepSession session(String from, String to, List<(SleepStage?, int)> stages, {int more = 0}) {
        final spans = <StageSpan>[];
        var at = _at(from);
        for (final (stage, seconds) in stages) {
          final end = at.add(Duration(seconds: seconds));
          if (stage != null) spans.add((stage: stage, start: at, end: end));
          at = end;
        }
        return SleepSession(
          source: _edge,
          start: _at(from),
          end: _at(to).add(Duration(seconds: more)),
          offset: _warsaw,
          modified: _at(to),
          stages: spans,
        );
      }

      /// `l120 -20 d60`: light sleep for an hour, ten minutes of which nothing is known, and half an hour of deep sleep.
      String? told(List<SleepSession> sleep) {
        final night = _nights(sleep).values.single;
        final stages = night.stages;
        if (stages == null) return null;
        // A letter for every half a minute that began before the night ended.
        final seconds = DateTime.parse(night.endedAt).difference(DateTime.parse(night.startedAt)).inSeconds;
        expect(stages, hasLength((seconds / stageSec).ceil()));
        return [for (final (:stage, :from, :to) in stageRuns(stages)) '${stage.letter}${to - from}'].join(' ');
      }

      /// The same of one sleep from 22:00 to 5:00, and some seconds [more].
      String? toldOf(List<(SleepStage?, int)> stages, {int more = 0}) => told([session('17 22:00', '18 05:00', stages, more: more)]);

      test('calls every kind of stage by its letter, and says nothing of a hole', () {
        expect(
          toldOf(const [
            (SleepStage.awakeInBed, 600),
            (SleepStage.light, 3600),
            (null, 600),
            (SleepStage.deep, 1800),
            (SleepStage.outOfBed, 300),
            (SleepStage.rem, 900),
            (SleepStage.awake, 300),
            (SleepStage.sleeping, 1200),
            (SleepStage.unknown, 600),
            (SleepStage.light, 15300),
          ]),
          'a20 l120 -20 d60 a10 r30 a10 s60 l510',
        );
      });

      test('half a minute is what most of it was', () {
        expect(
          toldOf(const [
            // Ten seconds of the first half a minute are light sleep, and all of the next but ten.
            (SleepStage.awake, 20),
            (SleepStage.light, 30),
            (SleepStage.deep, 60),
            // A hole takes the smaller part of one, and most of the next.
            (null, 30),
            (SleepStage.rem, 40),
            (SleepStage.light, 25020),
          ]),
          'a1 l1 d2 -1 r1 l834',
        );
        // Of two that took as long, being awake counts before sleep, and anything before nothing.
        expect(toldOf(const [(SleepStage.light, 15), (SleepStage.awake, 30), (SleepStage.deep, 30), (null, 30), (SleepStage.light, 25095)]), 'a2 d1 l837');
      });

      test('is there when sleep and waking were all that was told apart', () {
        expect(toldOf(const [(SleepStage.sleeping, 12000), (SleepStage.awake, 1200), (SleepStage.sleeping, 12000)]), 's400 a40 s400');
      });

      test('says nothing of the time somebody was up between two sleeps', () {
        const light = [(SleepStage.light, 4 * 3600)];
        expect(told([session('17 21:00', '18 01:00', light), session('18 02:30', '18 06:30', light)]), 'l480 -180 l480');
        // A sleep of which only the beginning and the end are known counts as sleep in the minutes, and here.
        expect(told([session('17 21:00', '18 01:00', light), session('18 02:30', '18 06:30', const [])]), 'l480 -180 s480');
      });

      test('there is none when no stage was told', () {
        expect(toldOf(const []), isNull);
        expect(told([session('17 21:00', '18 01:00', const []), session('18 02:30', '18 05:30', const [])]), isNull);
        expect(_nights([session('17 22:00', '18 05:00', const [])]).values.single.toJson(), isNot(contains('stages')));
        // A minute of sleep in seven hours of which nothing else is known is still told.
        expect(toldOf(const [(null, 3600), (SleepStage.light, 62)]), '-120 l2 -718');
        // Less than half of any half a minute is not: a timeline of nothing says nothing.
        const fourteen = (SleepStage.light, 14);
        expect(toldOf(const [(null, 3600), fourteen, (null, 20), fourteen, (null, 20), fourteen]), isNull);
      });

      test('ends with the half a minute the night ends in', () {
        expect(toldOf(const [(SleepStage.light, 25200)]), 'l840');
        // Ten seconds after 5:00 are the last half a minute, and it is what most of them were.
        expect(toldOf(const [(SleepStage.light, 25200), (SleepStage.deep, 4), (SleepStage.awake, 6)], more: 10), 'l840 a1');
        expect(toldOf(const [(SleepStage.light, 25206)], more: 10), 'l841');
        expect(toldOf(const [(SleepStage.light, 25200)], more: 29), 'l840 -1');
      });

      test('never has more letters than the server takes, whatever it is made of', () {
        final (start, end) = (_at('17 22:00'), _at('18 05:00'));
        Iterable<Stage> light(int count) => Iterable.generate(count, (_) => Stage.light);
        expect(timelineOf(light(5000), start, end), 'l' * 840);
        // The last letter may reach past the end of the night, as long as it begins before it.
        expect(timelineOf(light(5000), start, end.add(const Duration(milliseconds: 1))), 'l' * 841);
        expect(timelineOf(light(3), start, end), 'lll');
        expect(timelineOf(light(5000), start, start.add(const Duration(days: 3))), hasLength(maxStages));
        expect(timelineOf(const [], start, end), isNull);
        expect(timelineOf(const [Stage.missing, Stage.missing], start, end), isNull);
        expect(timelineOf(light(5), start, start), isNull);
        expect(timelineOf(light(5), end, start), isNull);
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

    test('whatever the records are, the server can take the nights', () {
      final random = Random(18);
      DateTime moment(int minutes) => _at('01 00:00').add(Duration(seconds: minutes * 60 + random.nextInt(60)));
      var timelines = 0;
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
          expect(diffDays(dateOf(DateTime.parse(night.endedAt)), night.date), inInclusiveRange(-1, 1));
          expect(night.asleepMin, inInclusiveRange(1, (seconds / 60).ceil()));
          for (final part in [night.deepMin, night.remMin, night.lightMin]) {
            expect(part ?? 0, inInclusiveRange(0, night.asleepMin + 1));
          }
          for (final (value, (least, most)) in [(night.restingHr, restingHrRange), (night.hrvMs, hrvRange), (night.breathsPerMin, breathsRange)]) {
            if (value != null) expect(value, inInclusiveRange(least, most));
          }
          // The letters of a timeline, a day of them at most, and none for a half minute that begins when the night is over.
          if (night.stages case final stages?) {
            expect(stages, matches(RegExp(r'^[aldrs-]{1,2880}$')));
            expect((stages.length - 1) * 30, lessThan(seconds));
            timelines++;
          }
        }
      }
      expect(timelines, greaterThan(100));
    });
  });

  group('what the server is told', () {
    test('every app by itself, with the days between which it has no other nights', () {
      final sent = nightsToSend(
        HealthRecords(
          sleep: [
            for (final day in ['15', '16', '18']) _sleep('$day 00:00', '$day 06:00'),
            _sleep('16 23:00', '17 05:00', source: _watch),
            _sleep('17 13:00', '17 13:30', source: 'com.example.naps'),
            _sleep('17 22:00', '18 05:00', source: ''),
          ],
          apps: const {_edge: ' OpenStrap Edge ', 'com.example.naps': 'Drzemki'},
        ),
      );
      expect(sent.map((nights) => nights.toJson()..remove('nights')), [
        {
          'tracker': {'id': _edge, 'name': 'OpenStrap Edge'},
          'complete': {'from': '2026-12-15', 'to': '2026-12-18'},
        },
        // Its app is gone from the phone, and its name with it.
        {
          'tracker': {'id': _watch, 'name': _watch},
          'complete': {'from': '2026-12-17', 'to': '2026-12-17'},
        },
      ]);
      expect(sent.first.nights.map((night) => night.date), ['2026-12-15', '2026-12-16', '2026-12-18']);
      expect(nightsToSend(const HealthRecords()), isEmpty);
    });

    test('a strap that measured the heart comes before a phone that guessed more nights', () {
      final records = HealthRecords(
        sleep: [
          for (final day in ['14', '15', '16', '17', '18']) _sleep('$day 00:00', '$day 06:00', source: 'android.phone'),
          for (final day in ['17', '18']) _sleep('$day 00:00', '$day 06:00', stages: [(SleepStage.light, 300), (SleepStage.deep, 60)]),
        ],
        restingHr: [_sample('17 03:00', 52), _sample('18 03:00', 53)],
      );
      expect(nightsToSend(records).map((nights) => nights.tracker!.id), [_edge, 'android.phone']);
    });

    test('nothing of an app the person removed', () {
      final records = HealthRecords(
        sleep: [
          _sleep('17 22:00', '18 05:00'),
          _sleep('17 22:00', '18 05:00', source: _watch),
        ],
      );
      expect(nightsToSend(records, leftOut: {_edge}).map((nights) => nights.tracker!.id), [_watch]);
    });

    test('a name no longer than the server takes', () {
      String name(Map<String, String> apps) => nightsToSend(HealthRecords(sleep: [_sleep('17 22:00', '18 05:00')], apps: apps)).single.tracker!.name;
      expect(name({_edge: 'E' * 300}), 'E' * 120);
      expect(name({_edge: '  '}), _edge);
    });
  });

  group('the nights shown without the server', () {
    final night = _nights([_sleep('17 22:00', '18 05:00')]).values.single;
    NightsInput of(String tracker, List<NightInput> nights) => NightsInput(
      tracker: TrackerInput(id: tracker, name: tracker),
      nights: nights,
    );
    Iterable<(LocalDate, String, int)> shown(List<Night> nights) => nights.map((night) => (night.date, night.tracker, night.asleepMin));

    test('are those it said last, with what was measured since', () {
      final known = [_known(night.copyWith(date: '2026-12-16')), _known(night.copyWith(asleepMin: 180))];
      expect(
        shown(
          withMeasured(
            known,
            [
              of(_edge, [night.copyWith(date: '2026-12-17'), night]),
            ],
            const [_edge],
          ),
        ),
        [('2026-12-16', _edge, 420), ('2026-12-17', _edge, 420), ('2026-12-18', _edge, 420)],
      );
    });

    test('are those of the main tracker, and of the others where it has none', () {
      final measured = [
        of(_edge, [night.copyWith(date: '2026-12-17'), night]),
        of(_watch, [night.copyWith(asleepMin: 400)]),
      ];
      expect(shown(withMeasured(const [], measured, const [_watch, _edge])), [('2026-12-17', _edge, 420), ('2026-12-18', _watch, 400)]);
      // Nothing was ever heard from the server: the first is the one that measured the most.
      expect(shown(withMeasured(const [], measured, const [])), [('2026-12-17', _edge, 420), ('2026-12-18', _edge, 420)]);
      // A tracker that is not read on this phone may be the main one.
      final elsewhere = [_known(night.copyWith(asleepMin: 390), tracker: 'ring')];
      expect(shown(withMeasured(elsewhere, measured, const ['ring', _edge, _watch])), [('2026-12-17', _edge, 420), ('2026-12-18', 'ring', 390)]);
      expect(shown(withMeasured(elsewhere, measured, const [_watch, 'ring', _edge])), [('2026-12-17', _edge, 420), ('2026-12-18', _watch, 400)]);
    });
  });

  group('the nights of this phone', () {
    late Phone phone;
    late NightServer server;
    late LocalDate today;

    NightsStore store() => phone.container.read(nightsProvider);

    Future<void> start() async {
      server = NightServer();
      phone = await Phone.start(server.answers);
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
      phone.health
        ..allows = true
        ..allowsWhileClosed = true;
      await store().load();
      expect((store().here, store().loaded, phone.health.hourly), (false, true, false));
      expect(store().nights, isEmpty);
      expect(phone.health.reads, isEmpty);
      await phone.whileClosed();
      expect(phone.health.reads, isEmpty);
      expect(server.got, isEmpty);
      phone.container.dispose();
    });

    test('are read once allowed, passed on, and leave no copy on the phone', () async {
      await start();
      expect(await store().switchOn(), isTrue);
      expect(server.nights[_edge]!.keys, [addDays(today, -2), addDays(today, -1), today]);
      expect(server.got.single.complete!.toJson(), {'from': addDays(today, -2), 'to': today});
      expect(store().nights.map((night) => night.date), [addDays(today, -2), addDays(today, -1), today]);
      expect(store().nightOf(today)!.asleepMin, 420);
      // What each half a minute was goes with them. The last hour in bed had no stage, and is longer or shorter when the clocks change.
      expect(server.nights[_edge]!.values.map((night) => night['stages']), everyElement(matches(RegExp(r'^l{500}d{160}r{180}-*$'))));
      expect((store().here, store().whileClosed, phone.health.hourly), (true, true, true));
      expect(store().nameOf(store().nights.last.tracker), 'Edge');
      final (from, to) = phone.health.reads.single;
      expect(clockIn(zoneNamed('Europe/Warsaw'), from), '12:00');
      expect(to.difference(from).inHours, inInclusiveRange(daysRead * 24 - 13, daysRead * 24 + 13));
      expect(phone.container.read(outboxProvider).pending, 0);
      expect(await phone.container.read(localDbProvider).all(), isEmpty);

      // After the app is closed and opened it goes on by itself.
      await phone.restart();
      await store().load();
      expect((store().here, store().nights.length, server.got.length), (true, 3, 2));
      phone.container.dispose();
    });

    test('are not touched when the person, or Android, says no', () async {
      await start();
      phone.health.agrees = false;
      expect(await store().switchOn(), isFalse);
      expect(phone.container.read(deviceProvider).health, isFalse);
      expect(phone.health.reads, isEmpty);
      expect(phone.health.hourly, isFalse);

      phone.health.agrees = true;
      await store().switchOn();
      expect(phone.health.reads, hasLength(1));
      // Taken back in the settings of Android.
      phone.health.allows = false;
      await store().load();
      expect((store().here, phone.health.reads.length, store().nights.length, phone.health.hourly), (false, 1, 3, false));
      phone.container.dispose();
    });

    test('are asked for every hour only when Android lets the closed app read them', () async {
      await start();
      phone.health.agreesWhileClosed = false;
      expect(await store().switchOn(), isTrue);
      expect((store().here, store().whileClosed, phone.health.hourly), (true, false, false));
      expect(await store().alsoWhileClosed(), isFalse);
      phone.health.agreesWhileClosed = true;
      expect(await store().alsoWhileClosed(), isTrue);
      expect((store().whileClosed, phone.health.hourly), (true, true));

      await store().switchOff();
      expect((store().here, store().whileClosed, phone.health.hourly), (false, null, false));
      // An Android that cannot do it at all.
      phone.health.allowsWhileClosed = null;
      await store().switchOn();
      expect((store().here, store().whileClosed, phone.health.hourly), (true, null, false));
      phone.container.dispose();
    });

    test('changed by the app they come from, they change on the server too', () async {
      await start();
      await store().switchOn();
      phone.health.records = HealthRecords(sleep: [_nightOn(addDays(today, -2)), _nightOn(today, deep: 100)], apps: const {_edge: 'Edge'});
      await store().load();
      expect(server.nights[_edge]!.keys, unorderedEquals([addDays(today, -2), today]));
      expect(store().nights.map((night) => night.deepMin), [80, 100]);
      phone.container.dispose();
    });

    test('are there without a connection, and go to the server when it is back', () async {
      await start();
      await store().switchOn();
      phone.server.online = false;
      phone.health.records = HealthRecords(sleep: [_nightOn(addDays(today, -1)), _nightOn(today, deep: 100)]);
      await phone.restart();
      await store().load();
      expect(store().nights.map((night) => night.date), [addDays(today, -1), today]);
      expect((store().errorKey, store().unsentKey, phone.container.read(outboxProvider).pending), (null, 'errors.network', 0));

      phone.server.online = true;
      await store().load();
      expect(server.nights[_edge]![today]!['deepMin'], 100);
      expect((store().nights.length, store().unsentKey), (3, null));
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
      expect((store().unreadable, store().nights.length, server.got.length), (true, 3, 1));
      // Android goes on asking: the next time it may work.
      expect(phone.health.hourly, isTrue);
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

    group('of several apps', () {
      setUp(() async {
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
      });
      tearDown(() => phone.container.dispose());

      test('all go to the server, and the person says which counts', () async {
        expect(store().trackers.map((tracker) => (tracker.name, tracker.main, tracker.nights)), [('Edge', true, 3), ('Zegarek', false, 2)]);
        expect(store().nights.map((night) => night.tracker), [_edge, _edge, _edge]);
        await store().choose(store().trackers.last, Signal.sleep);
        expect(store().trackers.map((tracker) => tracker.name), ['Zegarek', 'Edge']);
        expect(store().nights.map((night) => night.tracker), [_edge, _watch, _watch]);

        // Opened without a connection, it still knows which one that is.
        phone.server.online = false;
        await phone.restart();
        await store().load();
        expect(store().nights.map((night) => night.tracker), [_edge, _watch, _watch]);
      });

      test('a refused one does not keep back the others', () async {
        server.refuses = _edge;
        phone.health.records = HealthRecords(
          sleep: [
            _nightOn(today, deep: 70),
            _nightOn(today, source: _watch, deep: 50),
          ],
        );
        await store().load();
        expect(server.nights[_watch]![today]!['deepMin'], 50);
        expect(server.nights[_edge]![today]!['deepMin'], 80);
        expect((store().unsentKey, store().errorKey), ('errors.validation_error', null));
      });

      test('one that was removed is not read again, until reading is switched on anew', () async {
        await store().remove(store().trackers.last);
        expect(server.nights.keys, [_edge]);
        await store().load();
        await phone.whileClosed();
        await phone.restart();
        await store().load();
        expect(server.nights.keys, [_edge]);
        expect(store().trackers, hasLength(1));

        await store().switchOff();
        await store().switchOn();
        expect(server.nights.keys, [_edge, _watch]);
      });

      test('one that could not be removed is still read', () async {
        phone.server.online = false;
        await expectLater(store().remove(store().trackers.last), throwsA(ApiProblem.network));
        expect(phone.container.read(deviceProvider).healthLeftOut, isEmpty);
      });

      test('one that comes from elsewhere is not left out here', () async {
        server.nights['ring'] = {};
        await store().load();
        await store().remove(store().trackers.last);
        expect(server.nights.keys, [_edge, _watch]);
        expect(phone.container.read(deviceProvider).healthLeftOut, isEmpty);
      });
    });

    test('stop being read for whoever logs in next', () async {
      await start();
      await store().switchOn();
      final device = phone.container.read(deviceProvider);
      expect(device.trackers, [_edge]);
      await leaveNothing(null, device);
      expect(device.health, isFalse);
      expect([...device.trackers, ...device.healthLeftOut], isEmpty);
      phone.container.dispose();
    });
  });

  group('while the app is closed', () {
    late Phone phone;
    late NightServer server;
    late LocalDate today;

    setUp(() async {
      server = NightServer();
      phone = await Phone.start(server.answers);
      today = phone.container.read(sessionProvider).today();
      phone.health.records = HealthRecords(sleep: [_nightOn(addDays(today, -1))], apps: const {_edge: 'Edge'});
      await phone.container.read(nightsProvider).switchOn();
      phone.server.requests.clear();
      phone.health.records = HealthRecords(sleep: [_nightOn(addDays(today, -1)), _nightOn(today)], apps: const {_edge: 'Edge'});
    });
    tearDown(() => phone.container.dispose());

    test('a new night reaches the server, and nothing else is asked for', () async {
      await phone.whileClosed();
      expect(phone.server.log, ['PUT /api/v1/nights']);
      expect(phone.server.requests.single.headers['authorization'], 'Bearer one');
      expect(server.nights[_edge]!.keys, [addDays(today, -1), today]);
      expect(phone.health.hourly, isTrue);
    });

    test('a phone without a connection, or one that fails to read, has another go the next hour', () async {
      phone.server.online = false;
      await phone.whileClosed();
      phone.server.online = true;
      phone.health.fails = true;
      await phone.whileClosed();
      expect(phone.server.log, isEmpty);
      expect(phone.health.hourly, isTrue);
      phone.health.fails = false;
      await phone.whileClosed();
      expect(server.nights[_edge], hasLength(2));
    });

    test('what Android no longer allows ends it', () async {
      phone.health.allowsWhileClosed = false;
      await phone.whileClosed();
      expect(phone.server.log, isEmpty);
      expect(phone.health.hourly, isFalse);
    });

    test('a session that has ended ends it, and leaves nothing of the person in sight', () async {
      phone.alarms.now = [(at: DateTime.now(), title: 'Trening', lines: const [], buttons: const [], path: '/')];
      phone.server.answers['PUT /api/v1/nights'] = FakeServer.problem(401, 'unauthorized');
      await phone.whileClosed();
      expect(phone.health.hourly, isFalse);
      expect(phone.alarms.now, isEmpty);
      phone.server.requests.clear();
      await phone.whileClosed();
      expect(phone.server.log, isEmpty);
    });
  });

  group('on the screen', () {
    testWidgets('last night stands on the first screen and fills in the check-in', (tester) async {
      final server = NightServer();
      final checkins = server.checkins;
      final phone = await openAt(tester, '/mind', server.answers);
      final today = phone.container.read(sessionProvider).today();
      server.nights[_edge] = {
        for (var ago = 12; ago >= 0; ago--) addDays(today, -ago): _stored(addDays(today, -ago), asleepMin: ago == 0 ? 431 : 400 + ago * 5),
      };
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
      final server = NightServer();
      final phone = await openAt(tester, '/mind', server.answers);
      final today = phone.container.read(sessionProvider).today();
      server.nights[_edge] = {
        for (var ago = 12; ago >= 0; ago--) addDays(today, -ago): _stored(addDays(today, -ago), asleepMin: ago == 0 ? 431 : 420, hrvMs: ago == 1 ? null : 64.2),
      };
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      expect(find.text(capitalised(weekdayDayMonth(today))), findsOneWidget);
      expect(find.text('23:00 – 07:00 · $_edge'), findsOneWidget);
      expect(find.text(t('nights.synced', {'when': momentText(NightServer.at, 'Europe/Warsaw')})), findsOneWidget);
      for (final text in [
        '7 h 11 min',
        '64 ms',
        '52/min',
        '14,1/min',
        'Zwykle 7\u00A0h',
        'Zwykle 64\u00A0ms',
        '1 h 20 min',
        '${t('nights.usualNote')} ${t('nights.shareNote')}',
      ]) {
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
      // With the charts of many nights above it, the last card is further down than the screen is tall.
      await tester.ensureVisible(find.text(t('nights.evidence.title')));
      await tap(tester, find.text(t('nights.evidence.title')));
      expect(find.text(t('nights.evidence.hrv')), findsOneWidget);
      expect(find.text(content.source('miller2022').citation), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('older nights come when asked for, by week and with a line for each tracker', (tester) async {
      final server = NightServer();
      final phone = await openAt(tester, '/mind', server.answers);
      final today = phone.container.read(sessionProvider).today();
      Map<LocalDate, Json> nightsAgo(int from, int to, {String tracker = _edge}) => {
        for (var ago = from; ago >= to; ago--) addDays(today, -ago): _stored(addDays(today, -ago), asleepMin: 400 + ago % 7 * 5, tracker: tracker),
      };
      server.nights[_edge] = nightsAgo(30, 0);
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      LineChart chart() => tester.widget<LineChart>(find.byType(LineChart));
      final periods = find.byType(Segments<NightPeriod>);
      Finder period(String name) => find.descendant(of: periods, matching: find.text(t('nights.periods.$name')));
      expect(periods, findsNothing);

      // A copy from WHOOP, read in the browser meanwhile.
      server.nights[whoopExport] = nightsAgo(500, 100, tracker: whoopExport);
      await begin(tester, phone.container.read(nightsProvider).load);
      expect((chart().series.single.points.length, chart().weekly), (31, false));
      expect(find.byType(DateBox), findsNothing);

      await tap(tester, period('all'));
      expect(chart().weekly, isTrue);
      expect([for (final line in chart().series) (line.label, line.dashed)], [(_edge, false), (whoopExport, true)]);
      expect(find.text('${t('nights.weekly')} ${t('nights.severalLines')}'), findsOneWidget);

      // Joined to the strap, the copy goes on in the same line, and a night still says what measured it.
      server.joined[whoopExport] = _edge;
      await begin(tester, phone.container.read(nightsProvider).load);
      expect(chart().series.single.dashed, isFalse);
      expect(find.text('${t('nights.weekly')} ${t('nights.joinedLine')}'), findsOneWidget);

      // To a day, by the calendar. The day without a night is in the middle of a hole, and the 100th is nearer.
      final day = addDays(today, -80);
      tester.widget<DateBox>(find.byType(DateBox)).onChanged(day);
      await settle(tester);
      expect(find.text(capitalised(weekdayDayMonth(addDays(today, -100), today: today))), findsOneWidget);
      expect(find.text('23:00 – 07:00 · $whoopExport'), findsOneWidget);

      // Without a connection what is here stays, and the choice goes back to it.
      phone.server.online = false;
      await tap(tester, period('year'));
      expect(find.text(t('nights.periodFailed')), findsOneWidget);
      expect(tester.widget<Segments<NightPeriod>>(periods).value, NightPeriod.all);
      phone.server.online = true;

      // The other screens need only the last weeks.
      phone.container.read(routerProvider).go('/mind');
      await settle(tester);
      await begin(tester, phone.container.read(nightsProvider).load);
      expect(phone.container.read(nightsProvider).nights, hasLength(31));
      await close(tester, phone);
    });

    testWidgets('when nothing is recent the last nights there were are shown, with their year', (tester) async {
      final server = NightServer();
      final phone = await openAt(tester, '/mind', server.answers);
      final today = phone.container.read(sessionProvider).today();
      final last = addDays(today, -400);
      server.nights[whoopExport] = {
        for (var ago = 90; ago >= 0; ago--) addDays(last, -ago): _stored(addDays(last, -ago), asleepMin: 431, tracker: whoopExport),
      };
      await begin(tester, phone.container.read(nightsProvider).load);
      expect(find.text('${capitalised(weekdayDayMonthShort(last, today: today))}: 7 h 11 min'), findsOneWidget);
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      expect(find.text(capitalised(weekdayDayMonth(last, today: today))), findsOneWidget);
      expect(weekdayDayMonth(last, today: today), endsWith(' ${last.substring(0, 4)}'));
      expect(phone.container.read(nightsProvider).nights, hasLength(61));
      await close(tester, phone);
    });

    testWidgets('a few recent nights do not pass for all there is', (tester) async {
      final server = NightServer();
      final phone = await openAt(tester, '/mind', server.answers);
      final today = phone.container.read(sessionProvider).today();
      NightsStore store() => phone.container.read(nightsProvider);
      server.nights[_edge] = {
        for (final ago in [43, 42]) addDays(today, -ago): _stored(addDays(today, -ago), asleepMin: 431),
      };
      // Two nights are all there is: there is nowhere further to look.
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      expect((store().period, store().nights.length), (NightPeriod.months, 2));
      phone.container.read(routerProvider).go('/mind');
      await settle(tester);

      server.nights[whoopExport] = {
        for (var ago = 300; ago >= 150; ago--) addDays(today, -ago): _stored(addDays(today, -ago), asleepMin: 420, tracker: whoopExport),
      };
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      expect((store().period, store().nights.length), (NightPeriod.year, 153));

      // What the person chooses stays, also when the nights are asked for again.
      await tap(tester, find.descendant(of: find.byType(Segments<NightPeriod>), matching: find.text(t('nights.periods.months'))));
      await begin(tester, store().load);
      expect((store().period, store().nights.length), (NightPeriod.months, 2));
      await close(tester, phone);
    });

    testWidgets('all nights can be saved to a file', (tester) async {
      final files = FakeFiles();
      FilePickerPlatform.instance = files;
      final server = NightServer();
      final phone = await openAt(tester, '/mind', {
        ...server.answers,
        'GET /api/v1/nights/export': (_) => http.Response.bytes(utf8.encode('\uFEFFDzień;Sen\r\n'), 200),
      });
      final today = phone.container.read(sessionProvider).today();
      server.nights[_edge] = {today: _stored(today, asleepMin: 431)};
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      files.agrees = false;
      await tap(tester, find.widgetWithText(Btn, t('nights.download')));
      expect(files.saved, isEmpty);
      expect(find.text(t('nights.downloaded')), findsNothing);
      files.agrees = true;
      await tap(tester, find.widgetWithText(Btn, t('nights.download')));
      expect(files.saved.map((name, bytes) => MapEntry(name, utf8.decode(bytes))), {'baseline-noce-$today.csv': 'Dzień;Sen\r\n'});
      expect(find.text(t('nights.downloaded')), findsOneWidget);

      phone.server.online = false;
      await tap(tester, find.widgetWithText(Btn, t('nights.download')));
      expect(files.saved, hasLength(1));
      await close(tester, phone);
    });

    testWidgets('a person without nights learns where they come from', (tester) async {
      final phone = await openAt(tester, '/mind/sleep', NightServer().answers);
      expect(find.text(t('nights.emptyTitle')), findsOneWidget);
      await tap(tester, find.widgetWithText(Btn, t('nav.settings')));
      expect(find.byType(NightsCard), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('the settings switch reading on, and take a no for an answer', (tester) async {
      final server = NightServer();
      final phone = await openAt(tester, '/settings', server.answers);
      final today = phone.container.read(sessionProvider).today();
      final card = find.byType(NightsCard);
      Finder inCard(Finder what) => find.descendant(of: card, matching: what);
      Finder btn(String key) => inCard(find.widgetWithText(Btn, t(key)));
      // The first of them, before those for steps, the pulse and the time in front of the screen.
      final sleep = inCard(find.byType(Switch)).first;
      bool on() => tester.widget<Switch>(sleep).value;
      expect(inCard(find.text(t('health.howTo'))), findsOneWidget);
      // Even a tall phone does not hold all the settings.
      await tester.ensureVisible(card);
      await settle(tester);

      phone.health.agrees = false;
      await tap(tester, sleep);
      expect((on(), phone.health.asked), (false, 1));
      expect(find.text(t('health.denied')), findsOneWidget);
      await tap(tester, find.text(t('health.settings')));
      expect(phone.health.settingsOpened, 1);

      // Yes to the nights, and no to reading them while the app is closed.
      phone.health
        ..agrees = true
        ..agreesWhileClosed = false;
      await tap(tester, sleep);
      expect(on(), isTrue);
      expect(inCard(find.text(t('health.none', {'n': 30}))), findsOneWidget);
      expect(inCard(find.text(t('health.closed.off'))), findsOneWidget);
      await tap(tester, btn('health.closed.allow'));
      expect(find.text(t('health.closed.denied')), findsOneWidget);
      phone.health
        ..agreesWhileClosed = true
        ..records = HealthRecords(sleep: [_nightOn(today), _nightOn(addDays(today, -1))], apps: const {_edge: 'Edge'});
      await tap(tester, btn('health.closed.allow'));
      expect(inCard(find.text(t('health.closed.on'))), findsOneWidget);
      expect(inCard(find.text(t('health.howTo'))), findsNothing);
      expect(inCard(find.text('2 noce · ostatnio ${momentText(NightServer.at, 'Europe/Warsaw')}')), findsOneWidget);
      expect(server.nights[_edge], hasLength(2));

      phone.health.fails = true;
      await begin(tester, phone.container.read(nightsProvider).load);
      expect(inCard(find.byType(Unreadable)), findsOneWidget);
      phone.health.fails = false;
      phone.server.online = false;
      await tap(tester, btn('common.retry'));
      expect(inCard(find.text(t('trackers.unsent'))), findsOneWidget);
      phone.server.online = true;
      await tap(tester, btn('common.retry'));
      expect(inCard(find.byType(Notice)), findsNothing);

      await tap(tester, sleep);
      expect((on(), phone.health.hourly), (false, false));
      await close(tester, phone);
    });

    testWidgets('of several trackers one is the main one, and any can go', (tester) async {
      final server = NightServer();
      final phone = await openAt(tester, '/mind', server.answers);
      final today = phone.container.read(sessionProvider).today();
      phone.health
        ..allows = true
        ..records = HealthRecords(
          sleep: [_nightOn(today, source: _watch)],
          apps: const {_watch: 'Zegarek'},
        );
      server.nights[_edge] = {today: _stored(today, asleepMin: 431)};
      await tester.runAsync(() => phone.container.read(deviceProvider).setHealth(on: true));
      phone.container.read(routerProvider).go('/settings');
      await settle(tester);
      final card = find.byType(NightsCard);
      Finder inCard(Finder what) => find.descendant(of: card, matching: what);
      await tester.ensureVisible(card);
      await settle(tester);
      // The order on the screen is that of the server.
      expect(tester.getTopLeft(inCard(find.text(_edge)).first).dy, lessThan(tester.getTopLeft(inCard(find.text('Zegarek')).first).dy));
      expect(inCard(find.text(t('trackers.main'))), findsOneWidget);
      expect(inCard(find.textContaining(t('trackers.several'))), findsOneWidget);

      // Joined, the two are one, so there is nothing to choose between. Each can still go by itself.
      await tap(tester, inCard(find.text(t('trackers.join', {'name': _edge}))));
      expect(server.joined, {_watch: _edge});
      expect(inCard(find.byType(Choice<String>)), findsNothing);
      await tap(tester, inCard(find.text(t('trackers.part'))));
      expect(server.joined, isEmpty);

      await tap(tester, inCard(find.byType(Choice<String>)));
      await tap(tester, find.text('Zegarek').last);
      expect(server.chosen, [(_watch, 'sleep')]);
      expect(
        tester.getTopLeft(find.byTooltip(t('trackers.remove.open', {'name': 'Zegarek'}))).dy,
        lessThan(tester.getTopLeft(find.byTooltip(t('trackers.remove.open', {'name': _edge}))).dy),
      );
      expect(phone.container.read(nightsProvider).nightOf(today)!.tracker, _watch);

      // Read on this phone, it has to be left out here as well.
      await tap(tester, find.byTooltip(t('trackers.remove.open', {'name': 'Zegarek'})));
      expect(find.text(t('health.removeHere')), findsOneWidget);
      await tap(tester, find.text(t('common.cancel')));
      expect(server.nights, hasLength(2));
      await tap(tester, find.byTooltip(t('trackers.remove.open', {'name': 'Zegarek'})));
      await tap(tester, find.text(t('trackers.remove.submit')));
      expect(server.nights.keys, [_edge]);
      expect(inCard(find.text('Zegarek')), findsNothing);
      expect(phone.container.read(deviceProvider).healthLeftOut, {_watch});
      expect(phone.container.read(nightsProvider).nightOf(today)!.asleepMin, 431);

      // Sent by something else.
      await tap(tester, find.byTooltip(t('trackers.remove.open', {'name': _edge})));
      expect(find.text(t('trackers.remove.leadPhone')), findsOneWidget);
      await tap(tester, find.text(t('trackers.remove.submit')));
      expect(server.nights, isEmpty);
      expect(inCard(find.text(t('trackers.title'))), findsNothing);

      // Read from a file, in the browser.
      server.nights[whoopExport] = {today: _stored(today, asleepMin: 431, tracker: whoopExport)};
      await begin(tester, phone.container.read(nightsProvider).load);
      await tap(tester, find.byTooltip(t('trackers.remove.open', {'name': whoopExport})));
      expect(find.text(t('trackers.remove.leadFile')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('what Android asks for every hour reaches the app that is open', (tester) async {
      final server = NightServer();
      final phone = await openAt(tester, '/', server.answers);
      final today = phone.container.read(sessionProvider).today();
      phone.health
        ..allows = true
        ..records = HealthRecords(sleep: [_nightOn(today)], apps: const {_edge: 'Edge'});
      await tester.runAsync(() => phone.container.read(deviceProvider).setHealth(on: true));
      expect(find.textContaining(t('nights.last')), findsNothing);
      await begin(tester, phone.health.onHour);
      expect(find.text('${t('nights.last')}: 7 h'), findsOneWidget);

      // Logged out, nothing is read, and Android no longer asks.
      phone.health.hourly = true;
      await begin(tester, phone.container.read(sessionProvider).forget);
      expect(phone.health.hourly, isFalse);
      final reads = phone.health.reads.length;
      await begin(tester, phone.health.onHour);
      expect(phone.health.reads, hasLength(reads));
      await close(tester, phone);
    });

    testWidgets('an older Android is told plainly that it cannot', (tester) async {
      final phone = await openAt(tester, '/mind', NightServer().answers);
      phone.health.exists = false;
      // Older still, it cannot tell how the phone was used either (screen_sync_test.dart).
      phone.usage.exists = false;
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

Json _stored(LocalDate date, {required int asleepMin, double? hrvMs = 64.2, String tracker = _edge}) {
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
    'tracker': tracker,
    'updatedAt': '2026-12-18T08:00:00.000Z',
  };
}
