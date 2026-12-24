import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/content.dart';
import '../../domain/dates.dart';
import '../../domain/habit_rule_form.dart';
import '../../domain/habit_rule_text.dart';
import '../../domain/habit_rules.dart';
import '../../domain/habits.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import 'rule_fields.dart';
import 'rule_preview.dart';

enum _Schedule { daily, weekdays, timesPerWeek }

/// The form of a unit that goes with a target: that of many ("kroków").
const _many = 5;

/// A habit, for creating and for editing. Besides what and how often, it asks how the habit gets
/// kept (by hand, or by a rule over what the app already records) and for the two things that make
/// a habit stick: after what and where it happens, and its smallest version.
class HabitForm extends ConsumerStatefulWidget {
  const HabitForm({super.key, this.habit, this.template, required this.submitLabel, required this.onSubmit, this.loading = false});

  /// Editing: the habit as it is. Its kind cannot change.
  final Habit? habit;

  /// Creating from the library: what the fields start with.
  final HabitTemplate? template;
  final String submitLabel;
  final void Function(HabitInput Function(LocalDate effectiveFrom) habit) onSubmit;
  final bool loading;

  @override
  ConsumerState<HabitForm> createState() => _HabitFormState();
}

class _HabitFormState extends ConsumerState<HabitForm> {
  late final Habit? _source = widget.habit;
  late final HabitTemplate? _template = widget.template;
  late final HabitSchedule _given = _source?.schedule ?? _template?.schedule ?? const HabitScheduleDaily();
  late final RuleTable _table = ref.read(contentProvider).ruleTable;

  /// What keeps the habit by itself. One from the library, or saved before rules, has the rule its automatic keeping means.
  late final HabitRule? _saved = _source != null ? (_source.rule ?? ruleOfAuto(_source.auto)) : ruleOfAuto(_template?.auto);

  /// A rule this version of the app cannot read: it is shown as it is and stays on the server as it is.
  late final HabitRule? _foreign = _saved != null && !readsRule(_table, _saved) ? _saved : null;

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
  late RuleDraft _rule = draftOf(_table, _foreign != null ? null : _saved, _kind);

  Map<String, String> _errors = const {};

  bool get _counted => _kind != HabitKind.boolean;

  /// The rule the fields stand for, and the numbers in it that are no numbers.
  ({HabitRule? rule, List<FieldProblem> problems}) get _drafted => readDraft(_table, _rule, _kind);
  HabitRule? get _effective => _foreign ?? _drafted.rule;

  /// A rule over a week is kept once a week and has no smaller version, so neither is asked for.
  bool get _weekly => _effective?.weekly ?? false;

  /// A habit kept by staying under something has nothing to be reminded of.
  bool get _atMost => isAtMost(kind: _kind, rule: _effective);
  bool get _hasMinimal => (_kind == HabitKind.quantity || _kind == HabitKind.duration) && !_weekly;

  /// An amount counted by a rule is in the unit of what the rule counts, so the unit is not asked for.
  String? get _ruleUnit {
    if (!_counted || _drafted.rule == null) return null;
    final name = _rule.all.first.of;
    return t('habits.rule.units.${ruleUnitOf(name, _table.sources[name]!)}', const {}, _many);
  }

  /// The habit as far as its rule needs it, for the rule said in words. A rule with a number that is no number has no words.
  Ruled get _ruled => (kind: _kind, target: _counted ? _target : null, rule: _drafted.problems.isNotEmpty ? null : _effective);

  static String? _orNull(String text) => text.trim().isEmpty ? null : text.trim();

  HabitSchedule get _builtSchedule => _weekly
      ? const HabitScheduleTimesPerWeek(times: 1)
      : switch (_schedule) {
          _Schedule.daily => const HabitScheduleDaily(),
          _Schedule.weekdays => HabitScheduleWeekdays(days: _days.toList()..sort()),
          _Schedule.timesPerWeek => HabitScheduleTimesPerWeek(times: _times),
        };

  HabitInput _build(LocalDate effectiveFrom) {
    final rule = _effective;
    return HabitInput(
      name: _name.trim(),
      kind: _kind,
      area: _area,
      unit: _counted ? (_ruleUnit ?? _orNull(_unit)) : null,
      target: _counted ? _target : null,
      minimalTarget: _hasMinimal ? _minimalTarget : null,
      schedule: _builtSchedule,
      time: _atMost ? null : _time,
      cue: _orNull(_cue),
      minimalLabel: _orNull(_minimalLabel),
      templateId: _source?.templateId ?? _template?.id,
      rule: rule,
      // The same thing as an app from before rules reads it.
      auto: _foreign != null ? _source?.auto : autoOfRule(_kind, rule),
      archived: _source?.archivedAt != null,
      position: null,
      effectiveFrom: effectiveFrom,
    );
  }

