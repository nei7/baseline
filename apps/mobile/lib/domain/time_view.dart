/// How the page „Czas” reads what the server says of a day and of many days: which rows a day has on
/// its axis and where their marks lie, what each adds up to, and which words go with which state.
/// Nothing here is worked out about the person: the server does that, and this only lays its answer
/// out. No widgets and no translated text: words come back as keys with what goes into them. The same
/// as apps/web/app/utils/time-view.ts.
library;

import 'dart:math';

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'nights.dart';
import 'signals.dart';
import 'words.dart';

const daySec = 86400;
const hourSec = 3600;

/// Coding counts as focus from this many minutes without the phone. A choice of ours, not a finding.
const focusMin = 25;

/// The phone unlocked for no longer than this is a glance: it breaks nothing.
const glanceSec = 30;

/// Coding that stops for no longer than this is one stretch: the editor reports a file and a project at a time.
const sameStretchSec = 120;

/// How long before falling asleep and after waking the phone is looked at.
const beforeSleepMin = 60;
const afterWakingMin = 30;

/// What is usual is said from this many days.
const usualTimeMinDays = 10;

/// Why WakaTime could not be read, as the server says it.
const codingProblems = ['token', 'rights', 'busy', 'unreachable'];

/// A message and what goes into it. [count] chooses the form of a noun, in a message that has several.
typedef TimeWords = ({String key, Map<String, Object> named, num? count});

TimeWords _words(String key, [Map<String, Object> named = const {}, num? count]) => (key: key, named: named, count: count);

/// `07:05` for 25 500 seconds since midnight, and `24:00` for the end of the day.
String clockOf(num second) => minuteText((second / 60).floor());

int _toMinutes(num seconds) => jsRound(seconds / 60).toInt();

/// How long something took: `45 s` under a minute, then `12 min` and `1 h 5 min`.
String secondsText(num seconds) {
  final whole = jsRound(seconds.toDouble()).toInt();
  return whole > 0 && whole < 60 ? '$whole s' : formatMinutes(_toMinutes(whole));
}

/// `7 h 55 min` for hours of sleep.
String _hoursText(double hours) => formatMinutes(jsRound(hours * 60).toInt());

// ---- one day on the clock ---------------------------------------------------------------------

/// The rows of a day, from the top: what the body did, what was planned, and the phone above the
/// coding it may have broken into, with the focus that was left of it under both. The order also
/// keeps the orange of training apart from the yellow of coding.
enum TimeRowKind { sleep, workouts, steps, plan, screen, coding, focus }

/// What the marks of a row are filled with: the colour of an area, or a tone of the text for what belongs to none.
enum TimeTone { mind, strength, organisation, neutral }

const rowTones = {
  TimeRowKind.sleep: TimeTone.mind,
  TimeRowKind.workouts: TimeTone.strength,
  TimeRowKind.steps: TimeTone.strength,
  TimeRowKind.plan: TimeTone.neutral,
  TimeRowKind.screen: TimeTone.neutral,
  TimeRowKind.coding: TimeTone.organisation,
  TimeRowKind.focus: TimeTone.organisation,
};

/// How a row is drawn: stretches that are filled, stretches in outline for what was only meant to be, or a column for each hour.
enum TimeMark { filled, outlined, columns }

const rowMarks = {
  TimeRowKind.sleep: TimeMark.filled,
  TimeRowKind.workouts: TimeMark.filled,
  TimeRowKind.steps: TimeMark.columns,
  TimeRowKind.plan: TimeMark.outlined,
  TimeRowKind.screen: TimeMark.filled,
  TimeRowKind.coding: TimeMark.filled,
  TimeRowKind.focus: TimeMark.filled,
};

/// [from], [to]: seconds since the midnight of the day, both inside it. [label]: what it is called
/// itself, a workout or a thing of the plan; null where the name of the row says it all. [done]: a
/// thing of the plan that was ticked off.
typedef TimeStretch = ({int from, int to, String? label, bool done});

