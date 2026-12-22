import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../../domain/training.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import 'exercise_pages.dart';

/// What a set would be if it went as suggested, or as last time when the plan says nothing.
({double? weightKg, int? reps, int? durationSec}) expectedSet(int index, Suggestion? suggestion, ExerciseHistory? history) {
  if (suggestion != null && suggestion.reason != SuggestionReason.firstTime) return (weightKg: suggestion.weightKg, reps: suggestion.reps, durationSec: null);
  final last = [...?history?.sessions.firstOrNull?.sets.where((set) => set.type != SetType.warmup)];
  final before = last.isEmpty ? null : last[index < last.length ? index : last.length - 1];
  return (weightKg: before?.weightKg, reps: before?.reps ?? suggestion?.reps, durationSec: before?.durationSec);
}

/// Ticking a set off, or taking that back. Empty fields take the suggested numbers, so a set that
/// went to plan is one tap. [missing] names what has to be typed in first: a set with a hole in it
/// would quietly spoil "last time" and every number built on it.
({WorkoutExercise entry, String? missing}) toggleSet(
  WorkoutExercise entry,
  int index, {
  required Tracking tracking,
  required ExerciseHistory? history,
  required LocalDate date,
  required DateTime now,
}) {
  WorkoutExercise withSet(WorkoutSet set) => entry.copyWith(sets: [for (final (at, other) in entry.sets.indexed) at == index ? set : other]);
  final set = entry.sets[index];
  if (set.completedAt != null) return (entry: withSet(set.copyWith(completedAt: null)), missing: null);

  final timed = tracking == Tracking.duration;
  final guess = expectedSet(index, exerciseGuide(entry.prescription, tracking, history, date).suggestion, history);
  final filled = set.copyWith(
    weightKg: set.weightKg ?? (timed ? null : guess.weightKg),
    reps: timed ? null : set.reps ?? guess.reps,
    durationSec: timed ? set.durationSec ?? guess.durationSec : null,
  );
  final missing = timed
      ? ((filled.durationSec ?? 0) > 0 ? null : 'training.workout.needSeconds')
      : (filled.reps ?? 0) <= 0 || (tracking == Tracking.weightReps && filled.weightKg == null)
      ? (tracking == Tracking.weightReps ? 'training.workout.needWeightAndReps' : 'training.workout.needReps')
      : null;
  return missing != null ? (entry: entry, missing: missing) : (entry: withSet(filled.copyWith(completedAt: now.toUtc().toIso8601String())), missing: null);
}

/// One exercise of a workout: what was done last time, what to aim for today, and a row per set.
class WorkoutExerciseCard extends StatelessWidget {
  const WorkoutExerciseCard({
    super.key,
    required this.entry,
    required this.exercise,
    required this.history,
    required this.date,
    required this.onChange,
    required this.onToggle,
    required this.onSwap,
    required this.onRemove,
  });
  final WorkoutExercise entry;
  final Exercise? exercise;
  final ExerciseHistory? history;

  /// The day of the workout.
  final LocalDate date;

  /// Hands over a change to the exercise as it is when the change is applied.
  final void Function(WorkoutExercise Function(WorkoutExercise entry) change) onChange;
  final ValueChanged<int> onToggle;
  final VoidCallback onSwap;
  final VoidCallback onRemove;

  Tracking get _tracking => exercise?.tracking ?? Tracking.weightReps;
  String get _plus => _tracking == Tracking.bodyweightReps ? '+' : '';

  void _patch(int index, WorkoutSet Function(WorkoutSet set) change) =>
      onChange((entry) => entry.copyWith(sets: [for (final (at, set) in entry.sets.indexed) at == index ? change(set) : set]));

  /// One line on what to aim for, in words that say why.
  String? _aim(Suggestion? suggestion) {
    final plan = entry.prescription;
    if (plan == null) return null;
    final range = {'min': plan.repMin, 'max': plan.repMax};
    // A timed exercise has no load to build on; the plan's range is the whole guide.
    if (_tracking == Tracking.duration) return t('training.aim.seconds', range);
    if (suggestion == null) return null;
    final load = suggestion.weightKg == null ? '' : '$_plus${formatDecimal(suggestion.weightKg)} kg × ';
    final target = {'target': '$load${suggestion.reps}', 'max': plan.repMax};
    return switch (suggestion.reason) {
      SuggestionReason.firstTime => t(_tracking == Tracking.bodyweightReps ? 'training.aim.firstTimeBodyweight' : 'training.aim.firstTime', range),
      SuggestionReason.increase => t('training.aim.increase', target),
      SuggestionReason.spare => t('training.aim.spare', target),
      SuggestionReason.afterLighter => t('training.aim.afterLighter', target),
      SuggestionReason.addReps => t('training.aim.addReps', target),
      SuggestionReason.repeat => t('training.aim.repeat', target),
    };
  }

