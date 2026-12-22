/// What the charts of nights are drawn from: the rows of one night's timeline, and the bars of many
/// nights. The stages have an order, from awake to deep, and are always shown in it; each has its step
/// of one hue (AppColors.stages) and, on the timeline, a row of its own. The same as
/// apps/web/app/utils/night-charts.ts.
library;

import 'dart:math';

import '../api/schema.g.dart';
import 'basics.dart';
import 'chart.dart';
import 'dates.dart';
import 'night_detail.dart';
import 'nights.dart';

/// The stages in the order they are shown in, which is that of the steps of their hue.
const stageKeys = [Stage.awake, Stage.rem, Stage.light, Stage.deep];

/// A row of the timeline: a stage, or sleep that was not told apart into stages ([Stage.asleep]).
/// [hue]: the stage whose step of the hue its marks have. null: grey.
typedef StageRow = ({Stage stage, Stage? hue});

/// The rows of a timeline, from the top: awake, REM, light, deep. One that tells only sleep from being
/// awake has those two. Where sleep without a stage stands among stages it gets a row of its own in
/// grey, because every step of the hue already means a stage.
List<StageRow> stageRows(String stages) {
  bool has(Stage stage) => stages.contains(stage.letter);
  final told = has(Stage.rem) || has(Stage.light) || has(Stage.deep);
  StageRow row(Stage stage) => (stage: stage, hue: stage);
  return [
    row(Stage.awake),
    if (has(Stage.asleep)) (stage: Stage.asleep, hue: told ? null : Stage.light),
    if (told) ...[row(Stage.rem), row(Stage.light), row(Stage.deep)],
  ];
}

/// The minutes of every stage of a night, being awake among them, in the order of [stageKeys]. null
/// unless the tracker told all three stages of sleep.
Map<Stage, double>? stageMinutes(Night night) {
  final Night(:deepMin, :remMin, :lightMin) = night;
  if (deepMin == null || remMin == null || lightMin == null) return null;
  return {Stage.awake: awakeMinOf(night).toDouble(), Stage.rem: remMin.toDouble(), Stage.light: lightMin.toDouble(), Stage.deep: deepMin.toDouble()};
}

/// The mean pulse of a night, from the pieces it was measured in.
int? meanPulse(Iterable<int?> beats) {
  final measured = beats.nonNulls.toList();
  return measured.isEmpty ? null : jsRound(measured.reduce((sum, value) => sum + value) / measured.length).toInt();
}

/// The whole hours of the person's clock between two moments (milliseconds), as moments, and no more
/// of them than [most]: every hour, or every second, third, fourth, sixth or twelfth one counted from midnight.
List<int> hourMarks(int start, int end, String timeZone, int most) {
  // Clocks are whole quarters of an hour apart from UTC.
  const quarter = 15 * Duration.millisecondsPerMinute;
  final hours = <({int at, int hour})>[];
  for (var at = (start / quarter).ceil() * quarter; at <= end; at += quarter) {
    final sinceNoon = clockMinutes(DateTime.fromMillisecondsSinceEpoch(at, isUtc: true), timeZone);
    if (sinceNoon % 60 == 0) hours.add((at: at, hour: (sinceNoon ~/ 60 + 12) % 24));
  }
  for (final every in const [1, 2, 3, 4, 6, 12]) {
    final marks = hours.where((mark) => mark.hour % every == 0);
    if (marks.length <= max(1, most)) return [for (final mark in marks) mark.at];
  }
  return const [];
}

// ---- many nights ------------------------------------------------------------------------------

/// The nights of one line: those of a tracker and of the ones shown under the same one. Never of another device.
List<Night> lineOf(Iterable<Night> nights, Iterable<Tracker> trackers, String tracker) => [
  for (final item in nights)
    if (shownUnder(trackers, item.tracker) == shownUnder(trackers, tracker)) item,
];

/// How many days the bars of single nights go back, the day they end on among them.
const barsDays = 30;

bool _lately(LocalDate date, LocalDate until) => date > addDays(until, -barsDays) && date <= until;

typedef StageColumn = ({LocalDate date, Map<Stage, double> minutes});

/// The stages of the nights of one line as columns, oldest first: the nights of the thirty days that
/// end on a day, or the means of weeks when the nights go back further than single ones can be told
/// apart (the same rule as for the lines of [nightLines]).
({bool weekly, List<StageColumn> columns}) stageColumns(Iterable<Night> nights, LocalDate until) {
  final told = sortedBy<StageColumn>([
    for (final night in nights)
      if (stageMinutes(night) case final minutes?) (date: night.date, minutes: minutes),
  ], (a, b) => a.date.compareTo(b.date));
  final single = (weekly: false, columns: [...told.where((column) => _lately(column.date, until))]);
  if (told.isEmpty || diffDays(told.first.date, told.last.date) <= weeksFromDays) return single;

  // Every stage is known on the same nights, so the weeks of all four are the same.
  final means = [
    for (final key in stageKeys) weeklyMeans([for (final (:date, :minutes) in told) (date: date, value: minutes[key]!)]),
  ];
  final weeks = [
    for (final (week, (:date, value: _)) in means.first.indexed)
      (date: date, minutes: {for (final (index, key) in stageKeys.indexed) key: means[index][week].value}),
  ];
  return weeks.length < 2 ? single : (weekly: true, columns: weeks);
}

/// When the person fell asleep and woke up, in minutes of their clock since noon. A night that ends
/// after the next noon goes on past 1440.
typedef HoursBar = ({LocalDate date, int from, int to});

/// From when to when the person slept on the thirty days that end on a day, oldest first.
List<HoursBar> hoursBars(Iterable<Night> nights, LocalDate until, String timeZone) => sortedBy([
  for (final night in nights)
    if (_lately(night.date, until)) _hoursOf(night, timeZone),
], (a, b) => a.date.compareTo(b.date));

HoursBar _hoursOf(Night night, String timeZone) {
  final (from, to) = (clockMinutes(DateTime.parse(night.startedAt), timeZone), clockMinutes(DateTime.parse(night.endedAt), timeZone));
  return (date: night.date, from: from, to: to > from ? to : to + 1440);
}

/// An axis of whole hours for minutes since noon: a tick every hour, or every second, third, fourth or
/// sixth, whichever gives about [count].
Axis clockAxis(double least, double most, [int count = 5]) {
  final step = const [60, 120, 180, 240, 360].where((minutes) => (most - least) / minutes <= count).firstOrNull ?? 720;
  final low = (least / step).floor() * step;
  final high = max(low + step, (most / step).ceil() * step);
  return Axis(low.toDouble(), high.toDouble(), [for (var tick = low; tick <= high; tick += step) tick.toDouble()]);
}

/// An axis of whole hours from nothing, for lengths in hours.
Axis hoursAxis(double most) {
  final step = most <= 5
      ? 1
      : most <= 10
      ? 2
      : 4;
  final high = max(step, (most / step).ceil() * step);
  return Axis(0, high.toDouble(), [for (var tick = 0; tick <= high; tick += step) tick.toDouble()]);
}
