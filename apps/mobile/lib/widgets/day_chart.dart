import 'dart:math';

import 'package:flutter/material.dart' hide Axis;

import '../app/theme.dart';
import '../domain/chart.dart' as chart;
import '../domain/chart.dart' show Axis;
import '../domain/words.dart';
import '../i18n/texts.dart';
import 'basics.dart';

enum DayMark { line, bars }

const _pad = EdgeInsets.fromLTRB(44, 14, 14, 26);

/// Never a slab: seven days have a lot of room on a wide screen.
const _maxBar = 32.0;

/// A chart within one day or one workout: a line that breaks where nothing was measured, or a bar for
/// each hour. With [days] it is a bar for each day of a week. Colour only fills the marks, as in
/// LineChart. A tap, or a finger drawn along it, shows the value of the nearest moment, and the same
/// data is there as a table.
class DayChart extends StatefulWidget {
  const DayChart(
    this.values, {
    super.key,
    required this.every,
    required this.mark,
    required this.color,
    required this.label,
    required this.unit,
    required this.timeText,
    required this.tickEvery,
    this.tickText,
    this.days = false,
    this.digits = 0,
    this.tableEvery = 1,
    this.band,
    this.bandLabel = '',
    this.spans = const [],
    this.spansLabel = '',
    this.moments = const [],
    this.momentsLabel = '',
    this.scale,
    this.colorOf,
    this.valueText,
    this.keys = const [],
    this.least = 0,
    this.height = 200,
  });

  /// One value for each piece of time, from the beginning. null: not measured.
  final List<num?> values;

  /// How long a piece is, in minutes.
  final double every;
  final DayMark mark;
  final Color color;

  /// What the chart shows, for people who cannot see it.
  final String label;
  final String unit;

  /// How a moment is written, given the minutes since the beginning.
  final String Function(double minute) timeText;

  /// Minutes between the labels under the axis.
  final int tickEvery;

  /// A shorter way to write a moment under the axis, where [timeText] is too long for it.
  final String Function(double minute)? tickText;

  /// Each piece is a day of its own, not a stretch of one: its name stands under its middle, and it
  /// is called by that name alone.
  final bool days;

  /// How many decimal places a value has.
  final int digits;

  /// How many pieces a row of the table covers.
  final int tableEvery;

  /// The values that are usual, drawn as a band behind the line.
  final ({double low, double high})? band;
  final String bandLabel;

  /// Stretches of time to point out, in minutes.
  final List<({int from, int to})> spans;
  final String spansLabel;

  /// Single moments to point out, in minutes.
  final List<double> moments;
  final String momentsLabel;

  /// The axis of values, when it is a scale that is always the same and not one found from the values.
  final Axis? scale;

  /// The colour of a bar by its value, where bars are told apart by more than their height.
  final Color Function(num value)? colorOf;

  /// How a value is written where it is pointed at. Left out, it is the number and [unit].
  final String Function(num value)? valueText;

  /// What the colours of [colorOf] stand for.
  final List<({String label, Color color})> keys;

  /// A bar is never lower than this, so that a value of nothing is told from a piece without a value.
  final double least;
  final double height;

  @override
  State<DayChart> createState() => _DayChartState();
}

class _DayChartState extends State<DayChart> {
  int? _pointed;
  bool _table = false;

  double get _length => widget.values.length * widget.every;
  String _span(double from, double to) => '${widget.timeText(from)}–${widget.timeText(min(to, _length))}';

