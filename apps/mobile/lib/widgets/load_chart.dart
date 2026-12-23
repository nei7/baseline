import 'dart:math';

import 'package:flutter/material.dart' hide Axis;

import '../api/schema.g.dart';
import '../app/theme.dart';
import '../domain/chart.dart' as chart;
import '../domain/chart.dart' show Axis;
import '../domain/dates.dart';
import '../domain/load.dart';
import '../domain/scores.dart';
import '../domain/words.dart';
import '../i18n/day_names.dart';
import '../i18n/texts.dart';
import 'basics.dart';

const _pad = EdgeInsets.fromLTRB(44, 14, 14, 26);

/// A bar is never lower than this, so that a quiet day is told from one without a pulse.
const _least = 3.0;

/// The line of a bar that is only outlined.
const _line = 1.5;

/// A day with a bar: its number, the band of the scale it is in, when it is on the scale, and for how
/// long its pulse was measured.
typedef _Mark = ({LocalDate date, int index, double value, StrainBand? band, double measuredMin, bool whole});

/// The load of each of some days as a bar, with what is usual for the person as a band behind them.
/// On the scale of 0 to 21 a bar has the colour of its band, a step of one hue, and the word of the
/// band stands next to its number wherever the number is written.
/// A day measured for less than a whole one has a bar that is only outlined: its number is as it is,
/// and may be lower than the day was. Colour only fills the marks, as in DayChart. A tap, or a finger
/// drawn along the chart, shows the number of the nearest day and how long it was measured, and the
/// same is there as a table.
class LoadChart extends StatefulWidget {
  const LoadChart(
    this.days, {
    super.key,
    required this.from,
    required this.to,
    required this.usual,
    required this.color,
    required this.label,
    this.scaled = false,
    this.height = 200,
  });

  /// The days with a pulse. One without a number has no bar and a dash in the table.
  final List<LoadDay> days;
  final LocalDate from;
  final LocalDate to;
  final LoadRange? usual;
  final Color color;

  /// What the chart shows, for people who cannot see it.
  final String label;

  /// Whether the days are shown on the scale of 0 to 21, and not as the sums the scale is made from.
  /// Then [usual] is on that scale too.
  final bool scaled;
  final double height;

  @override
  State<LoadChart> createState() => _LoadChartState();
}

class _LoadChartState extends State<LoadChart> {
  LocalDate? _pointed;
  bool _table = false;

  static String _measured(double minutes) => formatMinutes(minutes.round());

  /// The scale never changes, so that a day looks the same whatever the days around it were.
  static final _scale = Axis(0, strainMost.toDouble(), [for (var tick = 0; tick <= strainMost; tick += 7) tick.toDouble()]);

  List<_Mark> _marks() {
    final LoadChart(:days, :from, :to, :scaled) = widget;
    if (!scaled) {
      return [
        for (final bar in loadBars(days, from, to))
          (date: bar.date, index: bar.index, value: bar.load, band: null, measuredMin: bar.measuredMin, whole: bar.whole),
      ];
    }
    return [
      for (final LoadDay(:date, :strain, :strainBand, :measuredMin, :whole) in days)
        if (strain != null && date >= from && date <= to)
          (date: date, index: diffDays(from, date), value: strain, band: strainBand, measuredMin: measuredMin, whole: whole),
    ];
  }

  /// A number of the chart in words: on the scale with one decimal place, and with the word of its band.
  static String _valueText(double value, StrainBand? band, {required bool scaled}) =>
      !scaled ? amountText(value) : [formatDecimal(value, 1), if (band != null) t('scores.bands.strain.${band.wire}')].join(', ');

