/// The trend of a body-weight series: an exponentially weighted moving average that shows the
/// direction under the day-to-day noise of the scale. The same as packages/shared/src/domain/body.ts.
library;

import 'dart:math';

import 'basics.dart';
import 'dates.dart';

class Weighing {
  const Weighing(this.date, this.value);
  final LocalDate date;
  final double value;
}

class TrendPoint extends Weighing {
  const TrendPoint(super.date, super.value, this.trend);
  final double trend;
}

/// How far the trend moves towards a new weighing after one day.
const _dailySmoothing = 0.1;

/// The weighings in order of day, each with the trend on that day.
List<TrendPoint> weightTrend(Iterable<Weighing> entries) {
  final points = <TrendPoint>[];
  for (final entry in sortedBy(entries, (a, b) => a.date.compareTo(b.date))) {
    if (points.isEmpty) {
      points.add(TrendPoint(entry.date, entry.value, entry.value));
      continue;
    }
    // After a gap the old trend says less: several days of smoothing are applied at once.
    final previous = points.last;
    final days = max(1, diffDays(previous.date, entry.date));
    final weight = 1 - pow(1 - _dailySmoothing, days);
    points.add(TrendPoint(entry.date, entry.value, previous.trend + weight * (entry.value - previous.trend)));
  }
  return points;
}

/// How fast the trend moves: its change per week, and the days it was measured over.
typedef TrendRate = ({double perWeek, int days});

/// null when there is too little to say: fewer than two weighings a week apart in the last [window] days.
TrendRate? weeklyRate(List<TrendPoint> points, LocalDate today, [int window = 28]) {
  final from = addDays(today, -window);
  final recent = [
    for (final point in points)
      if (point.date >= from && point.date <= today) point,
  ];
  if (recent.isEmpty) return null;
  final days = diffDays(recent.first.date, recent.last.date);
  if (days < 7) return null;
  return (perWeek: ((recent.last.trend - recent.first.trend) / days) * 7, days: days);
}
