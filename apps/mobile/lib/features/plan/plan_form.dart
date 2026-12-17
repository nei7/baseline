import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../habits/habit_form.dart';
import 'planner_store.dart';

/// Opens the form of a task or an event: of [item], or of a new one that starts as [start].
Future<void> openPlanForm(BuildContext context, {PlannerItem? item, PlannerItemInput? start}) {
  final input = item?.input ?? start!;
  return showSheet<void>(
    context,
    title: t('plan.form.${item == null ? 'newTitle' : 'editTitle'}.${input.kind.wire}'),
    description: t('plan.form.lead'),
    builder: (_) => _PlanForm(id: item?.id, start: input),
  );
}

/// Ticks a task off or opens it again. An activity done is then asked how it was.
Future<void> togglePlanItem(BuildContext context, WidgetRef ref, PlannerItem item) async {
  final done = item.doneDate == null;
  unawaited(ref.read(plannerProvider).setDone(item, done: done));
  if (!done || item.activity == null) return;
  await showSheet<void>(context, title: t('plan.activity.howWasIt'), description: item.title, builder: (_) => _HowWasIt(item));
}

/// The lengths offered in the form. Anything else can still come from another device and is kept.
const _durations = [15, 30, 45, 60, 90, 120, 180];

class _PlanForm extends ConsumerStatefulWidget {
  const _PlanForm({required this.id, required this.start});
  final String? id;
  final PlannerItemInput start;

  @override
  ConsumerState<_PlanForm> createState() => _PlanFormState();
}

class _PlanFormState extends ConsumerState<_PlanForm> {
  late final _id = widget.id ?? newId();
  late PlannerItemInput _state = widget.start;
  String? _problem;

  void _set(PlannerItemInput next) => setState(() {
    _state = next;
    // What was missing is said once; it goes away as soon as the form is touched again.
    _problem = null;
  });

  String? _whatIsWrong() {
    if (_state.title.trim().isEmpty) return 'plan.form.titleRequired';
    if (_state.kind == PlannerKind.event && _state.date == null) return 'plan.form.eventNeedsDay';
    if ((_state.date, _state.repeat?.until) case (final date?, final until?) when until < date) return 'plan.form.untilBeforeStart';
    return null;
  }