/// A thing of the plan that has an hour and no length.
typedef TimePoint = ({int at, String label, bool done});

/// [project]: the project of a row of coding; null in the row of the projects that have none of their
/// own, and in every other row. [hours]: a number for each hour, in a row of columns; null where
/// nothing counted it. [total]: what the row adds up to, as it is written. [unreadFrom]: from when on
/// nothing is known, where the reading stops before the end of the day.
typedef TimeRow = ({TimeRowKind kind, String? project, List<TimeStretch> stretches, List<TimePoint> points, List<int?> hours, String? total, int? unreadFrom});

/// A day has a row for each of this many projects. With more of them, those coded in the least share the last one.
const projectRows = 4;

/// The part of a stretch that lies in the day. What reaches out of it, a night or a late workout, is cut at midnight.
List<TimeStretch> _within(int from, int to, [String? label, bool done = false]) {
  final (start, end) = (max(0, from), min(daySec, to));
  return [if (end > start) (from: start, to: end, label: label, done: done)];
}

TimeRow _row(
  TimeRowKind kind, {
  String? project,
  List<TimeStretch> stretches = const [],
  List<TimePoint> points = const [],
  List<int?> hours = const [],
  String? total,
  int? unreadFrom,
}) => (kind: kind, project: project, stretches: stretches, points: points, hours: hours, total: total, unreadFrom: unreadFrom);

int? _unread(int until) => until < daySec ? until : null;
int _sum(Iterable<int> values) => values.fold(0, (total, value) => total + value);

List<TimeRow> _sleepRow(TimeDay day, TimeDay? next) {
  final own = switch (day.sleep) {
    final sleep? => _within(sleep.from, sleep.to),
    null => const <TimeStretch>[],
  };
  // A night belongs to the day it ends in, so the one that began on this evening is in the day after.
  final coming = switch (next?.sleep) {
    final sleep? when next!.date == addDays(day.date, 1) && sleep.from < 0 => _within(daySec + sleep.from, daySec + min(0, sleep.to)),
    _ => const <TimeStretch>[],
  };
  final stretches = [...own, ...coming];
  return [if (stretches.isNotEmpty) _row(TimeRowKind.sleep, stretches: stretches, total: day.sleep == null ? null : _hoursText(day.sleep!.hours))];
}

List<TimeRow> _workoutsRow(TimeDay day) {
  final stretches = [for (final TimeWorkout(:name, :at, :seconds) in day.workouts) ..._within(at, at + seconds, name)];
  return [if (stretches.isNotEmpty) _row(TimeRowKind.workouts, stretches: stretches, total: secondsText(_sum(day.workouts.map((workout) => workout.seconds))))];
}

List<TimeRow> _stepsRow(TimeDay day) {
  final steps = day.steps;
  final total = _sum((steps ?? const []).map((count) => count ?? 0));
  return [if (steps != null && total != 0) _row(TimeRowKind.steps, hours: steps, total: formatDecimal(total, 0))];
}

List<TimeRow> _planRow(TimeDay day) {
  bool lasts(TimePlanItem item) => (item.seconds ?? 0) != 0;
  final stretches = [
    for (final item in day.plan)
      if (lasts(item)) ..._within(item.at, item.at + item.seconds!, item.title, item.done),
  ];
  final points = <TimePoint>[
    for (final item in day.plan)
      if (!lasts(item)) (at: item.at, label: item.title, done: item.done),
  ];
  return [if (stretches.length + points.length != 0) _row(TimeRowKind.plan, stretches: stretches, points: points)];
}

List<TimeRow> _screenRow(TimeDay day) {
  final screen = day.screen;
  if (screen == null || screen.sessions.isEmpty) return const [];
  return [
    _row(
      TimeRowKind.screen,
      stretches: [for (final Stretch(:at, :seconds) in screen.sessions) ..._within(at, at + seconds)],
      total: secondsText(screen.seconds),
      unreadFrom: _unread(screen.until),
    ),
  ];
}

typedef _Span = ({int at, int seconds});

