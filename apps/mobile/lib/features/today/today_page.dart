import 'dart:async';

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
import '../scores/scores_store.dart';
import '../scores/today_cards.dart';
import '../time/time_page.dart';
import '../time/time_store.dart';
import '../training/training_page.dart';
import 'checkin_card.dart';
import 'sync_notice.dart';
import 'today_store.dart';

class TodayPage extends ConsumerStatefulWidget {
  const TodayPage({super.key, this.habit, this.checkin = false});

  /// The habit a notification was about: the page opens at its row.
  final String? habit;

  /// A notification asked about the day: the check-in opens with its details.
  final bool checkin;

  @override
  ConsumerState<TodayPage> createState() => _TodayPageState();
}

class _TodayPageState extends ConsumerState<TodayPage> with Reloading {
  final _habitRow = GlobalKey();
  bool _atHabit = false;

  /// Whether the page itself is asking: it asks for the scores when the rest has answered.
  bool _loading = false;

  @override
  void initState() {
    super.initState();
    // The day changed on the server outside a load of the page: a check-in or a habit went out, or a
    // night came in. What the server makes of the day may have changed with it.
    ref.listenManual(todayProvider.select((store) => store.answers), (_, _) {
      if (!_loading) unawaited(ref.read(scoresProvider).loadToday());
    });
  }

  /// The scores and the aims come last: they are worked out from the nights and the pulse this phone
  /// has just sent.
  @override
  Future<void> load() async {
    // The time of today waits only for what this phone knows of its own use, and nothing here waits for it.
    final time = ref.read(timeProvider).loadToday();
    _loading = true;
    try {
      await (ref.read(todayProvider).load(), ref.read(nightsProvider).load(), ref.read(signalsProvider).load()).wait;
    } finally {
      _loading = false;
    }
    if (mounted) await ref.read(scoresProvider).loadToday();
    await time;
  }

  @override
  void didUpdateWidget(TodayPage old) {
    super.didUpdateWidget(old);
    if (widget.habit != old.habit) _atHabit = false;
  }

  /// Once, when the row is there: the day may come after the page.
  void _goToHabit() {
    if (_atHabit || widget.habit == null) return;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final row = _habitRow.currentContext;
      if (row == null || _atHabit) return;
      _atHabit = true;
      unawaited(Scrollable.ensureVisible(row, alignment: 0.2, duration: const Duration(milliseconds: 250)));
    });
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(todayProvider);
    final session = ref.watch(sessionProvider);
    final day = store.day;
    final night = day == null ? null : ref.watch(nightsProvider).nightOf(day.date);
    if (day != null) _goToHabit();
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
          CheckinCard(
            checkin: day.checkin,
            measuredSleep: night == null ? null : sleepHoursOf(night.asleepMin),
            onSave: store.saveCheckin,
            open: widget.checkin,
          ),
          ScoresTodayCard(day.date),
          const AimsTodayCard(),
          _HabitsCard(day, hard: hard, shown: widget.habit, shownKey: _habitRow),
          NightTodayCard(day.date),
          StepsTodayCard(day.date),
          TimeTodayCard(day.date),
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
  const _HabitsCard(this.day, {required this.hard, required this.shown, required this.shownKey});
  final Today day;
  final bool hard;

  /// The habit the page was opened for, and the key its row gets so that it can be scrolled to.
  final String? shown;
  final Key shownKey;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final store = ref.read(todayProvider);
    final due = day.habits.where((item) => item.due).toList();
    final notDue = day.habits.where((item) => !item.due).toList();
    Widget rows(List<TodayHabit> items) => Rows([
      for (final item in items)
        HabitRow(
          item,
          key: item.habit.id == shown ? shownKey : ValueKey(item.habit.id),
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
