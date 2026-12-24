import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/ids.dart';
import '../../domain/kitchen.dart';
import '../../domain/muscles.dart';
import '../../domain/training.dart';
import '../../domain/youtube.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../pictures/pictures.dart';
import 'training_store.dart';

String muscleName(Muscle muscle) => t('muscles.${muscle.wire}');
String partName(MusclePart part) => t('muscleParts.${part.wire}');

/// The name of a place. A group of one muscle is called as the muscle is.
String placeName(MusclePlace place) {
  if (Muscle.values.any((muscle) => muscle.wire == place.wire)) return t('muscles.${place.wire}');
  return t(MusclePart.values.any((part) => part.wire == place.wire) ? 'muscleParts.${place.wire}' : 'muscleGroups.${place.wire}');
}

String equipmentName(Equipment equipment) => t('equipment.${equipment.wire}');
String kindName(ExerciseKind kind) => t('training.kind.${kind.name}');

String describeExercise(Exercise exercise) =>
    '${kindName(kindOf(exercise))} · ${mainPlaces(exercise).map(placeName).join(', ')} · ${equipmentName(exercise.equipment)}';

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
  ExerciseKind? _kind;
  MusclePlace? _place;

  @override
  Widget build(BuildContext context) {
    final results = searchExercises(ref.watch(trainingProvider).exercises, query: _query, kind: _kind, place: _place, limit: 50);
    return Gaps(12, [
      TextBox(
        value: _query,
        onChanged: (query) => setState(() => _query = query),
        prefixIcon: LucideIcons.search,
        placeholder: t('training.picker.search'),
        semanticLabel: t('training.picker.search'),
      ),
      KindChips(value: _kind, onChanged: (kind) => setState(() => _kind = kind)),
      PlaceChoice(value: _place, onChanged: (place) => setState(() => _place = place)),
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

/// The kinds of exercises, one touch each. A second touch shows all of them again.
class KindChips extends StatelessWidget {
  const KindChips({super.key, required this.value, required this.onChanged});
  final ExerciseKind? value;
  final ValueChanged<ExerciseKind?> onChanged;

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    explicitChildNodes: true,
    label: t('training.kind.label'),
    child: Wrap(
      spacing: 6,
      runSpacing: 6,
      children: [for (final kind in ExerciseKind.values) Chip2(kindName(kind), selected: value == kind, onTap: () => onChanged(value == kind ? null : kind))],
    ),
  );
}

/// What part of the body to look for: a group of muscles, one muscle, or a part of it, one under the other.
class PlaceChoice extends StatelessWidget {
  const PlaceChoice({super.key, required this.value, required this.onChanged});
  final MusclePlace? value;
  final ValueChanged<MusclePlace?> onChanged;

  @override
  Widget build(BuildContext context) => Choice<MusclePlace?>(
    label: t('training.picker.muscle'),
    value: value,
    options: {null: t('training.picker.allMuscles'), for (final (:place, depth: _) in musclePlaces) place: placeName(place)},
    depths: {for (final (:place, :depth) in musclePlaces) place: depth},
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
  late ExerciseCategory _category = ownExerciseCategories.where((value) => value == widget.exercise?.category).firstOrNull ?? ExerciseCategory.strength;
  late Equipment _equipment = widget.exercise?.equipment ?? Equipment.machine;
  late Tracking _tracking = widget.exercise?.tracking ?? Tracking.weightReps;
  late Muscle _primary = widget.exercise?.primaryMuscles.firstOrNull ?? Muscle.chest;
  late Set<Muscle> _secondary = {...?widget.exercise?.secondaryMuscles};
  late Set<MusclePart> _parts = {...?widget.exercise?.muscleParts};
  late String? _pictureId = widget.exercise?.pictureId;
  late String _steps = widget.exercise?.steps.join('\n') ?? '';
  late String _film = widget.exercise?.filmUrl ?? '';
  final _nameField = GlobalKey();
  bool _nameMissing = false;
  String? _stepsProblem;
  bool _filmWrong = false;
  bool _sending = false;
  bool _saving = false;

  List<Muscle> get _working => [_primary, ..._secondary.where((muscle) => muscle != _primary)];

  String? _wrongWith(String steps) {
    final lines = [...steps.split('\n').map((line) => line.trim()).where((line) => line.isNotEmpty)];
    if (lines.length > maxExerciseSteps) return t('training.exerciseForm.stepsTooMany', {'n': maxExerciseSteps});
    final long = lines.indexWhere((line) => line.length > maxStepLength);
    return long < 0 ? null : t('training.exerciseForm.stepTooLong', {'n': long + 1});
  }

  Future<void> _save() async {
    final film = youtubeLink(_film);
    setState(() {
      _nameMissing = _name.trim().isEmpty;
      _stepsProblem = _wrongWith(_steps);
      _filmWrong = film == null && _film.trim().isNotEmpty;
    });
    // The name is far above the button.
    if (_nameMissing) return Scrollable.ensureVisible(_nameField.currentContext!, duration: const Duration(milliseconds: 200));
    if (_stepsProblem != null || _filmWrong) return;
    setState(() => _saving = true);
    try {
      final saved = await ref
          .read(trainingProvider)
          .saveExercise(
            _id,
            ExerciseInput(
              name: _name.trim(),
              category: _category,
              equipment: _equipment,
              tracking: _tracking,
              primaryMuscles: [_primary],
              secondaryMuscles: [..._secondary.where((muscle) => muscle != _primary)],
              // One chosen and then hidden with its muscle is not sent.
              muscleParts: partsWithin(_parts, _working),
              steps: splitSteps(_steps),
              filmUrl: film,
              pictureId: _pictureId,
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
      key: _nameField,
      error: _nameMissing ? t('training.exerciseForm.nameRequired') : null,
      child: TextBox(value: _name, onChanged: (value) => _name = value, maxLength: 80),
    ),
    Field(
      t('training.kind.label'),
      help: _category == ExerciseCategory.stretching ? t('training.exerciseForm.rollingHelp') : null,
      child: Choice(
        value: _category,
        options: {for (final value in ownExerciseCategories) value: kindName(exerciseKind(name: '', category: value, equipment: Equipment.other))},
        onChanged: (value) => setState(() => _category = value),
      ),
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
    if (_working.expand(partsOfMuscle).toList() case final parts when parts.isNotEmpty)
      Field(
        t('training.exerciseForm.parts'),
        hint: t('common.optional'),
        help: t('training.exerciseForm.partsHelp'),
        child: Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final part in parts)
              Chip2(
                partName(part),
                selected: _parts.contains(part),
                onTap: () => setState(() => _parts = _parts.contains(part) ? ({..._parts}..remove(part)) : {..._parts, part}),
              ),
          ],
        ),
      ),
    Field(
      t('training.exerciseForm.photo'),
      hint: t('common.optional'),
      child: PicturePicker(
        id: _pictureId,
        what: _name.trim().isEmpty ? t('training.workout.unknownExercise') : _name.trim(),
        onChanged: (id) => setState(() => _pictureId = id),
        onSending: (on) => setState(() => _sending = on),
      ),
    ),
    Field(
      t('training.exerciseForm.steps'),
      hint: t('common.optional'),
      help: t('training.exerciseForm.stepsHelp'),
      error: _stepsProblem,
      child: TextBox(value: _steps, onChanged: (value) => _steps = value, lines: 4, maxLines: 14, placeholder: t('training.exerciseForm.stepsPlaceholder')),
    ),
    Field(
      t('training.exerciseForm.film'),
      hint: t('common.optional'),
      help: t('training.exerciseForm.filmHelp'),
      error: _filmWrong ? t('training.exerciseForm.filmWrong') : null,
      child: TextBox(value: _film, onChanged: (value) => _film = value, keyboard: TextInputType.url),
    ),
    Align(
      alignment: Alignment.centerRight,
      // Saved now, it would be saved without the photograph that is on its way.
      child: Btn(t(widget.exercise == null ? 'training.picker.ownSave' : 'common.save'), onPressed: _sending ? null : _save, loading: _saving),
    ),
  ]);
}