/// The stretches in order, those that touch, overlap or lie no more than [gap] seconds apart made into one.
List<_Span> _joined(Iterable<_Span> stretches, int gap) {
  final result = <_Span>[];
  for (final stretch in sortedBy(stretches.where((stretch) => stretch.seconds > 0), (a, b) => a.at.compareTo(b.at))) {
    if (result.isNotEmpty && stretch.at <= result.last.at + result.last.seconds + gap) {
      final last = result.removeLast();
      result.add((at: last.at, seconds: max(last.at + last.seconds, stretch.at + stretch.seconds) - last.at));
    } else {
      result.add(stretch);
    }
  }
  return result;
}

List<TimeRow> _codingRows(TimeDay day) {
  final coding = day.coding;
  final all = coding?.spans;
  if (coding == null || all == null) return const [];
  final told = {for (final NamedSeconds(:name, :seconds) in coding.projects) name: seconds};
  final spans = <String, List<_Span>>{};
  for (final CodingSpan(:project, :at, :seconds) in all) {
    (spans[project] ??= []).add((at: at, seconds: seconds));
  }
  // The most coded in first. A project has the seconds WakaTime gives it for the day, which the list under the chart shows too.
  final projects = sortedBy([
    for (final MapEntry(key: name, value: stretches) in spans.entries)
      (name: name, stretches: stretches, seconds: told[name] ?? _sum(stretches.map((stretch) => stretch.seconds))),
  ], (a, b) => b.seconds.compareTo(a.seconds));
  final own = projects.length > projectRows ? projects.sublist(0, projectRows - 1) : projects;
  final others = projects.sublist(own.length);
  TimeRow of(String? project, List<({String name, List<_Span> stretches, int seconds})> group) => _row(
    TimeRowKind.coding,
    project: project,
    // The editor reports a file at a time, so what stops for a moment is still one stretch.
    stretches: [for (final (:at, :seconds) in _joined(group.expand((one) => one.stretches), sameStretchSec)) ..._within(at, at + seconds)],
    total: secondsText(_sum(group.map((one) => one.seconds))),
    unreadFrom: _unread(coding.until),
  );
  return [
    for (final project in own) of(project.name, [project]),
    if (others.isNotEmpty) of(null, others),
  ].where((row) => row.stretches.isNotEmpty).toList();
}

List<TimeRow> _focusRow(TimeDay day) {
  final focus = day.focus;
  if (focus == null || focus.blocks.isEmpty) return const [];
  // Whether coding went on unbroken is known only as far as both the phone and the editor were read.
  final until = min(day.screen?.until ?? daySec, day.coding?.until ?? daySec);
  return [
    _row(
      TimeRowKind.focus,
      stretches: [for (final Stretch(:at, :seconds) in focus.blocks) ..._within(at, at + seconds)],
      total: secondsText(focus.seconds),
      unreadFrom: _unread(until),
    ),
  ];
}

/// The rows of a day on its axis, in the order of [TimeRowKind]. A row with nothing to show is left
/// out. [next] is the day after, when it is known: its night began on the evening of this one.
List<TimeRow> timeRows(TimeDay day, [TimeDay? next]) => [
  ..._sleepRow(day, next),
  ..._workoutsRow(day),
  ..._stepsRow(day),
  ..._planRow(day),
  ..._screenRow(day),
  ..._codingRows(day),
  ..._focusRow(day),
];

/// What a row is called.
TimeWords rowName(TimeRowKind kind, String? project) {
  if (kind != TimeRowKind.coding) return _words('time.rows.${kind.name}');
  return project == null ? _words('time.rows.otherProjects') : _words('time.rows.project', {'name': project});
}

/// The whole hours the axis names: every one, or every second, third, fourth, sixth or twelfth,
/// whichever gives no more than [most]. Both ends are always among them.
List<int> dayTicks(int most) {
  final every = const [1, 2, 3, 4, 6, 12].where((step) => 24 ~/ step + 1 <= most).firstOrNull ?? 24;
  return [for (var hour = 0; hour <= 24; hour += every) hour];
}

