import 'dart:math';

import 'package:flutter/material.dart' hide Axis;

import '../api/schema.g.dart';
import '../app/theme.dart';
import '../domain/basics.dart';
import '../domain/chart.dart' as chart;
import '../domain/dates.dart';
import '../domain/night_charts.dart';
import '../domain/night_detail.dart';
import '../domain/nights.dart';
import '../domain/words.dart';
import '../i18n/texts.dart';
import 'basics.dart';
import 'chart_parts.dart';

/// A row of the stages and the mark in it, the line a panel is named in, and the room between panels.
const _row = 22.0;
const _mark = 14.0;
const _name = 18.0;
const _between = 10.0;
const _pulseHeight = 84.0;
const _hrvHeight = 56.0;
const _pad = EdgeInsets.fromLTRB(44, 4, 12, 24);

const _step = stageSec * Duration.millisecondsPerSecond;

/// How many pieces of the pulse a row of its table covers: half an hour.
const _perRow = 6;

typedef _Panel = ({double top, double bottom});
typedef _Scale = ({double top, double bottom, double Function(double value) y, List<double> ticks});
typedef _Piece = ({int from, int to, int? beats, int? hrv});

/// One night on the clock of the person: the stages as rows, and under them the pulse as a line and
/// its variability as dots. Each of the three has a panel and a scale of its own, and all share the
/// hours. Colour only fills the marks, as in LineChart. A tap, or a finger drawn along the chart, shows
/// what was measured at that moment, and the same is there as tables.
class NightChart extends StatefulWidget {
  const NightChart({
    super.key,
    required this.startedAt,
    required this.endedAt,
    required this.stages,
    required this.heart,
    required this.timeZone,
    required this.label,
  });
  final String startedAt;
  final String endedAt;

  /// A letter for each half minute since the beginning. null: the tracker sent none.
  final String? stages;
  final NightHeart? heart;
  final String timeZone;

  /// What the chart shows, for people who cannot see it.
  final String label;

  @override
  State<NightChart> createState() => _NightChartState();
}

class _NightChartState extends State<NightChart> {
  /// The moment that was pointed at, in milliseconds.
  double? _pointed;
  bool _table = false;

  @override
  void didUpdateWidget(NightChart old) {
    super.didUpdateWidget(old);
    // Another night has other moments.
    if (old.startedAt != widget.startedAt || old.endedAt != widget.endedAt) _pointed = null;
  }

  String _clock(num moment) => clockIn(zoneNamed(widget.timeZone), DateTime.fromMillisecondsSinceEpoch(moment.round(), isUtc: true));

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final start = DateTime.parse(widget.startedAt).millisecondsSinceEpoch;
    final end = DateTime.parse(widget.endedAt).millisecondsSinceEpoch;

    final told = widget.stages ?? '';
    final rows = told.isEmpty ? const <StageRow>[] : stageRows(told);
    Color colorOf(StageRow row) => row.hue == null ? c.muted : c.stages[stageKeys.indexOf(row.hue!)];
    // The timeline to the end of the night: where it stops more than a minute short, nothing was recorded.
    final whole = (end - start) ~/ _step;
    final letters = told.isEmpty || told.length >= whole - 2 ? told : told.padRight(whole, Stage.missing.letter);
    // Its stretches as moments. The last letter may reach past the end of the night.
    final runs = [for (final run in stageRuns(letters)) (stage: run.stage, from: start + run.from * _step, to: min(end, start + run.to * _step))];
    String nameOf(Stage stage) => t('nights.stages.${rows.any((row) => row.stage == stage) ? stage.name : Stage.missing.name}');

    // The pieces the pulse was measured in. The first begins before the night and the last ends after it.
    final pieces = <_Piece>[
      if (widget.heart case final heart?)
        for (final (index, beats) in heart.beats.indexed)
          (
            from: DateTime.parse(heart.startedAt).millisecondsSinceEpoch + index * heart.everyMin * Duration.millisecondsPerMinute,
            to: DateTime.parse(heart.startedAt).millisecondsSinceEpoch + (index + 1) * heart.everyMin * Duration.millisecondsPerMinute,
            beats: beats,
            hrv: heart.hrv.elementAtOrNull(index),
          ),
    ];
    final beats = [for (final piece in pieces) ?piece.beats];
    final hrvs = [for (final piece in pieces) ?piece.hrv];
    if (rows.isEmpty && beats.isEmpty && hrvs.isEmpty) return const SizedBox.shrink();

    // Where everything is, from the top.
    var at = _pad.top;
    _Panel panel(double height, {required bool named}) {
      final top = at + (named ? _name : 0);
      at = top + height + _between;
      return (top: top, bottom: top + height);
    }

