import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/chart.dart' as chart;
import '../../domain/dates.dart';
import '../../domain/habit_rule_form.dart';
import '../../domain/habit_rule_text.dart';
import '../../domain/habit_rules.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/chart_parts.dart';
import '../../widgets/more.dart';

/// The habit as the preview asks about it: as it would be saved, as far as a rule needs it.
typedef TriedHabit = ({HabitKind kind, HabitRule rule, double? target, double? minimalTarget, HabitSchedule schedule});

/// How long the fields have to stay as they are before the server is asked.
const _quiet = Duration(milliseconds: 600);

const _height = 112.0;
const _pad = EdgeInsets.fromLTRB(2, 10, 2, 22);

/// A bar is never lower than this, so that a day with a zero is told from a day with nothing to go by.
const _least = 3.0;

/// What a rule would have said of the days already lived, before the habit is saved: which of them
/// it would have kept, the number of each, and between which values it mostly lay. The server is
/// asked a moment after the rule stops changing. Nothing is saved by asking, and the habit can be
/// saved without the answer: without a connection, or with a server from before rules, the preview
/// says that it cannot be shown now.
///
/// A day stands as high as its number, under a line at what is asked, so whether it was kept shows
/// in where its bar ends as well as in its colour. A day with nothing to go by is a dot, not a zero.
class RulePreview extends ConsumerStatefulWidget {
  const RulePreview(this.habit, {super.key});

  /// null: the habit makes no sense yet, so there is nothing to ask.
  final TriedHabit? habit;

  @override
  ConsumerState<RulePreview> createState() => _RulePreviewState();
}

class _RulePreviewState extends ConsumerState<RulePreview> {
  /// The answer of the server, with the habit and the day it is about: the fields may have moved on since.
  ({TriedHabit habit, LocalDate date, HabitTry tried})? _answer;
  bool _asking = false;
  int _asked = 0;
  Timer? _wait;
  LocalDate? _pointed;
  bool _table = false;

  static String _said(TriedHabit? habit) => habit == null
      ? ''
      : jsonEncode({
          'kind': habit.kind.wire,
          'rule': habit.rule.toJson(),
          'target': habit.target,
          'minimalTarget': habit.minimalTarget,
          'schedule': habit.schedule.toJson(),
        });

  @override
  void initState() {
    super.initState();
    _changed();
  }

  @override
  void didUpdateWidget(RulePreview old) {
    super.didUpdateWidget(old);
    if (_said(old.habit) != _said(widget.habit)) _changed();
  }

  @override
  void dispose() {
    _wait?.cancel();
    super.dispose();
  }

  void _changed() {
    // An answer on its way is about a rule that is no longer the one in the form.
    _asked++;
    _wait?.cancel();
    _answer = null;
    _pointed = null;
    _asking = widget.habit != null;
    if (widget.habit != null) _wait = Timer(_quiet, _ask);
  }

  Future<void> _ask() async {
    final mine = _asked;
    final habit = widget.habit;
    if (habit == null) return;
    final date = ref.read(sessionProvider).today();
    HabitTry? tried;
    try {
      tried = await ref
          .read(apiProvider)
          .tryHabitRule(
            body: HabitTryInput(
              kind: habit.kind,
              rule: habit.rule,
              target: habit.target,
              minimalTarget: habit.minimalTarget,
              schedule: habit.schedule,
              date: date,
            ),
          );
    } on Object {
      tried = null;
    }
    if (!mounted || mine != _asked) return;
    setState(() {
      _answer = tried == null ? null : (habit: habit, date: date, tried: tried);
      _asking = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (widget.habit == null) return const SizedBox.shrink();
    final c = context.colors;
    final title = t('habits.rule.preview.title', {'n': tryDays});
    final answer = _answer;
    return Semantics(
      container: true,
      explicitChildNodes: true,
      label: title,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          border: Border.all(color: c.border),
          borderRadius: BorderRadius.circular(radius),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 8,
          children: [
            ExcludeSemantics(
              child: Text(
                title,
                style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
              ),
            ),
            if (_asking)
              Container(
                height: _height,
                decoration: BoxDecoration(color: c.elevated, borderRadius: BorderRadius.circular(6)),
              )
            else if (answer == null)
              Text(t('habits.rule.preview.failed'), style: context.smallMuted)
            else
              ..._answered(context, answer.habit, answer.date, answer.tried),
          ],
        ),
      ),
    );
  }