// ---- one moment of it, and the same as tables -------------------------------------------------

/// [row]: which of the rows it is about, by its place among them. [span]: from when to when it was,
/// the hour of a thing without a length, or the hour that was counted. [amount]: what was counted in
/// that hour, the time on the phone or the steps; null for a stretch. [unlocks]: how many times the
/// phone was unlocked in that hour; null in every other row.
typedef TimeReadoutLine = ({int row, String? label, bool done, String span, String? amount, int? unlocks});

String _spanOf(num from, num to) => '${clockOf(from)}–${clockOf(to)}';

T? _hourOf<T>(List<T>? hours, int hour) => hours != null && hour < hours.length ? hours[hour] : null;

/// What a day has at one moment. Of a row of stretches it is what lies over that moment, or else the
/// nearest thing no further from it than [reach] seconds: a finger is wider than a minute of the
/// axis. The phone and the steps are told by the hour: a look at the phone is too short to point at.
List<TimeReadoutLine> timeAt(List<TimeRow> rows, TimeDay day, num second, [num reach = 0]) {
  final hour = clampNum((second / hourSec).floor(), 0, 23);
  final counted = _spanOf(hour * hourSec, (hour + 1) * hourSec);
  final lines = <TimeReadoutLine>[];
  for (final (index, found) in rows.indexed) {
    if (found.kind == TimeRowKind.steps) {
      final steps = _hourOf(found.hours, hour) ?? 0;
      if (steps > 0) lines.add((row: index, label: null, done: false, span: counted, amount: formatDecimal(steps, 0), unlocks: null));
      continue;
    }
    if (found.kind == TimeRowKind.screen) {
      final (seconds, unlocks) = (_hourOf(day.screen?.hours, hour) ?? 0, _hourOf(day.screen?.unlocksByHour, hour) ?? 0);
      if (seconds + unlocks > 0) lines.add((row: index, label: null, done: false, span: counted, amount: secondsText(seconds), unlocks: unlocks));
      continue;
    }
    final things = <({num away, String? label, bool done, String span})>[
      for (final (:from, :to, :label, :done) in found.stretches)
        (away: [from - second, second - to, 0].reduce(max), label: label, done: done, span: _spanOf(from, to)),
      for (final (:at, :label, :done) in found.points) (away: (at - second).abs(), label: label, done: done, span: clockOf(at)),
    ];
    final over = things.where((thing) => thing.away == 0).toList();
    ({num away, String? label, bool done, String span})? nearest;
    for (final thing in things) {
      if (thing.away <= reach && (nearest == null || thing.away < nearest.away)) nearest = thing;
    }
    for (final thing in over.isNotEmpty ? over : [?nearest]) {
      lines.add((row: index, label: thing.label, done: thing.done, span: thing.span, amount: null, unlocks: null));
    }
  }
  return lines;
}

/// [length]: how long it took. null for a thing without a length.
typedef TimeTableRow = ({int row, String? label, bool done, String span, String? length});

/// Every stretch of the day in the order of the clock, for a table. Without the phone and the steps:
/// the phone has too many short ones to read, and both are in the table of hours.
List<TimeTableRow> stretchTable(List<TimeRow> rows) {
  final all = <({int at, TimeTableRow line})>[
    for (final (index, found) in rows.indexed)
      if (found.kind != TimeRowKind.screen && found.kind != TimeRowKind.steps) ...[
        for (final (:from, :to, :label, :done) in found.stretches)
          (at: from, line: (row: index, label: label, done: done, span: _spanOf(from, to), length: secondsText(to - from))),
        for (final (:at, :label, :done) in found.points) (at: at, line: (row: index, label: label, done: done, span: clockOf(at), length: null)),
      ],
  ];
  return [for (final (at: _, :line) in sortedBy(all, (a, b) => a.at != b.at ? a.at.compareTo(b.at) : a.line.row.compareTo(b.line.row))) line];
}