    final stagesPanel = rows.isEmpty ? null : panel(rows.length * _row, named: false);
    final pulse = _scaleOf(beats, beats.isEmpty ? null : panel(_pulseHeight, named: true), 3);
    final hrv = _scaleOf(hrvs, hrvs.isEmpty ? null : panel(_hrvHeight, named: true), 2);
    final height = at - _between + _pad.bottom;

    final text = chartTextOf(context);
    final scaler = MediaQuery.textScalerOf(context);
    // The left side has room for the name of a row and for the numbers of the scales.
    final onTheLeft = [
      for (final row in rows) t('nights.stages.${row.stage.name}'),
      for (final scale in [pulse, hrv])
        if (scale != null)
          for (final tick in scale.ticks) formatDecimal(tick, 0),
    ];
    final left = max(_pad.left, onTheLeft.map((words) => chartTextWidth(words, text, scaler)).fold(0.0, max) + 12);
    // Larger letters make an hour under the chart wider, and then fewer of them fit.
    final grown = clampNum(scaler.scale(10) / 10, 1.0, chartTextScale);

    return LayoutBuilder(
      builder: (context, box) {
        final width = box.maxWidth;
        final right = width - _pad.right;
        final x = chart.linearScale((start.toDouble(), end.toDouble()), (left, right));
        double middleOf(_Piece piece) => x((max(piece.from, start) + min(piece.to, end)) / 2);

        final pointed = switch (_pointed) {
          final moment? when moment >= start && moment <= end => moment,
          _ => null,
        };

        void point(Offset touch, {bool again = false}) {
          final dx = touch.dx.clamp(left, right);
          // A second tap on the same moment puts the numbers away.
          final same = again && pointed != null && (x(pointed) - dx).abs() < 12;
          setState(() => _pointed = same ? null : start + (dx - left) / (right - left) * (end - start));
        }

        final index = pointed == null ? -1 : ((pointed - start) / _step).floor();
        final stageAt = index >= 0 && index < letters.length ? letters[index] : null;
        final pieceAt = pointed == null ? null : pieces.where((piece) => pointed >= piece.from && pointed < piece.to).firstOrNull;
        final rowAt = stageAt == null ? null : rows.where((row) => row.stage == Stage.of(stageAt)).firstOrNull;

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
                        left: left,
                        stages: stagesPanel,
                        rows: [for (final row in rows) t('nights.stages.${row.stage.name}')],
                        blocks: [
                          for (final run in runs)
                            if (rows.indexWhere((row) => row.stage == run.stage) case final row when row != -1)
                              // Half a minute is thinner than a pixel, and still has to be seen.
                              (
                                row: row,
                                left: x(run.from.toDouble()),
                                wide: max(1.0, x(run.to.toDouble()) - x(run.from.toDouble())),
                                color: colorOf(rows[row]),
                              ),
                        ],
                        missing: [
                          for (final run in runs)
                            if (run.stage == Stage.missing) (left: x(run.from.toDouble()), wide: max(1.0, x(run.to.toDouble()) - x(run.from.toDouble()))),
                        ],
                        pulse: pulse,
                        pulseName: t('nights.chart.pulse'),
                        line: [
                          if (pulse != null)
                            for (final piece in pieces) piece.beats == null ? null : Offset(middleOf(piece), pulse.y(piece.beats!.toDouble())),
                        ],
                        hrv: hrv,
                        hrvName: t('nights.chart.hrv'),
                        dots: [
                          if (hrv != null)
                            for (final piece in pieces)
                              if (piece.hrv case final value?) Offset(middleOf(piece), hrv.y(value.toDouble())),
                        ],
                        // Dots that are close together are small, so that each is still one.
                        dotRadius: clampNum((x(5.0 * Duration.millisecondsPerMinute) - x(0)) / 2 - 0.5, 1.5, 3.5),
                        marks: [
                          for (final mark in hourMarks(start, end, widget.timeZone, ((right - left) / (52 * grown)).floor()))
                            (x: x(mark.toDouble()), label: _clock(mark), anchor: x(mark.toDouble()) > right - 16 ? 1.0 : 0.5),
                        ],
                        pointed: pointed == null ? null : x(pointed),
                        pointedMarks: [
                          if (pieceAt case final piece?) ...[
                            if (pulse != null && piece.beats != null) Offset(middleOf(piece), pulse.y(piece.beats!.toDouble())),
                            if (hrv != null && piece.hrv != null) Offset(middleOf(piece), hrv.y(piece.hrv!.toDouble())),
                          ],
                        ],
                        color: c.mind,
                        colors: c,
                        text: text,
                        scaler: scaler,
                      ),
                    ),
                  ),
                ),
                if (pointed != null)
                  // Next to the line and not on it: on the side that has more room.
                  Positioned(
                    top: 0,
                    left: x(pointed) < width / 2 ? x(pointed) + 10 : 0,
                    right: x(pointed) < width / 2 ? 0 : width - x(pointed) + 10,
                    child: IgnorePointer(
                      child: Align(
                        alignment: x(pointed) < width / 2 ? Alignment.topLeft : Alignment.topRight,
                        child: ChartReadout([
                          Text(_clock(pointed), style: context.tiny.copyWith(fontFeatures: tabular)),
                          if (stageAt != null)
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              spacing: 6,
                              children: [
                                if (rowAt != null) Dot(colorOf(rowAt), size: 8),
                                Flexible(
                                  child: Text(
                                    nameOf(Stage.of(stageAt)),
                                    style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
                                  ),
                                ),
                              ],
                            ),
                          if (pieceAt?.beats case final value?) _Said(t('nights.short.restingHr'), nightText(NightNumber.restingHr, value.toDouble())),
                          if (pieceAt?.hrv case final value?) _Said(t('nights.short.hrv'), nightText(NightNumber.hrv, value.toDouble())),
                        ]),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 4),
            ChartFoot(
              keys: [
                for (final row in rows) ChartKey(t('nights.stages.${row.stage.name}'), color: colorOf(row)),
                if (rows.isNotEmpty && runs.any((run) => run.stage == Stage.missing)) ChartKey(t('nights.stages.missing'), color: c.accented),
              ],
              table: _table,
              onTable: () => setState(() => _table = !_table),
            ),
            if (_table) ...[
              if (runs.isNotEmpty)
                _table3(
                  context,
                  [t('chart.time'), t('nights.chart.stage'), t('nights.chart.length')],
                  [
                    for (final run in runs)
                      ['${_clock(run.from)}–${_clock(run.to)}', nameOf(run.stage), _lengthText((run.to - run.from) / Duration.millisecondsPerMinute)],
                  ],
                  numbers: 1,
                ),
              if (_halfHours(pieces, start, end) case final halves when halves.isNotEmpty)
                Padding(
                  padding: EdgeInsets.only(top: runs.isEmpty ? 0 : 12),
                  child: _table3(context, [t('chart.time'), t('nights.chart.pulse'), t('nights.chart.hrv')], halves, numbers: 2),
                ),
            ],
          ],
        );
      },
    );
  }

  /// A scale of its own for one panel, with whole numbers on it.
  static _Scale? _scaleOf(List<int> values, _Panel? panel, int count) {
    if (panel == null) return null;
    final axis = chart.niceAxis(values.reduce(min).toDouble(), values.reduce(max).toDouble(), count);
    return (
      top: panel.top,
      bottom: panel.bottom,
      y: chart.linearScale((axis.low, axis.high), (panel.bottom, panel.top)),
      ticks: [
        for (final tick in axis.ticks)
          if (tick == tick.roundToDouble()) tick,
      ],
    );
  }

  /// `25 min`, `0,5 min`, `1 h 5 min`.
  static String _lengthText(double minutes) => minutes < 60 ? '${formatDecimal(minutes, 1)} min' : formatMinutes(jsRound(minutes).toInt());

  /// The pulse and its variability by the half hour: between which values each lay.
  List<List<String>> _halfHours(List<_Piece> pieces, int start, int end) {
    String between(List<int> values) {
      if (values.isEmpty) return '–';
      final (low, high) = (values.reduce(min), values.reduce(max));
      return low == high ? '$low' : '$low–$high';
    }

    return [
      for (var from = 0; from < pieces.length; from += _perRow)
        if (pieces.skip(from).take(_perRow).toList() case final group when group.any((piece) => piece.beats != null || piece.hrv != null))
          [
            '${_clock(max(start, group.first.from))}–${_clock(min(end, group.last.to))}',
            between([for (final piece in group) ?piece.beats]),
            between([for (final piece in group) ?piece.hrv]),
          ],
    ];
  }

  /// A table of three columns, of which the last [numbers] stand at the end of theirs.
  Widget _table3(BuildContext context, List<String> head, List<List<String>> rows, {required int numbers}) => ConstrainedBox(
    constraints: const BoxConstraints(maxHeight: 260),
    child: SingleChildScrollView(
      child: Table(
        columnWidths: const {0: FlexColumnWidth(1.3)},
        border: TableBorder(horizontalInside: BorderSide(color: context.colors.border)),
        children: [
          TableRow(children: [for (final (index, words) in head.indexed) ChartCell(words, head: true, end: index >= head.length - numbers)]),
          for (final row in rows) TableRow(children: [for (final (index, words) in row.indexed) ChartCell(words, end: index >= row.length - numbers)]),
        ],
      ),
    ),
  );
}

