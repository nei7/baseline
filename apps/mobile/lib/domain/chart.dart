/// The arithmetic of a small chart. The same as apps/web/app/utils/chart.ts.
library;

import 'dart:math';

/// Maps [domain] onto [range] in a straight line. A domain of one value sits in the middle.
double Function(double value) linearScale((double, double) domain, (double, double) range) {
  final (d0, d1) = domain;
  final (r0, r1) = range;
  if (d1 == d0) return (_) => (r0 + r1) / 2;
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

/// The step between ticks: 1, 2, 2.5 or 5 times a power of ten, whichever gives about [count] ticks.
double niceStep(double span, int count) {
  if (!(span > 0) || count < 1) return 1;
  final raw = span / count;
  final power = pow(10, (log(raw) / ln10 + 1e-12).floor()).toDouble();
  final fraction = raw / power;
  final nice = fraction <= 1
      ? 1
      : fraction <= 2
      ? 2
      : fraction <= 2.5
      ? 2.5
      : fraction <= 5
      ? 5
      : 10;
  return nice * power;
}

class Axis {
  const Axis(this.low, this.high, this.ticks);
  final double low;
  final double high;
  final List<double> ticks;
}

/// An axis for values between [min] and [max]: round ticks, and room around the data.
Axis niceAxis(double min, double max, [int count = 4]) {
  if (!min.isFinite || !max.isFinite) return const Axis(0, 1, [0, 1]);
  // One value, or all the same: an axis around it rather than a line of no height.
  final span = max != min ? max - min : (max.abs() * 0.1 > 1 ? max.abs() * 0.1 : 1.0);
  final step = niceStep(span, count);
  final low = ((max == min ? min - span / 2 : min) / step).floor() * step;
  final high = ((max == min ? max + span / 2 : max) / step).ceil() * step;
  // Counted in whole steps, so 0.1 + 0.2 never shows up as a tick.
  return Axis(low, high, [for (var index = 0; index <= ((high - low) / step).round(); index++) double.parse((low + index * step).toStringAsPrecision(12))]);
}

/// The index of the point whose x is nearest to [x]; -1 for no points.
int nearestIndex(List<double> xs, double x) {
  var best = -1;
  var distance = double.infinity;
  for (final (index, value) in xs.indexed) {
    final d = (value - x).abs();
    if (d < distance) (best, distance) = (index, d);
  }
  return best;
}