  @override
  Widget build(BuildContext context) {
    final DayChart(:values, :every, :mark, :band, :height) = widget;
    final filled = [
      for (final (index, value) in values.indexed)
        if (value != null) index,
    ];
    if (filled.isEmpty) return const SizedBox.shrink();
    final pointed = filled.contains(_pointed) ? _pointed : null;
    final inAxis = [
      for (final index in filled) values[index]!.toDouble(),
      if (band != null) ...[band.low, band.high],
      if (mark == DayMark.bars) 0.0,
    ];
    final found = widget.scale ?? chart.niceAxis(inAxis.reduce(min), inAxis.reduce(max));
    // Whole numbers only, unless the values have fractions themselves: half a step is not a thing.
    final axis = chart.Axis(found.low, found.high, [
      for (final tick in found.ticks)
        if (widget.scale != null || widget.digits > 0 || tick == tick.roundToDouble()) tick,
    ]);

    return LayoutBuilder(
      builder: (context, box) {
        final width = box.maxWidth;
        final x = chart.linearScale((0, _length), (_pad.left, width - _pad.right));
        final y = chart.linearScale((axis.low, axis.high), (height - _pad.bottom, _pad.top));
        double middleOf(int index) => x((index + 0.5) * every);

        void point(Offset at, {bool again = false}) {
          final nearest = filled[chart.nearestIndex([for (final index in filled) middleOf(index)], at.dx)];
          // A second tap on the same moment puts the number away.
          setState(() => _pointed = again && nearest == pointed ? null : nearest);
        }

        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                Semantics(
                  container: true,
                  image: true,
                  label: widget.label,
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    excludeFromSemantics: true,
                    onTapUp: (touch) => point(touch.localPosition, again: true),
                    onHorizontalDragUpdate: (touch) => point(touch.localPosition),
                    child: CustomPaint(
                      size: Size(width, height),
                      painter: _Painter(
                        chart: widget,
                        length: _length,
                        axis: axis,
                        x: x,
                        y: y,
                        pointed: pointed,
                        colors: context.colors,
                        text: context.tiny.copyWith(height: 1),
                        scaler: MediaQuery.textScalerOf(context),
                      ),
                    ),
                  ),
                ),
                if (pointed != null)
                  Positioned(
                    left: (middleOf(pointed) - 110).clamp(0, max(0, width - 220)),
                    width: min(220, width),
                    top: 0,
                    child: IgnorePointer(child: Center(child: _Readout(_timeOf(pointed), _valueOf(values[pointed]!)))),
                  ),
              ],
            ),
            const SizedBox(height: 4),
            Row(
              children: [
                Expanded(
                  child: Wrap(
                    spacing: 16,
                    runSpacing: 4,
                    children: [
                      for (final key in widget.keys) _Key(key.label, color: key.color),
                      if (band != null) _Key(widget.bandLabel, color: widget.color.withValues(alpha: 0.3)),
                      if (widget.spans.isNotEmpty) _Key(widget.spansLabel, color: context.colors.accented),
                      if (widget.moments.isNotEmpty) _Key(widget.momentsLabel, color: context.colors.muted, width: 2),
                    ],
                  ),
                ),
                Btn(
                  t(_table ? 'chart.hideTable' : 'chart.showTable'),
                  look: Look.link,
                  tone: Tone.neutral,
                  small: true,
                  onPressed: () => setState(() => _table = !_table),
                ),
              ],
            ),
            if (_table) _asTable(context),
          ],
        );
      },
    );
  }

  String _valueOf(num value) => widget.valueText?.call(value) ?? '${formatDecimal(value, widget.digits)} ${widget.unit}';

  /// A piece of a few seconds is a moment, and a day has a name.
  String _timeOf(int index) =>
      widget.every < 1 || widget.days ? widget.timeText(index * widget.every) : _span(index * widget.every, (index + 1) * widget.every);

  Widget _asTable(BuildContext context) {
    final DayChart(:values, :every, :tableEvery, :digits, :days) = widget;
    Widget cell(String text, {bool end = false, TextStyle? style}) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Text(
        text,
        style: style ?? context.small.copyWith(fontFeatures: tabular),
        textAlign: end ? TextAlign.end : TextAlign.start,
      ),
    );
    String between(Iterable<num> found) {
      final (low, high) = (found.reduce(min), found.reduce(max));
      return low == high ? formatDecimal(low, digits) : '${formatDecimal(low, digits)}–${formatDecimal(high, digits)}';
    }

    return ConstrainedBox(
      constraints: const BoxConstraints(maxHeight: 260),
      child: SingleChildScrollView(
        child: Table(
          border: TableBorder(horizontalInside: BorderSide(color: context.colors.border)),
          children: [
            TableRow(
              children: [
                cell(t(days ? 'chart.date' : 'chart.time'), style: context.smallMuted),
                cell(widget.unit, end: true, style: context.smallMuted),
              ],
            ),
            for (var from = 0; from < values.length; from += tableEvery)
              if (values.skip(from).take(tableEvery).nonNulls case final there when there.isNotEmpty)
                TableRow(
                  children: [cell(days ? widget.timeText(from * every) : _span(from * every, (from + tableEvery) * every)), cell(between(there), end: true)],
                ),
          ],
        ),
      ),
    );
  }
}

/// What a part of the chart stands for.
class _Key extends StatelessWidget {
  const _Key(this.label, {required this.color, this.width = 16});
  final String label;
  final Color color;
  final double width;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: 6,
    children: [
      Container(
        width: width,
        height: 10,
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(2)),
      ),
      Flexible(child: Text(label, style: context.tiny)),
    ],
  );
}

class _Readout extends StatelessWidget {
  const _Readout(this.time, this.value);
  final String time;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: c.background,
        border: Border.all(color: c.border),
        borderRadius: BorderRadius.circular(8),
        boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 8, offset: Offset(0, 2))],
      ),
      child: Semantics(
        liveRegion: true,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(time, style: context.tiny.copyWith(fontFeatures: tabular)),
            Text(
              value,
              style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: c.highlighted, fontFeatures: tabular),
            ),
          ],
        ),
      ),
    );
  }
}

