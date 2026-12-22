/// What the charts of nights are drawn from, and what a night says in words: the same cases as
/// apps/web/tests/unit/night-charts.test.ts and nights.test.ts.
library;

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/night_charts.dart';
import 'package:baseline/domain/night_detail.dart';
import 'package:baseline/domain/nights.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:timezone/data/latest_all.dart' as zones;

const _today = '2026-12-18';
const _warsaw = 'Europe/Warsaw';

/// A night that ended on a day: asleep at 22:40 and up at 6:10 in Warsaw, unless told otherwise.
Night _nightOn(LocalDate date, {String tracker = 'strap', String? startedAt, String? endedAt, int? deepMin = 82, int? remMin = 97, int? lightMin = 252}) =>
    Night(
      date: date,
      tracker: tracker,
      startedAt: startedAt ?? '${addDays(date, -1)}T21:40:00.000Z',
      endedAt: endedAt ?? '${date}T05:10:00.000Z',
      asleepMin: 431,
      deepMin: deepMin,
      remMin: remMin,
      lightMin: lightMin,
      restingHr: null,
      hrvMs: null,
      breathsPerMin: null,
      updatedAt: '${date}T06:00:00.000Z',
    );

/// A timeline from its stretches, each a letter and its minutes.
String _timeline(List<(String, int)> stretches) => [for (final (stage, minutes) in stretches) stage * (minutes * 60 ~/ stageSec)].join();

Tracker _tracker(String id, {bool main = false, String? joinedTo}) => Tracker(
  id: id,
  name: 'Opaska',
  hasKey: false,
  nights: 0,
  lastNight: null,
  syncedAt: null,
  main: main,
  measures: const [Signal.sleep],
  mainFor: [if (main) Signal.sleep],
  joinedTo: joinedTo,
);

const _minutes = {Stage.awake: 19.0, Stage.rem: 97.0, Stage.light: 252.0, Stage.deep: 82.0};