/// What was measured at the moment pointed at: its name, and the number.
class _Said extends StatelessWidget {
  const _Said(this.name, this.value);
  final String name;
  final String value;

  @override
  Widget build(BuildContext context) => Text.rich(
    TextSpan(
      text: '$name: ',
      children: [
        TextSpan(
          text: value,
          style: TextStyle(fontWeight: FontWeight.w500, color: context.colors.highlighted),
        ),
      ],
    ),
    style: context.tiny.copyWith(color: context.colors.text, fontFeatures: tabular),
  );
}

class _Painter extends CustomPainter {
  const _Painter({
    required this.left,
    required this.stages,
    required this.rows,
    required this.blocks,
    required this.missing,
    required this.pulse,
    required this.pulseName,
    required this.line,
    required this.hrv,
    required this.hrvName,
    required this.dots,
    required this.dotRadius,
    required this.marks,
    required this.pointed,
    required this.pointedMarks,
    required this.color,
    required this.colors,
    required this.text,
    required this.scaler,
  });
  final double left;
  final _Panel? stages;

  /// The names of the rows of the stages, from the top.
  final List<String> rows;
  final List<({int row, double left, double wide, Color color})> blocks;
  final List<({double left, double wide})> missing;
  final _Scale? pulse;
  final String pulseName;

