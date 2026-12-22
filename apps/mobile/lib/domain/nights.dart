/// Nights measured by straps and watches. The first half is the same as
/// packages/shared/src/domain/nights.ts and apps/web/app/utils/nights.ts. The second half is only
/// here, because only the phone reads what their apps left on it: which records make a night, which
/// day the night belongs to, and what the server is told of them.
library;

import 'dart:math';

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'night_detail.dart';
import 'words.dart';

/// What a wrist can plausibly measure. Anything outside is a slip of the sensor and is left out.
const (double, double) restingHrRange = (20, 200);
const (double, double) hrvRange = (1, 400);
const (double, double) breathsRange = (4, 60);

/// A night is never longer than this, in minutes.
const maxNightMinutes = 24 * 60;

/// Less than this from falling asleep to waking up is a nap, and naps are not nights.
const shortestNightMin = 3 * 60;

/// The nights a usual range is worked out from: those of the last four weeks, and at least this many.
const usualWindowDays = 28;
const usualMinNights = 10;

/// The nights of a strap this app reads by itself, over Bluetooth, are worked out here too. The ids
/// of such trackers begin with this, so that a screen can say whose work the numbers are.
const countedHerePrefix = 'baseline.strap.';
bool countedHere(String tracker) => tracker.startsWith(countedHerePrefix);

/// What the nights from a copy of their data a person got from WHOOP are kept under. Such a file is
/// read only in the browser (packages/shared/src/domain/whoop-export.ts).
const whoopExport = 'whoop.export';

/// Sleep in hours with one decimal place, the way it is shown and typed in the check-in.
double sleepHoursOf(int asleepMin) => jsRound(asleepMin / 6) / 10;

typedef UsualRange = ({double low, double high});

/// One number of a night: the day it belongs to, and the tracker that measured it.
typedef NightValue = ({LocalDate date, String tracker, double? value});

/// The value below which a [share] of them lies, between two neighbours where needed.
double quantile(List<double> sorted, double share) {
  final position = (sorted.length - 1) * share;
  final below = position.floor();
  final low = sorted[below];
  final high = sorted[below + 1 < sorted.length ? below + 1 : below];
  return low + (high - low) * (position - below);
}

/// Between which values most nights lay (eight in ten) in the four weeks before [date], of those
/// [tracker] measured: every device measures in its own way, and the difference would pass for a
/// change in the person. null when there are too few nights to call anything usual.
UsualRange? usualRange(Iterable<NightValue> nights, {required LocalDate date, required String tracker}) {
  final from = addDays(date, -usualWindowDays);
  final values = [
    for (final night in nights)
      if (night.tracker == tracker && night.date >= from && night.date < date) ?night.value,
  ]..sort();
  return values.length < usualMinNights ? null : (low: quantile(values, 0.1), high: quantile(values, 0.9));
}

/// A chart of more days than this shows weeks: that many single nights are only a tangle.
const weeksFromDays = 120;

/// A week with fewer nights than this has no mean: one short night would pass for a short week.
const weekMinNights = 3;

/// The mean of each week, on its Monday, from the values of single days in any order.
List<DayValue> weeklyMeans(Iterable<DayValue> days) {
  final weeks = <LocalDate, List<double>>{};
  for (final (:date, :value) in days) {
    (weeks[startOfIsoWeek(date)] ??= []).add(value);
  }
  return [
    for (final monday in weeks.keys.toList()..sort())
      if (weeks[monday]! case final values when values.length >= weekMinNights)
        (date: monday, value: values.reduce((sum, value) => sum + value) / values.length),
  ];
}

/// [weekly]: a point is the mean of the week that begins on its day, and not one night.
typedef NightLines = ({bool weekly, List<({String tracker, List<DayValue> points})> lines});

/// The lines of a chart of one number of the nights, oldest first. Each tracker has its own: every
/// device measures in its own way, and in a single line a new strap would pass for a change in the person.
NightLines nightLines(Iterable<NightValue> nights) {
  final byTracker = <String, List<DayValue>>{};
  for (final (:date, :tracker, :value) in nights) {
    if (value != null) (byTracker[tracker] ??= []).add((date: date, value: value));
  }
  final lines = [for (final MapEntry(key: tracker, value: points) in byTracker.entries) (tracker: tracker, points: points)];
  final days = [
    for (final line in lines)
      for (final point in line.points) point.date,
  ]..sort();
  if (days.isEmpty || diffDays(days.first, days.last) <= weeksFromDays) return (weekly: false, lines: lines);

  final weeks = [
    for (final (:tracker, :points) in lines)
      if (weeklyMeans(points) case final means when means.isNotEmpty) (tracker: tracker, points: means),
  ];
  // Nights so far apart that hardly any week has a mean are few enough to be shown one by one.
  final count = weeks.fold(0, (sum, line) => sum + line.points.length);
  return count < 2 ? (weekly: false, lines: lines) : (weekly: true, lines: weeks);
}

