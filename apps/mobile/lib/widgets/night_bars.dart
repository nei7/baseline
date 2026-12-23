import 'dart:math';

import 'package:flutter/material.dart';

import '../app/theme.dart';
import '../domain/chart.dart' as chart;
import '../domain/dates.dart';
import '../i18n/day_names.dart';
import '../i18n/texts.dart';
import 'basics.dart';
import 'chart_parts.dart';

enum BarsKind { stacked, hanging }

/// One bar: the day it stands for, its parts (from the bottom up when they stand on one another), and
/// what it says in words, a text for each column.
typedef NightBar = ({LocalDate date, List<({Color color, double low, double high})> parts, List<String> cells});

/// What a text of a bar is called, and the colour of the part it names, when it names one.
typedef BarColumn = ({String label, Color? color});

const _pad = EdgeInsets.fromLTRB(44, 12, 14, 26);

/// A bar for each night, or for each week: in parts that stand on one another from the bottom up, or
/// hanging between two values on an axis that runs downwards, as the hours of a night do. Colour only
/// fills the marks, as in LineChart. A tap, or a finger drawn along the chart, shows what the nearest
/// bar stands for, and the same is there as a table.
class NightBars extends StatefulWidget {
  const NightBars(
    this.bars, {
    super.key,
    required this.columns,
    required this.axis,
    required this.tickText,
    required this.kind,
    required this.label,
    this.from,
    this.to,
    this.weekly = false,
    this.bands = const [],
    this.bandsLabel = '',
    this.bandColor,
    this.keys = const [],
    this.height = 200,
  });
  final List<NightBar> bars;
  final List<BarColumn> columns;
  final chart.Axis axis;
  final String Function(double tick) tickText;
  final BarsKind kind;

  /// What the chart shows, for people who cannot see it.
  final String label;

  /// The first and the last day of the axis. Left out, they are those of the bars.
  final LocalDate? from;
  final LocalDate? to;

  /// Each bar stands for the week that begins on its day.
  final bool weekly;

  /// Values that are usual, drawn as bands behind the bars.
  final List<({double low, double high})> bands;
  final String bandsLabel;
  final Color? bandColor;

  /// What the colours of the bars stand for, where a colour is a step of a scale and not a column.
  final List<({String label, Color color})> keys;
  final double height;

  @override
  State<NightBars> createState() => _NightBarsState();
}

class _NightBarsState extends State<NightBars> {
  LocalDate? _pointed;
  bool _table = false;