/// [screen], [unlocks]: the time on the phone in that hour, and how many times it was unlocked; null
/// when no phone was read that day. [steps]: null when nothing counted the steps of that hour.
typedef TimeHourRow = ({String span, String? screen, int? unlocks, String? steps});

/// What was counted by the hour: the phone and the steps. Only the hours that have any of it.
List<TimeHourRow> hourTable(TimeDay day) => [
  for (var hour = 0; hour < 24; hour++)
    if ((_hourOf(day.screen?.hours, hour), _hourOf(day.screen?.unlocksByHour, hour), _hourOf(day.steps, hour)) case (
      final seconds,
      final unlocks,
      final steps,
    ) when (seconds ?? 0) + (unlocks ?? 0) + (steps ?? 0) != 0)
      (
        span: _spanOf(hour * hourSec, (hour + 1) * hourSec),
        screen: seconds == null ? null : secondsText(seconds),
        unlocks: unlocks,
        steps: steps == null ? null : formatDecimal(steps, 0),
      ),
];

// ---- the numbers of a day ---------------------------------------------------------------------

/// `2 h 40 min – 4 h 10 min` and `35–60`. One value when both ends read the same, and a line breaks at the dash only.
String _rangeText(TimeRange range, String Function(double value) write, String dash) {
  final (low, high) = (unbroken(write(range.low)), unbroken(write(range.high)));
  return low == high ? low : '$low$dash$high';
}

/// What is said of a day in numbers, in this order: two of the phone, two of coding.
enum TimeFigureKind { screen, unlocks, coding, focus }

/// [usual]: between which values it mostly lay on the days before. null: too few days to say, or not asked yet.
typedef TimeFigure = ({TimeFigureKind kind, String text, String? usual});

/// The numbers of a day that has them, each next to what is usual for the person. Focus is there only
/// when it is known: without both the phone and the hours of coding there is nothing to say of it.
List<TimeFigure> dayFigures(TimeDay day, TimeUsual? usual) {
  String? lengths(TimeRange? range) => range == null ? null : _rangeText(range, secondsText, ' – ');
  String? counts(TimeRange? range) => range == null ? null : _rangeText(range, (value) => formatDecimal(value, 0), '–');
  final TimeDay(:screen, :coding, :focus) = day;
  return [
    if (screen != null) ...[
      (kind: TimeFigureKind.screen, text: secondsText(screen.seconds), usual: lengths(usual?.screenSec)),
      (kind: TimeFigureKind.unlocks, text: '${screen.unlocks}', usual: counts(usual?.unlocks)),
    ],
    if (coding != null) (kind: TimeFigureKind.coding, text: secondsText(coding.seconds), usual: lengths(usual?.codingSec)),
    if (focus != null) (kind: TimeFigureKind.focus, text: secondsText(focus.seconds), usual: lengths(usual?.focusSec)),
  ];
}

/// What to say of a reading that stops before the end of its day. Today that is how far the day has
/// come; on another day it is a part that nobody read. null: the whole day was read.
TimeWords? untilWords(int until, {required bool today}) =>
    until >= daySec ? null : _words(today ? 'time.until.soFar' : 'time.until.partial', {'time': clockOf(until)});

/// What the first screen says of today, in this order.
enum TodayKind { screen, coding }

/// [text]: how much of it there is. [asOf]: the hour the reading goes to, while it stops before the
/// end of the day; null when the day was read to its end.
typedef TodayLine = ({TodayKind kind, String text, String? asOf});

/// The time on the phone and the time coding of a day, each with how far it was read. Empty for a day
/// that has neither, and for one that is not known.
List<TodayLine> todayLines(TimeDay? day) {
  TodayLine line(TodayKind kind, int seconds, int until) => (kind: kind, text: secondsText(seconds), asOf: until < daySec ? clockOf(until) : null);
  return [
    if (day?.screen case TimeScreen(:final seconds, :final until)) line(TodayKind.screen, seconds, until),
    if (day?.coding case TimeCoding(:final seconds, :final until)) line(TodayKind.coding, seconds, until),
  ];
}

