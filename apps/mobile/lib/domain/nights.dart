/// Nights measured by a strap or a watch. The first half is the same as
/// packages/shared/src/domain/nights.ts and apps/web/app/utils/nights.ts. The second half is only
/// here, because only the phone reads what a strap left: which records make a night, which day the
/// night belongs to, and what the server does not know yet.
library;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'words.dart';

/// What a wrist can plausibly measure. Anything outside is a slip of the sensor and is left out.
const (double, double) restingHrRange = (20, 200);
const (double, double) hrvRange = (1, 400);
const (double, double) breathsRange = (4, 60);

/// A night is never longer than this, in minutes.
const maxNightMinutes = 24 * 60;

/// The nights a usual range is worked out from: those of the last four weeks, and at least this many.
const usualWindowDays = 28;
const usualMinNights = 10;

/// Sleep in hours with one decimal place, the way it is shown and typed in the check-in.
double sleepHoursOf(int asleepMin) => jsRound(asleepMin / 6) / 10;

typedef UsualRange = ({double low, double high});

/// One number of a night: the day it belongs to, and the app that measured it.
typedef NightValue = ({LocalDate date, String source, double? value});

double _quantile(List<double> sorted, double share) {
  final position = (sorted.length - 1) * share;
  final below = position.floor();
  final low = sorted[below];
  final high = sorted[below + 1 < sorted.length ? below + 1 : below];
  return low + (high - low) * (position - below);
}

/// Between which values most nights lay (eight in ten) in the four weeks before [date], of those
/// [source] measured: every device measures in its own way, and the difference would pass for a
/// change in the person. null when there are too few nights to call anything usual.
UsualRange? usualRange(Iterable<NightValue> nights, {required LocalDate date, required String source}) {
  final from = addDays(date, -usualWindowDays);
  final values = [
    for (final night in nights)
      if (night.source == source && night.date >= from && night.date < date) ?night.value,
  ]..sort();
  return values.length < usualMinNights ? null : (low: _quantile(values, 0.1), high: _quantile(values, 0.9));
}

/// What is shown of a night, in this order.
enum NightMetric { asleep, hrv, restingHr, breaths }

/// Minutes asleep, RMSSD in milliseconds, beats a minute, breaths a minute.
double? nightValue(Night night, NightMetric metric) => switch (metric) {
  NightMetric.asleep => night.asleepMin.toDouble(),
  NightMetric.hrv => night.hrvMs,
  NightMetric.restingHr => night.restingHr,
  NightMetric.breaths => night.breathsPerMin,
};

/// What was usual for the person before a night, by one of its numbers.
UsualRange? usualOf(Iterable<Night> nights, Night night, NightMetric metric) =>
    usualRange([for (final item in nights) (date: item.date, source: item.source, value: nightValue(item, metric))], date: night.date, source: night.source);

int nightDigits(NightMetric metric) => metric == NightMetric.breaths ? 1 : 0;
String nightUnit(NightMetric metric) => switch (metric) {
  NightMetric.asleep => 'h',
  NightMetric.hrv => 'ms',
  _ => '/min',
};

/// `7 h 11 min`, `64 ms`, `52/min`.
String nightText(NightMetric metric, double value) => metric == NightMetric.asleep
    ? formatMinutes(jsRound(value).toInt())
    : '${formatDecimal(value, nightDigits(metric))}${metric == NightMetric.hrv ? ' ' : ''}${nightUnit(metric)}';

/// `6 h 40 min – 8 h`, `58–71 ms`; a single value when both ends read the same. A line may break at
/// the dash and nowhere else.
String usualText(NightMetric metric, UsualRange range) {
  final (low, high) = (_unbroken(nightText(metric, range.low)), _unbroken(nightText(metric, range.high)));
  if (low == high) return low;
  return metric == NightMetric.asleep ? '$low – $high' : '${formatDecimal(range.low, nightDigits(metric))}–$high';
}