  void _submit() {
    final problem = _whatIsWrong();
    if (problem != null) return setState(() => _problem = problem);
    var input = _state.copyWith(title: _state.title.trim());
    // An event is not ticked off, rated or weighed against other things.
    if (input.kind == PlannerKind.event) input = input.copyWith(doneDate: null, activity: null, priority: Priority.normal, energy: null);
    // An hour and a rule belong to a day.
    final date = input.date;
    if (date == null) {
      input = input.copyWith(time: null, repeat: null);
    } else if (input.repeat case final repeat?) {
      final weekdays = repeat.every != RepeatUnit.week
          ? const <int>[]
          : repeat.weekdays.isEmpty
          ? [isoWeekday(date)]
          : repeat.weekdays;
      input = input.copyWith(repeat: repeat.copyWith(weekdays: weekdays));
    }
    unawaited(ref.read(plannerProvider).save(_id, input));
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final today = ref.read(sessionProvider).today();
    final isTask = _state.kind == PlannerKind.task;
    final PlannerItemInput(:date, :repeat, :durationMin, :activity) = _state;
    final durations = {..._durations, ?durationMin}.toList()..sort();
    return Gaps(20, [
      Segments(
        label: t('plan.form.kind'),
        value: _state.kind,
        options: {for (final kind in PlannerKind.values) kind: t('plan.kind.${kind.wire}')},
        onChanged: (kind) => _set(_state.copyWith(kind: kind)),
      ),
      Field(
        t('plan.form.title'),
        child: TextBox(
          value: _state.title,
          onChanged: (title) => _set(_state.copyWith(title: title)),
          maxLength: 200,
          autofocus: widget.id == null && widget.start.title.isEmpty,
        ),
      ),
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Field(
            t('plan.form.date'),
            hint: isTask ? t('common.optional') : null,
            child: DateBox(
              value: date,
              start: today,
              clearable: isTask,
              onChanged: (date) => _set(_state.copyWith(date: date)),
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: [
              Chip2(
                t('plan.form.today'),
                selected: date == today,
                onTap: () => _set(_state.copyWith(date: today)),
              ),
              Chip2(
                t('plan.form.tomorrow'),
                selected: date == addDays(today, 1),
                onTap: () => _set(_state.copyWith(date: addDays(today, 1))),
              ),
              if (isTask) Chip2(t('plan.form.noDay'), selected: date == null, onTap: () => _set(_state.copyWith(date: null))),
            ],
          ),
        ],
      ),
      if (date != null)
        Field(
          t('plan.form.time'),
          hint: t('common.optional'),
          child: TimeBox(
            value: _state.time,
            clearable: true,
            onChanged: (time) => _set(_state.copyWith(time: time)),
          ),
        ),
      Field(
        t('plan.form.duration'),
        child: Choice<int?>(
          value: durationMin,
          options: {null: t('plan.form.noDuration'), for (final minutes in durations) minutes: formatMinutes(minutes)},
          onChanged: (minutes) => _set(_state.copyWith(durationMin: minutes)),
        ),
      ),
      if (isTask) ...[
        Field(
          t('plan.form.priority'),
          child: Segments(
            value: _state.priority,
            options: {for (final priority in Priority.values) priority: t('plan.form.priorityOption.${priority.wire}')},
            onChanged: (priority) => _set(_state.copyWith(priority: priority)),
          ),
        ),
        Field(
          t('plan.form.energy'),
          help: t('plan.form.energyHelp'),
          child: Segments<EnergyLevel?>(
            value: _state.energy,
            options: {for (final energy in EnergyLevel.values) energy: t('plan.form.energyOption.${energy.wire}')},
            // A second tap takes the answer back.
            onChanged: (energy) => _set(_state.copyWith(energy: _state.energy == energy ? null : energy)),
          ),
        ),
      ],
      Field(
        t('plan.form.repeat'),
        help: date == null ? t('plan.form.repeatNeedsDay') : (isTask && repeat != null ? t('plan.form.repeatTaskHelp') : null),
        child: Choice<RepeatUnit?>(
          value: repeat?.every,
          enabled: date != null,
          options: {null: t('plan.form.repeatUnit.none'), for (final unit in RepeatUnit.values) unit: t('plan.form.repeatUnit.${unit.wire}')},
          onChanged: (unit) => _set(
            _state.copyWith(
              repeat: unit == null
                  ? null
                  : Repeat(
                      every: unit,
                      interval: repeat?.interval ?? 1,
                      weekdays: [if (unit == RepeatUnit.week && date != null) isoWeekday(date)],
                      until: repeat?.until,
                    ),
            ),
          ),
        ),
      ),
      if (repeat != null && date != null) ...[
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 12,
          children: [
            Expanded(
              child: Field(
                t('plan.form.every.${repeat.every.wire}'),
                child: NumberBox(
                  value: repeat.interval.toDouble(),
                  integer: true,
                  min: 1,
                  max: 30,
                  label: t('plan.form.every.${repeat.every.wire}'),
                  onChanged: (value) => _set(_state.copyWith(repeat: repeat.copyWith(interval: value?.toInt() ?? 1))),
                ),
              ),
            ),
            Expanded(
              flex: 2,
              child: Field(
                t('plan.form.until'),
                hint: t('common.optional'),
                child: DateBox(
                  value: repeat.until,
                  start: date,
                  clearable: true,
                  onChanged: (until) => _set(_state.copyWith(repeat: repeat.copyWith(until: until))),
                ),
              ),
            ),
          ],
        ),
        if (repeat.every == RepeatUnit.week)
          Semantics(
            container: true,
            explicitChildNodes: true,
            label: t('plan.form.weekdays'),
            child: WeekdayPicker(
              value: repeat.weekdays.toSet(),
              onChanged: (days) => _set(_state.copyWith(repeat: repeat.copyWith(weekdays: days.toList()..sort()))),
            ),
          ),
      ],
      if (isTask)
        AppCard(
          child: Gaps(16, [
            SwitchRow(
              t('plan.activity.switch'),
              description: t('plan.activity.switchHelp'),
              value: activity != null,
              onChanged: (on) =>
                  _set(_state.copyWith(activity: on ? const ActivityRating(expectPleasure: 5, expectMastery: 5, gotPleasure: null, gotMastery: null) : null)),
            ),
            if (activity != null) ...[
              RatingSlider(
                label: t('plan.activity.expectPleasure'),
                value: activity.expectPleasure ?? 5,
                onChanged: (value) => _set(_state.copyWith(activity: activity.copyWith(expectPleasure: value))),
              ),
              RatingSlider(
                label: t('plan.activity.expectMastery'),
                value: activity.expectMastery ?? 5,
                onChanged: (value) => _set(_state.copyWith(activity: activity.copyWith(expectMastery: value))),
              ),
            ],
            const _Background(),
          ]),
        ),
      Field(
        t('plan.form.notes'),
        hint: t('common.optional'),
        child: TextBox(
          value: _state.notes,
          onChanged: (notes) => _set(_state.copyWith(notes: notes)),
          lines: 2,
          maxLines: 6,
          maxLength: 2000,
        ),
      ),
      if (_problem != null) Notice(t(_problem!), icon: LucideIcons.circleAlert, tone: Tone.warning),
      Row(
        children: [
          if (widget.id case final id?)
            Btn(
              t('plan.form.remove'),
              icon: LucideIcons.trash2,
              look: Look.ghost,
              tone: Tone.error,
              onPressed: () {
                unawaited(ref.read(plannerProvider).remove(id));
                Navigator.pop(context);
              },
            ),
          const Spacer(),
          Btn(t(widget.id == null ? 'plan.form.add' : 'common.save'), onPressed: _submit),
        ],
      ),
    ]);
  }
}

