import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/ids.dart';
import '../../domain/training.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import '../training/exercise_picker.dart';
import '../training/training_store.dart';
import 'level_card.dart';

String _nameOf(Goal goal) => goal.kind == GoalKind.weight ? t('progress.goals.weight') : goal.exerciseName ?? t('progress.goals.lift');

/// Where the pace leads, in one sentence, with no promise in it.
String _outlook(Goal goal) {
  if (goal.reached) return t('progress.goals.reached');
  final perWeek = goal.perWeekKg;
  if (perWeek == null) return t('progress.goals.tooEarly');
  final pace = '${perWeek > 0 ? '+' : ''}${formatDecimal(perWeek)}';
  final forecast = goal.forecast;
  if (forecast == null) return t('progress.goals.noForecast', {'pace': pace});
  return t('progress.goals.forecast', {'pace': pace, 'date': dayMonthYear(forecast)});
}

/// Goals with a number: the way from the start to the target, and where the present pace leads.
class GoalsCard extends ConsumerWidget {
  const GoalsCard(this.goals, {super.key, required this.onChanged});
  final List<Goal> goals;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    Future<void> open(Goal? goal) async {
      final changed = await showSheet<bool>(
        context,
        title: t(goal == null ? 'progress.goals.newTitle' : 'progress.goals.editTitle'),
        description: t('progress.goals.formLead'),
        builder: (_) => _GoalForm(goal),
      );
      if (changed ?? false) onChanged();
    }

    return AppCard(
      child: Gaps(16, [
        Heading(
          t('progress.goals.title'),
          hint: goals.isEmpty ? t('progress.goals.empty') : null,
          trailing: Btn(t('progress.goals.add'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => open(null)),
        ),
        for (final goal in goals)
          Gaps(6, [
            Row(
              children: [
                Expanded(
                  child: Text(_nameOf(goal), style: context.body, overflow: TextOverflow.ellipsis),
                ),
                IconBtn(LucideIcons.pencil, label: t('progress.goals.edit', {'name': _nameOf(goal)}), onPressed: () => open(goal), size: 18),
              ],
            ),
            Text.rich(
              TextSpan(
                text: '${formatDecimal(goal.currentKg, 1)} ',
                style: TextStyle(fontSize: 24, fontWeight: FontWeight.w600, color: context.colors.highlighted, fontFeatures: tabular),
                children: [
                  TextSpan(
                    text: t('progress.goals.ofTarget', {'target': formatDecimal(goal.targetKg, 1)}),
                    style: context.smallMuted.copyWith(fontSize: 16, fontWeight: FontWeight.w400),
                  ),
                ],
              ),
            ),
            Meter(goal.fraction, color: context.colors.primary, label: _nameOf(goal), valueLabel: '${(goal.fraction * 100).round()}%'),
            Text(t('progress.goals.since', {'start': formatDecimal(goal.startKg, 1), 'date': dayMonthYear(goal.startDate)}), style: context.smallMuted),
            Text(_outlook(goal), style: context.smallMuted),
          ]),
      ]),
    );
  }
}

class _GoalForm extends ConsumerStatefulWidget {
  const _GoalForm(this.goal);
  final Goal? goal;

  @override
  ConsumerState<_GoalForm> createState() => _GoalFormState();
}

class _GoalFormState extends ConsumerState<_GoalForm> {
  late final String _id = widget.goal?.id ?? newId();
  late GoalKind _kind = widget.goal?.kind ?? GoalKind.weight;
  late String? _exerciseId = widget.goal?.exerciseId;
  late String? _exerciseName = widget.goal?.exerciseName;
  late double? _target = widget.goal?.targetKg;
  bool _busy = false;
  String? _problem;

  Future<void> _attempt(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _problem = null;
    });
    try {
      await action();
      if (mounted) Navigator.pop(context, true);
    } on Object catch (error) {
      final issue = error is ApiProblem ? error.issues.firstOrNull?.message : null;
      final key = switch (issue) {
        'underweight' => 'progress.goals.underweight',
        'Nothing recorded yet' => 'progress.goals.nothingYet.${_kind.wire}',
        _ => problemMessageKey(error),
      };
      if (mounted) setState(() => _problem = key);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _save() async {
    await leaveField();
    final target = _target;
    if (_kind == GoalKind.lift && _exerciseId == null) return setState(() => _problem = 'progress.goals.needsLift');
    if (target == null || target <= 0) return setState(() => _problem = 'progress.goals.needsTarget');
    await _attempt(
      () => ref
          .read(apiProvider)
          .putGoal(
            id: _id,
            body: GoalInput(kind: _kind, exerciseId: _kind == GoalKind.lift ? _exerciseId : null, targetKg: target, date: ref.read(sessionProvider).today()),
          ),
    );
  }

  Future<void> _pick() async {
    final store = ref.read(trainingProvider);
    if (store.exercises.isEmpty) await store.load();
    if (!mounted) return;
    final exercise = await pickExercise(context);
    if (exercise == null || !mounted) return;
    setState(() {
      _exerciseId = exercise.id;
      _exerciseName = exerciseName(exercise);
      _problem = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final fresh = widget.goal == null;
    return Gaps(16, [
      if (fresh)
        Segments(
          label: t('progress.goals.kind'),
          value: _kind,
          options: {for (final kind in GoalKind.values) kind: t('progress.goals.${kind.wire}')},
          onChanged: (kind) => setState(() {
            _kind = kind;
            _problem = null;
          }),
        ),
      if (_kind == GoalKind.lift) ...[
        Text(t('progress.goals.liftLead'), style: context.smallMuted),
        if (fresh)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(_exerciseName ?? t('progress.goals.chooseLift'), icon: LucideIcons.dumbbell, look: Look.outline, tone: Tone.neutral, onPressed: _pick),
          ),
      ],
      Field(
        t('progress.goals.target'),
        child: NumberBox(value: _target, onChanged: (value) => _target = value, max: 500, label: t('progress.goals.target')),
      ),
      if (_problem != null) Notice(t(_problem!), icon: LucideIcons.circleAlert, tone: Tone.warning),
      Btn(t('common.save'), onPressed: _save, loading: _busy, block: true),
      if (!fresh)
        Btn(
          t('progress.goals.remove'),
          icon: LucideIcons.trash2,
          look: Look.ghost,
          tone: Tone.error,
          block: true,
          onPressed: _busy ? null : () => _attempt(() => ref.read(apiProvider).deleteGoal(id: _id)),
        ),
    ]);
  }
}
