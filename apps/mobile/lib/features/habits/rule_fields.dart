import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/habit_rule_form.dart';
import '../../domain/habit_rule_text.dart';
import '../../domain/habit_rules.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import 'rule_choices.dart';
import 'rule_words.dart';

/// The stretches next to sleep on offer, in minutes.
const _withins = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180];

/// The form of a unit next to a number nobody has typed yet: that of many.
const _many = 5;

/// How a habit gets kept: ticked by hand, or by a rule over what the rest of the app records. A
/// yes/no habit has up to three conditions, each with its own number. A habit with an amount has
/// one, and its target is the threshold. Only what the chosen source allows is offered, so the one
/// thing to get wrong here is a number, and the form says that at its field.
class RuleFields extends ConsumerWidget {
  const RuleFields({
    super.key,
    required this.draft,
    required this.onChanged,
    required this.kind,
    required this.ruled,
    this.foreign = false,
    this.errors = const {},
  });
  final RuleDraft draft;
  final ValueChanged<RuleDraft> onChanged;
  final HabitKind kind;

  /// The habit as far as its rule needs it, with the rule these fields stand for: said in words under them.
  final Ruled ruled;

  /// The rule is of a later version of the app: it is said in words and cannot be changed here.
  final bool foreign;

  /// What is wrong, by the name of the field: the number of a condition, or `rule` for the rule as a whole.
  final Map<String, String> errors;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = context.colors;
    final table = ref.watch(contentProvider).ruleTable;

    bool picksAmongRecent(String name) => switch (table.sourceOf(name)?.only) {
      RuleOnly.apps || RuleOnly.projects => true,
      _ => false,
    };
    final wanted = foreign
        ? (ruled.rule?.all ?? const <HabitCondition>[]).any((condition) => picksAmongRecent(condition.of))
        : draft.on && draft.all.any((condition) => picksAmongRecent(condition.of));
    final choices = wanted ? ref.watch(ruleChoicesProvider).valueOrNull ?? noRuleChoices : noRuleChoices;
    final apps = appNamesOf(choices);

    // Every change goes through here, so that the draft never holds what its sources do not allow.
    void set(RuleDraft next) => onChanged(fittedDraft(table, next, kind));
    void setCondition(int index, ConditionDraft next) => set(
      draft.copyWith(
        all: [
          for (final (at, condition) in draft.all.indexed)
            if (at == index) next else condition,
        ],
      ),
    );

    Widget framed(List<Widget> children) => Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        border: Border.all(color: c.border),
        borderRadius: BorderRadius.circular(radius),
      ),
      child: Gaps(16, [Heading(t('habits.rule.title')), ...children]),
    );

    if (foreign) {
      return framed([RuleWords(ruled, apps: apps), Text(t('habits.rule.foreign'), style: context.smallMuted)]);
    }

    final offered = sourcesFor(table, kind, weekly: draft.weekly);
    final weeklyAllowed = canBeWeekly(table, draft.all);
    final several = draft.all.length > 1;

    void add() {
      // Something the rule does not count yet, as long as there is such a thing.
      final next = offered.where((name) => !draft.all.any((condition) => condition.of == name)).firstOrNull ?? offered.first;
      set(
        draft.copyWith(
          all: [
            ...draft.all,
            newCondition(table, next, weekly: draft.weekly),
          ],
        ),
      );
    }

    return framed([
      Semantics(
        container: true,
        explicitChildNodes: true,
        label: t('habits.rule.title'),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _Way(t('habits.rule.byHand'), t('habits.rule.byHandHelp'), chosen: !draft.on, onTap: () => set(draft.copyWith(on: false))),
            _Way(t('habits.rule.byRule'), t('habits.rule.byRuleHelp'), chosen: draft.on, onTap: () => set(draft.copyWith(on: true))),
          ],
        ),
      ),
      if (draft.on) ...[
        if (kind == HabitKind.boolean)
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 8,
            children: [
              Text(t('habits.rule.presets'), style: context.smallMuted),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final preset in table.presets)
                    // A beginning of a rule replaces what is in the fields: it is there to be changed.
                    Btn(preset.name, look: Look.outline, tone: Tone.neutral, small: true, onPressed: () => onChanged(draftOf(table, preset.rule, kind))),
                ],
              ),
            ],
          )
        else
          Text(t('habits.rule.byTarget'), style: context.smallMuted),
        for (final (index, condition) in draft.all.indexed)
          Semantics(
            container: true,
            explicitChildNodes: true,
            label: t('habits.rule.condition', {'n': index + 1}),
            child: _Condition(
              index: index,
              condition: condition,
              table: table,
              kind: kind,
              weekly: draft.weekly,
              offered: offered,
              choices: choices,
              error: errors[amountField(index)],
              onChanged: (next) => setCondition(index, next),
              onSource: (name) => setCondition(index, withSource(table, condition, name, weekly: draft.weekly)),
              onRemove: several
                  ? () => set(
                      draft.copyWith(
                        all: [
                          for (final (at, other) in draft.all.indexed)
                            if (at != index) other,
                        ],
                      ),
                    )
                  : null,
            ),
          ),
        if (kind == HabitKind.boolean && draft.all.length < table.maxConditions)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(t('habits.rule.add'), icon: LucideIcons.plus, look: Look.outline, tone: Tone.neutral, small: true, onPressed: add),
          ),
        SwitchRow(
          t('habits.rule.weekly'),
          value: draft.weekly,
          onChanged: weeklyAllowed ? (weekly) => set(draft.copyWith(weekly: weekly)) : null,
          description: t(weeklyAllowed ? 'habits.rule.weeklyHelp' : 'habits.rule.weeklyOff'),
        ),
        // What the rules refuse and no field of its own could say is said here, under the rule in words.
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 6,
          children: [
            if (ruled.rule != null) ...[
              Text(
                t('habits.rule.inWords'),
                style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
              ),
              RuleWords(ruled, apps: apps),
            ],
            if (errors['rule'] case final error?) Text(error, style: context.small.copyWith(color: c.error)),
            Text(t('habits.rule.notes.byHand'), style: context.smallMuted),
          ],
        ),
      ],
    ]);
  }
}

