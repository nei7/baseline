import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/content.dart';
import '../../domain/ids.dart';
import '../../domain/training.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import '../habits/habit_form.dart' show WeekdayPicker;
import 'exercise_picker.dart';
import 'training_store.dart';

const _restChoices = [45, 60, 90, 120, 150, 180, 240, 300];

/// Reps left in reserve in a ready-made plan. The same as TEMPLATE_TARGET_RIR in packages/shared.
const _targetRir = 2;
const _mostDays = 10;

ProgramDay _emptyDay(int n) => ProgramDay(id: newId(), name: t('training.programForm.dayName', {'n': n}), weekdays: const [], exercises: const []);

List<ProgramDay> _daysOf(ProgramTemplate template, Iterable<Exercise> exercises) {
  final byKey = {
    for (final exercise in exercises)
      if (exercise.sourceKey case final key?) key: exercise,
  };
  return [
    for (final day in template.days)
      ProgramDay(
        id: newId(),
        name: day.name,
        weekdays: day.weekdays,
        exercises: [
          for (final planned in day.exercises)
            if (byKey[planned.exercise] case final exercise?)
              ProgramExercise(
                id: newId(),
                exerciseId: exercise.id,
                supersetGroup: null,
                note: null,
                sets: planned.sets,
                repMin: planned.repMin,
                repMax: planned.repMax,
                targetRir: exercise.tracking == Tracking.duration ? null : _targetRir,
                restSec: planned.restSec,
                progression: Progression(type: planned.progression, incrementKg: planned.incrementKg),
              ),
        ],
      ),
  ];
}

/// A training plan, for creating and for editing: its days, and in each day the exercises with
/// sets, a rep range, the rest and how the load grows.
class ProgramForm extends ConsumerStatefulWidget {
  const ProgramForm({super.key, this.program, this.template, required this.submitLabel, required this.onSubmit});
  final Program? program;

  /// Creating from a ready-made plan: what the form starts with.
  final ProgramTemplate? template;
  final String submitLabel;
  final Future<void> Function(ProgramInput program) onSubmit;

  @override
  ConsumerState<ProgramForm> createState() => _ProgramFormState();
}

class _ProgramFormState extends ConsumerState<ProgramForm> {
  late String _name = widget.program?.name ?? widget.template?.name ?? '';
  late bool _active = widget.program?.active ?? true;
  late List<ProgramDay> _days = switch ((widget.program, widget.template)) {
    (final program?, _) => program.days,
    (_, final template?) => _daysOf(template, ref.read(trainingProvider).exercises),
    _ => [_emptyDay(1)],
  };
  String? _problem;
  bool _saving = false;

  Exercise? _exerciseOf(ProgramExercise planned) => ref.read(trainingProvider).exerciseById[planned.exerciseId];
  bool _timed(ProgramExercise planned) => _exerciseOf(planned)?.tracking == Tracking.duration;

  void _changeDay(String id, ProgramDay Function(ProgramDay day) change) => setState(() => _days = [for (final day in _days) day.id == id ? change(day) : day]);

  void _changeExercise(String dayId, ProgramExercise planned) =>
      _changeDay(dayId, (day) => day.copyWith(exercises: [for (final other in day.exercises) other.id == planned.id ? planned : other]));

  void _move(String dayId, int index, int by) => _changeDay(dayId, (day) {
    final exercises = [...day.exercises];
    exercises.insert(index + by, exercises.removeAt(index));
    return day.copyWith(exercises: exercises);
  });

  Future<void> _add(String dayId) async {
    final exercise = await pickExercise(context);
    if (exercise == null || !mounted) return;
    final timed = exercise.tracking == Tracking.duration;
    final planned = ProgramExercise(
      id: newId(),
      exerciseId: exercise.id,
      supersetGroup: null,
      note: null,
      sets: 3,
      repMin: timed ? 30 : 8,
      repMax: timed ? 60 : 12,
      targetRir: timed ? null : _targetRir,
      restSec: defaultRestSec,
      progression: const Progression(type: ProgressionType.double_, incrementKg: 2.5),
    );
    _changeDay(dayId, (day) => day.copyWith(exercises: [...day.exercises, planned]));
  }

  Future<void> _edit(String dayId, ProgramExercise planned) async {
    var latest = planned;
    await showSheet<void>(
      context,
      title: exerciseName(_exerciseOf(planned)),
      description: t('training.programForm.editLead'),
      builder: (_) => _NumbersOf(planned, timed: _timed(planned), onChanged: (next) => latest = next),
    );
    if (!mounted) return;
    // An upside-down range is turned the right way up rather than refused.
    if (latest.repMin > latest.repMax) latest = latest.copyWith(repMin: latest.repMax, repMax: latest.repMin);
    _changeExercise(dayId, latest);
  }

