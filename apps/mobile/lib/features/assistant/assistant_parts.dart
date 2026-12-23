import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/links.dart';
import '../../app/theme.dart';
import '../../domain/kitchen.dart';
import '../../domain/planner.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../habits/habit_text.dart';
import '../kitchen/kitchen_text.dart';
import '../plan/plan_item_row.dart';
import '../training/exercise_picker.dart';
import '../training/program_form.dart';
import 'assistant_store.dart';

/// Consent, part by part: what the assistant may read, where it goes, and what it is not. Used for
/// the first yes and for changing one's mind later.
class AssistantSettingsForm extends StatefulWidget {
  const AssistantSettingsForm({super.key, required this.state, required this.submitLabel, required this.onSubmit, this.loading = false, this.onChangeWeekly});
  final AssistantState state;
  final String submitLabel;
  final bool loading;
  final ValueChanged<AssistantAllow> onSubmit;

  /// Leads to the switch of the review written on Monday, from a screen that does not have it.
  final VoidCallback? onChangeWeekly;

  @override
  State<AssistantSettingsForm> createState() => _AssistantSettingsFormState();
}

class _AssistantSettingsFormState extends State<AssistantSettingsForm> {
  late AssistantAllow _allow = widget.state.allow;

  @override
  Widget build(BuildContext context) {
    final parts = <String, (bool, AssistantAllow Function(bool))>{
      'plan': (_allow.plan, (on) => _allow.copyWith(plan: on)),
      'habits': (_allow.habits, (on) => _allow.copyWith(habits: on)),
      'training': (_allow.training, (on) => _allow.copyWith(training: on)),
      'nutrition': (_allow.nutrition, (on) => _allow.copyWith(nutrition: on)),
      'shopping': (_allow.shopping, (on) => _allow.copyWith(shopping: on)),
      'mood': (_allow.mood, (on) => _allow.copyWith(mood: on)),
      'journal': (_allow.journal, (on) => _allow.copyWith(journal: on)),
      'body': (_allow.body, (on) => _allow.copyWith(body: on)),
      'screen': (_allow.screen, (on) => _allow.copyWith(screen: on)),
      'coding': (_allow.coding, (on) => _allow.copyWith(coding: on)),
    };
    return Gaps(20, [
      Gaps(8, [
        Text(t('assistant.consent.where'), style: context.small),
        // Left on from before the assistant was switched off: a yes here starts it again, so it is said here.
        if (!widget.state.enabled && widget.state.weekly.on) ...[
          Text(t('assistant.week.auto.stillOn', {'time': widget.state.weekly.time}), style: context.small),
          if (widget.onChangeWeekly case final change?)
            Align(
              alignment: Alignment.centerLeft,
              child: Btn(t('assistant.week.auto.change'), look: Look.link, tone: Tone.neutral, small: true, onPressed: change),
            ),
        ],
        Text(t('assistant.consent.provider'), style: context.small),
        Align(
          alignment: Alignment.centerLeft,
          child: Btn(
            t('assistant.consent.privacy'),
            look: Look.link,
            tone: Tone.neutral,
            small: true,
            trailing: LucideIcons.externalLink,
            onPressed: () => openLink('https://www.anthropic.com/legal/privacy'),
          ),
        ),
        Text(t('assistant.consent.kept'), style: context.small),
      ]),
      Gaps(12, [
        Semantics(header: true, child: Text(t('assistant.consent.choose'), style: context.strong)),
        for (final MapEntry(key: part, value: (on, set)) in parts.entries)
          SwitchRow(
            t('assistant.data.$part.name'),
            description: t('assistant.data.$part.what'),
            value: on,
            onChanged: (value) => setState(() => _allow = set(value)),
          ),
      ]),
      Text(t('assistant.consent.limits'), style: context.smallMuted),
      Align(
        alignment: Alignment.centerLeft,
        child: Btn(widget.submitLabel, loading: widget.loading, onPressed: () => widget.onSubmit(_allow)),
      ),
    ]);
  }
}

/// Where a question is typed. On a phone the return key makes a new line, and the button sends.
class Composer extends StatefulWidget {
  const Composer({super.key, required this.placeholder, required this.onSend, this.disabled = false});
  final String placeholder;
  final ValueChanged<String> onSend;
  final bool disabled;

