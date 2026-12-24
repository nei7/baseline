import 'dart:math';

import 'package:flutter/material.dart';

import '../app/theme.dart';
import '../domain/chart.dart' as chart;
import '../domain/dates.dart';
import '../domain/words.dart';
import '../i18n/day_names.dart';
import '../i18n/texts.dart';
import 'basics.dart';
import 'chart_parts.dart';

enum Mark { line, dots }

class ChartSeries {
  const ChartSeries({required this.label, required this.color, required this.points, this.mark = Mark.line, this.plain = false, this.dashed = false});
  final String label;
  final Color color;
  final Mark mark;

  /// A line without a marker on each point: for a computed line drawn among measured dots.
  final bool plain;

  /// A broken line: for another source of the same thing, which has the same colour.
  final bool dashed;
  final List<DayValue> points;
}

const _pad = EdgeInsets.fromLTRB(44, 12, 14, 26);

/// Over this many days the same day comes round again, or nearly, and only the year tells which it is.
const _yearsFromDays = 300;

/// A small chart of values over days: lines, dots, or both. Colour only fills the marks; axis
/// labels, the legend and the numbers stay in the text colours. A tap, or a finger drawn along
/// the chart, shows the values of the nearest day, and the same data is there as a table.
class LineChart extends StatefulWidget {
  const LineChart(
    this.series, {
    super.key,
    required this.label,
    required this.unit,
    this.height = 220,
    this.digits = 1,
    this.range,
    this.weekly = false,
    this.band,
    this.bandLabel = '',
  });
  final List<ChartSeries> series;

  /// What the chart shows, for people who cannot see it.
  final String label;
  final String unit;
  final double height;
  final int digits;

  /// The ends of a scale that has its own, such as 1 to 5. Otherwise they follow the values.
  final (double, double)? range;

  /// Each point stands for the week that begins on its day.
  final bool weekly;

  /// The values that are usual, drawn as a band behind the lines, in the colour of the first of them.
  final ({double low, double high})? band;
  final String bandLabel;

  @override
  State<LineChart> createState() => _LineChartState();
}

class _LineChartState extends State<LineChart> {
  LocalDate? _pointed;
  bool _table = false;

  String _number(double value) => formatDecimal(value, widget.digits);

  /// A tick may lie between two values the chart would show, such as 7.25, and is not rounded to one of them.
  String _tickNumber(double tick) => formatDecimal(tick, max(widget.digits, 2));

  String _day(LocalDate date) => widget.weekly ? t('chart.week', {'date': dayMonthYear(date)}) : dayMonthYear(date);

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final points = [for (final series in widget.series) ...series.points];
    if (points.isEmpty) return const SizedBox.shrink();
    final dates = {for (final point in points) point.date}.toList()..sort();
    final pointed = dates.contains(_pointed) ? _pointed : null;

    return LayoutBuilder(
      builder: (context, box) {
        final width = box.maxWidth;
        final span = diffDays(dates.first, dates.last).toDouble();
        final values = [
          for (final point in points) point.value,
          if (widget.band case (:final low, :final high)) ...[low, high],
        ];
        final axis = widget.range == null
            ? chart.niceAxis(values.reduce(min), values.reduce(max))
            : chart.Axis(widget.range!.$1, widget.range!.$2, [for (var tick = widget.range!.$1; tick <= widget.range!.$2; tick++) tick]);
        final x = chart.linearScale((0, span), (_pad.left, width - _pad.right));
        final y = chart.linearScale((axis.low, axis.high), (widget.height - _pad.bottom, _pad.top));
        double xOf(LocalDate date) => x(diffDays(dates.first, date).toDouble());

        void point(Offset at, {bool again = false}) {
          final nearest = dates[chart.nearestIndex([...dates.map(xOf)], at.dx)];
          // A second tap on the same day puts the numbers away.
          setState(() => _pointed = again && nearest == pointed ? null : nearest);
        }

        final rows = [
          if (pointed != null)
            for (final series in widget.series)
              for (final point in series.points)
                if (point.date == pointed) (series: series, value: point.value),
        ];

        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                Semantics(
                  container: true,
                  image: true,
                  label: t('chart.summary', {'label': widget.label, 'from': dayMonthYear(dates.first), 'to': dayMonthYear(dates.last)}),
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    excludeFromSemantics: true,
                    onTapUp: (touch) => point(touch.localPosition, again: true),
                    onHorizontalDragUpdate: (touch) => point(touch.localPosition),
                    child: CustomPaint(
                      size: Size(width, widget.height),
                      painter: _Painter(
                        series: widget.series,
                        axis: axis,
                        x: xOf,
                        y: y,
                        ticks: [
                          if (span == 0)
                            (date: dates.first, anchor: 0.5)
                          else ...[
                            (date: dates.first, anchor: 0.0),
                            // The middle when there is something between.
                            if (span >= 4) (date: addDays(dates.first, (span / 2).round()), anchor: 0.5),
                            (date: dates.last, anchor: 1.0),
                          ],
                        ],
                        pointed: pointed,
                        band: widget.band,
                        number: _tickNumber,
                        day: span > _yearsFromDays ? monthYearShort : dayMonthShort,
                        colors: c,
                        text: chartTextOf(context),
                        scaler: MediaQuery.textScalerOf(context),
                      ),
                    ),
                  ),
                ),
                if (pointed != null)
                  Positioned(
                    left: (xOf(pointed) - 110).clamp(0, max(0, width - 220)),
                    width: min(220, width),
                    top: 0,
                    child: IgnorePointer(
                      child: Center(
                        child: Container(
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
                                Text(
                                  _day(pointed),
                                  style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
                                ),
                                for (final row in rows)
                                  Row(
                                    mainAxisSize: MainAxisSize.min,
                                    spacing: 6,
                                    children: [
                                      Dot(row.series.color, size: 8),
                                      Flexible(
                                        child: Text(
                                          '${row.series.label}: ${_number(row.value)} ${widget.unit}'.trim(),
                                          style: context.tiny.copyWith(color: c.text, fontFeatures: tabular),
                                        ),
                                      ),
                                    ],
                                  ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 4),
            ChartFoot(
              keys: [
                if (widget.band != null) ChartKey(widget.bandLabel, color: widget.series.first.color.withValues(alpha: 0.3)),
                if (widget.series.length > 1)
                  for (final series in widget.series)
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      spacing: 6,
                      children: [
                        if (series.mark == Mark.line)
                          Row(
                            spacing: 2,
                            children: [
                              for (var piece = 0; piece < (series.dashed ? 3 : 1); piece++)
                                Container(
                                  width: series.dashed ? 4 : 16,
                                  height: 2,
                                  decoration: BoxDecoration(color: series.color, borderRadius: BorderRadius.circular(1)),
                                ),
                            ],
                          )
                        else
                          Dot(series.color, size: 8),
                        // A tracker is called what the person called it, and that may be long.
                        Flexible(child: Text(series.label, style: context.tiny)),
                      ],
                    ),
              ],
              table: _table,
              onTable: () => setState(() => _table = !_table),
            ),
            if (_table) _asTable(context, dates),
          ],
        );
      },
    );
  }

  Widget _asTable(BuildContext context, List<LocalDate> dates) {
    Widget cell(String text, {bool end = false, TextStyle? style}) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Text(
        text,
        style: style ?? context.small.copyWith(fontFeatures: tabular),
        textAlign: end ? TextAlign.end : TextAlign.start,
      ),
    );
    final unit = widget.unit.isEmpty ? '' : ' (${widget.unit})';
    final byDate = [
      for (final series in widget.series) {for (final point in series.points) point.date: point.value},
    ];
    return ConstrainedBox(
      constraints: const BoxConstraints(maxHeight: 260),
      child: SingleChildScrollView(
        child: Table(
          columnWidths: const {0: FlexColumnWidth(1.4)},
          border: TableBorder(horizontalInside: BorderSide(color: context.colors.border)),
          children: [
            TableRow(
              children: [
                cell(t('chart.date'), style: context.smallMuted),
                for (final series in widget.series) cell('${series.label}$unit', end: true, style: context.smallMuted),
              ],
            ),
            for (final date in dates.reversed)
              TableRow(children: [cell(_day(date)), for (final values in byDate) cell(values[date] == null ? '–' : _number(values[date]!), end: true)]),
          ],
        ),
      ),
    );
  }
}

