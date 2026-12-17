import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/ids.dart';
import '../../domain/training.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import 'training_store.dart';

String muscleName(Muscle muscle) => t('muscles.${muscle.wire}');
String equipmentName(Equipment equipment) => t('equipment.${equipment.wire}');
String describeExercise(Exercise exercise) => '${muscleName(exercise.primaryMuscles.firstOrNull ?? Muscle.chest)} · ${equipmentName(exercise.equipment)}';

/// Choosing an exercise: a search over the catalogue and the person's own exercises, kept on the
/// phone so it also works in a gym without a connection. Making a new one of their own needs one.
Future<Exercise?> pickExercise(BuildContext context) =>
    showSheet<Exercise>(context, title: t('training.picker.title'), description: t('training.picker.lead'), builder: (_) => const _Picker());

class _Picker extends ConsumerStatefulWidget {
  const _Picker();

  @override
  ConsumerState<_Picker> createState() => _PickerState();
}

class _PickerState extends ConsumerState<_Picker> {
  String _query = '';
  Muscle? _muscle;

  @override
  Widget build(BuildContext context) {
    final results = searchExercises(ref.watch(trainingProvider).exercises, query: _query, muscle: _muscle, limit: 50);
    return Gaps(12, [
      TextBox(
        value: _query,
        onChanged: (query) => setState(() => _query = query),
        prefixIcon: LucideIcons.search,
        placeholder: t('training.picker.search'),
        semanticLabel: t('training.picker.search'),
      ),
      MuscleChoice(value: _muscle, onChanged: (muscle) => setState(() => _muscle = muscle)),
      if (results.isEmpty)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 12),
          child: Text(t('training.picker.none'), style: context.smallMuted),
        )
      else
        ExerciseRows(results, onTap: (exercise) => Navigator.pop(context, exercise)),
      Align(
        alignment: Alignment.centerLeft,
        child: Btn(
          t('training.picker.own'),
          icon: LucideIcons.plus,
          look: Look.outline,
          tone: Tone.neutral,
          onPressed: () async {
            final made = await openExerciseForm(context, suggestedName: _query.trim());
            if (made != null && context.mounted) Navigator.pop(context, made);
          },
        ),
      ),
    ]);
  }
}

class MuscleChoice extends StatelessWidget {
  const MuscleChoice({super.key, required this.value, required this.onChanged});
  final Muscle? value;
  final ValueChanged<Muscle?> onChanged;

  @override
  Widget build(BuildContext context) => Choice<Muscle?>(
    label: t('training.picker.muscle'),
    value: value,
    options: {null: t('training.picker.allMuscles'), for (final muscle in Muscle.values) muscle: muscleName(muscle)},
    onChanged: onChanged,
  );
}

class ExerciseRows extends StatelessWidget {
  const ExerciseRows(this.exercises, {super.key, required this.onTap});
  final List<Exercise> exercises;
  final ValueChanged<Exercise> onTap;

  @override
  Widget build(BuildContext context) => Rows([
    for (final exercise in exercises)
      LinkRow(
        key: ValueKey(exercise.id),
        title: exerciseName(exercise),
        subtitle: describeExercise(exercise),
        trailing: exercise.custom ? Pill(t('training.picker.ownBadge')) : null,
        onTap: () => onTap(exercise),
      ),
  ], gap: 6);
}

/// One of the person's own exercises: for the machine at their gym that no catalogue knows.
/// Resolves to the exercise as it was saved.
Future<Exercise?> openExerciseForm(BuildContext context, {Exercise? exercise, String suggestedName = ''}) => showSheet<Exercise>(
  context,
  title: t(exercise == null ? 'training.picker.ownTitle' : 'training.exercise.edit'),
  description: t('training.picker.ownLead'),
  builder: (_) => _ExerciseForm(exercise: exercise, suggestedName: suggestedName),
);

class _ExerciseForm extends ConsumerStatefulWidget {
  const _ExerciseForm({this.exercise, required this.suggestedName});
  final Exercise? exercise;
  final String suggestedName;

  @override
  ConsumerState<_ExerciseForm> createState() => _ExerciseFormState();
}

class _ExerciseFormState extends ConsumerState<_ExerciseForm> {
  late final _id = widget.exercise?.id ?? newId();
  late String _name = widget.exercise?.name ?? widget.suggestedName;
  late Equipment _equipment = widget.exercise?.equipment ?? Equipment.machine;
  late Tracking _tracking = widget.exercise?.tracking ?? Tracking.weightReps;
  late Muscle _primary = widget.exercise?.primaryMuscles.firstOrNull ?? Muscle.chest;
  late Set<Muscle> _secondary = {...?widget.exercise?.secondaryMuscles};
  bool _nameMissing = false;
  bool _saving = false;

  Future<void> _save() async {
    setState(() => _nameMissing = _name.trim().isEmpty);
    if (_nameMissing) return;
    setState(() => _saving = true);
    try {
      final saved = await ref
          .read(trainingProvider)
          .saveExercise(
            _id,
            ExerciseInput(
              name: _name.trim(),
              equipment: _equipment,
              tracking: _tracking,
              primaryMuscles: [_primary],
              secondaryMuscles: [..._secondary.where((muscle) => muscle != _primary)],
            ),
          );
      if (mounted) Navigator.pop(context, saved);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Gaps(20, [
    Field(
      t('training.exerciseForm.name'),
      error: _nameMissing ? t('training.exerciseForm.nameRequired') : null,
      child: TextBox(value: _name, onChanged: (value) => _name = value, maxLength: 80),
    ),
    Field(
      t('training.exerciseForm.equipment'),
      child: Choice(
        value: _equipment,
        options: {for (final value in Equipment.values) value: equipmentName(value)},
        onChanged: (value) => setState(() => _equipment = value),
      ),
    ),
    Field(
      t('training.exerciseForm.tracking'),
      help: widget.exercise == null ? null : t('training.exerciseForm.trackingLocked'),
      child: Choice(
        value: _tracking,
        enabled: widget.exercise == null,
        options: {for (final value in Tracking.values) value: t('training.tracking.${value.wire}')},
        onChanged: (value) => setState(() => _tracking = value),
      ),
    ),
    Field(
      t('training.exerciseForm.primary'),
      child: Choice(
        value: _primary,
        options: {for (final value in Muscle.values) value: muscleName(value)},
        onChanged: (value) => setState(() => _primary = value),
      ),
    ),
    Field(
      t('training.exerciseForm.secondary'),
      help: t('training.exerciseForm.secondaryHelp'),
      child: Wrap(
        spacing: 6,
        runSpacing: 6,
        children: [
          for (final muscle in Muscle.values)
            if (muscle != _primary)
              Chip2(
                muscleName(muscle),
                selected: _secondary.contains(muscle),
                onTap: () => setState(() => _secondary = _secondary.contains(muscle) ? ({..._secondary}..remove(muscle)) : {..._secondary, muscle}),
              ),
        ],
      ),
    ),
    Align(
      alignment: Alignment.centerRight,
      child: Btn(t(widget.exercise == null ? 'training.picker.ownSave' : 'common.save'), onPressed: _save, loading: _saving),
    ),
  ]);
}
