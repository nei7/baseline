import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/planner.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';
import '../today/sync_notice.dart';
import 'month_view.dart';
import 'plan_item_row.dart';
import 'plan_page.dart';
import 'planner_store.dart';

/// A month of the plan. The grid shows which days have something; the day chosen is listed under
/// it with everything on it: tasks and events, and what training and the questionnaires put there.
class CalendarPage extends ConsumerStatefulWidget {
  const CalendarPage({super.key});

  @override
  ConsumerState<CalendarPage> createState() => _CalendarPageState();
}

class _CalendarPageState extends ConsumerState<CalendarPage> with Reloading {
  late LocalDate _selected = ref.read(sessionProvider).today();

  /// The first day of the month on the screen.
  late LocalDate _month = '${_selected.substring(0, 7)}-01';

  @override
  Future<void> load() async {
    final store = ref.read(plannerProvider);
    await (store.load(), _loadDays()).wait;
  }

  /// The days on the screen may reach past what the phone keeps: ask for them, and for what else is on them.
  Future<void> _loadDays() {
    final weeks = monthGrid(_month);
    return ref.read(plannerProvider).loadDays(weeks.first.first, weeks.last.last);
  }

  void _show(LocalDate date) {
    final turned = date.substring(0, 7) != _month.substring(0, 7);
    setState(() {
      _selected = date;
      // A day of the month before or after, shown at the edge of the grid, turns the page.
      _month = '${date.substring(0, 7)}-01';
    });
    if (turned) unawaited(_loadDays());
  }

  void _turn(int by) {
    final month = shiftMonth(_month, by);
    final now = ref.read(sessionProvider).today();
    // Keep a day chosen: today when its month comes up, the first of the month otherwise.
    _show(now.substring(0, 7) == month.substring(0, 7) ? now : month);
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(plannerProvider);
    final now = store.currentDate;
    final weeks = monthGrid(_month);
    final plan = planBetween(store.known, weeks.first.first, weeks.last.last);
    final workouts = store.layers.workouts.where((workout) => workout.date == _selected).toList();
    final questionnaires = store.layers.questionnaires.where((due) => due.date == _selected).toList();
    final items = plan[_selected] ?? const [];
    Widget mark(IconData icon) => SizedBox.square(dimension: 44, child: Icon(icon, size: 20, color: context.colors.muted));
    return PageBody(
      onRefresh: load,
      children: [
        Row(
          children: [
            Expanded(
              child: Semantics(header: true, child: Text(capitalised(monthYear(_month)), style: context.title)),
            ),
            IconBtn(LucideIcons.chevronLeft, label: t('plan.calendar.previous'), onPressed: () => _turn(-1)),
            if (_selected != now) Btn(t('plan.calendar.today'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => _show(now)),
            IconBtn(LucideIcons.chevronRight, label: t('plan.calendar.next'), onPressed: () => _turn(1)),
          ],
        ),
        const SyncNotice(),
        AppCard(
          padding: const EdgeInsets.all(12),
          child: MonthView(
            month: _month,
            selected: _selected,
            today: now,
            onSelect: _show,
            marksOf: (date) => (
              plan: plan[date]?.length ?? 0,
              workout: store.layers.workouts.any((workout) => workout.date == date),
              questionnaire: store.layers.questionnaires.any((due) => due.date == date),
            ),
          ),
        ),
        AppCard(
          child: Gaps(12, [
            Heading(capitalised(weekdayDayMonth(_selected))),
            if (items.isEmpty && workouts.isEmpty && questionnaires.isEmpty)
              Text(t('plan.empty.day'), style: context.smallMuted)
            else
              Rows([
                for (final occurrence in items) PlanItemRow(occurrence.item, key: ValueKey(occurrence.item.id)),
                // What other parts of the app put on the day. Each is changed where it lives.
                for (final workout in workouts)
                  LinkRow(
                    leading: mark(workout.done ? LucideIcons.check : LucideIcons.dumbbell),
                    title: workout.name,
                    subtitle: t(workout.done ? 'plan.calendar.workoutDone' : 'plan.calendar.workoutPlanned'),
                    onTap: () => workout.workoutId == null ? context.go('/training') : context.push('/training/workout/${workout.workoutId}'),
                  ),
                for (final due in questionnaires)
                  LinkRow(
                    leading: mark(LucideIcons.clipboardList),
                    title: t('questionnaires.names.${due.questionnaire.wire}'),
                    subtitle: t('plan.calendar.questionnaireDue'),
                    onTap: () => context.push('/mind/questionnaires/${due.questionnaire.wire}'),
                  ),
              ], gap: 8),
            QuickTask(date: _selected, placeholder: t('plan.quick.day')),
          ]),
        ),
      ],
    );
  }
}