void main() {
  zones.initializeTimeZones();

  group('the rows of a timeline', () {
    List<Stage> rows(String stages) => [for (final row in stageRows(stages)) row.stage];

    test('run from awake down to deep sleep, whichever of the stages the night had', () {
      expect(rows(_timeline([('l', 30), ('d', 40), ('a', 3), ('r', 20)])), stageKeys);
      expect(rows(_timeline([('l', 30), ('-', 5), ('l', 30)])), stageKeys);
    });

    test('are two for a tracker that only tells sleep from being awake', () {
      expect(rows(_timeline([('s', 200), ('a', 10), ('s', 200)])), [Stage.awake, Stage.asleep]);
      expect(rows(_timeline([('s', 200)])), [Stage.awake, Stage.asleep]);
    });

    test('keep sleep without a stage apart from the stages, in a colour that is none of theirs', () {
      final mixed = stageRows(_timeline([('s', 60), ('l', 30), ('d', 40)]));
      expect([for (final row in mixed) row.stage], [Stage.awake, Stage.asleep, Stage.rem, Stage.light, Stage.deep]);
      expect({for (final row in mixed) row.hue}, hasLength(5));
      expect(mixed[1].hue, isNull);
      // By itself it is the sleep of the night, and has the colour of its commonest stage.
      expect([for (final row in stageRows('ss')) row.hue], [Stage.awake, Stage.light]);
    });
  });

  group('the minutes of the stages', () {
    test('have being awake among them, from the time between falling asleep and waking up', () {
      expect(stageMinutes(_nightOn(_today)), _minutes);
      expect(stageMinutes(_nightOn(_today))!.keys, stageKeys);
    });

    test('are not told when the tracker left one of the stages out', () {
      expect(stageMinutes(_nightOn(_today, remMin: null)), isNull);
      expect(stageMinutes(_nightOn(_today, deepMin: null, remMin: null, lightMin: null)), isNull);
    });
  });

  group('the mean pulse of a night', () {
    test('is that of the pieces it was measured in', () {
      expect(meanPulse([52, null, 55, 56, null]), 54);
      expect(meanPulse([51, 52]), 52);
      expect(
        [
          meanPulse([]),
          meanPulse([null, null]),
        ],
        [null, null],
      );
    });
  });

  group('the hours under a night', () {
    int at(String moment) => DateTime.parse(moment).millisecondsSinceEpoch;
    List<String> marks(String start, String end, int most, [String timeZone = _warsaw]) => [
      for (final mark in hourMarks(at(start), at(end), timeZone, most))
        DateTime.fromMillisecondsSinceEpoch(mark, isUtc: true).toIso8601String().substring(11, 16),
    ];

    test('are whole hours of the clock of the person', () {
      // 22:40 to 6:10 in Warsaw, an hour ahead of UTC.
      expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 10), ['22:00', '23:00', '00:00', '01:00', '02:00', '03:00', '04:00', '05:00']);
      // Kathmandu is five hours and three quarters ahead.
      expect(marks('2026-12-17T17:00:00Z', '2026-12-17T19:00:00Z', 10, 'Asia/Kathmandu'), ['17:15', '18:15']);
    });

    test('are every second, third or fourth one when there is no room for all', () {
      expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 5), ['23:00', '01:00', '03:00', '05:00']);
      expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 3), ['23:00', '02:00', '05:00']);
      expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 2), ['23:00', '03:00']);
      expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 0), ['23:00']);
    });

    test('follow the clock through the night it is put forward', () {
      // On 29 March 2026 the clocks in Warsaw go from 2:00 to 3:00 at 1:00 UTC: there is no 2:00 that night.
      expect(marks('2026-03-28T22:30:00Z', '2026-03-29T04:30:00Z', 10), ['23:00', '00:00', '01:00', '02:00', '03:00', '04:00']);
      // Every second hour of the clock: midnight, four and six.
      expect(marks('2026-03-28T22:30:00Z', '2026-03-29T04:30:00Z', 3), ['23:00', '02:00', '04:00']);
    });
  });

  group('the nights of one line', () {
    final trackers = [_tracker('strap', main: true), _tracker('old', joinedTo: 'strap'), _tracker('watch')];
    final nights = [_nightOn(addDays(_today, -2), tracker: 'old'), _nightOn(addDays(_today, -1), tracker: 'watch'), _nightOn(_today)];
    List<String> line(String tracker) => [for (final night in lineOf(nights, trackers, tracker)) night.tracker];

    test('are those of a tracker and of the ones joined to it, and of no other', () {
      expect(line('strap'), ['old', 'strap']);
      expect(line('old'), ['old', 'strap']);
      expect(line('watch'), ['watch']);
    });
  });

  group('the stages of many nights', () {
    /// A night on each of the days, counted back from today, the oldest first.
    List<Night> back(Iterable<int> days, {int? deepMin = 82, int? remMin = 97, int? lightMin = 252}) => [
      for (final ago in days.toList().reversed) _nightOn(addDays(_today, -ago), deepMin: deepMin, remMin: remMin, lightMin: lightMin),
    ];
    List<int> range(int from, int count, [int step = 1]) => [for (var index = 0; index < count; index++) from + index * step];
    List<LocalDate> days(Iterable<StageColumn> columns) => [for (final column in columns) column.date];

    test('are single nights of the thirty days that end on a day', () {
      final (:weekly, :columns) = stageColumns(back([0, 1, barsDays - 1, barsDays, 50]), _today);
      expect(weekly, isFalse);
      expect(days(columns), [addDays(_today, 1 - barsDays), addDays(_today, -1), _today]);
      expect(columns.first.minutes, _minutes);
      // Looked at from an older night, the days are the thirty before it, and what came after is left out.
      expect(days(stageColumns(back([0, 1, barsDays, 50]), addDays(_today, -1)).columns), [addDays(_today, -barsDays), addDays(_today, -1)]);
    });

    test('leave out the nights whose stages were not told', () {
      final nights = [
        ...back([2], deepMin: null),
        ...back([1], deepMin: null, remMin: null, lightMin: null),
        ...back([0]),
      ];
      expect(days(stageColumns(nights, _today).columns), [_today]);
      final none = stageColumns(const [], _today);
      expect(none.weekly, isFalse);
      expect(none.columns, isEmpty);
    });

    test('are the means of weeks when the nights go back further than single ones can be told apart', () {
      // A night on every day of twenty weeks: 82 minutes of deep sleep on the days of the last week, and 60 before.
      final nights = [...back(range(7, 133), deepMin: 60), ...back(range(0, 7))];
      final (:weekly, :columns) = stageColumns(nights, _today);
      expect(weekly, isTrue);
      // 18 December 2026 is a Friday: the last week has five nights, and the week before it two of the last seven.
      expect(columns.last.date, '2026-12-14');
      expect(columns.last.minutes, _minutes);
      expect(columns[columns.length - 2].minutes[Stage.deep], closeTo((5 * 60 + 2 * 82) / 7, 1e-9));
      expect(columns.length, greaterThan(18));
      // The same span with a night a month has no week worth a mean.
      final sparse = stageColumns(back(range(0, 6, 30)), _today);
      expect(sparse.weekly, isFalse);
      expect(days(sparse.columns), [_today]);
      expect(stageColumns(back([0, weeksFromDays]), _today).weekly, isFalse);
    });
  });

  group('the hours of many nights', () {
    test('are counted from noon on the clock of the person, so that an evening and the morning after it lie in one piece', () {
      final nights = [_nightOn(addDays(_today, -barsDays)), _nightOn(addDays(_today, -1), startedAt: '2026-12-16T23:20:00.000Z'), _nightOn(_today)];
      expect(hoursBars(nights, _today, _warsaw), [(date: '2026-12-17', from: 740, to: 1090), (date: _today, from: 640, to: 1090)]);
    });

    test('go on past the next noon for somebody who sleeps through it', () {
      final late = _nightOn(_today, startedAt: '2026-12-18T03:00:00.000Z', endedAt: '2026-12-18T12:30:00.000Z');
      expect(hoursBars([late], _today, _warsaw), [(date: _today, from: 960, to: 1530)]);
    });
  });

  group('the axes of the bars', () {
    test('have whole hours of the clock at both ends and between them', () {
      // From 22:40 to 7:20: every second hour, from 22:00 to 8:00.
      final night = clockAxis(640, 1160);
      expect((night.low, night.high), (600, 1200));
      expect(night.ticks, [600, 720, 840, 960, 1080, 1200]);
      // Three hours of evenings and mornings by the hour.
      expect(clockAxis(690, 870).ticks, [660, 720, 780, 840, 900]);
      expect((clockAxis(700, 700).low, clockAxis(700, 700).high), (660, 720));
    });

    test('count the hours of sleep from nothing in whole steps', () {
      final usual = hoursAxis(7.6);
      expect((usual.low, usual.high), (0, 8));
      expect(usual.ticks, [0, 2, 4, 6, 8]);
      expect(hoursAxis(4.2).ticks, [0, 1, 2, 3, 4, 5]);
      expect(hoursAxis(11).ticks, [0, 4, 8, 12]);
      expect((hoursAxis(0).low, hoursAxis(0).high), (0, 1));
    });
  });

  group('a night in words', () {
    const night = Night(
      date: _today,
      tracker: 'wtf.openstrap.openstrap_edge',
      startedAt: '2026-12-17T21:40:00.000Z',
      endedAt: '2026-12-18T05:10:00.000Z',
      asleepMin: 431,
      deepMin: 82,
      remMin: 97,
      lightMin: 252,
      restingHr: 52.4,
      hrvMs: 64.2,
      breathsPerMin: 14.06,
      updatedAt: '2026-12-18T06:00:00.000Z',
    );
    String said(NightNumber number, [String? timeZone]) => nightText(number, nightValue(night, number, timeZone)!);

    test('gives every number its unit', () {
      expect([for (final metric in nightMetrics) said(metric)], ['7 h 11 min', '64 ms', '52/min', '14,1/min']);
      expect(nightValue(night.copyWith(hrvMs: null), NightNumber.hrv), isNull);
    });

    test('says when the night began and ended on the clock of the person, and how much of it was sleep', () {
      // In December Warsaw is an hour ahead of UTC: asleep at 22:40 and up at 6:10, seven and a half hours later.
      const numbers = [NightNumber.fellAsleep, NightNumber.wokeUp, NightNumber.awake, NightNumber.share, NightNumber.deep, NightNumber.rem, NightNumber.light];
      expect([for (final number in numbers) said(number, _warsaw)], ['22:40', '06:10', '19 min', '96%', '1 h 22 min', '1 h 37 min', '4 h 12 min']);
      expect(said(NightNumber.fellAsleep, 'America/New_York'), '16:40');
      expect(nightValue(night.copyWith(deepMin: null), NightNumber.deep), isNull);
    });

    test('writes an hour of the clock from the minutes since noon, around midnight too', () {
      expect(
        [
          for (final minutes in [0, 690, 719.6, 720, 750, 1140, 1439]) clockText(minutes),
        ],
        ['12:00', '23:30', '00:00', '00:00', '00:30', '07:00', '11:59'],
      );
    });

    test('names a range once when both ends read the same', () {
      // The spaces inside a length of time and before a unit are the kind a line does not break at.
      expect(usualText(NightNumber.asleep, (low: 400.4, high: 485)), '6\u00A0h\u00A040\u00A0min – 8\u00A0h\u00A05\u00A0min');
      expect(usualText(NightNumber.hrv, (low: 57.6, high: 71.2)), '58–71\u00A0ms');
      expect(usualText(NightNumber.breaths, (low: 13.8, high: 14.5)), '13,8–14,5/min');
      expect(usualText(NightNumber.restingHr, (low: 51.8, high: 52.3)), '52/min');
    });

    test('names what is usual for an hour, a share and a length the way each is written', () {
      expect(usualText(NightNumber.fellAsleep, (low: 690.4, high: 745)), '23:30–00:25');
      expect(usualText(NightNumber.wokeUp, (low: 1139.6, high: 1140.2)), '07:00');
      expect(usualText(NightNumber.share, (low: 0.884, high: 0.931)), '88–93%');
      expect(usualText(NightNumber.share, (low: 0.931, high: 0.934)), '93%');
      expect(usualText(NightNumber.awake, (low: 18.2, high: 61)), '18\u00A0min – 1\u00A0h\u00A01\u00A0min');
      expect(usualText(NightNumber.deep, (low: 70, high: 70.3)), '1\u00A0h\u00A010\u00A0min');
    });

    test('compares a night with those the same tracker measured before it', () {
      final before = [
        for (var index = 0; index < 12; index++)
          night.copyWith(
            date: '2026-12-${(17 - index).toString().padLeft(2, '0')}',
            hrvMs: index < 10 ? 60.0 : 90.0,
            tracker: index < 10 ? night.tracker : 'another',
          ),
      ];
      final trackers = [_tracker(night.tracker, main: true), _tracker('another')];
      expect(usualOf([night, ...before], night, NightNumber.hrv, trackers), (low: 60, high: 60));
      expect(usualOf([night, ...before.skip(1)], night, NightNumber.hrv, trackers), isNull);
      // Joined together they are one, whichever of them measured the night.
      final joined = [_tracker(night.tracker, main: true), _tracker('another', joinedTo: night.tracker)];
      expect(usualOf([night, ...before.skip(1)], night, NightNumber.hrv, joined), (low: 60, high: 90));
      expect(usualOf([night, ...before.skip(1)], night.copyWith(tracker: 'another'), NightNumber.hrv, joined), (low: 60, high: 90));
    });

    test('hands the rules for many nights one number of each, under the tracker it is shown under', () {
      final nights = [night.copyWith(date: '2026-12-17', tracker: 'old'), night];
      final (strap, old) = (_tracker(night.tracker, main: true), _tracker('old', joinedTo: night.tracker));
      expect(valuesOf(nights, NightNumber.awake, [strap, old]), [
        (date: '2026-12-17', tracker: night.tracker, value: 19.0),
        (date: _today, tracker: night.tracker, value: 19.0),
      ]);
      expect(
        [
          for (final (date: _, :tracker, :value) in valuesOf(nights, NightNumber.wokeUp, [strap], _warsaw)) (tracker, value),
        ],
        [('old', 1090), (night.tracker, 1090)],
      );
    });
  });

  group('how long nothing was written down in a night', () {
    test('is counted in minutes, from the half minutes without a record', () {
      expect(missingMinOf(_timeline([('l', 30), ('-', 47), ('d', 20)])), 47);
      expect([missingMinOf(''), missingMinOf('llll'), missingMinOf('-'), missingMinOf('---')], [0, 0, 1, 2]);
    });
  });

  group('the week that ends on a night, next to the four before it', () {
    /// A night on each of the days counted back from today, with as many minutes of sleep.
    List<NightValue> back(Map<int, double> days, {String tracker = 'strap'}) => [
      for (final MapEntry(key: ago, :value) in days.entries) (date: addDays(_today, -ago), tracker: tracker, value: value),
    ];
    Map<int, double> each(Iterable<int> days, double value) => {for (final ago in days) ago: value};
    final week = [for (var ago = 0; ago < latelyDays; ago++) ago];
    final month = [for (var ago = latelyDays; ago < latelyDays + 28; ago++) ago];

    test('is the mean of each, with how many nights it is of', () {
      final said = latelyAndBefore(back({...each(week, 400), ...each(month, 430)}), date: _today, tracker: 'strap');
      expect(said, (lately: (mean: 400, nights: 7), before: (mean: 430, nights: 28)));
    });

    test('is not said of fewer nights than a mean can be trusted from', () {
      final few = each(week.take(latelyMinNights - 1), 400);
      expect(latelyAndBefore(back({...few, ...each(month, 430)}), date: _today, tracker: 'strap'), isNull);
      expect(latelyAndBefore(back({...each(week, 400), ...each(month.take(usualMinNights - 1), 430)}), date: _today, tracker: 'strap'), isNull);
      final enough = latelyAndBefore(
        back({...each(week.take(latelyMinNights), 400), ...each(month.take(usualMinNights), 430)}),
        date: _today,
        tracker: 'strap',
      );
      expect((enough?.lately.nights, enough?.before.nights), (latelyMinNights, usualMinNights));
    });

    test('counts only the nights of the same tracker, and none after the night', () {
      final nights = [
        ...back({...each(week, 400), ...each(month, 430)}),
        ...back(each(week, 600), tracker: 'watch'),
      ];
      expect(latelyAndBefore(nights, date: _today, tracker: 'strap')?.lately.mean, 400);
      expect(latelyAndBefore(nights, date: _today, tracker: 'watch'), isNull);
      // Looked at from a week before, the week after it is not among them.
      final earlier = latelyAndBefore(nights, date: addDays(_today, -latelyDays), tracker: 'strap');
      expect(earlier, (lately: (mean: 430, nights: 7), before: (mean: 430, nights: 21)));
    });
  });
}