class _Painter extends CustomPainter {
  const _Painter({
    required this.series,
    required this.axis,
    required this.x,
    required this.y,
    required this.ticks,
    required this.pointed,
    required this.band,
    required this.number,
    required this.day,
    required this.colors,
    required this.text,
    required this.scaler,
  });
  final List<ChartSeries> series;
  final chart.Axis axis;
  final double Function(LocalDate date) x;
  final double Function(double value) y;
  final List<({LocalDate date, double anchor})> ticks;
  final LocalDate? pointed;
  final ({double low, double high})? band;
  final String Function(double value) number;
  final String Function(LocalDate date) day;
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
    if (band case (:final low, :final high) when series.isNotEmpty) {
      canvas.drawRect(
        Rect.fromLTRB(_pad.left, y(high), size.width - _pad.right, max(y(high) + 2, y(low))),
        Paint()..color = series.first.color.withValues(alpha: 0.16),
      );
    }
    final grid = Paint()
      ..color = colors.border
      ..strokeWidth = 1;
    for (final tick in axis.ticks) {
      canvas.drawLine(Offset(_pad.left, y(tick)), Offset(size.width - _pad.right, y(tick)), grid);
      _write(canvas, number(tick), Offset(_pad.left - 8, y(tick)), 1);
    }
    for (final tick in ticks) {
      _write(canvas, day(tick.date), Offset(x(tick.date), size.height - 10), tick.anchor);
    }
    if (pointed case final pointed?) {
      canvas.drawLine(Offset(x(pointed), _pad.top), Offset(x(pointed), size.height - _pad.bottom), grid..color = colors.accented);
    }

    for (final line in series) {
      final marks = [
        for (final point in [...line.points]..sort((a, b) => a.date.compareTo(b.date))) (date: point.date, at: Offset(x(point.date), y(point.value))),
      ];
      if (marks.isEmpty) continue;
      if (line.mark == Mark.line) {
        final path = Path()..moveTo(marks.first.at.dx, marks.first.at.dy);
        for (final mark in marks.skip(1)) {
          path.lineTo(mark.at.dx, mark.at.dy);
        }
        canvas.drawPath(
          line.dashed ? _inPieces(path) : path,
          Paint()
            ..color = line.color
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2
            ..strokeJoin = StrokeJoin.round
            ..strokeCap = StrokeCap.round,
        );
      }
      // A ring in the colour of the surface keeps marks apart where they overlap.
      if (line.mark == Mark.dots || (!line.plain && marks.length <= 24)) {
        for (final mark in marks) {
          final radius = mark.date == pointed ? 5.5 : 4.0;
          canvas
            ..drawCircle(mark.at, radius + 1, Paint()..color = colors.background)
            ..drawCircle(mark.at, radius, Paint()..color = line.color);
        }
      }
    }
  }

  static Path _inPieces(Path line) {
    final pieces = Path();
    for (final part in line.computeMetrics()) {
      for (var at = 0.0; at < part.length; at += 9) {
        pieces.addPath(part.extractPath(at, at + 4), Offset.zero);
      }
    }
    return pieces;
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
