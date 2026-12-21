import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/habits.dart';
import '../../domain/nights.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../habits/habit_row.dart';
import '../nights/nights_store.dart';
import '../nights/signals_page.dart';
import '../nights/signals_store.dart';
import '../nights/sleep_page.dart';
import '../nutrition/macro_meters.dart';
import '../plan/plan_today_card.dart';
import '../progress/level_card.dart';
import '../training/training_page.dart';
import 'checkin_card.dart';
import 'sync_notice.dart';
import 'today_store.dart';

class TodayPage extends ConsumerStatefulWidget {
  const TodayPage({super.key});

  @override
  ConsumerState<TodayPage> createState() => _TodayPageState();
}

class _TodayPageState extends ConsumerState<TodayPage> with Reloading {
  @override
  Future<void> load() => (ref.read(todayProvider).load(), ref.read(nightsProvider).load(), ref.read(signalsProvider).load()).wait;

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(todayProvider);
    final session = ref.watch(sessionProvider);
    final day = store.day;
    final night = day == null ? null : ref.watch(nightsProvider).nightOf(day.date);
    final hard = day?.mode == DayMode.hard;
    final hour = DateTime.now().hour;
    final greeting = hour < 5
        ? 'night'
        : hour < 12
        ? 'morning'
        : hour < 18
        ? 'afternoon'
        : 'evening';
    return PageBody(
      onRefresh: load,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 12,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(capitalised(weekdayDayMonth(day?.date ?? session.today())), style: context.smallMuted),
                  Semantics(
                    header: true,
                    child: Text(t('today.$greeting', {'name': session.profile?.displayName ?? session.me?.user.name ?? ''}), style: context.title),
                  ),
                ],
              ),
            ),
            if (day != null)
              Btn(
                t(hard ? 'today.hardOn' : 'today.hardOff'),
                icon: hard ? LucideIcons.cloudSun : LucideIcons.cloudRain,
                look: hard ? Look.soft : Look.ghost,
                tone: hard ? Tone.primary : Tone.neutral,
                small: true,
                onPressed: () => store.setMode(hard ? DayMode.normal : DayMode.hard),
              ),
          ],
        ),
        if (hard) Notice(t('today.hardTitle'), body: t('today.hardBody'), icon: LucideIcons.feather, tone: Tone.primary),
        const SyncNotice(),
        if (day != null) ...[
          CheckinCard(checkin: day.checkin, measuredSleep: night == null ? null : sleepHoursOf(night.asleepMin), onSave: store.saveCheckin),
          _HabitsCard(day, hard: hard),
          NightTodayCard(day.date),
          StepsTodayCard(day.date),
          PlanTodayCard(hard: hard),
          const TrainingTodayCard(),
          const NutritionTodayCard(),
          LevelCard(day.progress, link: true),
        ] else
          Waiting(errorKey: store.errorKey, onRetry: load),
      ],
    );
  }
}

class _HabitsCard extends ConsumerWidget {
  const _HabitsCard(this.day, {required this.hard});
  final Today day;
  final bool hard;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final store = ref.read(todayProvider);
    final due = day.habits.where((item) => item.due).toList();
    final notDue = day.habits.where((item) => !item.due).toList();
    Widget rows(List<TodayHabit> items) => Rows([
      for (final item in items)
        HabitRow(
          item,
          key: ValueKey(item.habit.id),
          hard: hard,
          onLog: (input) => store.logHabit(item.habit.id, input),
          onClear: () => store.clearHabitLog(item.habit.id),
        ),
    ]);
    return AppCard(
      child: Gaps(12, [
        Heading(
          t('today.habits'),
          trailing: due.isEmpty
              ? null
              : Text(
                  t('today.habitsKept', {'kept': due.where((item) => isKept(item.log?.status)).length, 'all': due.length}),
                  style: context.smallMuted.copyWith(fontFeatures: tabular),
                ),
        ),
        if (due.isNotEmpty) rows(due),
        if (notDue.isNotEmpty) ...[
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(t('today.notDue'), style: context.smallMuted),
          ),
          rows(notDue),
        ],
        if (day.habits.isNotEmpty)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(t('today.allHabits'), look: Look.link, tone: Tone.neutral, small: true, onPressed: () => context.push('/habits')),
          )
        else ...[
          Text(t('today.noHabits'), style: context.smallMuted),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              Btn(t('habits.fromLibrary'), icon: LucideIcons.library, onPressed: () => context.push('/habits/library')),
              Btn(t('habits.own'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, onPressed: () => context.push('/habits/new')),
            ],
          ),
        ],
      ]),
    );
  }
}
