import 'dart:math';

import 'package:flutter/material.dart';

import '../api/schema.g.dart';
import '../app/theme.dart';
import '../domain/basics.dart';
import '../domain/chart.dart' as chart;
import '../domain/time_view.dart';
import '../i18n/texts.dart';
import 'chart_parts.dart';

/// The least room for the line a row is named on, the height of its marks, the height of a row of
/// columns, the room between rows, and the line of the hours.
const _name = 18.0;
const _mark = 14.0;
const _columns = 32.0;
const _between = 8.0;
const _hours = 22.0;

/// A look at the phone is thinner than a pixel, and still has to be seen. What is in outline needs room for its inside.
const _thin = 1.5;
const _hollow = 5.0;

/// Room for an hour under the axis.
const _tick = 44.0;

/// How many pixels from the moment a thing may lie and still be meant: a finger is wider than a minute of the axis.
const _reach = 6.0;

/// Room between the box and the row it is about.
const _apart = 4.0;

/// The words that the rules of the page „Czas” name, as text: the message under the key, with what goes into it.
String sayTime(TimeWords words) => t(words.key, words.named, words.count);

typedef _Lane = ({TimeRow row, double top, double bottom, TimeMark mark, String name, Color color});

/// One day on the clock, from midnight to midnight: a row for each thing the day has, all on the same
/// hours. A row is named on the line above its marks, so its colour is never the only sign of what it
/// is. Colour only fills the marks, as in LineChart. A tap, or a finger drawn along the chart, shows
/// what the day had at that moment, and the same is there as tables.
class DayTimeline extends StatefulWidget {
  const DayTimeline({super.key, required this.day, required this.next, required this.label});
  final TimeDay day;

  /// The day after, when it is known: its night began on the evening of this one.
  final TimeDay? next;

  /// What the chart shows, for people who cannot see it.
  final String label;

  @override
  State<DayTimeline> createState() => _DayTimelineState();
}

class _DayTimelineState extends State<DayTimeline> {
  /// The moment that was touched, in seconds since midnight, and how far down the chart the finger was.
  double? _pointed;
  double _down = 0;
  bool _table = false;

  @override
  void didUpdateWidget(DayTimeline old) {
    super.didUpdateWidget(old);
    // Another day has other things at the same hour.
    if (old.day.date != widget.day.date) _pointed = null;
  }

