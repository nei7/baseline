import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/training.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';
import '../today/sync_notice.dart';
import 'exercise_picker.dart';
import 'training_store.dart';

/// The starting point of training: the workout to do next, this week's work, and the latest workouts.
class TrainingPage extends ConsumerStatefulWidget {
  const TrainingPage({super.key});

  @override
  ConsumerState<TrainingPage> createState() => _TrainingPageState();
}

class _TrainingPageState extends ConsumerState<TrainingPage> with Reloading {
  TrainingWeek? _week;

  @override
  Future<void> load() async {
    final store = ref.read(trainingProvider);
    await store.load();
    try {
      final summary = await store.api.getTrainingSummary(date: store.currentDate, weeks: 1);
      if (mounted) setState(() => _week = summary.weeks.lastOrNull);
    } on Object {
      // This week's numbers need the server; without it the rest of the screen still works.
    }
  }

  Future<void> _start(ProgramDay? day) async {
    final workout = await ref.read(trainingProvider).start(day, day?.name ?? t('training.freeWorkout'));
    if (mounted) unawaited(context.push('/training/workout/${workout.id}'));
  }

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(trainingProvider);
    final links = [
      ('programs', LucideIcons.clipboardList, '/training/programs'),
      ('exercises', LucideIcons.dumbbell, '/training/exercises'),
      ('history', LucideIcons.history, '/training/history'),
      ('body', LucideIcons.scale, '/training/body'),
    ];
    return PageBody(
      title: t('training.title'),
      description: t('training.lead'),
      onRefresh: load,
      children: [
        const SyncNotice(),
        if (store.pack == null && store.active == null)
          Waiting(errorKey: store.errorKey, onRetry: load)
        else ...[
          _next(store),
          if (_week case final week? when week.workouts > 0)
            AppCard(
              child: Gaps(14, [
                Heading(
                  t('training.week.title'),
                  hint: '${t('training.week.workouts', {}, week.workouts)} · ${t('training.week.hardSets', {}, week.hardSets)}',
                ),
                MuscleBars(week.muscles),
                Text(t('training.week.note'), style: context.smallMuted),
                if (week.muscles.any((row) => row.parts?.isNotEmpty ?? false)) Text(t('training.week.partsNote'), style: context.smallMuted),
              ]),
            ),
          if (store.pack case TrainingPack(:final recent) when recent.isNotEmpty)
            AppCard(
              child: Gaps(8, [
                Heading(
                  t('training.recent'),
                  trailing: Btn(t('training.allHistory'), look: Look.link, tone: Tone.neutral, small: true, onPressed: () => context.push('/training/history')),
                ),
                WorkoutRows(recent),
              ]),
            ),
        ],
        Semantics(
          container: true,
          explicitChildNodes: true,
          label: t('training.links.label'),
          child: Column(
            spacing: 8,
            children: [
              for (final pair in [links.sublist(0, 2), links.sublist(2)])
                Row(
                  spacing: 8,
                  children: [
                    for (final (key, icon, path) in pair)
                      Expanded(
                        child: Btn(
                          t('training.links.$key'),
                          icon: icon,
                          look: Look.outline,
                          tone: Tone.neutral,
                          block: true,
                          onPressed: () => context.push(path),
                        ),
                      ),
                  ],
                ),
            ],
          ),
        ),
      ],
    );
  }

  /// What to do now: the workout in progress, the next day of the plan, or making a plan.
  Widget _next(TrainingStore store) {
    final (active, program, next) = (store.active, store.activeProgram, store.nextDay);
    if (active != null) {
      return _big(t('training.inProgress'), active.name, null, [
        Btn(t('training.continue'), icon: LucideIcons.play, onPressed: () => context.push('/training/workout/${active.id}')),
      ]);
    }
    if (program != null && next != null) {
      final names = next.exercises.map((planned) => exerciseName(store.exerciseById[planned.exerciseId])).where((name) => name.isNotEmpty);
      return _big(t('training.next', {'program': program.name}), next.name, names.join(' · '), [
        Btn(t('training.start'), icon: LucideIcons.play, onPressed: () => _start(next)),
        for (final day in program.days)
          if (day.id != next.id) Btn(day.name, look: Look.outline, tone: Tone.neutral, onPressed: () => _start(day)),
        Btn(t('training.freeWorkout'), look: Look.ghost, tone: Tone.neutral, onPressed: () => _start(null)),
      ]);
    }
    return AppCard(
      child: Gaps(16, [
        Heading(t('training.noProgramTitle'), hint: t('training.noProgramBody')),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            Btn(t('training.makePlan'), icon: LucideIcons.clipboardList, onPressed: () => context.push('/training/programs/new')),
            Btn(t('training.freeWorkout'), look: Look.outline, tone: Tone.neutral, onPressed: () => _start(null)),
          ],
        ),
      ]),
    );
  }

  Widget _big(String over, String name, String? details, List<Widget> actions) => AppCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(over, style: context.smallMuted),
        Semantics(header: true, child: Text(name, style: context.title.copyWith(fontSize: 20))),
        if (details != null && details.isNotEmpty) Text(details, style: context.smallMuted),
        const SizedBox(height: 16),
        Wrap(spacing: 8, runSpacing: 8, children: actions),
      ],
    ),
  );
}

/// Finished workouts, and one in progress, as rows that open them.
class WorkoutRows extends StatelessWidget {
  const WorkoutRows(this.workouts, {super.key});
  final List<WorkoutSummary> workouts;

