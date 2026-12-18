import 'package:flutter/material.dart';

import '../../api/schema.g.dart';
import '../../app/theme.dart';
import '../../domain/content.dart';
import '../../domain/dates.dart';
import '../../domain/habits.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';

enum _Schedule { daily, weekdays, timesPerWeek }

enum _Auto { none, workout, sleep, journal }

/// A habit, for creating and for editing. Besides what and how often, it asks for the two things
/// that make a habit stick: after what and where it happens, and its smallest version.
class HabitForm extends StatefulWidget {
  const HabitForm({super.key, this.habit, this.template, required this.submitLabel, required this.onSubmit, this.loading = false});

  /// Editing: the habit as it is. Its kind cannot change.
  final Habit? habit;

  /// Creating from the library: what the fields start with.
  final HabitTemplate? template;
  final String submitLabel;
  final void Function(HabitInput Function(LocalDate effectiveFrom) habit) onSubmit;
  final bool loading;

  @override
  State<HabitForm> createState() => _HabitFormState();
}

class _HabitFormState extends State<HabitForm> {
  late final Habit? _source = widget.habit;
  late final HabitTemplate? _template = widget.template;
  late final HabitSchedule _given = _source?.schedule ?? _template?.schedule ?? const HabitScheduleDaily();
  late final HabitAuto? _givenAuto = _source != null ? _source.auto : _template?.auto;

  late String _name = _source?.name ?? _template?.name ?? '';
  late HabitKind _kind = _source?.kind ?? _template?.kind ?? HabitKind.boolean;
  late Area _area = _source?.area ?? _template?.area ?? Area.mind;
  late String _unit = _source?.unit ?? _template?.unit ?? '';
  late double? _target = _source?.target ?? _template?.target;
  late double? _minimalTarget = _source?.minimalTarget ?? _template?.minimalTarget;
  late _Schedule _schedule = switch (_given) {
    HabitScheduleDaily() => _Schedule.daily,
    HabitScheduleWeekdays() => _Schedule.weekdays,
    HabitScheduleTimesPerWeek() => _Schedule.timesPerWeek,
  };
  late Set<int> _days = switch (_given) {
    HabitScheduleWeekdays(:final days) => days.toSet(),
    _ => {1, 3, 5},
  };
  late int _times = switch (_given) {
    HabitScheduleTimesPerWeek(:final times) => times,
    _ => 3,
  };
  late String? _time = _source?.time;
  late String _cue = _source?.cue ?? '';
  late String _minimalLabel = _source?.minimalLabel ?? _template?.minimalLabel ?? '';
  // Kept by what is recorded elsewhere in the app, so it is not ticked twice.
  late _Auto _auto = switch (_givenAuto) {
    null => _Auto.none,
    HabitAutoWorkout() => _Auto.workout,
    HabitAutoSleep() => _Auto.sleep,
    HabitAutoJournal() => _Auto.journal,
  };
  late double? _sleepHours = switch (_source?.auto) {
    HabitAutoSleep(:final hours) => hours,
    _ => 7,
  };

  /// A habit made from the library may be kept by one kind of entry; one set up here by any kind.
  late final JournalKind? _journalKind = switch (_givenAuto) {
    HabitAutoJournal(:final kind) => kind,
    _ => null,
  };

  Map<String, String> _errors = const {};

  bool get _counted => _kind != HabitKind.boolean;
  bool get _hasMinimal => _kind == HabitKind.quantity || _kind == HabitKind.duration;

  static String? _orNull(String text) => text.trim().isEmpty ? null : text.trim();