/// Everything the list of nights can say of one of them in a number.
enum NightNumber { asleep, hrv, restingHr, breaths, fellAsleep, wokeUp, awake, share, deep, rem, light }

/// What is shown of a night wherever there is one, in this order.
const nightMetrics = [NightNumber.asleep, NightNumber.hrv, NightNumber.restingHr, NightNumber.breaths];

/// What the chart of many nights can show, in this order.
const chartMetrics = [...nightMetrics, NightNumber.awake, NightNumber.deep, NightNumber.rem];

/// Minutes asleep, awake or in a stage, RMSSD in milliseconds, beats and breaths a minute, sleep as a
/// share of the time from falling asleep to waking up (0 to 1), and for the two hours the minutes the
/// person's clock had counted since noon ([clockMinutes]). Without a time zone the clock is that of the device.
double? nightValue(Night night, NightNumber number, [String? timeZone]) {
  double clock(String moment) {
    final at = DateTime.parse(moment);
    if (timeZone != null) return clockMinutes(at, timeZone).toDouble();
    final here = at.toLocal();
    return ((here.hour * 60 + here.minute + 12 * 60) % (24 * 60)).toDouble();
  }

  return switch (number) {
    NightNumber.asleep => night.asleepMin.toDouble(),
    NightNumber.hrv => night.hrvMs,
    NightNumber.restingHr => night.restingHr,
    NightNumber.breaths => night.breathsPerMin,
    NightNumber.fellAsleep => clock(night.startedAt),
    NightNumber.wokeUp => clock(night.endedAt),
    NightNumber.awake => awakeMinOf(night).toDouble(),
    NightNumber.share => asleepShareOf(night),
    NightNumber.deep => night.deepMin?.toDouble(),
    NightNumber.rem => night.remMin?.toDouble(),
    NightNumber.light => night.lightMin?.toDouble(),
  };
}

/// The tracker the nights of another are shown under: the one it is joined to, or itself.
String shownUnder(Iterable<Tracker> trackers, String id) => trackers.where((tracker) => tracker.id == id).firstOrNull?.joinedTo ?? id;

/// One number of every night, each under the tracker it is shown under: what the rules for many nights take.
List<NightValue> valuesOf(Iterable<Night> nights, NightNumber number, Iterable<Tracker> trackers, [String? timeZone]) => [
  for (final item in nights) (date: item.date, tracker: shownUnder(trackers, item.tracker), value: nightValue(item, number, timeZone)),
];

/// What was usual for the person before a night, by one of its numbers and the same tracker, with
/// those joined to it.
UsualRange? usualOf(Iterable<Night> nights, Night night, NightNumber number, Iterable<Tracker> trackers, [String? timeZone]) =>
    usualRange(valuesOf(nights, number, trackers, timeZone), date: night.date, tracker: shownUnder(trackers, night.tracker));

const _lengths = {NightNumber.asleep, NightNumber.awake, NightNumber.deep, NightNumber.rem, NightNumber.light};
const _clocks = {NightNumber.fellAsleep, NightNumber.wokeUp};

int nightDigits(NightNumber number) => number == NightNumber.breaths ? 1 : 0;

/// On a chart sleep is counted in hours, and what is shorter in minutes.
String nightUnit(NightNumber number) => switch (number) {
  NightNumber.asleep => 'h',
  NightNumber.hrv => 'ms',
  _ => _lengths.contains(number) ? 'min' : '/min',
};

/// `23:40` for 700 minutes since noon.
String clockText(num sinceNoon) {
  final minute = (jsRound(sinceNoon.toDouble()).toInt() + 12 * 60) % (24 * 60);
  return '${(minute ~/ 60).toString().padLeft(2, '0')}:${(minute % 60).toString().padLeft(2, '0')}';
}

int _percent(double share) => jsRound(share * 100).toInt();