/// Where planning activities comes from, in the words and with the sources of the habit library.
class _Background extends ConsumerWidget {
  const _Background();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final template = ref.read(contentProvider).habitLibrary.where((template) => template.id == 'planned-activity').firstOrNull;
    if (template == null) return const SizedBox.shrink();
    return Fold(
      t('plan.activity.whyTitle'),
      child: Gaps(8, [
        Text(template.why, style: context.smallMuted),
        if (template.caveat != null) Text(template.caveat!, style: context.smallMuted),
        Text(t('plan.activity.ownRecord'), style: context.smallMuted),
        Sources(template.sources),
      ]),
    );
  }
}

/// How an activity was, asked right after it is ticked off.
class _HowWasIt extends ConsumerStatefulWidget {
  const _HowWasIt(this.item);
  final PlannerItem item;

  @override
  ConsumerState<_HowWasIt> createState() => _HowWasItState();
}

class _HowWasItState extends ConsumerState<_HowWasIt> {
  late int _pleasure = widget.item.activity?.gotPleasure ?? widget.item.activity?.expectPleasure ?? 5;
  late int _mastery = widget.item.activity?.gotMastery ?? widget.item.activity?.expectMastery ?? 5;

  void _save() {
    final store = ref.read(plannerProvider);
    // The task as it is now: ticked off a moment ago.
    final item = store.find(widget.item.id) ?? widget.item;
    final rating = ActivityRating(
      expectPleasure: item.activity?.expectPleasure,
      expectMastery: item.activity?.expectMastery,
      gotPleasure: _pleasure,
      gotMastery: _mastery,
    );
    unawaited(store.save(item.id, item.input.copyWith(activity: rating)));
    Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) => Gaps(20, [
    RatingSlider(label: t('plan.activity.gotPleasure'), value: _pleasure, onChanged: (value) => setState(() => _pleasure = value)),
    RatingSlider(label: t('plan.activity.gotMastery'), value: _mastery, onChanged: (value) => setState(() => _mastery = value)),
    Row(
      mainAxisAlignment: MainAxisAlignment.end,
      spacing: 8,
      children: [
        Btn(t('plan.activity.skip'), look: Look.ghost, tone: Tone.neutral, onPressed: () => Navigator.pop(context)),
        Btn(t('common.save'), onPressed: _save),
      ],
    ),
  ]);
}

/// From "not at all" to "a lot", zero to ten, with the number next to its name.
class RatingSlider extends StatelessWidget {
  const RatingSlider({super.key, required this.label, required this.value, required this.onChanged});
  final String label;
  final int value;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      ExcludeSemantics(
        child: Row(
          spacing: 12,
          children: [
            Expanded(
              child: Text(
                label,
                style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
              ),
            ),
            Text('$value / 10', style: context.small.copyWith(fontFeatures: tabular)),
          ],
        ),
      ),
      Semantics(
        container: true,
        label: label,
        child: Slider(
          value: value.toDouble(),
          max: 10,
          divisions: 10,
          padding: const EdgeInsets.symmetric(vertical: 12),
          inactiveColor: context.colors.accented,
          semanticFormatterCallback: (value) => '${value.round()} / 10',
          onChanged: (value) => onChanged(value.round()),
        ),
      ),
      Ends(t('plan.activity.none'), t('plan.activity.lots')),
    ],
  );
}
