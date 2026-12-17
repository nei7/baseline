import 'package:flutter/material.dart';
import 'package:intl/intl.dart' show DateFormat;

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/progress.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';

const _cell = 12.0;
const _step = 15.0;
const _top = 18.0;
const _weeks = 53;

/// The last year as a map: a column for each week, a square for each day, darker with more points.
/// One hue, light to dark; a day without points is the quiet grey of the surface, not a hole. The
/// day that was touched is named below, and the same numbers are there month by month as a table.
class YearMap extends StatefulWidget {
  const YearMap(this.days, {super.key, required this.today});
  final List<DayXp> days;
  final LocalDate today;

  @override
  State<YearMap> createState() => _YearMapState();
}

class _YearMapState extends State<YearMap> {
  LocalDate? _chosen;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final fills = [
      c.accented,
      for (final share in const [0.35, 0.58, 0.8, 1.0]) Color.lerp(c.background, c.primary, share)!,
    ];
    final xp = {for (final day in widget.days) day.date: day.xp};
    final start = yearStart(widget.today);

    /// The day under the finger, worked out from where it is: the squares are smaller than a finger.
    void point(Offset at) {
      final (week, weekday) = (at.dx ~/ _step, (at.dy - _top) ~/ _step);
      if (at.dy < _top || week >= _weeks || weekday > 6) return;
      final date = addDays(start, week * 7 + weekday);
      if (date <= widget.today) setState(() => _chosen = date);
    }

    final chosen = _chosen;
    return Gaps(12, [
      SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        // The present is at the right end; the map opens there.
        reverse: true,
        child: Semantics(
          container: true,
          image: true,
          label: t('progress.year.summary', {}, widget.days.length),
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            excludeFromSemantics: true,
            onTapDown: (touch) => point(touch.localPosition),
            child: CustomPaint(
              size: const Size(_weeks * _step, _top + 7 * _step),
              painter: _MapPainter(start: start, today: widget.today, xp: xp, fills: fills, chosen: chosen, ring: c.highlighted, label: context.tiny),
            ),
          ),
        ),
      ),
      Semantics(
        liveRegion: true,
        child: Text(
          chosen == null ? t('progress.year.hint') : capitalised(t('progress.year.day', {'date': weekdayDayMonth(chosen), 'xp': xp[chosen] ?? 0})),
          style: context.small,
        ),
      ),
      ExcludeSemantics(
        child: Row(
          spacing: 4,
          children: [
            Text(t('progress.year.less'), style: context.tiny),
            for (final fill in fills)
              Container(
                width: _cell,
                height: _cell,
                decoration: BoxDecoration(color: fill, borderRadius: BorderRadius.circular(3)),
              ),
            Text(t('progress.year.more'), style: context.tiny),
          ],
        ),
      ),
      if (widget.days.isNotEmpty) Fold(t('progress.year.table'), child: _Months(widget.days)),
    ]);
  }
}

class _MapPainter extends CustomPainter {
  const _MapPainter({
    required this.start,
    required this.today,
    required this.xp,
    required this.fills,
    required this.chosen,
    required this.ring,
    required this.label,
  });
  final LocalDate start;
  final LocalDate today;
  final Map<LocalDate, int> xp;
  final List<Color> fills;
  final LocalDate? chosen;
  final Color ring;
  final TextStyle label;

  @override
  void paint(Canvas canvas, Size size) {
    final month = DateFormat('LLL', 'pl');
    for (var index = 0; index < _weeks * 7; index++) {
      final date = addDays(start, index);
      if (date > today) return;
      final corner = Offset(index ~/ 7 * _step, _top + index % 7 * _step);
      final square = RRect.fromRectAndRadius(corner & const Size.square(_cell), const Radius.circular(3));
      canvas.drawRRect(square, Paint()..color = fills[dayStep(xp[date] ?? 0)]);
      if (date == chosen) {
        canvas.drawRRect(
          square,
          Paint()
            ..color = ring
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.5,
        );
      }
      // The name of a month stands over the week its first day falls in.
      if (date.endsWith('-01') && index ~/ 7 < _weeks - 2) {
        TextPainter(
            text: TextSpan(text: month.format(toUtc(date)), style: label),
            textDirection: TextDirection.ltr,
          )
          ..layout()
          ..paint(canvas, Offset(corner.dx, 0));
      }
    }
  }

  @override
  bool shouldRepaint(_MapPainter old) => old.xp != xp || old.chosen != chosen || old.today != today || old.ring != ring;
}

class _Months extends StatelessWidget {
  const _Months(this.days);
  final List<DayXp> days;

  @override
  Widget build(BuildContext context) {
    final months = <String, (int, int)>{};
    for (final day in days) {
      final (count, xp) = months[day.date.substring(0, 7)] ?? (0, 0);
      months[day.date.substring(0, 7)] = (count + 1, xp + day.xp);
    }
    Widget row(String month, String days, String xp, TextStyle style) => MergeSemantics(
      child: Row(
        children: [
          Expanded(flex: 2, child: Text(month, style: style)),
          Expanded(
            flex: 2,
            child: Text(days, style: style, textAlign: TextAlign.right),
          ),
          Expanded(
            child: Text(xp, style: style, textAlign: TextAlign.right),
          ),
        ],
      ),
    );
    final numbers = context.small.copyWith(fontFeatures: tabular);
    return Rows(gap: 6, [
      row(t('progress.year.month'), t('progress.year.days'), 'XP', context.smallMuted),
      for (final month in months.keys.toList()..sort((a, b) => b.compareTo(a)))
        row(capitalised(monthYear('$month-01')), '${months[month]!.$1}', '${months[month]!.$2}', numbers),
    ]);
  }
}