  @override
  Widget build(BuildContext context) {
    final LoadChart(:from, :to, :usual, :color, :height, :scaled) = widget;
    final marks = _marks();
    final count = diffDays(from, to) + 1;
    final axis = scaled ? _scale : chart.niceAxis(0, [1.0, usual?.high ?? 0.0, for (final mark in marks) mark.value].reduce(max), 5);
    final pointed = marks.where((mark) => mark.date == _pointed).firstOrNull;
    final partial = marks.any((mark) => !mark.whole);
    final zones = context.colors.zones;
    // The bands some day is in, in their order.
    final bands = [
      for (final band in StrainBand.values)
        if (marks.any((mark) => mark.band == band)) band,
    ];

    return LayoutBuilder(
      builder: (context, box) {
        final width = box.maxWidth;
        final x = chart.linearScale((0, count.toDouble()), (_pad.left, width - _pad.right));
        final y = chart.linearScale((axis.low, axis.high), (height - _pad.bottom, _pad.top));
        double middleOf(int index) => x(index + 0.5);

        void point(Offset at, {bool again = false}) {
          if (marks.isEmpty) return;
          final nearest = marks[chart.nearestIndex([for (final mark in marks) middleOf(mark.index)], at.dx)].date;
          // A second tap on the same day puts the numbers away.
          setState(() => _pointed = again && nearest == pointed?.date ? null : nearest);
        }

        // The numbers of a day stay over the bars, clear of those of the axis.
        final room = max(0.0, min(220.0, width - _pad.horizontal));

        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Stack(
              clipBehavior: Clip.none,
              children: [
                Semantics(
                  container: true,
                  image: true,
                  label: t('chart.summary', {'label': widget.label, 'from': dayMonthYear(from), 'to': dayMonthYear(to)}),
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    excludeFromSemantics: true,
                    onTapUp: (touch) => point(touch.localPosition, again: true),
                    onHorizontalDragUpdate: (touch) => point(touch.localPosition),
                    child: CustomPaint(
                      size: Size(width, height),
                      painter: _Painter(
                        marks: marks,
                        count: count,
                        from: from,
                        to: to,
                        usual: usual,
                        color: color,
                        zones: zones,
                        axis: axis,
                        x: x,
                        y: y,
                        pointed: pointed?.date,
                        colors: context.colors,
                        text: context.tiny.copyWith(height: 1),
                        scaler: MediaQuery.textScalerOf(context),
                      ),
                    ),
                  ),
                ),
                if (pointed != null)
                  Positioned(
                    left: (middleOf(pointed.index) - room / 2).clamp(_pad.left, max(_pad.left, width - _pad.right - room)),
                    width: room,
                    top: 0,
                    child: IgnorePointer(
                      child: Center(child: _Readout(pointed, scaled: scaled)),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 4),
            if (usual != null || partial || bands.isNotEmpty)
              Wrap(
                spacing: 16,
                runSpacing: 4,
                children: [
                  for (final band in bands) _Key(t('scores.bands.strain.${band.wire}'), fill: zones[band.index]),
                  if (usual != null) _Key(t('signals.load.usual'), fill: color.withValues(alpha: 0.3)),
                  if (partial) _Key(t('signals.load.days.partial', {'hours': wholeDayMin ~/ 60}), line: color),
                ],
              ),
            Align(
              alignment: Alignment.centerRight,
              child: Btn(
                t(_table ? 'chart.hideTable' : 'chart.showTable'),
                look: Look.link,
                tone: Tone.neutral,
                small: true,
                onPressed: () => setState(() => _table = !_table),
              ),
            ),
            if (_table) _asTable(context),
          ],
        );
      },
    );
  }

  Widget _asTable(BuildContext context) {
    final LoadChart(:days, :from, :to, :scaled) = widget;
    Widget cell(String text, {bool end = false, TextStyle? style}) => Padding(
      padding: EdgeInsets.only(top: 6, bottom: 6, left: end ? 8 : 0),
      child: Text(
        text,
        style: style ?? context.small.copyWith(fontFeatures: tabular),
        textAlign: end ? TextAlign.end : TextAlign.start,
      ),
    );
    // Three columns have to fit on a phone: the year only where it is not that of the last day.
    String day(LocalDate date) => date.substring(0, 4) == to.substring(0, 4) ? dayMonth(date) : dayMonthYear(date);
    return ConstrainedBox(
      constraints: const BoxConstraints(maxHeight: 260),
      child: SingleChildScrollView(
        child: Table(
          columnWidths: const {0: FlexColumnWidth(1.3), 2: FlexColumnWidth(1.4)},
          border: TableBorder(horizontalInside: BorderSide(color: context.colors.border)),
          children: [
            TableRow(
              children: [
                cell(t('chart.date'), style: context.smallMuted),
                cell(t('signals.load.title'), end: true, style: context.smallMuted),
                cell(t('signals.load.days.measured'), end: true, style: context.smallMuted),
              ],
            ),
            for (final LoadDay(:date, :load, :strain, :strainBand, :measuredMin, :whole) in days.reversed)
              if (date >= from && date <= to)
                TableRow(
                  children: [
                    cell(day(date)),
                    cell(switch (scaled ? strain : load) {
                      null => '–',
                      final value => _valueText(value, strainBand, scaled: scaled),
                    }, end: true),
                    cell(whole ? _measured(measuredMin) : t('signals.load.days.partialTime', {'time': _measured(measuredMin)}), end: true),
                  ],
                ),
          ],
        ),
      ),
    );
  }
}