  String _describe(ProgramExercise planned) {
    final timed = _timed(planned);
    final range = planned.repMin == planned.repMax ? '${planned.repMin}' : '${planned.repMin}–${planned.repMax}';
    return [
      '${planned.sets} × $range${timed ? ' s' : ''}',
      if ((planned.restSec ?? 0) > 0) t('training.programForm.restShort', {'time': formatClock(planned.restSec!)}),
      if (!timed && planned.progression.type != ProgressionType.none && planned.progression.incrementKg > 0)
        '+${formatDecimal(planned.progression.incrementKg)} kg',
    ].join(' · ');
  }

  String? _whatIsWrong() => _name.trim().isEmpty
      ? 'training.programForm.nameRequired'
      : _days.any((day) => day.name.trim().isEmpty)
      ? 'training.programForm.dayNameRequired'
      : _days.any((day) => day.exercises.isEmpty)
      ? 'training.programForm.dayEmpty'
      : null;

  Future<void> _submit() async {
    setState(() => _problem = _whatIsWrong());
    if (_problem != null) return;
    setState(() => _saving = true);
    await widget.onSubmit(
      ProgramInput(
        name: _name.trim(),
        note: widget.program?.note,
        active: _active,
        templateKey: widget.program?.templateKey ?? widget.template?.key,
        days: [
          for (final day in _days)
            day.copyWith(
              name: day.name.trim(),
              exercises: [for (final planned in day.exercises) planned.copyWith(note: (planned.note?.trim() ?? '').isEmpty ? null : planned.note!.trim())],
            ),
        ],
      ),
    );
    if (mounted) setState(() => _saving = false);
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(trainingProvider);
    return Gaps(16, [
      AppCard(
        child: Gaps(16, [
          Field(
            t('training.programForm.name'),
            child: TextBox(value: _name, onChanged: (value) => _name = value, maxLength: 80),
          ),
          SwitchRow(
            t('training.programForm.active'),
            description: t('training.programForm.activeHelp'),
            value: _active,
            onChanged: (value) => setState(() => _active = value),
          ),
        ]),
      ),
      for (final (index, day) in _days.indexed) _day(index, day),
      if (_problem case final problem?) Notice(t(problem), icon: LucideIcons.circleAlert, tone: Tone.warning),
      Wrap(
        alignment: WrapAlignment.spaceBetween,
        spacing: 12,
        runSpacing: 12,
        children: [
          if (_days.length < _mostDays)
            Btn(
              t('training.programForm.addDay'),
              icon: LucideIcons.plus,
              look: Look.outline,
              tone: Tone.neutral,
              onPressed: () => setState(() => _days = [..._days, _emptyDay(_days.length + 1)]),
            ),
          Btn(widget.submitLabel, onPressed: _submit, loading: _saving),
        ],
      ),
    ]);
  }