class _Painter extends CustomPainter {
  const _Painter({
    required this.chart,
    required this.length,
    required this.axis,
    required this.x,
    required this.y,
    required this.pointed,
    required this.colors,
    required this.text,
    required this.scaler,
  });
  final DayChart chart;
  final double length;
  final Axis axis;
  final double Function(double minute) x;
  final double Function(double value) y;
  final int? pointed;
  final AppColors colors;
  final TextStyle text;
  final TextScaler scaler;

  /// Writes [words] so that [at] is at the given part of their width, centred in height.
  void _write(Canvas canvas, String words, Offset at, double anchor) {
    final painter = TextPainter(
      text: TextSpan(text: words, style: text),
      textDirection: TextDirection.ltr,
      textScaler: scaler.clamp(maxScaleFactor: 1.3),
    )..layout();
    painter.paint(canvas, at - Offset(painter.width * anchor, painter.height / 2));
    painter.dispose();
  }

  @override
  void paint(Canvas canvas, Size size) {
    final bottom = size.height - _pad.bottom;
    final DayChart(:values, :every, :mark, :color, :tickEvery) = chart;
    double middleOf(int index) => x((index + 0.5) * every);

    for (final (:from, :to) in chart.spans) {
      final left = x(from.toDouble());
      canvas.drawRect(Rect.fromLTRB(left, _pad.top, max(left + 2, x(to.toDouble())), bottom), Paint()..color = colors.accented);
    }
    if (chart.band case (:final low, :final high)) {
      canvas.drawRect(Rect.fromLTRB(_pad.left, y(high), size.width - _pad.right, max(y(high) + 2, y(low))), Paint()..color = color.withValues(alpha: 0.16));
    }
    final grid = Paint()
      ..color = colors.border
      ..strokeWidth = 1;
    for (final tick in axis.ticks) {
      canvas.drawLine(Offset(_pad.left, y(tick)), Offset(size.width - _pad.right, y(tick)), grid);
      _write(canvas, formatDecimal(tick, chart.digits), Offset(_pad.left - 8, y(tick)), 1);
    }
    final tickText = chart.tickText ?? chart.timeText;
    if (chart.days) {
      for (var index = 0; index < values.length; index++) {
        _write(canvas, tickText(index * every), Offset(middleOf(index), size.height - 10), 0.5);
      }
    }
    for (var minute = 0; !chart.days && minute <= length; minute += tickEvery) {
      final last = minute + tickEvery > length && length - minute < tickEvery / 3;
      _write(
        canvas,
        tickText(minute.toDouble()),
        Offset(x(minute.toDouble()), size.height - 10),
        minute == 0
            ? 0
            : last
            ? 1
            : 0.5,
      );
    }

    if (mark == DayMark.bars) {
      // Two pixels of the surface between neighbours, where there is room for that: the pieces of a
      // whole day are too many, and stand side by side.
      final room = x(every) - x(0);
      final wide = room >= 4 ? min(_maxBar, room - 2) : max(1.0, room);
      for (final (index, value) in values.indexed) {
        if (value == null || (value == 0 && chart.least == 0)) continue;
        final top = min(y(value.toDouble()), bottom - chart.least);
        final corner = Radius.circular(max(0, min(3, min(wide / 2, bottom - top))));
        final shown = chart.colorOf?.call(value) ?? color;
        canvas.drawRRect(
          RRect.fromLTRBAndCorners(middleOf(index) - wide / 2, top, middleOf(index) + wide / 2, bottom, topLeft: corner, topRight: corner),
          Paint()..color = pointed == null || pointed == index ? shown : shown.withValues(alpha: 0.55),
        );
      }
      return;
    }

    if (pointed case final pointed?) {
      canvas.drawLine(Offset(middleOf(pointed), _pad.top), Offset(middleOf(pointed), bottom), grid..color = colors.accented);
    }
    final path = Path();
    var drawing = false;
    for (final (index, value) in values.indexed) {
      if (value == null) {
        drawing = false;
        continue;
      }
      final at = Offset(middleOf(index), y(value.toDouble()));
      if (!drawing) path.moveTo(at.dx, at.dy);
      // Also right after a hole: a value with nothing on either side is a dot, with round line ends.
      path.lineTo(at.dx, at.dy);
      drawing = true;
    }
    canvas.drawPath(
      path,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeJoin = StrokeJoin.round
        ..strokeCap = StrokeCap.round,
    );
    for (final moment in chart.moments) {
      canvas.drawLine(
        Offset(x(moment), bottom - 10),
        Offset(x(moment), bottom),
        Paint()
          ..color = colors.muted
          ..strokeWidth = 2,
      );
    }
    if (pointed case final pointed?) {
      final at = Offset(middleOf(pointed), y(values[pointed]!.toDouble()));
      canvas
        ..drawCircle(at, 5.5, Paint()..color = colors.background)
        ..drawCircle(at, 4.5, Paint()..color = color);
    }
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