  @override
  State<Composer> createState() => _ComposerState();
}

class _ComposerState extends State<Composer> {
  String _text = '';

  void _send() {
    final question = _text.trim();
    if (question.isEmpty) return;
    setState(() => _text = '');
    widget.onSend(question);
  }

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.end,
    spacing: 8,
    children: [
      Expanded(
        child: TextBox(
          value: _text,
          onChanged: (text) => setState(() => _text = text),
          placeholder: widget.placeholder,
          semanticLabel: t('assistant.composer.label'),
          maxLines: 6,
          maxLength: 4000,
          keyboard: TextInputType.multiline,
          private: true,
        ),
      ),
      IconBtn(LucideIcons.arrowUp, label: t('assistant.composer.send'), filled: true, onPressed: widget.disabled || _text.trim().isEmpty ? null : _send),
    ],
  );
}

String _planLine(PlannerItemInput item) => [
  if (item.date case final date?) weekdayDayMonthShort(date) else t('assistant.action.noDay'),
  ?timeRange(item.time, item.durationMin),
  if (item.time == null && item.durationMin != null) formatMinutes(item.durationMin!),
  if (item.repeat case final repeat?) repeatText(repeat),
].join(' · ');

String _foodLine(ProposedFood food) => [
  if (food.grams case final grams?) '${formatDecimal(grams, 0)} g',
  '${formatDecimal(food.kcal, 0)} kcal · ${t('nutrition.entry.macros', {'protein': formatDecimal(food.proteinG, 0), 'fat': formatDecimal(food.fatG, 0), 'carbs': formatDecimal(food.carbsG, 0)})}',
  if (food.foodId == null) t('assistant.action.estimate'),
].join(' · ');

String _habitLine(ProposedHabit habit) {
  final target = habit.target;
  final goal = target == null ? null : '${habit.kind == HabitKind.limit ? '≤ ' : ''}${formatDecimal(target)} ${habit.unit ?? ''}'.trim();
  return [scheduleLabel(habit.schedule), ?goal].join(' · ');
}

String _exerciseLine(ExerciseInput exercise) =>
    [exercise.primaryMuscles.map(muscleName).join(', '), equipmentName(exercise.equipment), t('training.tracking.${exercise.tracking.wire}')].join(' · ');

String _programLine(ProposedProgramExercise planned) => prescriptionText(
  sets: planned.sets,
  repMin: planned.repMin,
  repMax: planned.repMax,
  restSec: planned.restSec,
  progression: planned.progression,
  timed: planned.tracking == Tracking.duration,
);

String _recipeLine(ProposedRecipe recipe) =>
    [if (recipe.minutes case final minutes?) formatMinutes(minutes), t('recipes.portions', const {}, recipe.servings)].join(' · ');

String _portionLine(ProposedPortion portion) =>
    '${t('recipes.portion')} ${t('nutrition.add.portion', {'kcal': formatDecimal(portion.kcal, 0), 'protein': formatDecimal(portion.proteinG, 0), 'fat': formatDecimal(portion.fatG, 0), 'carbs': formatDecimal(portion.carbsG, 0)})}';

/// Something the assistant proposes, shown in full before anything happens: what exactly goes into
/// the app, and two buttons. After the decision the card stays and says what was decided.
class ActionCard extends ConsumerStatefulWidget {
  const ActionCard(this.action, {super.key});
  final AssistantAction action;

  @override
  ConsumerState<ActionCard> createState() => _ActionCardState();
}

class _ActionCardState extends ConsumerState<ActionCard> {
  bool? _deciding;