  Widget _day(int index, ProgramDay day) => AppCard(
    key: ValueKey(day.id),
    child: Gaps(16, [
      Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        spacing: 4,
        children: [
          Expanded(
            child: Field(
              t('training.programForm.day', {'n': index + 1}),
              child: TextBox(
                value: day.name,
                onChanged: (value) => _changeDay(day.id, (day) => day.copyWith(name: value)),
                maxLength: 60,
              ),
            ),
          ),
          if (_days.length > 1)
            IconBtn(
              LucideIcons.trash2,
              label: t('training.programForm.removeDay', {'name': day.name}),
              onPressed: () => setState(() => _days = [..._days.where((other) => other.id != day.id)]),
            ),
        ],
      ),
      Field(
        t('training.programForm.weekdays'),
        child: WeekdayPicker(
          value: {...day.weekdays},
          onChanged: (weekdays) => _changeDay(day.id, (day) => day.copyWith(weekdays: weekdays.toList()..sort())),
        ),
      ),
      if (day.exercises.isNotEmpty)
        Rows([
          for (final (at, planned) in day.exercises.indexed)
            Row(
              key: ValueKey(planned.id),
              children: [
                Expanded(
                  child: Semantics(
                    container: true,
                    button: true,
                    hint: t('training.programForm.editExercise', {'name': exerciseName(_exerciseOf(planned))}),
                    child: InkWell(
                      onTap: () => _edit(day.id, planned),
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(minHeight: 44),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: [
                            Text(exerciseName(_exerciseOf(planned)), style: context.strong),
                            Text(_describe(planned), style: context.smallMuted),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
                for (final (key, icon, by) in const [('moveUp', LucideIcons.arrowUp, -1), ('moveDown', LucideIcons.arrowDown, 1)])
                  IconBtn(
                    icon,
                    size: 18,
                    label: t('training.programForm.$key', {'name': exerciseName(_exerciseOf(planned))}),
                    onPressed: at + by < 0 || at + by >= day.exercises.length ? null : () => _move(day.id, at, by),
                  ),
                IconBtn(
                  LucideIcons.x,
                  size: 18,
                  label: t('training.programForm.removeExercise', {'name': exerciseName(_exerciseOf(planned))}),
                  onPressed: () => _changeDay(day.id, (day) => day.copyWith(exercises: [...day.exercises.where((other) => other.id != planned.id)])),
                ),
              ],
            ),
        ], gap: 4),
      Align(
        alignment: Alignment.centerLeft,
        child: Btn(
          t('training.workout.addExercise'),
          icon: LucideIcons.plus,
          look: Look.outline,
          tone: Tone.neutral,
          small: true,
          onPressed: () => _add(day.id),
        ),
      ),
    ]),
  );
}

/// The numbers of one exercise of a plan.
class _NumbersOf extends StatefulWidget {
  const _NumbersOf(this.planned, {required this.timed, required this.onChanged});
  final ProgramExercise planned;
  final bool timed;
  final ValueChanged<ProgramExercise> onChanged;

  @override
  State<_NumbersOf> createState() => _NumbersOfState();
}

class _NumbersOfState extends State<_NumbersOf> {
  late ProgramExercise _planned = widget.planned;

  void _set(ProgramExercise next) {
    setState(() => _planned = next);
    widget.onChanged(next);
  }

  Widget _number(String key, double? value, ValueChanged<double?> onChanged, {double min = 0, required double max, bool integer = true, String? help}) => Field(
    t('training.programForm.$key'),
    help: help,
    child: NumberBox(value: value, integer: integer, min: min, max: max, label: t('training.programForm.$key'), onChanged: onChanged),
  );

  Widget _pair(Widget left, Widget right) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 12,
    children: [
      Expanded(child: left),
      Expanded(child: right),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final (planned, timed, progression) = (_planned, widget.timed, _planned.progression);
    final rest = planned.restSec ?? defaultRestSec;
    return Gaps(20, [
      _number('sets', planned.sets.toDouble(), min: 1, max: 12, (value) => _set(planned.copyWith(sets: value?.toInt() ?? 3))),
      _pair(
        _number(
          timed ? 'secondsFrom' : 'repsFrom',
          planned.repMin.toDouble(),
          min: 1,
          max: 600,
          (value) => _set(planned.copyWith(repMin: value?.toInt() ?? 1)),
        ),
        _number(
          timed ? 'secondsTo' : 'repsTo',
          planned.repMax.toDouble(),
          min: 1,
          max: 600,
          (value) => _set(planned.copyWith(repMax: value?.toInt() ?? planned.repMin)),
        ),
      ),
      Field(
        t('training.programForm.rest'),
        child: Choice<int>(
          value: rest,
          // A rest set elsewhere to something between stays what it is.
          options: {
            for (final seconds in {..._restChoices, rest}.toList()..sort()) seconds: formatClock(seconds),
          },
          onChanged: (value) => _set(planned.copyWith(restSec: value)),
        ),
      ),
      if (!timed) ...[
        _number(
          'rir',
          planned.targetRir?.toDouble(),
          max: 6,
          help: t('training.programForm.rirHelp'),
          (value) => _set(planned.copyWith(targetRir: value?.toInt())),
        ),
        Field(
          t('training.programForm.progression'),
          help: t('training.progressionHelp.${progression.type.wire}'),
          child: Choice<ProgressionType>(
            value: progression.type,
            options: {for (final type in ProgressionType.values) type: t('training.progression.${type.wire}')},
            onChanged: (type) => _set(planned.copyWith(progression: progression.copyWith(type: type))),
          ),
        ),
        _number(
          'increment',
          progression.incrementKg,
          max: 50,
          integer: false,
          (value) => _set(planned.copyWith(progression: progression.copyWith(incrementKg: value ?? 0))),
        ),
      ],
      Field(
        t('training.programForm.note'),
        child: TextBox(
          value: planned.note ?? '',
          onChanged: (value) => _set(planned.copyWith(note: value)),
          maxLength: 200,
        ),
      ),
      Align(
        alignment: Alignment.centerRight,
        child: Btn(t('training.programForm.editDone'), onPressed: () => Navigator.pop(context)),
      ),
    ]);
  }
}