  @override
  Widget build(BuildContext context) {
    final NightBars(:bars, :columns, :axis, :kind, :weekly, :bands, :height) = widget;
    if (bars.isEmpty) return const SizedBox.shrink();
    final c = context.colors;
    final first = widget.from ?? bars.first.date;
    final last = widget.to ?? bars.last.date;
    final every = weekly ? 7 : 1;
    final span = diffDays(first, last);
    final pointed = bars.where((bar) => bar.date == _pointed).firstOrNull;
    final bandColor = widget.bandColor ?? c.accented;

    final longSpan = first.substring(0, 4) != last.substring(0, 4);
    String shortDate(LocalDate date) => longSpan ? dayMonthYearShort(date) : dayMonthShort(date);
    String barDate(LocalDate date) => weekly ? t('chart.week', {'date': dayMonthYear(date)}) : dayMonthYear(date);

    final text = chartTextOf(context);
    final scaler = MediaQuery.textScalerOf(context);
    // The left side has room for the widest number of the axis.
    final left = max(_pad.left, axis.ticks.map((tick) => chartTextWidth(widget.tickText(tick), text, scaler)).fold(0.0, max) + 12);

    return LayoutBuilder(
      builder: (context, box) {
        final width = box.maxWidth;
        final bottom = height - _pad.bottom;
        // The room of one bar, and the bar in it: thin, with two pixels of the surface to the next one.
        final slot = (width - left - _pad.right) / ((span / every).round() + 1);
        final wide = max(1.5, min(24.0, slot - 2));
        double middleOf(LocalDate date) => left + (diffDays(first, date) / every + 0.5) * slot;
        final y = chart.linearScale((axis.low, axis.high), kind == BarsKind.hanging ? (_pad.top, bottom) : (bottom, _pad.top));

        void point(Offset touch, {bool again = false}) {
          final nearest = bars[chart.nearestIndex([for (final bar in bars) middleOf(bar.date)], touch.dx)].date;
          // A second tap on the same bar puts the numbers away.
          setState(() => _pointed = again && nearest == pointed?.date ? null : nearest);
        }

        // Dates under the axis: both ends, and the middle when there is room and something between.
        final middle = addDays(first, (span / every / 2).round() * every);
        final dateTicks = span == 0
            ? [(text: shortDate(first), x: middleOf(first), anchor: 0.5)]
            : [
                (text: shortDate(first), x: left, anchor: 0.0),
                if (span >= 4 * every && width >= 300) (text: shortDate(middle), x: middleOf(middle), anchor: 0.5),
                (text: shortDate(last), x: width - _pad.right, anchor: 1.0),
              ];
        final keys = [
          for (final column in columns)
            if (column.color != null) column,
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
                  label: t('chart.summary', {'label': widget.label, 'from': dayMonthYear(first), 'to': dayMonthYear(last)}),
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    excludeFromSemantics: true,
                    onTapUp: (touch) => point(touch.localPosition, again: true),
                    onHorizontalDragUpdate: (touch) => point(touch.localPosition),
                    child: CustomPaint(
                      size: Size(width, height),
                      painter: _Painter(
                        bars: [
                          for (final bar in bars)
                            (left: middleOf(bar.date) - wide / 2, pieces: _piecesOf(bar, y), faded: pointed != null && pointed.date != bar.date),
                        ],
                        wide: wide,
                        kind: kind,
                        left: left,
                        bands: [for (final band in bands) (top: min(y(band.low), y(band.high)), tall: max(2.0, (y(band.high) - y(band.low)).abs()))],
                        bandColor: bandColor,
                        ticks: [for (final tick in axis.ticks) (y: y(tick), text: widget.tickText(tick))],
                        dateTicks: dateTicks,
                        colors: c,
                        text: text,
                        scaler: scaler,
                      ),
                    ),
                  ),
                ),
                if (pointed != null)
                  // Next to the bar and not on it: on the side that has more room.
                  Positioned(
                    top: 0,
                    left: middleOf(pointed.date) < width / 2 ? middleOf(pointed.date) + wide / 2 + 8 : 0,
                    right: middleOf(pointed.date) < width / 2 ? 0 : width - middleOf(pointed.date) + wide / 2 + 8,
                    child: IgnorePointer(
                      child: Align(
                        alignment: middleOf(pointed.date) < width / 2 ? Alignment.topLeft : Alignment.topRight,
                        child: ChartReadout([
                          Text(
                            barDate(pointed.date),
                            style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
                          ),
                          for (final (index, column) in columns.indexed)
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              spacing: 6,
                              children: [
                                if (column.color case final color?) Dot(color, size: 8),
                                Flexible(
                                  child: Text(
                                    '${column.label}: ${pointed.cells.elementAtOrNull(index) ?? ''}',
                                    style: context.tiny.copyWith(color: c.text, fontFeatures: tabular),
                                  ),
                                ),
                              ],
                            ),
                        ]),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 4),
            ChartFoot(
              keys: [
                if (keys.length > 1)
                  for (final key in keys) ChartKey(key.label, color: key.color!),
                for (final key in widget.keys) ChartKey(key.label, color: key.color),
                if (bands.isNotEmpty) ChartKey(widget.bandsLabel, color: bandColor.withValues(alpha: 0.3)),
              ],
              table: _table,
              onTable: () => setState(() => _table = !_table),
            ),
            if (_table) _asTable(context, width, shortDate),
          ],
        );
      },
    );
  }

  /// The parts of a bar as they are drawn: from where, and how tall.
  List<({Color color, double top, double tall})> _piecesOf(NightBar bar, double Function(double value) y) {
    final hanging = widget.kind == BarsKind.hanging;
    final pieces = <({Color color, double top, double tall})>[];
    for (final part in bar.parts) {
      if (!(part.high > part.low)) continue;
      final (a, b) = (y(part.low), y(part.high));
      final (top, foot) = (min(a, b), max(a, b));
      // Two pixels of the surface between a part and the one it stands on, and no part too thin to see.
      final base = hanging || pieces.isEmpty ? foot : foot - 2;
      pieces.add((color: part.color, top: min(top, base - 1), tall: max(hanging ? 2.0 : 1.0, base - top)));
    }
    return pieces;
  }

  /// A table of more than two numbers a row fits a phone only in smaller letters, and moves sideways when even that is too wide.
  Widget _asTable(BuildContext context, double width, String Function(LocalDate date) shortDate) {
    final tight = widget.columns.length > 2;
    return ConstrainedBox(
      constraints: const BoxConstraints(maxHeight: 260),
      child: SingleChildScrollView(
        child: SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: ConstrainedBox(
            constraints: BoxConstraints(minWidth: width),
            child: Table(
              defaultColumnWidth: const IntrinsicColumnWidth(flex: 1),
              border: TableBorder(horizontalInside: BorderSide(color: context.colors.border)),
              children: [
                TableRow(
                  children: [
                    ChartCell(t(widget.weekly ? 'chart.weekFrom' : 'chart.date'), head: true, tight: tight),
                    for (final column in widget.columns) ChartCell(column.label, head: true, end: true, tight: tight),
                  ],
                ),
                for (final bar in widget.bars.reversed)
                  TableRow(
                    children: [
                      ChartCell(shortDate(bar.date), tight: tight),
                      for (final cell in bar.cells) ChartCell(cell, end: true, tight: tight),
                    ],
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _Painter extends CustomPainter {
  const _Painter({
    required this.bars,
    required this.wide,
    required this.kind,
    required this.left,
    required this.bands,
    required this.bandColor,
    required this.ticks,
    required this.dateTicks,
    required this.colors,
    required this.text,
    required this.scaler,
  });
  final List<({double left, List<({Color color, double top, double tall})> pieces, bool faded})> bars;
  final double wide;
  final BarsKind kind;
  final double left;
  final List<({double top, double tall})> bands;
  final Color bandColor;
  final List<({double y, String text})> ticks;
  final List<({String text, double x, double anchor})> dateTicks;
  final AppColors colors;
  final TextStyle text;
  final TextScaler scaler;

  @override
  void paint(Canvas canvas, Size size) {
    final right = size.width - _pad.right;
    for (final band in bands) {
      canvas.drawRect(Rect.fromLTWH(left, band.top, right - left, band.tall), Paint()..color = bandColor.withValues(alpha: 0.16));
    }
    final grid = Paint()
      ..color = colors.border
      ..strokeWidth = 1;
    for (final tick in ticks) {
      canvas.drawLine(Offset(left, tick.y), Offset(right, tick.y), grid);
      writeOnChart(canvas, tick.text, Offset(left - 8, tick.y), 1, text, scaler);
    }
    for (final tick in dateTicks) {
      writeOnChart(canvas, tick.text, Offset(tick.x, size.height - 10), tick.anchor, text, scaler);
    }

    for (final bar in bars) {
      for (final (index, piece) in bar.pieces.indexed) {
        final box = Rect.fromLTWH(bar.left, piece.top, wide, piece.tall);
        final paint = Paint()..color = bar.faded ? piece.color.withValues(alpha: 0.55) : piece.color;
        if (kind == BarsKind.hanging) {
          canvas.drawRRect(RRect.fromRectAndRadius(box, Radius.circular(min(3, wide / 2))), paint);
        } else if (index == bar.pieces.length - 1) {
          // Only the upper end of the whole bar is round.
          final corner = Radius.circular(max(0, min(3, min(wide / 2, piece.tall))));
          canvas.drawRRect(RRect.fromRectAndCorners(box, topLeft: corner, topRight: corner), paint);
        } else {
          canvas.drawRect(box, paint);
        }
      }
    }
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
