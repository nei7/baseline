import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/planner.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';
import '../habits/habit_text.dart';
import 'plan_form.dart';
import 'planner_store.dart';

/// A rule in words: "codziennie", "co 2 tygodnie: pon., śr.".
String repeatText(Repeat repeat) {
  final rule = t('plan.repeat.${repeat.every.wire}', {}, repeat.interval);
  return repeat.every != RepeatUnit.week || repeat.weekdays.isEmpty ? rule : '$rule: ${weekdayList(repeat.weekdays)}';
}

/// One task or event on a list of the plan. A task is ticked off with the round button; a tap on
/// the words opens the form; moving it to another day is behind the menu.
class PlanItemRow extends ConsumerWidget {
  const PlanItemRow(this.item, {super.key, this.showDate = false});
  final PlannerItem item;

  /// Show the day the task is planned for, on lists that are not grouped by day.
  final bool showDate;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final store = ref.read(plannerProvider);
    final isTask = item.kind == PlannerKind.task;
    final done = item.doneDate != null;
    final hours = timeRange(item.time, item.durationMin);
    final details = [
      if (showDate && item.date != null) dayMonthShort(item.date!),
      if (hours != null) hours else if (item.durationMin != null) t('plan.row.about', {'time': formatMinutes(item.durationMin!)}),
      if (item.repeat != null) repeatText(item.repeat!),
      if (isTask && item.priority != Priority.normal) t('plan.priority.${item.priority.wire}'),
      if (item.energy != null) t('plan.energyShort.${item.energy!.wire}'),
    ].join(' · ');
    // What was expected of an activity and how it was, once both are known.
    final activity = item.activity;
    final outcome = activity?.gotPleasure == null || activity?.expectPleasure == null
        ? null
        : t('plan.activity.outcome', {'expected': activity!.expectPleasure, 'got': activity.gotPleasure});
    final now = store.currentDate;
    final tomorrow = addDays(now, 1);

    return Row(
      children: [
        if (isTask)
          RoundTick(
            on: done,
            label: t(done ? 'plan.row.undoNamed' : 'plan.row.doNamed', {'title': item.title}),
            onTap: () => unawaited(togglePlanItem(context, ref, item)),
          )
        else
          // An event is not ticked off: its place on the line is a mark, not a button.
          SizedBox.square(dimension: 44, child: Icon(LucideIcons.calendar, size: 20, color: c.muted)),
        const SizedBox(width: 12),
        Expanded(
          child: Semantics(
            container: true,
            button: true,
            child: InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: () => unawaited(openPlanForm(context, item: item)),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 44),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: context.strong.copyWith(
                        fontWeight: FontWeight.w500,
                        color: done ? c.muted : null,
                        decoration: done ? TextDecoration.lineThrough : null,
                        decorationColor: c.muted,
                      ),
                    ),
                    if (details.isNotEmpty)
                      Text(
                        details,
                        style: context.smallMuted.copyWith(fontFeatures: tabular),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    if (outcome != null)
                      Text(
                        outcome,
                        style: context.smallMuted.copyWith(fontFeatures: tabular),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
        MoreMenu([
          (label: t('plan.row.edit'), icon: LucideIcons.pencil, onTap: () => unawaited(openPlanForm(context, item: item))),
          if (isTask && !done) ...[
            if (item.date != now) (label: t('plan.row.toToday'), icon: LucideIcons.sun, onTap: () => unawaited(store.moveTo(item, now))),
            if (item.date != tomorrow) (label: t('plan.row.toTomorrow'), icon: LucideIcons.sunrise, onTap: () => unawaited(store.moveTo(item, tomorrow))),
            if (item.date != null) (label: t('plan.row.toInbox'), icon: LucideIcons.inbox, onTap: () => unawaited(store.moveTo(item, null))),
          ],
          (label: t('plan.row.remove'), icon: LucideIcons.trash2, onTap: () => unawaited(store.remove(item.id))),
        ], label: t('plan.row.more', {'title': item.title})),
      ],
    );
  }
}

/// The rows of one list of the plan.
class PlanRows extends StatelessWidget {
  const PlanRows(this.items, {super.key, this.showDate = false});
  final Iterable<PlannerItem> items;
  final bool showDate;

  @override
  Widget build(BuildContext context) => Rows([for (final item in items) PlanItemRow(item, key: ValueKey(item.id), showDate: showDate)], gap: 8);
}
