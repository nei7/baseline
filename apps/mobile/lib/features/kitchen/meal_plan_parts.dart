/// What a page of a meal plan is put together from: how good it is, an average day, and one day with its meals.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/theme.dart';
import '../../domain/kitchen.dart';
import '../../domain/meal_plans.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/more.dart';
import '../nutrition/macro_meters.dart';
import '../nutrition/nutrients_page.dart';
import 'kitchen_text.dart';
import 'recipe_parts.dart';

String dayLine(Macros totals) => t('mealPlans.dayLine', {'kcal': formatDecimal(totals.kcal, 0), 'protein': formatDecimal(totals.proteinG, 0)});
String portionsText(double portions) => t('mealPlans.portions', {'n': formatDecimal(portions)}, portions);

/// How good a meal plan is for health: the score, what raises and lowers it, what it was counted
/// without, and how. All of it is what the server said. It is of the plan, never of who eats it.
class PlanScoreCard extends ConsumerWidget {
  const PlanScoreCard(this.rating, {super.key, this.failed = false});

  /// null until the server says.
  final MealPlanRating? rating;

  /// It could not be asked.
  final bool failed;

  String _names(List<String> all) => {for (final name in all) kitchenName(name)}.join('; ');

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final score = rating?.score;
    return AppCard(
      label: t('foodScore.title'),
      child: Gaps(10, [
        Heading(t('foodScore.title')),
        if (failed)
          Text(t('mealPlans.ratingOffline'), style: context.smallMuted)
        else if (rating == null)
          const Waiting()
        else ...[
          if (score == null)
            Text(t('mealPlans.score.none'), style: context.smallMuted)
          else ...[
            ScoreLine.ofPlan(score),
            Gaps(4, [
              for (final (sign, names) in [('raisedBy', score.raisedBy), ('loweredBy', score.loweredBy)])
                if (names.isNotEmpty)
                  Text.rich(
                    TextSpan(
                      children: [
                        TextSpan(text: '${t('mealPlans.score.$sign')} ', style: context.smallMuted),
                        TextSpan(text: _names(names)),
                      ],
                    ),
                    style: context.small,
                  ),
            ]),
            if (score.leftOut.isNotEmpty)
              Text(t('mealPlans.score.leftOut', {'names': _names(score.leftOut)}), style: context.smallMuted)
            else if (score.estimated)
              Text(t('mealPlans.score.estimated'), style: context.smallMuted),
          ],
          Fold(
            t('foodScore.how'),
            child: Gaps(8, [
              for (final part in const ['body', 'ours', 'scale', 'sure', 'whole']) Text(t('mealPlans.score.how.$part'), style: context.smallMuted),
              Sources(ref.watch(contentProvider).planScoreSources),
            ]),
          ),
        ],
      ]),
    );
  }
}

/// What a day of the plan brings on average, against the person's targets, and which vitamins and
/// minerals it has little of.
class PlanAverageCard extends StatelessWidget {
  const PlanAverageCard(this.average, {super.key, required this.rating, required this.onSetTargets});
  final Macros average;

  /// null while the server has not said what the targets are.
  final MealPlanRating? rating;
  final VoidCallback onSetTargets;

  @override
  Widget build(BuildContext context) {
    final low = rating?.nutrients?.low.length ?? 0;
    return AppCard(
      label: t('mealPlans.averageTitle'),
      child: Gaps(12, [
        Heading(t('mealPlans.averageTitle')),
        MacroMeters(totals: average, targets: rating?.targets),
        Text(t('mealPlans.averageNote'), style: context.smallMuted),
        if (rating != null && rating!.targets == null)
          Align(
            alignment: Alignment.centerLeft,
            child: Btn(t('nutrition.setTargets'), look: Look.outline, tone: Tone.neutral, small: true, onPressed: onSetTargets),
          ),
        if (rating?.nutrients case final nutrients?)
          Fold(low > 0 ? t('mealPlans.nutrients.title', const {}, low) : t('nutrients.title'), child: _PlanNutrients(nutrients)),
      ]),
    );
  }
}

class _PlanNutrients extends StatelessWidget {
  const _PlanNutrients(this.nutrients);
  final PlanNutrients nutrients;