  HabitInput _build(LocalDate effectiveFrom) => HabitInput(
    name: _name.trim(),
    kind: _kind,
    area: _area,
    unit: _counted ? _orNull(_unit) : null,
    target: _counted ? _target : null,
    minimalTarget: _hasMinimal ? _minimalTarget : null,
    schedule: switch (_schedule) {
      _Schedule.daily => const HabitScheduleDaily(),
      _Schedule.weekdays => HabitScheduleWeekdays(days: _days.toList()..sort()),
      _Schedule.timesPerWeek => HabitScheduleTimesPerWeek(times: _times),
    },
    time: _time,
    cue: _orNull(_cue),
    minimalLabel: _orNull(_minimalLabel),
    templateId: _source?.templateId ?? _template?.id,
    auto: _counted
        ? null
        : switch (_auto) {
            _Auto.none => null,
            _Auto.workout => const HabitAutoWorkout(),
            _Auto.sleep => HabitAutoSleep(hours: _sleepHours ?? 0),
            _Auto.journal => HabitAutoJournal(kind: _journalKind),
          },
    archived: _source?.archivedAt != null,
    position: null,
    effectiveFrom: effectiveFrom,
  );

  Map<String, String> _problems() {
    final problem = habitTargetProblem(kind: _kind, target: _counted ? _target : null, minimalTarget: _hasMinimal ? _minimalTarget : null);
    return {
      if (_name.trim().isEmpty) 'name': t('habits.form.nameRequired'),
      if (_counted && _unit.trim().isEmpty) 'unit': t('habits.form.unitRequired'),
      if (problem == HabitField.target) 'target': t('habits.form.targetInvalid'),
      if (problem == HabitField.minimalTarget) 'minimalTarget': t('habits.form.minimalTargetInvalid'),
      if (_schedule == _Schedule.weekdays && _days.isEmpty) 'days': t('habits.form.daysRequired'),
      if (!_counted && _auto == _Auto.sleep && (_sleepHours == null || _sleepHours! < 1 || _sleepHours! > 14)) 'sleepHours': t('habits.form.sleepHoursInvalid'),
    };
  }

  void _submit() {
    FocusScope.of(context).unfocus();
    setState(() => _errors = _problems());
    if (_errors.isEmpty) widget.onSubmit(_build);
  }

