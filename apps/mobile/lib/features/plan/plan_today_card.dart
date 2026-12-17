import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/planner.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import 'plan_form.dart';
import 'plan_item_row.dart';
import 'planner_store.dart';

/// The plan on the first screen: what today holds, with tasks ticked off right here. On a hard day
/// only what takes little energy stays, with events, which happen anyway; the rest waits and says
/// so. Nothing at all until the person has put something into the plan.
class PlanTodayCard extends ConsumerStatefulWidget {
  const PlanTodayCard({super.key, required this.hard});
  final bool hard;

  @override
  ConsumerState<PlanTodayCard> createState() => _PlanTodayCardState();
}

class _PlanTodayCardState extends ConsumerState<PlanTodayCard> with Reloading {
  @override
  Future<void> load() => ref.read(plannerProvider).load();

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(plannerProvider);
    if (!store.loaded || store.known.isEmpty) return const SizedBox.shrink();
    final now = store.currentDate;
    final all = dayPlan(store.known, now).map((occurrence) => occurrence.item).toList();
    final shown = widget.hard ? all.where((item) => item.kind == PlannerKind.event || item.doneDate != null || item.energy == EnergyLevel.low).toList() : all;
    final waiting = all.length - shown.length;
    final earlier = earlierTasks(store.known, now).length;
    // Counted among what is shown: on a hard day the tasks that wait are not on the list of things to do.
    final open = shown.where(isOpenTask).length;
    return AppCard(
      child: Gaps(12, [
        Heading(
          t('plan.todayCard.title'),
          trailing: open == 0 ? null : Text(t('plan.todayCard.open', {'n': open}), style: context.smallMuted.copyWith(fontFeatures: tabular)),
        ),
        if (shown.isNotEmpty) PlanRows(shown) else if (all.isEmpty) Text(t('plan.empty.today'), style: context.smallMuted),
        if (widget.hard && waiting > 0) Text(t('plan.todayCard.waiting', {}, waiting), style: context.smallMuted),
        Wrap(
          spacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Btn(
              t('plan.todayCard.add'),
              icon: LucideIcons.plus,
              look: Look.soft,
              small: true,
              onPressed: () => unawaited(openPlanForm(context, start: newPlanInput(PlannerKind.task, now))),
            ),
            Btn(
              earlier > 0 ? t('plan.todayCard.earlier', {'n': earlier}) : t('plan.todayCard.all'),
              look: Look.ghost,
              tone: Tone.neutral,
              small: true,
              onPressed: () => context.go('/plan'),
            ),
          ],
        ),
      ]),
    );
  }
}