  /// What a line says after the name of its row: when a stretch was, or what was counted in the hour.
  static String _lineText(TimeReadoutLine line) {
    final (row: _, :label, :done, :span, :amount, :unlocks) = line;
    if (amount == null) return [if (label != null && label.isNotEmpty) label, span, if (done) t('time.done')].join(', ');
    return '${[
      amount,
      if (unlocks != null) t('time.unlocks', {'n': unlocks}, unlocks),
    ].join(', ')} ($span)';
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final day = widget.day;
    final rows = timeRows(day, widget.next);
    if (rows.isEmpty) return const SizedBox.shrink();

    final scaler = MediaQuery.textScalerOf(context);
    // The names are text of the page and grow with its letters. The hours are written on the chart, and grow only as far as they fit.
    final nameTall = max(_name, scaler.scale(context.tiny.fontSize!) * context.tiny.height! + 2);
    final grown = clampNum(scaler.scale(10) / 10, 1.0, chartTextScale);
    Color colorOf(TimeRowKind kind) => switch (rowTones[kind]!) {
      TimeTone.mind => c.mind,
      TimeTone.strength => c.strength,
      TimeTone.organisation => c.organisation,
      // What belongs to no area has a tone of the text.
      TimeTone.neutral => c.muted,
    };

    // Where each row is, from the top.
    final lanes = <_Lane>[];
    var at = 0.0;
    for (final row in rows) {
      final mark = rowMarks[row.kind]!;
      final top = at + nameTall;
      final bottom = top + (mark == TimeMark.columns ? _columns : _mark);
      at = bottom + _between;
      lanes.add((row: row, top: top, bottom: bottom, mark: mark, name: sayTime(rowName(row.kind, row.project)), color: colorOf(row.kind)));
    }
    final plotBottom = lanes.last.bottom;
    final height = plotBottom + _hours * grown;
    final summary = [widget.label, for (final lane in lanes) lane.row.total == null ? lane.name : '${lane.name}, ${lane.row.total}'].join('. ');
    // The row a finger is on: the last one that begins above it, with its name.
    _Lane laneAt(double down) => lanes.lastWhere((lane) => down >= lane.top - nameTall, orElse: () => lanes.first);

    return LayoutBuilder(
      builder: (context, box) {
        final width = box.maxWidth;
        final x = chart.linearScale((0, daySec.toDouble()), (0, width));
        final pointed = _pointed;

        void point(Offset touch, {bool again = false}) {
          final dx = touch.dx.clamp(0.0, width);
          // A second tap on the same moment of the same row puts the box away.
          final same = again && pointed != null && (x(pointed) - dx).abs() < 12 && laneAt(touch.dy) == laneAt(_down);
          setState(() {
            _pointed = same ? null : dx / width * daySec;
            _down = touch.dy;
          });
        }

        final stretches = stretchTable(rows);
        final hours = hourTable(day);
        final hourHead = [
          t('chart.time'),
          if (day.screen != null) ...[t('time.rows.screen'), t('time.chart.unlocks')],
          if (day.steps != null) t('time.rows.steps'),
        ];

        return Stack(
          clipBehavior: Clip.none,
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Semantics(
                  container: true,
                  image: true,
                  label: summary,
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    excludeFromSemantics: true,
                    onTapUp: (touch) => point(touch.localPosition, again: true),
                    onHorizontalDragUpdate: (touch) => point(touch.localPosition),
                    child: Stack(
                      children: [
                        CustomPaint(
                          size: Size(width, height),
                          painter: _Painter(
                            lanes: lanes,
                            x: x,
                            ticks: [
                              for (final hour in dayTicks((width / (_tick * grown)).floor()))
                                (
                                  x: x(hour * hourSec.toDouble()),
                                  label: clockOf(hour * hourSec),
                                  anchor: hour == 0
                                      ? 0.0
                                      : hour == 24
                                      ? 1.0
                                      : 0.5,
                                ),
                            ],
                            plotBottom: plotBottom,
                            pointed: pointed == null ? null : x(pointed),
                            colors: c,
                            text: chartTextOf(context),
                            scaler: scaler,
                          ),
                        ),
                        // The names are text of the page, so a long one is cut and not drawn over its neighbour. The chart says them in its label.
                        for (final lane in lanes)
                          Positioned(
                            top: lane.top - nameTall,
                            left: 0,
                            right: 0,
                            height: nameTall,
                            child: ExcludeSemantics(
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                spacing: 12,
                                children: [
                                  Expanded(
                                    child: Text(lane.name, style: context.tiny, maxLines: 1, overflow: TextOverflow.ellipsis),
                                  ),
                                  if (lane.row.total case final total?)
                                    Text(
                                      total,
                                      style: context.tiny.copyWith(color: c.highlighted, fontFeatures: tabular),
                                      maxLines: 1,
                                    ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 4),
                ChartFoot(
                  keys: [if (lanes.any((lane) => lane.row.unreadFrom != null)) ChartKey(t('time.chart.unread'), color: c.accented)],
                  table: _table,
                  onTable: () => setState(() => _table = !_table),
                ),
                if (_table) ...[
                  if (stretches.isNotEmpty)
                    _TableOf(
                      [t('chart.time'), t('time.chart.what'), t('time.chart.length')],
                      [
                        for (final (:row, :label, :done, :span, :length) in stretches)
                          [
                            span,
                            [
                              [lanes[row].name, if (label != null && label.isNotEmpty) label].join(': '),
                              if (done) t('time.done'),
                            ].join(', '),
                            length ?? '–',
                          ],
                      ],
                      numbers: 1,
                      wide: 1,
                    ),
                  if (hours.isNotEmpty)
                    Padding(
                      padding: EdgeInsets.only(top: stretches.isEmpty ? 0 : 12),
                      child: _TableOf(hourHead, [
                        for (final (:span, :screen, :unlocks, :steps) in hours)
                          [
                            span,
                            if (day.screen != null) ...[screen ?? '–', unlocks == null ? '–' : '$unlocks'],
                            if (day.steps != null) steps ?? '–',
                          ],
                      ], numbers: hourHead.length - 1),
                    ),
                ],
              ],
            ),
            if (pointed != null)
              // Over everything under the chart as well: for a row near the top the box stands below it.
              Positioned.fill(
                child: IgnorePointer(
                  child: CustomSingleChildLayout(
                    delegate: _Over(x: x(pointed), share: pointed / daySec, above: laneAt(_down).top - nameTall - _apart, below: laneAt(_down).bottom + _apart),
                    child: ChartReadout([
                      Text(clockOf(pointed), style: context.tiny.copyWith(fontFeatures: tabular)),
                      for (final line in timeAt(rows, day, pointed, _reach / width * daySec))
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          spacing: 6,
                          children: [
                            _Sign(lanes[line.row].color, hollow: lanes[line.row].mark == TimeMark.outlined),
                            Flexible(
                              child: Text.rich(
                                TextSpan(
                                  text: '${lanes[line.row].name}: ',
                                  children: [
                                    TextSpan(
                                      text: _lineText(line),
                                      style: TextStyle(fontWeight: FontWeight.w500, color: c.highlighted),
                                    ),
                                  ],
                                ),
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
        );
      },
    );
  }
}

/// Puts the box that says what was touched over the name of the row the finger is on, as over a
/// finger, and under the marks of that row where there is no room above. It slides with the moment
/// from one edge to the other, so it never leaves the chart sideways.
class _Over extends SingleChildLayoutDelegate {
  const _Over({required this.x, required this.share, required this.above, required this.below});
  final double x;

  /// How far through the day the moment is, from 0 to 1.
  final double share;

  /// Where the bottom of the box is when it stands above the row, and where its top is when it stands below.
  final double above;
  final double below;

  @override
  BoxConstraints getConstraintsForChild(BoxConstraints constraints) => BoxConstraints(maxWidth: constraints.maxWidth);

  @override
  Offset getPositionForChild(Size size, Size childSize) =>
      Offset(x - share * childSize.width, above - childSize.height >= 0 ? above - childSize.height : below);

  @override
  bool shouldRelayout(_Over old) => old.x != x || old.share != share || old.above != above || old.below != below;
}

/// The sign of a row next to its name in the box: filled, or in outline like its marks.
class _Sign extends StatelessWidget {
  const _Sign(this.color, {required this.hollow});
  final Color color;
  final bool hollow;

  @override
  Widget build(BuildContext context) => Container(
    width: 8,
    height: 8,
    decoration: BoxDecoration(
      shape: BoxShape.circle,
      color: hollow ? null : color,
      border: hollow ? Border.all(color: color, width: 1.5) : null,
    ),
  );
}

/// A table that says the same as the chart. The last [numbers] columns stand at the end of theirs.
/// With [wide] one column takes the room the others leave; without it, a table of many columns is
/// in smaller letters and moves sideways when even that is too wide.
class _TableOf extends StatelessWidget {
  const _TableOf(this.head, this.rows, {required this.numbers, this.wide});
  final List<String> head;
  final List<List<String>> rows;
  final int numbers;
  final int? wide;

  @override
  Widget build(BuildContext context) {
    final tight = wide == null && head.length > 3;
    bool end(int index) => index >= head.length - numbers;
    Widget table() => Table(
      defaultColumnWidth: const IntrinsicColumnWidth(flex: 1),
      columnWidths: {if (wide case final column?) column: const FlexColumnWidth()},
      defaultVerticalAlignment: TableCellVerticalAlignment.middle,
      border: TableBorder(horizontalInside: BorderSide(color: context.colors.border)),
      children: [
        TableRow(
          children: [for (final (index, words) in head.indexed) ChartCell(words, head: true, end: end(index), tight: tight)],
        ),
        for (final row in rows)
          TableRow(
            children: [for (final (index, words) in row.indexed) ChartCell(words, end: end(index), tight: tight)],
          ),
      ],
    );
    return ConstrainedBox(
      constraints: const BoxConstraints(maxHeight: 260),
      child: SingleChildScrollView(
        child: wide != null
            ? table()
            : LayoutBuilder(
                builder: (context, box) => SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: ConstrainedBox(
                    constraints: BoxConstraints(minWidth: box.maxWidth),
                    child: table(),
                  ),
                ),
              ),
      ),
    );
  }
}

class _Painter extends CustomPainter {
  const _Painter({
    required this.lanes,
    required this.x,
    required this.ticks,
    required this.plotBottom,
    required this.pointed,
    required this.colors,
    required this.text,
    required this.scaler,
  });
  final List<_Lane> lanes;
  final double Function(double second) x;

  /// The hours the axis names. The first and the last are its ends.
  final List<({double x, String label, double anchor})> ticks;
  final double plotBottom;
  final double? pointed;
  final AppColors colors;
  final TextStyle text;
  final TextScaler scaler;

  @override
  void paint(Canvas canvas, Size size) {
    // In the colour of the page: a line then shows on a row and on its part without a reading alike.
    final hourLine = Paint()
      ..color = colors.background
      ..strokeWidth = 1;
    final hour = x(hourSec.toDouble()) - x(0);

    for (final (:row, :top, :bottom, :mark, name: _, :color) in lanes) {
      final lane = Rect.fromLTRB(0, top, size.width, bottom);
      canvas.drawRRect(RRect.fromRectAndRadius(lane, const Radius.circular(2)), Paint()..color = colors.elevated);
      if (row.unreadFrom case final from?) {
        canvas.drawRRect(
          RRect.fromRectAndRadius(Rect.fromLTRB(x(from.toDouble()), top, size.width, bottom), const Radius.circular(2)),
          Paint()..color = colors.accented,
        );
      }
      // The hours, through every row.
      for (final tick in ticks.skip(1).take(max(0, ticks.length - 2))) {
        canvas.drawLine(Offset(tick.x, top), Offset(tick.x, bottom), hourLine);
      }

      final fill = Paint()..color = color;
      final outline = Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5;
      final inside = Paint()..color = colors.background;
      for (final (:from, :to, label: _, done: _) in row.stretches) {
        final left = x(from.toDouble());
        final wide = max(mark == TimeMark.outlined ? _hollow : _thin, x(to.toDouble()) - left);
        if (mark == TimeMark.outlined) {
          final box = RRect.fromRectAndRadius(Rect.fromLTWH(left + 0.75, top + 0.75, wide - 1.5, _mark - 1.5), const Radius.circular(2));
          canvas
            ..drawRRect(box, inside)
            ..drawRRect(box, outline);
        } else {
          canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(left, top, wide, _mark), Radius.circular(min(2, wide / 2))), fill);
        }
      }
      for (final (:at, label: _, done: _) in row.points) {
        final middle = Offset(x(at.toDouble()), (top + bottom) / 2);
        canvas
          ..drawCircle(middle, 3.5, inside)
          ..drawCircle(middle, 3.5, outline);
      }
      // The tallest column fills its row: the columns of a day are compared with each other, not with another day.
      final most = row.hours.fold(1, (most, value) => max(most, value ?? 0));
      final y = chart.linearScale((0, most.toDouble()), (bottom, top + 2));
      for (final (index, value) in row.hours.indexed) {
        if (value == null || value == 0) continue;
        final column = Rect.fromLTRB(x(index * hourSec.toDouble()) + 1, y(value.toDouble()), x(index * hourSec.toDouble()) + hour - 1, bottom);
        final corner = Radius.circular(clampNum(min(column.width / 2, column.height), 0.0, 3.0));
        canvas.drawRRect(RRect.fromRectAndCorners(column, topLeft: corner, topRight: corner), fill);
      }
    }

    for (final tick in ticks) {
      writeOnChart(canvas, tick.label, Offset(tick.x, (plotBottom + size.height) / 2 + 2), tick.anchor, text, scaler);
    }

    if (pointed case final at?) {
      canvas.drawLine(
        Offset(at, lanes.first.top),
        Offset(at, plotBottom),
        Paint()
          ..color = colors.muted
          ..strokeWidth = 1,
      );
    }
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