  List<Widget> _answered(BuildContext context, TriedHabit habit, LocalDate today, HabitTry tried) {
    final c = context.colors;
    final table = ref.watch(contentProvider).ruleTable;
    final ruled = (kind: habit.kind, target: habit.target, rule: habit.rule);
    final days = tried.days;

    // What has to be recorded first, when not one day had everything the rule goes by.
    final needs = tried.known == 0 ? ruleNeeds(table, habit.rule, days) : const <String>[];
    if (needs.isNotEmpty) {
      return [
        Text(t('habits.rule.preview.needsTitle'), style: context.smallMuted),
        Bullets([for (final need in needs) t('habits.rule.preview.needs.$need')]),
      ];
    }

    final threshold = ruleThreshold(table, ruled);
    final (:bars, :line) = tryChart(days, threshold?.amount);
    // A week adds up also over a day with nothing to go by, so such a day can still have a number.
    bool empty(TryBar bar) => !bar.known && bar.share == 0;
    final lineWords = threshold == null || line == null
        ? null
        : t('habits.rule.preview.line', {'limit': t('habits.rule.limits.${threshold.limit.name}'), 'amount': ruleAmountText(threshold.unit, threshold.amount)});

    /// What the rule counted on a day, in words: a line for each condition. Of today it is said as of a day that is still going.
    List<String> linesOf(HabitTryDay day) => [for (final words in countedWords(table, ruled, day.parts, past: day.date != today)) wordsText(words, t)];

    final pointed = _pointed == null ? -1 : days.indexWhere((day) => day.date == _pointed);
    final unit = habit.rule.all.length == 1 ? table.sourceOf(habit.rule.all.single.of)?.unit : null;
    // What is so or is not on a day has no range to speak of.
    final usual = tried.usual == null || unit == null || (unit == RuleUnit.yes && !habit.rule.weekly)
        ? null
        : t('habits.rule.preview.usual', {'low': ruleUsualText(unit, tried.usual!.low), 'high': ruleUsualText(unit, tried.usual!.high)});

    return [
      LayoutBuilder(
        builder: (context, box) {
          final width = box.maxWidth;
          final x = chart.linearScale((0, max(1, days.length).toDouble()), (_pad.left, width - _pad.right));
          double middleOf(int index) => x(index + 0.5);

          void point(Offset at, {bool again = false}) {
            if (days.isEmpty) return;
            final nearest = days[chart.nearestIndex([for (var index = 0; index < days.length; index++) middleOf(index)], at.dx)].date;
            // A second tap on the same day puts its words away.
            setState(() => _pointed = again && nearest == _pointed ? null : nearest);
          }

          final room = max(0.0, min(240.0, width));
          return Stack(
            clipBehavior: Clip.none,
            children: [
              Semantics(
                container: true,
                image: true,
                label: t('chart.summary', {
                  'label': t('habits.rule.preview.title', {'n': tryDays}),
                  'from': dayMonthYear(days.firstOrNull?.date ?? today),
                  'to': dayMonthYear(today),
                }),
                child: GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  excludeFromSemantics: true,
                  onTapUp: (touch) => point(touch.localPosition, again: true),
                  onHorizontalDragUpdate: (touch) => point(touch.localPosition),
                  child: CustomPaint(
                    size: Size(width, _height),
                    painter: _Painter(
                      bars: bars,
                      line: line,
                      x: x,
                      pointed: pointed < 0 ? null : pointed,
                      colors: c,
                      text: chartTextOf(context),
                      scaler: MediaQuery.textScalerOf(context),
                    ),
                  ),
                ),
              ),
              if (pointed >= 0)
                Positioned(
                  left: (middleOf(pointed) - room / 2).clamp(0.0, max(0.0, width - room)),
                  width: room,
                  top: 0,
                  child: IgnorePointer(
                    child: Center(
                      child: ChartReadout([
                        Text(
                          capitalised(weekdayDayMonth(days[pointed].date)),
                          style: context.tiny.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
                        ),
                        if (linesOf(days[pointed]) case final lines when lines.isNotEmpty)
                          Text(
                            lines.join(' · '),
                            style: context.tiny.copyWith(color: c.text, fontFeatures: tabular),
                          ),
                        if (bars[pointed].kept) Text(t('habits.status.done'), style: context.tiny),
                      ]),
                    ),
                  ),
                ),
            ],
          );
        },
      ),
      ChartFoot(
        keys: [
          ChartKey(t('habits.status.done'), color: c.primary),
          ChartKey(t('habits.rule.preview.other'), color: c.accented),
          if (bars.any(empty)) _MarkKey(t('habits.rule.preview.unknown'), dot: true),
          if (lineWords != null) _MarkKey(lineWords, dot: false),
        ],
        table: _table,
        onTable: () => setState(() => _table = !_table),
      ),
      if (_table)
        ConstrainedBox(
          constraints: const BoxConstraints(maxHeight: 260),
          child: SingleChildScrollView(
            child: Table(
              columnWidths: const {1: FlexColumnWidth(1.4)},
              border: TableBorder(horizontalInside: BorderSide(color: c.border)),
              children: [
                TableRow(children: [ChartCell(t('chart.date'), head: true), ChartCell(t('habits.rule.preview.counted'), end: true, head: true)]),
                for (final (index, day) in days.indexed.toList().reversed)
                  TableRow(
                    children: [
                      ChartCell(capitalised(weekdayDayMonthShort(day.date))),
                      ChartCell([...linesOf(day), if (bars[index].kept) t('habits.status.done')].join(' · '), end: true),
                    ],
                  ),
              ],
            ),
          ),
        ),
      Text(tried.kept > 0 ? t('habits.rule.preview.kept', const {}, tried.kept) : t('habits.rule.preview.keptNone'), style: context.small),
      // Under a line a bar reads as the number of its day, which over a week it is not.
      if (habit.rule.weekly && line != null) Text(t('habits.rule.preview.weekly'), style: context.smallMuted),
      if (tried.known < days.length) Text(t('habits.rule.preview.known', {'known': tried.known, 'n': days.length}), style: context.smallMuted),
      if (usual != null) Text(usual, style: context.smallMuted),
    ];
  }
}

