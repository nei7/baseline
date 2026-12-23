/// How the scores and a person's own aims are shown. Every score, its band, the standing of an aim
/// and its points are worked out only by the server (packages/shared/src/domain/scores.ts and
/// aims.ts), and those rules have no version here, on purpose: the phone shows what the server
/// answers. This is what apps/web/app/utils/scores.ts holds, and the numbers of the rules that the
/// screens name.
library;

import 'dart:math' as math;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';

/// How many days of a score are shown at once: those that end on the chosen one.
const scoreDays = 30;

/// The most a load on the scale can be, and the highest level of stress.
const strainMost = 21;
const stressMost = 3;

/// From how many earlier nights the regularity of a night is told.
const regularMinNights = 3;

/// From which level of stress a moment is in the middle band, and from which in the high one.
const _midFrom = 1;
const _highFrom = 2;

const _dayMin = 24 * 60;

/// The first of the days shown with a day.
LocalDate scoresFrom(LocalDate to) => addDays(to, 1 - scoreDays);

/// How much of a ring is drawn, from 0 to 1.
double ringShare(num? value, num most) {
  if (value == null || !(most > 0)) return 0;
  return math.min(1, math.max(0, value / most));
}

/// An hour of the day from minutes since midnight: an aim keeps its bedtime this way.
String dayClockText(num sinceMidnight) {
  final minutes = (jsRound(sinceMidnight.toDouble()).toInt() % _dayMin + _dayMin) % _dayMin;
  return '${'${minutes ~/ 60}'.padLeft(2, '0')}:${'${minutes % 60}'.padLeft(2, '0')}';
}

/// The band a level of stress is drawn in.
LevelBand stressBand(num level) => level >= _highFrom
    ? LevelBand.high
    : level >= _midFrom
    ? LevelBand.mid
    : LevelBand.low;

/// A band of stress with its minutes, and its part of the measured time, from 0 to 1.
typedef StressPart = ({LevelBand band, int minutes, double share});

/// The bands in their order, from the lowest, each with its minutes of a day.
List<StressPart> stressParts({required int lowMin, required int midMin, required int highMin}) {
  final minutes = [lowMin, midMin, highMin];
  final all = lowMin + midMin + highMin;
  return [for (final band in LevelBand.values) (band: band, minutes: minutes[band.index], share: all > 0 ? minutes[band.index] / all : 0.0)];
}

/// A piece of the day with a level of stress.
typedef LevelBar = ({int piece, double level, LevelBand band});

/// The pieces of a day that have a level. A piece without one is a gap and is left out, never a zero.
List<LevelBar> levelBars(List<double?> levels) => [
  for (final (piece, level) in levels.indexed)
    if (level != null) (piece: piece, level: level, band: stressBand(level)),
];

/// The four numbers a day can have.
enum ScoreKind { sleep, recovery, strain, stress }

/// A day with a number, which of the days shown it is, from 0, and the name of its band.
typedef ScoreBar = ({LocalDate date, int index, double value, String band});

/// The days between two that have one of the scores, each with its place among them.
List<ScoreBar> scoreBars(List<ScoreDay> days, ScoreKind kind, LocalDate from, LocalDate to) => [
  for (final day in days)
    if (day.date.compareTo(from) >= 0 && day.date.compareTo(to) <= 0)
      if (_scoreOf(day, kind) case (final value, final band)) (date: day.date, index: diffDays(from, day.date), value: value, band: band),
];

(double, String)? _scoreOf(ScoreDay day, ScoreKind kind) => switch (kind) {
  ScoreKind.sleep => day.sleep == null ? null : (day.sleep!.score.toDouble(), day.sleep!.band.wire),
  ScoreKind.recovery => day.recovery == null ? null : (day.recovery!.score.toDouble(), day.recovery!.band.wire),
  ScoreKind.strain => day.strain == null ? null : (day.strain!.value, day.strain!.band.wire),
  ScoreKind.stress => day.stress == null ? null : (day.stress!.average, day.stress!.band.wire),
};

/// How far an aim is, from 0 to 1, or nothing when a bar would say nothing: a bedtime is an hour,
/// and without a number to reach there is nothing to fill.
double? aimShare({required AimKind kind, required double? value, required double? target}) {
  if (kind == AimKind.bedtime || value == null || target == null || !(target > 0)) return null;
  return math.min(1, math.max(0, value / target));
}

/// The aims a person switched on.
List<Aim> activeAims(List<Aim> aims) => [
  for (final aim in aims)
    if (aim.active) aim,
];