/// The phone around the night, one line for each thing that is known, from the evening to the
/// morning. Facts only: nothing here says how it should be. A phone that was in the hand, or was
/// taken up at once, has words of its own instead of a nought.
List<TimeWords> aroundSleepWords(AroundSleep? around) {
  if (around == null) return const [];
  final AroundSleep(:beforeSec, :duringSec, :duringTimes, :afterSec, :putDownMin, :pickedUpMin) = around;
  final times = duringTimes ?? 0;
  return [
    if (beforeSec != null) _words('time.around.before', {'span': formatMinutes(beforeSleepMin), 'time': secondsText(beforeSec)}),
    if (putDownMin != null) putDownMin == 0 ? _words('time.around.putDownNone') : _words('time.around.putDown', {'time': formatMinutes(putDownMin)}),
    if (duringSec != null)
      duringSec == 0 && times == 0 ? _words('time.around.duringNone') : _words('time.around.during', {'time': secondsText(duringSec), 'n': times}, times),
    if (pickedUpMin != null) pickedUpMin == 0 ? _words('time.around.pickedUpNone') : _words('time.around.pickedUp', {'time': formatMinutes(pickedUpMin)}),
    if (afterSec != null) _words('time.around.after', {'span': formatMinutes(afterWakingMin), 'time': secondsText(afterSec)}),
  ];
}

/// [text]: the amount as it is written. [share]: its part of the longest one, the length of its bar.
typedef TimeBar = ({String name, int seconds, String text, double share});

/// Named amounts of time from the most to the least, each with its part of the longest one.
List<TimeBar> rankedBars(Iterable<({String name, int seconds})> items) {
  final sorted = sortedBy(items.where((item) => item.seconds > 0), (a, b) => b.seconds.compareTo(a.seconds));
  final most = sorted.firstOrNull?.seconds ?? 0;
  return [for (final (:name, :seconds) in sorted) (name: name, seconds: seconds, text: secondsText(seconds), share: seconds / most)];
}

// ---- many days --------------------------------------------------------------------------------

/// How far back many days are looked at, today included: a month day by day, or twelve weeks, a point for each.
enum TimePeriod {
  month(30),
  quarter(84);

  const TimePeriod(this.days);
  final int days;
}

/// The first of the days of a look back that ends on [to].
LocalDate periodFrom(LocalDate to, TimePeriod period) => addDays(to, 1 - period.days);

/// What has a line over many days.
enum TrendKind { screen, coding, focus }

int? _trendValue(TimeTotals day, TrendKind kind) => switch (kind) {
  TrendKind.screen => day.screenSec,
  TrendKind.coding => day.codingSec,
  TrendKind.focus => day.focusSec,
};

/// Which of them the days of a report have anything of, in their order.
List<TrendKind> trendKinds(Iterable<TimeTotals> days) => [
  for (final kind in TrendKind.values)
    if (days.any((day) => _trendValue(day, kind) != null)) kind,
];

/// The days that count on a chart: those that are over and were read to their end. A day still going
/// on, or one the phone was read on only till noon, would pass for a day with little in it. The
/// totals of a day say how far the phone was read and not how far the editor was, so of coding every
/// day before today counts: WakaTime is read again after a day has ended.
List<DayValue> _wholeDays(Iterable<TimeTotals> days, TrendKind kind, LocalDate today) => [
  for (final day in days)
    if (_trendValue(day, kind) case final value? when day.date < today && (kind == TrendKind.coding || day.screenWhole))
      (date: day.date, value: value / hourSec),
];

/// [weekly]: each point is the mean of the week that begins on its day, and not one day. [points]: in hours, oldest first.
typedef TrendLine = ({bool weekly, List<DayValue> points});

/// One number of the days of a report as a line, in hours. With [weeks] it is the mean of each week
/// that has enough days to have one; where hardly any week has, the days are few enough to be shown
/// one by one.
TrendLine trendLine(Iterable<TimeTotals> days, TrendKind kind, LocalDate today, {required bool weeks}) {
  final points = _wholeDays(days, kind, today);
  final means = weeks ? weeklyMeans(points) : const <DayValue>[];
  return means.length >= 2 ? (weekly: true, points: means) : (weekly: false, points: points);
}