/// One of the two ways a habit gets kept, with a word about it. One of them is always chosen.
class _Way extends StatelessWidget {
  const _Way(this.label, this.description, {required this.chosen, required this.onTap});
  final String label;
  final String description;
  final bool chosen;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return MergeSemantics(
      child: Semantics(
        inMutuallyExclusiveGroup: true,
        checked: chosen,
        button: true,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(8),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: 12,
              children: [
                Padding(
                  padding: const EdgeInsets.only(top: 1),
                  child: Icon(chosen ? LucideIcons.circleDot : LucideIcons.circle, size: 20, color: chosen ? c.primary : c.muted),
                ),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        label,
                        style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
                      ),
                      Text(description, style: context.smallMuted),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// One condition: what is counted, how much of it, when, and narrowed to what.
class _Condition extends StatelessWidget {
  const _Condition({
    required this.index,
    required this.condition,
    required this.table,
    required this.kind,
    required this.weekly,
    required this.offered,
    required this.choices,
    required this.error,
    required this.onChanged,
    required this.onSource,
    required this.onRemove,
  });
  final int index;
  final ConditionDraft condition;
  final RuleTable table;
  final HabitKind kind;
  final bool weekly;

  /// The sources on offer, in the order of the form.
  final List<String> offered;
  final RuleChoices choices;

  /// What is wrong with the number.
  final String? error;
  final ValueChanged<ConditionDraft> onChanged;
  final ValueChanged<String> onSource;

  /// null: it is the only condition, and a rule has at least one.
  final VoidCallback? onRemove;

  /// What a condition can be narrowed to, by what stands for it in the rule. What the rule already
  /// names stays on the list, also when it was not in front lately.
  Map<String, String> _onlyItems(RuleOnly only) {
    final recent = switch (only) {
      RuleOnly.journal => table.journal,
      RuleOnly.apps => {for (final app in choices.apps) app.id: app.name},
      RuleOnly.projects => {for (final name in choices.projects) name: name},
    };
    return {
      ...recent,
      for (final id in condition.only)
        if (!recent.containsKey(id)) id: id,
    };
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final of = table.sources[condition.of]!;
    // A yes/no habit says how much. What is so or is not on a day has no number, and an amount has its target.
    final asks = kind == HabitKind.boolean && (of.unit != RuleUnit.yes || weekly);
    final limits = limitsFor(of);
    final whens = whensFor(of, weekly: weekly);
    final typed = parseDecimal(condition.amount);
    final unit = t('habits.rule.units.${ruleUnitOf(condition.of, of)}', const {}, typed == null || typed.isNaN ? _many : typed);
    // Next to sleep the phone is counted as a whole, not app by app.
    final only = condition.nearSleep ? null : of.only;
    final onlyItems = only == null ? const <String, String>{} : _onlyItems(only);

    void toggleOnly(String id) {
      if (condition.only.contains(id)) return onChanged(condition.copyWith(only: [...condition.only.where((other) => other != id)]));
      if (condition.only.length < table.maxOnly) onChanged(condition.copyWith(only: [...condition.only, id]));
    }

    return Gaps(16, [
      if (onRemove != null)
        Row(
          children: [
            Expanded(
              child: Text(
                t('habits.rule.condition', {'n': index + 1}),
                style: context.small.copyWith(fontWeight: FontWeight.w500, color: c.highlighted),
              ),
            ),
            IconBtn(LucideIcons.trash2, label: t('habits.rule.remove', {'n': index + 1}), onPressed: onRemove),
          ],
        ),
      Field(
        t('habits.rule.source'),
        help: t('habits.rule.about.${condition.of}', table.about),
        child: Choice<String>(value: condition.of, options: {for (final name in offered) name: t('habits.rule.sources.$name')}, onChanged: onSource),
      ),
      if (asks)
        Field(
          t('habits.rule.amount'),
          error: error,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 8,
            children: [
              if (limits.length > 1)
                Segments<RuleLimit>(
                  value: condition.limit,
                  options: {for (final limit in limits) limit: t('habits.rule.limits.${limit.name}')},
                  label: t('habits.rule.limit'),
                  onChanged: (limit) => onChanged(condition.copyWith(limit: limit)),
                )
              else
                Text(t('habits.rule.limits.least'), style: context.smallMuted),
              Row(
                spacing: 8,
                children: [
                  SizedBox(
                    width: 120,
                    child: TextBox(
                      value: condition.amount,
                      keyboard: const TextInputType.numberWithOptions(decimal: true),
                      capitalise: TextCapitalization.none,
                      semanticLabel: t('habits.rule.amount'),
                      onChanged: (amount) => onChanged(condition.copyWith(amount: amount)),
                    ),
                  ),
                  Flexible(child: Text(unit, style: context.smallMuted)),
                ],
              ),
            ],
          ),
        ),
      if (whens.length > 1)
        Field(
          t('habits.rule.time'),
          child: Choice<RuleWhen>(
            value: condition.when,
            options: {for (final when in whens) when: t('habits.rule.whens.${when.name}')},
            onChanged: (when) => onChanged(condition.copyWith(when: when)),
          ),
        ),
      if (condition.when == RuleWhen.hours)
        Pair(
          Field(
            t('habits.rule.from'),
            child: Choice<int>(
              value: condition.from,
              options: {for (var hour = 0; hour < 24; hour++) hour: '$hour:00'},
              // A window does not begin and end at the same hour: the end moves on by one.
              onChanged: (from) => onChanged(condition.copyWith(from: from, to: condition.to == from ? from + 1 : condition.to)),
            ),
          ),
          Field(
            t('habits.rule.to'),
            child: Choice<int>(
              value: condition.to,
              // Any hour but the one it begins at. 24:00 is the end of the day.
              options: {
                for (var hour = 1; hour <= 24; hour++)
                  if (hour != condition.from || hour == condition.to) hour: '$hour:00',
              },
              onChanged: (to) => onChanged(condition.copyWith(to: to)),
            ),
          ),
        ),
      if (condition.nearSleep)
        Field(
          t('habits.rule.within'),
          child: Choice<int>(
            value: condition.within,
            // With the one a rule has, when it is none of those on offer.
            options: {
              for (final minutes in {..._withins, condition.within}.toList()..sort()) minutes: formatMinutes(minutes),
            },
            onChanged: (within) => onChanged(condition.copyWith(within: within)),
          ),
        ),
      if (only != null)
        Field(
          t('habits.rule.only.${only.name}'),
          hint: t('common.optional'),
          help: onlyItems.isEmpty && only != RuleOnly.journal ? t('habits.rule.onlyNone.${only.name}') : null,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 8,
            children: [
              if (onlyItems.isNotEmpty)
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final MapEntry(key: id, value: name) in onlyItems.entries)
                      Chip2(name, selected: condition.only.contains(id), onTap: () => toggleOnly(id)),
                  ],
                ),
              // Nothing picked means all of them, and the field says so.
              if (condition.only.isEmpty) Text(t('habits.rule.onlyAll.${only.name}'), style: context.smallMuted),
            ],
          ),
        ),
    ]);
  }
}