  Future<void> _decide({required bool accept}) async {
    setState(() => _deciding = accept);
    try {
      await ref.read(assistantProvider).decide(widget.action, accept: accept);
    } on Object catch (error) {
      toastProblem(error);
    } finally {
      if (mounted) setState(() => _deciding = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final action = widget.action;
    Widget line(String main, String detail) => Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(main, style: context.body),
        Text(detail, style: context.smallMuted.copyWith(fontFeatures: tabular)),
      ],
    );
    final (title, lines) = switch (action.proposal) {
      AssistantProposalPlan(:final items) => (t('assistant.action.plan'), [for (final item in items) line(item.title, _planLine(item))]),
      AssistantProposalHabit(:final habit) => (
        t('assistant.action.habit'),
        [
          line(habit.name, _habitLine(habit)),
          if (habit.cue case final cue?) Text(cue, style: context.smallMuted),
          if (habit.minimalLabel case final label?) Text(t('habits.row.minimal', {'label': label}), style: context.smallMuted),
        ],
      ),
      AssistantProposalMeal(:final date, :final meal, :final foods) => (
        '${t('meals.${meal.wire}')} · ${weekdayDayMonthShort(date)}',
        [for (final food in foods) line(food.name, _foodLine(food))],
      ),
      AssistantProposalShopping(:final items) => (
        t('assistant.action.shopping'),
        [
          for (final item in items)
            if (amountText(item.grams, item.measure) case final amount when amount.isNotEmpty)
              line(item.name, amount)
            else
              Text(item.name, style: context.body),
        ],
      ),
      AssistantProposalExercise(:final exercise) => (
        t('assistant.action.exercise'),
        [
          line(exercise.name, _exerciseLine(exercise)),
          if (exercise.secondaryMuscles.isNotEmpty)
            Text(t('assistant.action.secondary', {'muscles': exercise.secondaryMuscles.map(muscleName).join(', ')}), style: context.smallMuted),
        ],
      ),
      AssistantProposalProgram(:final program) => (
        t('assistant.action.program'),
        [
          Text(program.name, style: context.body),
          if (program.note case final note?) Text(note, style: context.smallMuted),
          for (final day in program.days) ...[
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text([day.name, if (day.weekdays.isNotEmpty) weekdayList(day.weekdays)].join(' · '), style: context.strong),
            ),
            for (final planned in day.exercises) ...[
              line(planned.name, _programLine(planned)),
              if (planned.note case final note?) Text(note, style: context.smallMuted),
            ],
          ],
          if (action.status == ActionStatus.pending) Text(t('assistant.action.programNote'), style: context.smallMuted),
        ],
      ),
      AssistantProposalRecipe(:final recipe) => (
        t('assistant.action.recipe'),
        [
          line(recipe.name, _recipeLine(recipe)),
          Text(_portionLine(recipe.portion), style: context.smallMuted),
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(t('recipes.ingredients'), style: context.strong),
          ),
          for (final ingredient in recipe.ingredients) line(kitchenName(ingredient.name), amountText(ingredient.grams, ingredient.measure)),
          if (recipe.steps.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(t('recipes.steps'), style: context.strong),
            ),
          for (final (index, step) in recipe.steps.indexed) Text('${index + 1}. ${step.text}', style: context.body),
        ],
      ),
    };
    final deciding = _deciding;
    return AppCard(
      label: title,
      child: Gaps(12, [
        Semantics(header: true, child: Text(title, style: context.strong)),
        Gaps(8, lines),
        if (action.status == ActionStatus.pending)
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              Btn(
                t('assistant.action.accept'),
                icon: LucideIcons.check,
                loading: deciding ?? false,
                onPressed: deciding == null ? () => _decide(accept: true) : null,
              ),
              Btn(
                t('assistant.action.reject'),
                look: Look.outline,
                tone: Tone.neutral,
                loading: deciding == false,
                onPressed: deciding == null ? () => _decide(accept: false) : null,
              ),
            ],
          )
        else
          Row(
            spacing: 6,
            children: [
              Icon(action.status == ActionStatus.accepted ? LucideIcons.check : LucideIcons.x, size: 16, color: context.colors.muted),
              Text(t('assistant.action.${action.status.wire}'), style: context.smallMuted),
            ],
          ),
      ]),
    );
  }
}

/// The summary of a day or a week. The numbers are the app's own count; only the sentences are
/// the model's, and the card says so. That of a week is the short form of its review, which has a
/// page of its own.
class SummaryCard extends ConsumerStatefulWidget {
  const SummaryCard(this.kind, {super.key});
  final SummaryKind kind;

  @override
  ConsumerState<SummaryCard> createState() => _SummaryCardState();
}

class _SummaryCardState extends ConsumerState<SummaryCard> {
  bool _writing = false;