/// `7 h 11 min`, `64 ms`, `52/min`, `23:40`, `93%`.
String nightText(NightNumber number, double value) {
  if (_lengths.contains(number)) return formatMinutes(jsRound(value).toInt());
  if (_clocks.contains(number)) return clockText(value);
  if (number == NightNumber.share) return '${_percent(value)}%';
  return '${formatDecimal(value, nightDigits(number))}${number == NightNumber.hrv ? ' ' : ''}${nightUnit(number)}';
}

/// `6 h 40 min – 8 h`, `58–71 ms`, `23:10–23:50`; a single value when both ends read the same. A line
/// may break at the dash and nowhere else.
String usualText(NightNumber number, UsualRange range) {
  final (low, high) = (nightText(number, range.low), nightText(number, range.high));
  if (low == high) return unbroken(low);
  if (_lengths.contains(number)) return '${unbroken(low)} – ${unbroken(high)}';
  if (_clocks.contains(number)) return '$low–$high';
  return '${number == NightNumber.share ? _percent(range.low) : formatDecimal(range.low, nightDigits(number))}–${unbroken(high)}';
}

/// The same words with spaces that keep a line from breaking between them.
String unbroken(String text) => text.replaceAll(' ', '\u00A0');

// ---- what straps and watches left on the phone ---------------------------------------------------

/// In the order of the numbers Health Connect gives them (SleepSessionRecord.StageType).
enum SleepStage { unknown, awake, sleeping, outOfBed, light, deep, rem, awakeInBed }

typedef StageSpan = ({SleepStage stage, DateTime start, DateTime end});

/// One stretch of sleep as an app wrote it down.
class SleepSession {
  const SleepSession({required this.source, required this.start, required this.end, required this.offset, required this.modified, this.stages = const []});

  /// The app, by the name of its package.
  final String source;
  final DateTime start;
  final DateTime end;

  /// How far the clock was from UTC where the person woke up.
  final Duration offset;

  /// When it was written down last.
  final DateTime modified;
  final List<StageSpan> stages;
}

/// Something measured at one moment.
class Sample {
  const Sample({required this.source, required this.at, required this.offset, required this.value});
  final String source;
  final DateTime at;
  final Duration offset;
  final double value;
}

class HealthRecords {
  const HealthRecords({this.sleep = const [], this.restingHr = const [], this.hrv = const [], this.breaths = const [], this.apps = const {}});
  final List<SleepSession> sleep;
  final List<Sample> restingHr;

  /// RMSSD in milliseconds.
  final List<Sample> hrv;
  final List<Sample> breaths;

  /// What the apps are called, by their packages.
  final Map<String, String> apps;
}

/// Somebody who got up for less than this and went back to sleep still has one night.
const _longestBreak = Duration(hours: 2);

const _asleep = {SleepStage.sleeping, SleepStage.light, SleepStage.deep, SleepStage.rem, SleepStage.unknown};

LocalDate _dayOf(DateTime moment, Duration offset) => dateOf(moment.toUtc().add(offset));

/// An app that works a night out again may write the new version before it takes the old one away.
/// Of sessions that overlap, the one written last counts.
List<SleepSession> _latestOnly(Iterable<SleepSession> sessions) {
  final kept = <SleepSession>[];
  for (final session in sortedBy(sessions, (a, b) => b.modified.compareTo(a.modified))) {
    if (kept.every((other) => !session.start.isBefore(other.end) || !other.start.isBefore(session.end))) kept.add(session);
  }
  return sortedBy(kept, (a, b) => a.start.compareTo(b.start));
}

/// The nights in what one app wrote down, by the day the person woke up on. Of several sleeps that
/// ended on a day, the longest is the night.
Map<LocalDate, NightInput> nightsFrom(HealthRecords records, String source) {
  final sleeps = <List<SleepSession>>[];
  for (final session in _latestOnly(records.sleep.where((session) => session.source == source))) {
    if (sleeps.isNotEmpty && session.start.difference(sleeps.last.last.end) < _longestBreak) {
      sleeps.last.add(session);
    } else {
      sleeps.add([session]);
    }
  }
  final nights = <LocalDate, (Duration, NightInput)>{};
  for (final sleep in sleeps) {
    final length = sleep.last.end.difference(sleep.first.start);
    if (length < const Duration(minutes: shortestNightMin) || length > const Duration(minutes: maxNightMinutes)) continue;
    final date = _dayOf(sleep.last.end, sleep.last.offset);
    if (nights[date] case (final longer, _)? when longer >= length) continue;
    final night = _nightOf(sleep, date, records, source);
    if (night.asleepMin > 0) nights[date] = (length, night);
  }
  return {for (final date in nights.keys.toList()..sort()) date: nights[date]!.$2};
}