/// What is usual for the person in one of those numbers, in hours. null: too few days to say.
UsualRange? trendBand(TimeUsual usual, TrendKind kind) {
  final range = switch (kind) {
    TrendKind.screen => usual.screenSec,
    TrendKind.coding => usual.codingSec,
    TrendKind.focus => usual.focusSec,
  };
  return range == null ? null : (low: range.low / hourSec, high: range.high / hourSec);
}

/// The mean of each hour of the day, in minutes. null: the report has none, as of focus, which is not told by the hour.
List<double>? hourMeans(TimeReport report, TrendKind kind) {
  final hours = switch (kind) {
    TrendKind.screen => report.screenByHour,
    TrendKind.coding => report.codingByHour,
    TrendKind.focus => null,
  };
  return hours == null ? null : [for (final seconds in hours) seconds / 60];
}

/// The mean of each weekday, Monday first, in hours. null without a single one.
List<double?>? weekdayMeans(TimeReport report, TrendKind kind) {
  final days = switch (kind) {
    TrendKind.screen => report.screenByWeekday,
    TrendKind.coding => report.codingByWeekday,
    TrendKind.focus => const <double?>[],
  };
  return days.any((seconds) => seconds != null) ? [for (final seconds in days) seconds == null ? null : seconds / hourSec] : null;
}

/// What is put side by side on the days with a workout and on those without, in this order.
enum SideKind { screen, coding, focus, sleep }

/// [trained]: the mean of the days with a workout, and how many of them there were. [rest]: the same of the days without one.
typedef SideRow = ({SideKind kind, ({String text, int days}) trained, ({String text, int days}) rest});

/// The numbers that have enough days on both sides. It says that two things went together, never that one made the other.
List<SideRow> sideRows(TimeTraining training) => [
  for (final kind in SideKind.values)
    if (switch (kind) {
          SideKind.sleep => training.sleepHours,
          SideKind.screen => training.screenSec,
          SideKind.coding => training.codingSec,
          SideKind.focus => training.focusSec,
        }
        case TimeSides(:final trained, :final rest))
      (
        kind: kind,
        trained: (text: kind == SideKind.sleep ? _hoursText(trained.mean) : secondsText(trained.mean), days: trained.days),
        rest: (text: kind == SideKind.sleep ? _hoursText(rest.mean) : secondsText(rest.mean), days: rest.days),
      ),
];

// ---- what is not there yet --------------------------------------------------------------------

typedef TimeSources = ({bool screen, bool coding});

/// Whether the person has anything of the phone and of coding: on the days of a report, or on the day on the screen.
TimeSources knownSources(Iterable<TimeTotals> days, TimeDay? day) => (
  screen: day?.screen != null || days.any((totals) => totals.screenSec != null),
  coding: day?.coding != null || days.any((totals) => totals.codingSec != null),
);

/// The message to say of each source that has sent nothing. null: there is nothing to say of it.
typedef TimeHints = ({String? screen, String? coding});

/// What to say of a source that has sent nothing: how the phone starts, and where WakaTime is linked.
/// Somebody who linked it and has no day yet is told that the days are still to come. Nothing is said
/// of WakaTime while the link is not known, nor to somebody who has days of it from before.
TimeHints sourceHints(TimeSources known, CodingLink? link) => (
  screen: known.screen ? null : 'time.hints.screen',
  coding: known.coding || link == null || link.days > 0
      ? null
      : link.linked
      ? 'time.hints.codingLater'
      : 'time.hints.coding',
);

/// Why WakaTime could not be read with the token that is kept, in words. A reason this app does not
/// know yet is still said, as something that went wrong.
String? problemKey(String? problem) {
  if (problem == null) return null;
  return codingProblems.contains(problem) ? 'coding.problems.$problem' : 'coding.problems.other';
}