  Future<void> _write() async {
    setState(() => _writing = true);
    try {
      await ref.read(assistantProvider).writeSummary(widget.kind);
    } on Object catch (error) {
      // Nothing recorded yet is not an error of anybody's.
      if (error is ApiProblem && error.code == 'conflict') {
        toast(t('assistant.summary.nothing'), icon: LucideIcons.info);
      } else {
        toastProblem(error);
      }
    } finally {
      if (mounted) setState(() => _writing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final kind = widget.kind.wire;
    final week = widget.kind == SummaryKind.week;
    final summaries = ref.watch(assistantProvider.select((store) => store.summaries));
    final summary = week ? summaries.week : summaries.day;
    final facts = summary?.facts;
    final tiles = <(String, String)>[
      if (facts?.habits case final habits? when habits.expected > 0) ('habits', '${habits.kept} / ${habits.expected}'),
      if (facts?.tasks case final tasks?) ('tasks', '${tasks.done}'),
      if (facts?.training case final training?) ('workouts', '${training.workouts}'),
      if (facts?.nutrition case final nutrition?) ...[
        (week ? 'kcalAverage' : 'kcal', '${formatDecimal(nutrition.kcal, 0)} kcal'),
        (week ? 'proteinAverage' : 'protein', '${formatDecimal(nutrition.proteinG, 0)} g'),
      ],
      if (facts?.mood case final mood?) ('mood', '${formatDecimal(mood.mood, 1)} / 5'),
      if (facts?.mood?.sleepHours case final sleep?) ('sleep', '${formatDecimal(sleep, 1)} h'),
      // What the person's devices measured: missing from summaries written before the app read it, and without the consent to it.
      if (facts?.sleep case final sleep?) (week ? 'nightsAverage' : 'night', '${formatDecimal(sleep.hours, 1)} h'),
      if (facts?.steps case final steps?) (week ? 'stepsAverage' : 'steps', formatDecimal(steps.perDay, 0)),
    ];
    // Where the whole week is: the one of the card, or else the latest one that was reviewed.
    final latest = ref.watch(assistantProvider.select((store) => store.weeks.firstOrNull));
    final whole = !week
        ? null
        : summary != null
        ? (to: '/assistant/week/${summary.facts.from}', label: t('assistant.week.open'))
        : latest != null
        ? (to: '/assistant/week/${latest.monday}', label: t('assistant.week.latest'))
        : null;
    return AppCard(
      label: t('assistant.summary.title.$kind'),
      child: Gaps(14, [
        Heading(
          t('assistant.summary.title.$kind'),
          hint: summary == null ? t('assistant.summary.lead.$kind') : null,
          trailing: Btn(
            t(summary == null ? 'assistant.summary.write' : 'assistant.summary.again'),
            icon: summary == null ? LucideIcons.sparkles : LucideIcons.refreshCw,
            look: summary == null ? Look.outline : Look.ghost,
            tone: Tone.neutral,
            small: true,
            loading: _writing,
            onPressed: _write,
          ),
        ),
        if (summary != null) ...[
          Text(summary.headline, style: context.body),
          if (tiles.isNotEmpty)
            LayoutBuilder(
              builder: (context, box) => Wrap(
                runSpacing: 12,
                children: [
                  for (final (key, value) in tiles)
                    SizedBox(
                      width: box.maxWidth / 2,
                      child: MergeSemantics(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(t('assistant.summary.tiles.$key'), style: context.smallMuted),
                            Text(
                              value,
                              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600, color: context.colors.highlighted, fontFeatures: tabular),
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),
          for (final (group, lines) in [('good', summary.good), ('noticed', summary.noticed), ('suggestions', summary.suggestions)])
            if (lines.isNotEmpty)
              Gaps(4, [
                Text(
                  t('assistant.summary.groups.$group'),
                  style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted),
                ),
                Bullets(lines),
              ]),
          Text(t('assistant.summary.note'), style: context.tiny),
        ],
        if (whole != null)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(
              whole.label,
              trailing: LucideIcons.chevronRight,
              look: Look.outline,
              tone: Tone.neutral,
              small: true,
              onPressed: () => context.push(whole.to),
            ),
          ),
      ]),
    );
  }
}