/// What a mark that is no filled piece stands for: the dot of a day with nothing to go by, or the
/// line of what is asked.
class _MarkKey extends StatelessWidget {
  const _MarkKey(this.label, {required this.dot});
  final String label;
  final bool dot;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Row(
      mainAxisSize: MainAxisSize.min,
      spacing: 6,
      children: [
        SizedBox(
          width: 16,
          height: 10,
          child: CustomPaint(painter: _MarkPainter(dot ? c.dimmed : c.muted, dot: dot)),
        ),
        Flexible(child: Text(label, style: context.tiny)),
      ],
    );
  }
}

void _dashes(Canvas canvas, double from, double to, double y, Paint paint) {
  for (var at = from; at < to; at += 7) {
    canvas.drawLine(Offset(at, y), Offset(min(at + 4, to), y), paint);
  }
}

class _MarkPainter extends CustomPainter {
  const _MarkPainter(this.color, {required this.dot});
  final Color color;
  final bool dot;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 1;
    dot ? canvas.drawCircle(size.center(Offset.zero), 1.5, paint) : _dashes(canvas, 0, size.width, size.height / 2, paint);
  }

  @override
  bool shouldRepaint(_MarkPainter old) => old.color != color || old.dot != dot;
}

class _Painter extends CustomPainter {
  const _Painter({
    required this.bars,
    required this.line,
    required this.x,
    required this.pointed,
    required this.colors,
    required this.text,
    required this.scaler,
  });
  final List<TryBar> bars;

  /// How high the line of what is asked lies, from 0 to 1. null: there is none.
  final double? line;
  final double Function(double day) x;
  final int? pointed;
  final AppColors colors;
  final TextStyle text;
  final TextScaler scaler;

  @override
  void paint(Canvas canvas, Size size) {
    final bottom = size.height - _pad.bottom;
    final right = size.width - _pad.right;
    final y = chart.linearScale((0, 1), (bottom, _pad.top));
    double middleOf(int index) => x(index + 0.5);

    canvas.drawLine(
      Offset(_pad.left, bottom + 0.5),
      Offset(right, bottom + 0.5),
      Paint()
        ..color = colors.border
        ..strokeWidth = 1,
    );
    // Two pixels of the surface between neighbours, and never a slab.
    final wide = min(18.0, max(2.0, x(1) - x(0) - 2));
    for (final (index, bar) in bars.indexed) {
      if (!bar.known && bar.share == 0) {
        canvas.drawCircle(Offset(middleOf(index), bottom - 4), 1.5, Paint()..color = colors.dimmed);
        continue;
      }
      final top = min(y(bar.share), bottom - _least);
      final corner = Radius.circular(max(0, min(3, min(wide / 2, bottom - top))));
      final own = bar.kept ? colors.primary : colors.accented;
      canvas.drawRRect(
        RRect.fromLTRBAndCorners(middleOf(index) - wide / 2, top, middleOf(index) + wide / 2, bottom, topLeft: corner, topRight: corner),
        Paint()..color = pointed == null || pointed == index ? own : own.withValues(alpha: 0.55),
      );
    }
    if (line case final line?) {
      _dashes(
        canvas,
        _pad.left,
        right,
        y(line),
        Paint()
          ..color = colors.muted
          ..strokeWidth = 1,
      );
    }
    if (bars.isNotEmpty) writeOnChart(canvas, dayMonthShort(bars.first.date), Offset(_pad.left, size.height - 8), 0, text, scaler);
    if (bars.length > 1) writeOnChart(canvas, dayMonthShort(bars.last.date), Offset(right, size.height - 8), 1, text, scaler);
  }

  @override
  bool shouldRepaint(_Painter old) => true;
}
