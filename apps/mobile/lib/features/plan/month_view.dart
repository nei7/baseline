import 'package:flutter/material.dart';

import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';

/// What a day of the grid has: how many things of the plan, and whether training or a questionnaire falls on it.
typedef DayMarks = ({int plan, bool workout, bool questionnaire});

/// A month as a grid of days, Monday first. Each day is a button; under its number are up to three
/// marks, always in the same places: the plan on the left, training in the middle, a questionnaire
/// on the right. Place and colour say the same thing, and the legend names them.
class MonthView extends StatelessWidget {
  const MonthView({super.key, required this.month, required this.selected, required this.today, required this.marksOf, required this.onSelect});

  /// Any day of the month to show.
  final LocalDate month;
  final LocalDate selected;
  final LocalDate today;
  final DayMarks Function(LocalDate date) marksOf;
  final ValueChanged<LocalDate> onSelect;

  /// The day in words, with what is on it: the marks are too small to be the only way to know.
  String _labelOf(LocalDate date, DayMarks marks) {
    final on = [
      if (marks.plan > 0) t('plan.calendar.inPlan', {}, marks.plan),
      if (marks.workout) t('plan.calendar.legend.workout'),
      if (marks.questionnaire) t('plan.calendar.legend.questionnaire'),
    ];
    return [weekdayDayMonth(date), if (on.isNotEmpty) on.join(', ')].join(': ');
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final legend = {'plan': c.organisation, 'workout': c.strength, 'questionnaire': c.mind};

    Widget day(LocalDate date) {
      final marks = marksOf(date);
      final chosen = date == selected;
      final color = date == today
          ? c.primary
          : date.substring(0, 7) == month.substring(0, 7)
          ? c.text
          : c.dimmed;
      return Expanded(
        child: Semantics(
          container: true,
          excludeSemantics: true,
          button: true,
          selected: chosen,
          label: _labelOf(date, marks),
          onTap: () => onSelect(date),
          child: Padding(
            padding: const EdgeInsets.all(2),
            child: Material(
              color: chosen ? c.primary.withValues(alpha: 0.1) : Colors.transparent,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(8),
                side: BorderSide(color: chosen ? c.primary : Colors.transparent),
              ),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: () => onSelect(date),
                child: SizedBox(
                  height: 46,
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    spacing: 4,
                    children: [
                      Text(
                        '${int.parse(date.substring(8))}',
                        style: context.small.copyWith(height: 1.2, color: color, fontWeight: date == today ? FontWeight.w600 : null, fontFeatures: tabular),
                      ),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        spacing: 4,
                        children: [
                          Dot(marks.plan > 0 ? c.organisation : Colors.transparent, size: 6),
                          Dot(marks.workout ? c.strength : Colors.transparent, size: 6),
                          Dot(marks.questionnaire ? c.mind : Colors.transparent, size: 6),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ExcludeSemantics(
          child: Row(
            children: [
              for (var weekday = 1; weekday <= 7; weekday++)
                Expanded(
                  child: Text(weekdayShort(weekday), style: context.tiny, textAlign: TextAlign.center),
                ),
            ],
          ),
        ),
        const SizedBox(height: 4),
        for (final week in monthGrid(month)) Row(children: [for (final date in week) day(date)]),
        const SizedBox(height: 10),
        Wrap(
          spacing: 16,
          runSpacing: 4,
          children: [
            for (final MapEntry(:key, value: color) in legend.entries)
              Row(
                mainAxisSize: MainAxisSize.min,
                spacing: 6,
                children: [
                  Dot(color, size: 6),
                  Text(t('plan.calendar.legend.$key'), style: context.tiny),
                ],
              ),
          ],
        ),
      ],
    );
  }
}
