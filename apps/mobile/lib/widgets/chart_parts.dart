import 'package:flutter/material.dart';

import '../app/theme.dart';
import '../i18n/texts.dart';
import 'basics.dart';

/// The pieces the charts of nights share: what a colour stands for, the box that says what was
/// pointed at, a cell of the table under a chart, and words written on the chart itself.

/// On a chart letters grow with those of the phone only this far: further, the labels would run into one another.
const chartTextScale = 1.3;

/// The letters of words written on a chart: small, and of the family the rest of the screen is in. A
/// style that names none is drawn in whatever the canvas falls back on.
TextStyle chartTextOf(BuildContext context) => DefaultTextStyle.of(context).style.merge(context.tiny).copyWith(height: 1);

/// How wide [words] are when written on a chart.
double chartTextWidth(String words, TextStyle style, TextScaler scaler) {
  final painter = TextPainter(
    text: TextSpan(text: words, style: style),
    textDirection: TextDirection.ltr,
    textScaler: scaler.clamp(maxScaleFactor: chartTextScale),
  )..layout();
  final width = painter.width;
  painter.dispose();
  return width;
}

/// Writes [words] so that [at] is at the given part of their width, centred in height.
void writeOnChart(Canvas canvas, String words, Offset at, double anchor, TextStyle style, TextScaler scaler) {
  final painter = TextPainter(
    text: TextSpan(text: words, style: style),
    textDirection: TextDirection.ltr,
    textScaler: scaler.clamp(maxScaleFactor: chartTextScale),
  )..layout();
  painter.paint(canvas, at - Offset(painter.width * anchor, painter.height / 2));
  painter.dispose();
}

/// What a colour on the chart stands for.
class ChartKey extends StatelessWidget {
  const ChartKey(this.label, {super.key, required this.color});
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    spacing: 6,
    children: [
      Container(
        width: 16,
        height: 10,
        decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(2)),
      ),
      Flexible(child: Text(label, style: context.tiny)),
    ],
  );
}

/// Under a chart: what its colours stand for, and the button that shows the same as a table. Side by
/// side, unless the letters are large or the chart is narrow: then the button takes all the room there
/// is, and stands below.
class ChartFoot extends StatelessWidget {
  const ChartFoot({super.key, required this.keys, required this.table, required this.onTable});
  final List<Widget> keys;

  /// Whether the table is shown.
  final bool table;
  final VoidCallback onTable;

  @override
  Widget build(BuildContext context) {
    final legend = Wrap(spacing: 16, runSpacing: 4, children: keys);
    final button = Btn(t(table ? 'chart.hideTable' : 'chart.showTable'), look: Look.link, tone: Tone.neutral, small: true, onPressed: onTable);
    return LayoutBuilder(
      builder: (context, box) => box.maxWidth < 300 || MediaQuery.textScalerOf(context).scale(10) > 10 * chartTextScale
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                if (keys.isNotEmpty) legend,
                Align(alignment: Alignment.centerRight, child: button),
              ],
            )
          : Row(
              children: [
                Expanded(child: legend),
                button,
              ],
            ),
    );
  }
}

/// The box that says what was pointed at. It is read out when it changes.
class ChartReadout extends StatelessWidget {
  const ChartReadout(this.lines, {super.key});
  final List<Widget> lines;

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
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: lines),
      ),
    );
  }
}

/// A cell of the table that says the same as a chart.
class ChartCell extends StatelessWidget {
  const ChartCell(this.text, {super.key, this.end = false, this.head = false, this.tight = false});
  final String text;

  /// Numbers stand at the end of their column.
  final bool end;
  final bool head;

  /// In smaller letters, closer together and in one line: for a table of many columns.
  final bool tight;

  @override
  Widget build(BuildContext context) {
    final style = (tight ? context.tiny : context.small).copyWith(color: head ? context.colors.muted : context.colors.text, fontFeatures: tabular);
    return Padding(
      padding: EdgeInsets.only(top: 6, bottom: 6, left: end && tight ? 10 : 0, right: end ? 0 : 8),
      child: Text(text, style: style, textAlign: end ? TextAlign.end : TextAlign.start, softWrap: !tight),
    );
  }
}