  @override
  Widget build(BuildContext context) => Gaps(14, [
    Text(t(nutrients.low.isEmpty ? 'mealPlans.nutrients.enough' : 'mealPlans.nutrients.lead'), style: context.smallMuted),
    for (final row in nutrients.low)
      NutrientMeter(
        row.key,
        amount: row.amount,
        reference: row.reference,
        below: row.richIn.isEmpty ? null : t('nutrients.richIn', {'foods': row.richIn.map((food) => food.name).join('; ')}),
      ),
    if (nutrients.unknown.isNotEmpty)
      Text(t('nutrientsInside.unknown', {'names': nutrients.unknown.map((key) => t('nutrients.names.${key.wire}')).join(', ')}), style: context.smallMuted),
    if (nutrients.leftOut.isNotEmpty) Text(t('nutrientsInside.leftOut', {'names': nutrients.leftOut.join('; ')}), style: context.smallMuted),
    Text(t('mealPlans.nutrients.honest'), style: context.smallMuted),
  ]);
}

/// One day of a meal plan: its four meals, what they add up to, and how that stands to the target of energy.
class PlanDayCard extends StatelessWidget {
  const PlanDayCard(
    this.day, {
    super.key,
    required this.n,
    required this.score,
    required this.targets,
    required this.onAdd,
    required this.onOpen,
    required this.onLog,
    required this.onCopy,
    required this.onRemove,
  });
  final MealPlanDay day;

  /// Which day it is, from 1.
  final int n;

  /// null also while the server has not said.
  final PlanScore? score;
  final NutritionTargets? targets;
  final ValueChanged<MealSlot> onAdd;
  final ValueChanged<MealPlanItem> onOpen;
  final VoidCallback onLog;

  /// null when there is no room for one more day.
  final VoidCallback? onCopy;

  /// null for the only day of a plan.
  final VoidCallback? onRemove;

  @override
  Widget build(BuildContext context) {
    final isEmpty = day.items.isEmpty;
    final totals = totalsOf(day.items);
    final beside = targets == null || isEmpty ? null : besideTarget(totals.kcal, targets!.kcal);
    final actions = <MenuItem>[
      if (!isEmpty) (label: t('mealPlans.toDiary'), icon: LucideIcons.notebookPen, onTap: onLog),
      if (onCopy case final copy?) (label: t('mealPlans.copyDay'), icon: LucideIcons.copy, onTap: copy),
      if (onRemove case final remove?) (label: t('mealPlans.removeDay'), icon: LucideIcons.trash2, onTap: remove),
    ];
    return AppCard(
      label: t('mealPlans.day', {'n': n}),
      padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
      child: Gaps(8, [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Gaps(4, [
                  Semantics(header: true, child: Text(t('mealPlans.day', {'n': n}), style: context.strong)),
                  if (!isEmpty)
                    Text(
                      [
                        dayLine(totals),
                        if (beside != null) t('mealPlans.target.${beside.key.name}', {'n': beside.kcal}),
                      ].join(' · '),
                      style: context.smallMuted.copyWith(fontFeatures: tabular),
                    ),
                  if (score case final score? when !isEmpty) ScoreLine.ofPlan(score),
                ]),
              ),
            ),
            if (actions.isNotEmpty) MoreMenu(actions, label: t('mealPlans.dayMore', {'n': n})),
          ],
        ),
        Rows([for (final MapEntry(key: meal, value: items) in mealsOfDay(day).entries) _meal(context, meal, items)], gap: 2),
      ]),
    );
  }

  Widget _meal(BuildContext context, MealSlot meal, List<MealPlanItem> items) {
    final name = t('meals.${meal.wire}');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(child: Text(name, style: context.smallMuted)),
            IconBtn(
              LucideIcons.plus,
              size: 18,
              label: t('mealPlans.addNamed', {'n': n, 'meal': name}),
              onPressed: day.items.length < maxPlanItems ? () => onAdd(meal) : null,
            ),
          ],
        ),
        for (final item in items) _item(context, item),
      ],
    );
  }

  Widget _item(BuildContext context, MealPlanItem item) {
    final amount = item.portions == null ? gramsText(item.grams) : portionsText(item.portions!);
    final kcal = '${formatDecimal(item.macros.kcal, 0)} kcal';
    return Semantics(
      key: ValueKey(item.id),
      container: true,
      button: true,
      label: t('mealPlans.item.open', {'name': item.name}),
      value: '$amount, $kcal',
      excludeSemantics: true,
      onTap: () => onOpen(item),
      child: InkWell(
        onTap: () => onOpen(item),
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.only(top: 6, right: 8, bottom: 8),
          child: Row(
            spacing: 12,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(item.name, style: context.body),
                    Text(amount, style: context.smallMuted.copyWith(fontFeatures: tabular)),
                  ],
                ),
              ),
              Text(kcal, style: context.small.copyWith(fontFeatures: tabular)),
            ],
          ),
        ),
      ),
    );
  }
}