/// What a part of the chart stands for: a filled piece, or one that is only outlined.
class _Key extends StatelessWidget {
  const _Key(this.label, {this.fill, this.line});
  final String label;
  final Color? fill;
  final Color? line;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: 6,
    children: [
      Container(
        width: line == null ? 16 : 8,
        height: line == null ? 10 : 12,
        decoration: BoxDecoration(
          color: fill,
          border: line == null ? null : Border.all(color: line!, width: _line),
          borderRadius: BorderRadius.circular(2),
        ),
      ),
      Flexible(child: Text(label, style: context.tiny)),
    ],
  );
}

/// The day a finger is on: its load, and how long its pulse was measured.
class _Readout extends StatelessWidget {
  const _Readout(this.day, {required this.scaled});
  final _Mark day;
  final bool scaled;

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
            Text(
              dayMonthYear(day.date),
              style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
            ),
            Text(
              '${t('signals.load.title')}: ${_LoadChartState._valueText(day.value, day.band, scaled: scaled)}',
              style: context.tiny.copyWith(color: c.text, fontFeatures: tabular),
            ),
            Text('${t('signals.load.days.measured')}: ${_LoadChartState._measured(day.measuredMin)}', style: context.tiny.copyWith(fontFeatures: tabular)),
            if (!day.whole) Text(t('signals.load.days.partialShort'), style: context.tiny),
          ],
        ),
      ),
    );
  }
}

class _Painter extends CustomPainter {
  const _Painter({
    required this.marks,
    required this.count,
    required this.from,
    required this.to,
    required this.usual,
    required this.color,
    required this.zones,
    required this.axis,
    required this.x,
    required this.y,
    required this.pointed,
    required this.colors,
    required this.text,
    required this.scaler,
  });
  final List<_Mark> marks;
  final int count;
  final LocalDate from;
  final LocalDate to;
  final LoadRange? usual;
  final Color color;

  /// The colours of the bands of the scale, from the lightest load.
  final List<Color> zones;
  final Axis axis;
  final double Function(double day) x;
  final double Function(double value) y;
  final LocalDate? pointed;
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

  /// A bar with its upper corners rounded, as far as it has room for that.
  static RRect _bar(double left, double top, double width, double bottom) {
    final corner = Radius.circular(max(0, min(3, min(width / 2, bottom - top))));
    return RRect.fromLTRBAndCorners(left, top, left + width, bottom, topLeft: corner, topRight: corner);
  }

  @override
  void paint(Canvas canvas, Size size) {
    final bottom = size.height - _pad.bottom;
    final right = size.width - _pad.right;
    double middleOf(int index) => x(index + 0.5);

    if (usual case LoadRange(:final low, :final high)) {
      canvas.drawRect(Rect.fromLTRB(_pad.left, y(high), right, max(y(high) + 2, y(low))), Paint()..color = color.withValues(alpha: 0.16));
    }
    final grid = Paint()
      ..color = colors.border
      ..strokeWidth = 1;
    for (final tick in axis.ticks) {
      canvas.drawLine(Offset(_pad.left, y(tick)), Offset(right, y(tick)), grid);
      _write(canvas, formatDecimal(tick, 2), Offset(_pad.left - 8, y(tick)), 1);
    }
    // Dates under the axis: both ends, and the middle when there is room.
    final middle = count ~/ 2;
    _write(canvas, dayMonthShort(from), Offset(_pad.left, size.height - 10), 0);
    if (count >= 5 && size.width >= 300) _write(canvas, dayMonthShort(addDays(from, middle)), Offset(middleOf(middle), size.height - 10), 0.5);
    if (count > 1) _write(canvas, dayMonthShort(to), Offset(right, size.height - 10), 1);

    // Two pixels of the surface between neighbours.
    final wide = min(28.0, max(2.0, x(1) - x(0) - 2));
    for (final mark in marks) {
      final top = min(y(mark.value), bottom - _least);
      final left = middleOf(mark.index) - wide / 2;
      final own = mark.band == null ? color : zones[mark.band!.index];
      final shown = pointed == null || pointed == mark.date ? own : own.withValues(alpha: 0.55);
      if (mark.whole) {
        canvas.drawRRect(_bar(left, top, wide, bottom), Paint()..color = shown);
        continue;
      }
      // The line of an outlined bar lies within the place a filled one would take.
      final outline = _bar(left + _line / 2, top + _line / 2, wide - _line, bottom - _line / 2);
      canvas
        ..drawRRect(outline, Paint()..color = colors.background)
        ..drawRRect(
          outline,
          Paint()
            ..color = shown
            ..style = PaintingStyle.stroke
            ..strokeWidth = _line,
        );
    }
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