  Map<String, String> _problems() {
    final habit = _build('');
    final drafted = _drafted;
    final problem = habitTargetProblem(kind: _kind, target: habit.target, minimalTarget: habit.minimalTarget);
    // A rule of a later version is for the server to judge: this version does not know its sources.
    final refused = _foreign != null || habit.rule == null || drafted.problems.isNotEmpty
        ? null
        : ruleProblem(_table, kind: _kind, rule: habit.rule, schedule: habit.schedule, minimalTarget: habit.minimalTarget);
    return {
      if (habit.name.isEmpty) 'name': t('habits.form.nameRequired'),
      if (_counted && habit.unit == null) 'unit': t('habits.form.unitRequired'),
      if (problem == HabitField.target) 'target': t('habits.form.targetInvalid'),
      if (problem == HabitField.minimalTarget) 'minimalTarget': t('habits.form.minimalTargetInvalid'),
      if (!_weekly && _schedule == _Schedule.weekdays && _days.isEmpty) 'days': t('habits.form.daysRequired'),
      for (final (:name, :key, :named) in drafted.problems) name: t(key, named ?? const {}),
      if (refused != null)
        if (fieldProblem(_table, refused, habit.rule!) case (:final name, :final key, :final named)) name: t(key, named ?? const {}),
    };
  }

  /// The habit as the preview asks about it. null while something the rule goes by is still wrong, or the rule is not ours to read.
  TriedHabit? _tried() {
    final drafted = _drafted;
    final rule = drafted.rule;
    if (_foreign != null || rule == null || drafted.problems.isNotEmpty) return null;
    final (target, minimalTarget, schedule) = (_counted ? _target : null, _hasMinimal ? _minimalTarget : null, _builtSchedule);
    if (schedule case HabitScheduleWeekdays(:final days) when days.isEmpty) return null;
    if (habitTargetProblem(kind: _kind, target: target, minimalTarget: minimalTarget) != null) return null;
    if (ruleProblem(_table, kind: _kind, rule: rule, schedule: schedule, minimalTarget: minimalTarget) != null) return null;
    return (kind: _kind, rule: rule, target: target, minimalTarget: minimalTarget, schedule: schedule);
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
          // What the rule counts has to go with the new kind.
          _rule = fittedDraft(_table, _rule, kind);
        }),
      ),
    ),
    Field(
      t('habits.form.area'),
      child: Choice(value: _area, options: {for (final area in areaOrder) area: areaName(area)}, onChanged: (area) => setState(() => _area = area)),
    ),
    RuleFields(draft: _rule, kind: _kind, ruled: _ruled, foreign: _foreign != null, errors: _errors, onChanged: (rule) => setState(() => _rule = rule)),
    if (_counted)
      Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 12,
        children: [
          Expanded(
            child: Field(
              t(
                _kind == HabitKind.limit
                    ? (_weekly ? 'habits.rule.limitWeek' : 'habits.form.limit')
                    : _weekly
                    ? 'habits.rule.targetWeek'
                    : 'habits.form.target',
              ),
              error: _errors['target'],
              // The rule in words and the preview both say the target, so they follow it as it is typed.
              child: NumberBox(value: _target, onChanged: (value) => setState(() => _target = value), label: t('habits.form.target')),
            ),
          ),
          Expanded(
            child: switch (_ruleUnit) {
              final unit? => Field(
                t('habits.form.unit'),
                help: t('habits.rule.unitFromRule'),
                child: TextBox(value: unit, onChanged: (_) {}, readOnly: true, capitalise: TextCapitalization.none),
              ),
              null => Field(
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
            },
          ),
        ],
      ),
    if (_hasMinimal)
      Field(
        t('habits.form.minimalTarget'),
        hint: t('common.optional'),
        error: _errors['minimalTarget'],
        child: NumberBox(value: _minimalTarget, onChanged: (value) => setState(() => _minimalTarget = value), label: t('habits.form.minimalTarget')),
      ),
    RulePreview(_tried()),
    if (_weekly)
      Text(t('habits.rule.onceAWeek'), style: context.smallMuted)
    else
      Field(
        t('habits.form.schedule'),
        child: Choice(
          value: _schedule,
          options: {for (final type in _Schedule.values) type: t('habits.schedules.${type.name}')},
          onChanged: (type) => setState(() => _schedule = type),
        ),
      ),
    if (!_weekly && _schedule == _Schedule.weekdays)
      Field(
        t('habits.form.days'),
        error: _errors['days'],
        child: WeekdayPicker(value: _days, onChanged: (days) => setState(() => _days = days)),
      ),
    if (!_weekly && _schedule == _Schedule.timesPerWeek)
      Field(
        t('habits.form.times'),
        child: Choice(
          value: _times,
          options: {for (var n = 1; n <= 6; n++) n: t('habits.form.timesOption', {}, n)},
          onChanged: (times) => setState(() => _times = times),
        ),
      ),
    if (_atMost)
      Text(t('habits.rule.noReminder'), style: context.smallMuted)
    else
      Field(
        t('habits.form.time'),
        hint: t('common.optional'),
        help: t('habits.form.timeHelp'),
        child: TimeBox(value: _time, clearable: true, label: t('habits.form.time'), onChanged: (time) => setState(() => _time = time)),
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