  /// Working sets are numbered; the other kinds get a letter.
  String _badge(int index) {
    final set = entry.sets[index];
    if (set.type != SetType.working) return t('training.setTypeShort.${set.type.wire}');
    return '${entry.sets.take(index + 1).where((other) => other.type == SetType.working).length}';
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final known = exerciseName(exercise);
    final name = known.isEmpty ? t('training.workout.unknownExercise') : known;
    final guide = exerciseGuide(entry.prescription, _tracking, history, date);
    final aim = _aim(guide.suggestion);
    final timed = _tracking == Tracking.duration;

    // Sets a lighter session would change; none once the first is ticked off or all are light.
    final lighter = guide.lighter;
    final working = entry.sets.where((set) => set.type != SetType.warmup);
    final toLighten = {
      if (lighter != null && working.every((set) => set.completedAt == null))
        for (final set in working)
          if (set.weightKg != lighter.weightKg || set.reps != lighter.reps) set.id,
    };

    Widget cells(Widget badge, List<Widget> fields, Widget tick) => Row(
      spacing: 6,
      children: [
        SizedBox(width: 36, child: badge),
        for (final (at, field) in fields.indexed) at == 2 ? SizedBox(width: 54, child: field) : Expanded(child: field),
        SizedBox(width: 44, child: tick),
      ],
    );
    Widget column(String key) => Text(t('training.workout.$key'), style: context.tiny, textAlign: TextAlign.center);

    Widget row(int index) {
      final set = entry.sets[index];
      final expected = expectedSet(index, guide.suggestion, history);
      final done = set.completedAt != null;
      final said = {'n': index + 1, 'name': name};
      String? hint(num? value) => value == null ? null : formatDecimal(value);
      return Container(
        key: ValueKey(set.id),
        padding: const EdgeInsets.symmetric(vertical: 3),
        decoration: BoxDecoration(color: done ? c.primary.withValues(alpha: 0.1) : null, borderRadius: BorderRadius.circular(8)),
        child: cells(
          PopupMenuButton<VoidCallback>(
            tooltip: t('training.workout.setMenu', said),
            color: Theme.of(context).colorScheme.surfaceContainerHigh,
            onSelected: (action) => action(),
            itemBuilder: (context) => [
              for (final type in SetType.values)
                CheckedPopupMenuItem(
                  value: () => _patch(index, (set) => set.copyWith(type: type)),
                  checked: set.type == type,
                  child: Text(t('training.setType.${type.wire}'), style: context.small),
                ),
              const PopupMenuDivider(),
              PopupMenuItem(
                value: () => onChange((entry) => entry.copyWith(sets: [...entry.sets.where((other) => other.id != set.id)])),
                child: Text(t('training.workout.removeSet'), style: context.small.copyWith(color: c.error)),
              ),
            ],
            child: Semantics(
              button: true,
              label: t('training.workout.setMenu', said),
              excludeSemantics: true,
              child: SizedBox(
                height: 44,
                child: Center(
                  child: Text(
                    _badge(index),
                    style: context.small.copyWith(fontWeight: FontWeight.w500, fontFeatures: tabular),
                  ),
                ),
              ),
            ),
          ),
          timed
              ? [
                  NumberBox(
                    value: set.durationSec?.toDouble(),
                    live: false,
                    dense: true,
                    align: TextAlign.center,
                    integer: true,
                    max: 86400,
                    placeholder: hint(expected.durationSec),
                    label: t('training.workout.secondsOf', said),
                    onChanged: (value) => _patch(index, (set) => set.copyWith(durationSec: value?.toInt())),
                  ),
                ]
              : [
                  NumberBox(
                    value: set.weightKg,
                    live: false,
                    dense: true,
                    align: TextAlign.center,
                    max: 2000,
                    placeholder: hint(expected.weightKg),
                    label: t('training.workout.weightOf', said),
                    onChanged: (value) => _patch(index, (set) => set.copyWith(weightKg: value)),
                  ),
                  NumberBox(
                    value: set.reps?.toDouble(),
                    live: false,
                    dense: true,
                    align: TextAlign.center,
                    integer: true,
                    max: 1000,
                    placeholder: hint(expected.reps),
                    label: t('training.workout.repsOf', said),
                    onChanged: (value) => _patch(index, (set) => set.copyWith(reps: value?.toInt())),
                  ),
                  NumberBox(
                    value: set.rir?.toDouble(),
                    live: false,
                    dense: true,
                    align: TextAlign.center,
                    integer: true,
                    max: 10,
                    placeholder: hint(entry.prescription?.targetRir),
                    label: t('training.workout.rirOf', said),
                    onChanged: (value) => _patch(index, (set) => set.copyWith(rir: value?.toInt())),
                  ),
                ],
          RoundTick(on: done, label: t(done ? 'training.workout.undoSet' : 'training.workout.doSet', said), onTap: () => onToggle(index)),
        ),
      );
    }

    return AppCard(
      padding: const EdgeInsets.fromLTRB(12, 12, 12, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.only(left: 4, top: 4),
                  child: Gaps(2, [
                    Semantics(header: true, child: Text(name, style: context.strong)),
                    if (guide.last case final last?)
                      Text(t('training.workout.last', {'date': dayMonthShort(last.date), 'sets': last.text}), style: context.smallMuted),
                    if (aim != null) Text(aim, style: context.small),
                    if (lighter != null && toLighten.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(t('training.stall.hint', {'date': dayMonthShort(lighter.since)}), style: context.smallMuted),
                      Align(
                        alignment: Alignment.centerLeft,
                        child: Btn(
                          t('training.stall.lighten', {'target': '$_plus${formatDecimal(lighter.weightKg)} kg × ${lighter.reps}'}),
                          icon: LucideIcons.feather,
                          look: Look.outline,
                          tone: Tone.neutral,
                          small: true,
                          onPressed: () => onChange(
                            (entry) => entry.copyWith(
                              sets: [
                                for (final set in entry.sets) toLighten.contains(set.id) ? set.copyWith(weightKg: lighter.weightKg, reps: lighter.reps) : set,
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                    if (entry.note != null) Text(entry.note!, style: context.smallMuted.copyWith(fontStyle: FontStyle.italic)),
                    if (exercise case final exercise?) ...[
                      const SizedBox(height: 4),
                      Align(
                        alignment: Alignment.centerLeft,
                        child: Btn(
                          t('training.workout.preview'),
                          semanticLabel: t('training.workout.previewOf', {'name': name}),
                          icon: LucideIcons.eye,
                          look: Look.outline,
                          tone: Tone.neutral,
                          small: true,
                          onPressed: () => previewExercise(context, exercise),
                        ),
                      ),
                    ],
                  ]),
                ),
              ),
              MoreMenu([
                if (exercise case final exercise?)
                  (
                    label: t('training.workout.exerciseHistory'),
                    icon: LucideIcons.chartNoAxesColumn,
                    onTap: () => context.push('/training/exercises/${exercise.id}'),
                  ),
                (label: t('training.workout.swapExercise'), icon: LucideIcons.replace, onTap: onSwap),
                (label: t('training.workout.removeExercise'), icon: LucideIcons.trash2, onTap: onRemove),
              ], label: t('training.workout.exerciseMenu', {'name': name})),
            ],
          ),
          if (entry.sets.isNotEmpty) ...[
            const SizedBox(height: 8),
            ExcludeSemantics(
              child: cells(
                const SizedBox.shrink(),
                timed ? [column('seconds')] : [column(_tracking == Tracking.bodyweightReps ? 'addedKg' : 'kg'), column('reps'), column('rir')],
                const SizedBox.shrink(),
              ),
            ),
            for (var index = 0; index < entry.sets.length; index++) row(index),
          ],
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(
              t('training.workout.addSet'),
              icon: LucideIcons.plus,
              look: Look.ghost,
              tone: Tone.neutral,
              small: true,
              onPressed: () => onChange((entry) {
                // The next set starts from the one before it: most sets repeat the load.
                final last = entry.sets.lastOrNull;
                final next = newWorkoutSet(newId()).copyWith(type: last?.type == SetType.warmup ? SetType.warmup : SetType.working, weightKg: last?.weightKg);
                return entry.copyWith(sets: [...entry.sets, next]);
              }),
            ),
          ),
        ],
      ),
    );
  }
}