  @override
  Widget build(BuildContext context) => Rows([
    for (final item in workouts)
      LinkRow(
        key: ValueKey(item.id),
        title: item.name,
        subtitle:
            '${capitalised(weekdayDayMonthShort(item.date))} · '
            '${item.finishedAt == null ? t('training.inProgress') : t('training.setsAndVolume', {'sets': item.sets, 'volume': formatDecimal(item.volumeKg, 0)})}',
        onTap: () => context.push('/training/workout/${item.id}'),
      ),
  ], gap: 8);
}

/// Hard sets per muscle in a week, as bars from most to least. One hue, because the bars compare
/// amounts of the same thing; the names and the numbers stay in the text colours. Where in a muscle
/// the work went stands under it in words: the parts do not add up to the muscle, so they get no bars.
class MuscleBars extends StatelessWidget {
  const MuscleBars(this.muscles, {super.key});
  final List<MuscleSets> muscles;

  @override
  Widget build(BuildContext context) {
    final most = muscles.fold(1.0, (most, row) => row.sets > most ? row.sets : most);
    return Gaps(8, [
      for (final row in muscles)
        MergeSemantics(
          child: Gaps(2, [
            Row(
              spacing: 12,
              children: [
                SizedBox(
                  width: 128,
                  child: Text(muscleName(row.muscle), style: context.small, overflow: TextOverflow.ellipsis),
                ),
                Expanded(
                  child: FractionallySizedBox(
                    alignment: Alignment.centerLeft,
                    widthFactor: (row.sets / most).clamp(0.02, 1),
                    child: Container(
                      height: 8,
                      decoration: BoxDecoration(color: context.colors.strength, borderRadius: BorderRadius.circular(4)),
                    ),
                  ),
                ),
                SizedBox(
                  width: 36,
                  child: Text(
                    formatDecimal(row.sets, 1),
                    style: context.smallMuted.copyWith(fontFeatures: tabular),
                    textAlign: TextAlign.end,
                  ),
                ),
              ],
            ),
            if (row.parts case final parts? when parts.isNotEmpty)
              Text(
                [
                  for (final row in parts) t('training.week.setsOf', {'n': formatDecimal(row.sets, 1), 'muscle': partName(row.part)}),
                ].join(' · '),
                style: context.smallMuted,
              ),
          ]),
        ),
    ]);
  }
}

/// Training on the first screen: the workout in progress, the one done today, or the next one of
/// the plan. Nothing when there is no plan: the first screen does not nag about a module the
/// person has not started using.
class TrainingTodayCard extends ConsumerStatefulWidget {
  const TrainingTodayCard({super.key});

  @override
  ConsumerState<TrainingTodayCard> createState() => _TrainingTodayCardState();
}

class _TrainingTodayCardState extends ConsumerState<TrainingTodayCard> with Reloading {
  @override
  Future<void> load() => ref.read(trainingProvider).load(withExercises: false);

  @override
  Widget build(BuildContext context) {
    final store = ref.watch(trainingProvider);
    final done = store.pack?.recent.where((item) => item.finishedAt != null && item.date == store.currentDate).firstOrNull;
    final (active, next) = (store.active, store.nextDay);
    if (active == null && done == null && next == null) return const SizedBox.shrink();
    return AppCard(
      child: Heading(
        t('training.title'),
        hint: active != null
            ? t('training.today.inProgress', {'name': active.name})
            : done != null
            ? t('training.today.done', {'name': done.name})
            : t('training.today.next', {'name': next!.name}),
        trailing: active != null
            ? Btn(t('training.continue'), icon: LucideIcons.play, onPressed: () => context.push('/training/workout/${active.id}'))
            : done != null
            ? Icon(LucideIcons.check, size: 24, color: context.colors.primary)
            : Btn(t('training.today.open'), look: Look.outline, tone: Tone.neutral, onPressed: () => context.go('/training')),
      ),
    );
  }
}

final _historyProvider = FutureProvider.autoDispose<List<WorkoutSummary>>((ref) async {
  ref.watch(userIdProvider);
  final to = ref.read(sessionProvider).today();
  return (await ref.watch(apiProvider).listWorkouts(from: addDays(to, -365), to: to)).items;
});

/// Every workout of the last year, newest first, month by month.
class TrainingHistoryPage extends ConsumerWidget {
  const TrainingHistoryPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) => PageBody(
    title: t('training.history.title'),
    description: t('training.history.lead'),
    onRefresh: () => ref.refresh(_historyProvider.future),
    children: [
      Answer(
        ref.watch(_historyProvider),
        onRetry: () => ref.invalidate(_historyProvider),
        builder: (items) {
          final months = <String, List<WorkoutSummary>>{};
          for (final item in items) {
            (months[item.date.substring(0, 7)] ??= []).add(item);
          }
          return Gaps(16, [
            if (items.isEmpty) AppCard(child: Text(t('training.history.empty'), style: context.smallMuted)),
            for (final MapEntry(:key, value: workouts) in months.entries)
              AppCard(
                child: Gaps(12, [
                  Heading(capitalised(monthYear('$key-15')), trailing: Text(t('training.week.workouts', {}, workouts.length), style: context.smallMuted)),
                  WorkoutRows(workouts),
                ]),
              ),
          ]);
        },
      ),
    ],
  );
}