  /// The pulse of each piece, where it was measured.
  final List<Offset?> line;
  final _Scale? hrv;
  final String hrvName;
  final List<Offset> dots;
  final double dotRadius;
  final List<({double x, String label, double anchor})> marks;
  final double? pointed;
  final List<Offset> pointedMarks;
  final Color color;
  final AppColors colors;
  final TextStyle text;
  final TextScaler scaler;

  @override
  void paint(Canvas canvas, Size size) {
    final right = size.width - _pad.right;
    final grid = Paint()
      ..color = colors.border
      ..strokeWidth = 1;
    final panels = <_Panel>[
      ?stages,
      if (pulse case final scale?) (top: scale.top, bottom: scale.bottom),
      if (hrv case final scale?) (top: scale.top, bottom: scale.bottom),
    ];

    // The hours, through every panel.
    for (final mark in marks) {
      for (final panel in panels) {
        canvas.drawLine(Offset(mark.x, panel.top), Offset(mark.x, panel.bottom), grid);
      }
      writeOnChart(canvas, mark.label, Offset(mark.x, size.height - 10), mark.anchor, text, scaler);
    }

    if (stages case final panel?) {
      for (final gap in missing) {
        canvas.drawRect(Rect.fromLTWH(gap.left, panel.top, gap.wide, panel.bottom - panel.top), Paint()..color = colors.accented);
      }
      for (final (index, name) in rows.indexed) {
        writeOnChart(canvas, name, Offset(left - 8, panel.top + (index + 0.5) * _row), 1, text, scaler);
      }
      for (final block in blocks) {
        final box = Rect.fromLTWH(block.left, panel.top + block.row * _row + (_row - _mark) / 2, block.wide, _mark);
        canvas.drawRRect(RRect.fromRectAndRadius(box, Radius.circular(min(2, block.wide / 2))), Paint()..color = block.color);
      }
    }

    for (final (scale, name) in [(pulse, pulseName), (hrv, hrvName)]) {
      if (scale == null) continue;
      writeOnChart(canvas, name, Offset(left, scale.top - _name / 2 - 1), 0, text, scaler);
      for (final tick in scale.ticks) {
        canvas.drawLine(Offset(left, scale.y(tick)), Offset(right, scale.y(tick)), grid);
        writeOnChart(canvas, formatDecimal(tick, 0), Offset(left - 8, scale.y(tick)), 1, text, scaler);
      }
    }

    if (pointed case final x?) {
      // Darker than the grid: it also runs over the grey of what was not recorded.
      final at = Paint()
        ..color = colors.muted
        ..strokeWidth = 1;
      for (final panel in panels) {
        canvas.drawLine(Offset(x, panel.top), Offset(x, panel.bottom), at);
      }
    }

    // A line that breaks where nothing was measured. A value with nothing on either side is a dot, with round line ends.
    final path = Path();
    var drawing = false;
    for (final at in line) {
      if (at == null) {
        drawing = false;
        continue;
      }
      if (!drawing) path.moveTo(at.dx, at.dy);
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

    // A ring in the colour of the surface keeps the dots apart where there is room for one.
    final ringed = dotRadius >= 2.5;
    for (final dot in dots) {
      if (ringed) canvas.drawCircle(dot, dotRadius + 0.5, Paint()..color = colors.background);
      canvas.drawCircle(dot, ringed ? dotRadius - 0.5 : dotRadius, Paint()..color = color);
    }
    for (final mark in pointedMarks) {
      canvas
        ..drawCircle(mark, 5.5, Paint()..color = colors.background)
        ..drawCircle(mark, 4.5, Paint()..color = color);
    }
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