String _unbroken(String text) => text.replaceAll(' ', '\u00A0');

// ---- what a strap left on the phone -------------------------------------------------------------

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

/// Less than this from falling asleep to waking up is a nap, and naps are not nights.
const _shortestNight = Duration(hours: 3);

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
    if (length < _shortestNight || length > const Duration(minutes: maxNightMinutes)) continue;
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
    source: source,
  );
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

/// The apps that left nights here, the one with the most of them first.
List<String> nightSources(HealthRecords records) {
  final counts = {
    for (final source in {for (final session in records.sleep) session.source})
      // Without the name of its app a night could not be told apart from another's.
      if (source.isNotEmpty) source: nightsFrom(records, source).length,
  };
  final apps = counts.keys.where((source) => counts[source]! > 0);
  return sortedBy(apps, (a, b) => counts[a] == counts[b] ? a.compareTo(b) : counts[b]!.compareTo(counts[a]!));
}

/// What the server has to be told, so that it knows the same nights as this phone.
typedef NightChanges = ({Map<LocalDate, NightInput> save, List<LocalDate> remove});

/// [known] are the nights of the server, [measured] those found on the phone, all of one app. A
/// phone sees only the last weeks, so an older night is never taken back; one between the nights it
/// sees is, when the same app no longer has it.
NightChanges nightChanges(List<Night> known, Map<LocalDate, NightInput> measured) {
  if (measured.isEmpty) return (save: const {}, remove: const []);
  final byDate = {for (final night in known) night.date: night};
  final (oldest, source) = (measured.keys.reduce((a, b) => a < b ? a : b), measured.values.first.source);
  return (
    save: {
      for (final MapEntry(key: date, value: night) in measured.entries)
        if (_complete(night, byDate[date]) case final whole when !_same(byDate[date], whole)) date: whole,
    },
    remove: [
      for (final night in known)
        if (night.source == source && night.date > oldest && !measured.containsKey(night.date)) night.date,
    ],
  );
}

/// A number this phone does not have was not wrong because of that: Android may have been told to
/// hide it since. What the server knows of the same night from the same app stays.
NightInput _complete(NightInput night, Night? known) => known == null || known.source != night.source
    ? night
    : night.copyWith(
        restingHr: night.restingHr ?? known.restingHr,
        hrvMs: night.hrvMs ?? known.hrvMs,
        breathsPerMin: night.breathsPerMin ?? known.breathsPerMin,
      );

bool _same(Night? known, NightInput night) =>
    known != null &&
    DateTime.parse(known.startedAt).isAtSameMomentAs(DateTime.parse(night.startedAt)) &&
    DateTime.parse(known.endedAt).isAtSameMomentAs(DateTime.parse(night.endedAt)) &&
    known.asleepMin == night.asleepMin &&
    known.deepMin == night.deepMin &&
    known.remMin == night.remMin &&
    known.lightMin == night.lightMin &&
    known.restingHr == night.restingHr &&
    known.hrvMs == night.hrvMs &&
    known.breathsPerMin == night.breathsPerMin &&
    known.source == night.source;

/// The nights of the server with the changes already in them, in order of day.
List<Night> withChanges(List<Night> known, NightChanges changes, String updatedAt) => sortedBy([
  for (final night in known)
    if (!changes.save.containsKey(night.date) && !changes.remove.contains(night.date)) night,
  for (final MapEntry(key: date, value: night) in changes.save.entries)
    Night(
      date: date,
      startedAt: night.startedAt,
      endedAt: night.endedAt,
      asleepMin: night.asleepMin,
      deepMin: night.deepMin,
      remMin: night.remMin,
      lightMin: night.lightMin,
      restingHr: night.restingHr,
      hrvMs: night.hrvMs,
      breathsPerMin: night.breathsPerMin,
      source: night.source,
      updatedAt: updatedAt,
    ),
], (a, b) => a.date.compareTo(b.date));