NightInput _nightOf(List<SleepSession> sleep, LocalDate date, HealthRecords records, String source) {
  var asleep = Duration.zero;
  final stages = <SleepStage, Duration>{};
  for (final session in sleep) {
    // Without stages all there is to go by is when it began and ended. With them, only what was
    // seen as sleep counts: a hole between two stages is neither sleep nor being awake.
    if (session.stages.isEmpty) asleep += session.end.difference(session.start);
    for (final (:stage, :start, :end) in session.stages) {
      final length = end.difference(start);
      stages[stage] = (stages[stage] ?? Duration.zero) + length;
      if (_asleep.contains(stage)) asleep += length;
    }
  }
  final (start, end) = (sleep.first.start, sleep.last.end);
  final toldApart = const [SleepStage.light, SleepStage.deep, SleepStage.rem].any(stages.containsKey);
  int? minutesOf(SleepStage stage) => toldApart ? _minutes(stages[stage] ?? Duration.zero) : null;
  Iterable<Sample> during(List<Sample> samples) => samples.where((sample) => sample.source == source && !sample.at.isBefore(start) && !sample.at.isAfter(end));
  final resting = during(records.restingHr);
  return NightInput(
    date: date,
    startedAt: start.toUtc().toIso8601String(),
    endedAt: end.toUtc().toIso8601String(),
    asleepMin: _minutes(asleep),
    deepMin: minutesOf(SleepStage.deep),
    remMin: minutesOf(SleepStage.rem),
    lightMin: minutesOf(SleepStage.light),
    // The resting heart rate is a number of the day, and some apps write it down at another hour.
    restingHr: _mean(
      resting.isNotEmpty ? resting : records.restingHr.where((sample) => sample.source == source && _dayOf(sample.at, sample.offset) == date),
      restingHrRange,
    ),
    hrvMs: _mean(during(records.hrv), hrvRange),
    breathsPerMin: _mean(during(records.breaths), breathsRange),
    stages: timelineOf(_stagesOf(sleep), start, end),
  );
}

/// The timeline of a night as the server takes it: a letter for each half a minute counted from
/// [start], in order. None for a half minute that would begin at [end] or later, and no more than the
/// longest night has. null when they say nothing: a night without a timeline is sent without one.
String? timelineOf(Iterable<Stage> stages, DateTime start, DateTime end) {
  final length = end.millisecondsSinceEpoch - start.millisecondsSinceEpoch;
  final most = clampNum((length / (stageSec * Duration.millisecondsPerSecond)).ceil(), 0, maxStages);
  final letters = stages.take(most).map((stage) => stage.letter).join();
  return letters.replaceAll(Stage.missing.letter, '').isEmpty ? null : letters;
}

/// What a stage of an app is in the timeline. Those the minutes count as sleep without telling it
/// apart are sleep there too, and all the others are being awake.
Stage _stageOf(SleepStage stage) => switch (stage) {
  SleepStage.light => Stage.light,
  SleepStage.deep => Stage.deep,
  SleepStage.rem => Stage.rem,
  _ => _asleep.contains(stage) ? Stage.asleep : Stage.awake,
};

/// What each half a minute of a night was, from its beginning: the stage most of it passed in, and
/// nothing where most of it has none. Of two that took as long, the one named first in [Stage] counts:
/// being awake before any sleep, and anything before nothing. Empty when no app told a stage: all that
/// is known then is when the night began and ended.
List<Stage> _stagesOf(List<SleepSession> sleep) {
  if (sleep.every((session) => session.stages.isEmpty)) return const [];
  const width = stageSec * Duration.millisecondsPerSecond;
  final start = sleep.first.start.millisecondsSinceEpoch;
  final length = sleep.last.end.millisecondsSinceEpoch - start;
  final spent = [for (var at = 0; at < length; at += width) List.filled(Stage.values.length, 0)];
  for (final session in sleep) {
    // One without stages counts as sleep from beginning to end, as it does in the minutes.
    final spans = session.stages.isEmpty ? [(stage: SleepStage.sleeping, start: session.start, end: session.end)] : session.stages;
    for (final (:stage, start: from, end: to) in spans) {
      final until = min(length, to.millisecondsSinceEpoch - start);
      for (var at = max(0, from.millisecondsSinceEpoch - start); at < until;) {
        final next = min(until, (at ~/ width + 1) * width);
        spent[at ~/ width][_stageOf(stage).index] += next - at;
        at = next;
      }
    }
  }
  final stages = <Stage>[];
  for (final (index, times) in spent.indexed) {
    // The last one may be cut short by the end of the night.
    final whole = min(width, length - index * width);
    times[Stage.missing.index] = max(0, whole - times.reduce((sum, time) => sum + time));
    stages.add(Stage.values.reduce((most, stage) => times[stage.index] > times[most.index] ? stage : most));
  }
  return stages;
}