  @override
  Widget build(BuildContext context) => Gaps(20, [
    Field(
      t('habits.form.name'),
      error: _errors['name'],
      child: TextBox(value: _name, onChanged: (value) => _name = value, placeholder: t('habits.form.namePlaceholder'), maxLength: 80),
    ),
    Field(
      t('habits.form.kind'),
      help: _source == null ? null : t('habits.form.kindLocked'),
      child: Choice(
        value: _kind,
        options: {for (final kind in HabitKind.values) kind: t('habits.kinds.${kind.wire}')},
        enabled: _source == null,
        onChanged: (kind) => setState(() {
          _kind = kind;
          // A walk is counted in minutes; saves typing the obvious.
          if (kind == HabitKind.duration && _unit.trim().isEmpty) _unit = t('habits.form.minutes');
        }),
      ),
    ),
    Field(
      t('habits.form.area'),
      child: Choice(value: _area, options: {for (final area in areaOrder) area: areaName(area)}, onChanged: (area) => setState(() => _area = area)),
    ),
    if (_counted)
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 12,
        children: [
          Expanded(
            child: Field(
              t(_kind == HabitKind.limit ? 'habits.form.limit' : 'habits.form.target'),
              error: _errors['target'],
              child: NumberBox(value: _target, onChanged: (value) => _target = value, label: t('habits.form.target')),
            ),
          ),
          Expanded(
            child: Field(
              t('habits.form.unit'),
              error: _errors['unit'],
              child: TextBox(
                value: _unit,
                onChanged: (value) => _unit = value,
                placeholder: t('habits.form.unitPlaceholder'),
                maxLength: 20,
                capitalise: TextCapitalization.none,
              ),
            ),
          ),
        ],
      ),
    if (_hasMinimal)
      Field(
        t('habits.form.minimalTarget'),
        hint: t('common.optional'),
        error: _errors['minimalTarget'],
        child: NumberBox(value: _minimalTarget, onChanged: (value) => _minimalTarget = value, label: t('habits.form.minimalTarget')),
      ),
    Field(
      t('habits.form.schedule'),
      child: Choice(
        value: _schedule,
        options: {for (final type in _Schedule.values) type: t('habits.schedules.${type.name}')},
        onChanged: (type) => setState(() => _schedule = type),
      ),
    ),
    if (_schedule == _Schedule.weekdays)
      Field(
        t('habits.form.days'),
        error: _errors['days'],
        child: WeekdayPicker(value: _days, onChanged: (days) => setState(() => _days = days)),
      ),
    if (_schedule == _Schedule.timesPerWeek)
      Field(
        t('habits.form.times'),
        child: Choice(
          value: _times,
          options: {for (var n = 1; n <= 6; n++) n: t('habits.form.timesOption', {}, n)},
          onChanged: (times) => setState(() => _times = times),
        ),
      ),
    Field(
      t('habits.form.time'),
      hint: t('common.optional'),
      help: t('habits.form.timeHelp'),
      child: TimeBox(value: _time, clearable: true, label: t('habits.form.time'), onChanged: (time) => setState(() => _time = time)),
    ),
    if (!_counted)
      Field(
        t('habits.form.auto'),
        help: t('habits.form.autoHelp'),
        child: Choice(
          value: _auto,
          options: {for (final type in _Auto.values) type: t('habits.auto.${type.name}')},
          onChanged: (type) => setState(() => _auto = type),
        ),
      ),
    if (!_counted && _auto == _Auto.sleep)
      Field(
        t('habits.form.sleepHours'),
        error: _errors['sleepHours'],
        child: NumberBox(value: _sleepHours, onChanged: (value) => _sleepHours = value, label: t('habits.form.sleepHours'), max: 24),
      ),
    const Divider(),
    Heading(t('habits.form.plan'), hint: t('habits.form.planHint')),
    Field(
      t('habits.form.cue'),
      hint: t('common.optional'),
      help: _template?.cueExample == null ? t('habits.form.cueHelp') : t('habits.form.cueExample', {'example': _template!.cueExample}),
      child: TextBox(value: _cue, onChanged: (value) => _cue = value, maxLength: 160, maxLines: 3),
    ),
    Field(
      t('habits.form.minimalLabel'),
      hint: t('common.optional'),
      help: t('habits.form.minimalLabelHelp'),
      child: TextBox(value: _minimalLabel, onChanged: (value) => _minimalLabel = value, maxLength: 120, maxLines: 3),
    ),
    Align(
      alignment: Alignment.centerLeft,
      child: Btn(widget.submitLabel, onPressed: _submit, loading: widget.loading),
    ),
  ]);
}

/// Days of the week, any number of them.
class WeekdayPicker extends StatelessWidget {
  const WeekdayPicker({super.key, required this.value, required this.onChanged});
  final Set<int> value;
  final ValueChanged<Set<int>> onChanged;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Row(
      spacing: 4,
      children: [
        for (var day = 1; day <= 7; day++)
          Expanded(
            child: Semantics(
              container: true,
              label: weekdayLong(day),
              selected: value.contains(day),
              button: true,
              excludeSemantics: true,
              onTap: () => _toggle(day),
              child: Material(
                color: value.contains(day) ? c.primary.withValues(alpha: 0.12) : Colors.transparent,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(8),
                  side: BorderSide(color: value.contains(day) ? c.primary : c.accented),
                ),
                clipBehavior: Clip.antiAlias,
                child: InkWell(
                  onTap: () => _toggle(day),
                  child: Container(
                    height: 44,
                    alignment: Alignment.center,
                    padding: const EdgeInsets.symmetric(horizontal: 2),
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Text(weekdayShort(day), style: context.tiny.copyWith(fontSize: 13, color: value.contains(day) ? c.primary : c.text)),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }

  void _toggle(int day) => onChanged(value.contains(day) ? ({...value}..remove(day)) : {...value, day});
}