int _minutes(Duration length) => jsRound(length.inMilliseconds / Duration.millisecondsPerMinute).toInt();

/// With one decimal place: more than that is not in these measurements.
double? _mean(Iterable<Sample> samples, (double, double) range) {
  final values = [
    for (final sample in samples)
      if (sample.value >= range.$1 && sample.value <= range.$2) sample.value,
  ];
  return values.isEmpty ? null : jsRound(values.reduce((a, b) => a + b) / values.length * 10) / 10;
}

/// How much a night says: a strap that also measured the heart knows more of it than a phone that
/// guessed from lying still.
int _detail(NightInput night) => 1 + [night.deepMin, night.restingHr, night.hrvMs, night.breathsPerMin].nonNulls.length;

/// The longest id and name the server takes.
const _longestId = 200;
const _longestName = 120;

/// What the server is told: the nights of every app that left some here, except those [leftOut].
/// The app that measured the most comes first, because until the person says otherwise the server
/// takes the first one it hears of for the main one.
List<NightsInput> nightsToSend(HealthRecords records, {Set<String> leftOut = const {}}) {
  final apps = <String, List<NightInput>>{
    for (final app in {for (final session in records.sleep) session.source})
      // Without the name of its app a night could not be told apart from another's.
      if (app.isNotEmpty && app.length <= _longestId && !leftOut.contains(app)) app: nightsFrom(records, app).values.toList(),
  }..removeWhere((_, nights) => nights.isEmpty);
  int detail(String app) => apps[app]!.fold(0, (sum, night) => sum + _detail(night));
  return [
    for (final app in sortedBy(apps.keys, (a, b) => detail(a) == detail(b) ? a.compareTo(b) : detail(b).compareTo(detail(a))))
      NightsInput(
        tracker: TrackerInput(id: app, name: _nameOf(records.apps[app], app)),
        // A phone sees only the last weeks, and an old one no longer gets any nights: what the server
        // has from before the first of these and from after the last is none of its business.
        complete: DaySpan(from: apps[app]!.first.date, to: apps[app]!.last.date),
        nights: apps[app]!,
      ),
  ];
}

/// What the app is called, or its package when it is gone from the phone and nobody knows.
String _nameOf(String? label, String app) {
  final name = label == null || label.trim().isEmpty ? app : label.trim();
  return name.length <= _longestName ? name : name.substring(0, _longestName);
}

/// The nights to show while the server cannot be asked: [known] is what it said last, [measured]
/// what is on this phone. As on the server, of a day measured by several trackers the night of the
/// first in [order] counts; trackers it has not heard of come last.
List<Night> withMeasured(List<Night> known, List<NightsInput> measured, List<String> order) {
  int place(String tracker) => order.contains(tracker) ? order.indexOf(tracker) : order.length;
  final shown = {for (final night in known) night.date: night};
  for (final NightsInput(:tracker, :nights) in measured) {
    final id = tracker!.id;
    for (final night in nights) {
      final before = shown[night.date]?.tracker;
      if (before != null && before != id && place(before) <= place(id)) continue;
      shown[night.date] = Night(
        date: night.date,
        tracker: id,
        startedAt: night.startedAt,
        endedAt: night.endedAt,
        asleepMin: night.asleepMin,
        deepMin: night.deepMin,
        remMin: night.remMin,
        lightMin: night.lightMin,
        restingHr: night.restingHr,
        hrvMs: night.hrvMs,
        breathsPerMin: night.breathsPerMin,
        updatedAt: night.endedAt,
      );
    }
  }
  return sortedBy(shown.values, (a, b) => a.date.compareTo(b.date));
}
