/// What the recipe, the cooking and the shopping have in common.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/reloading.dart';
import '../../app/router.dart';
import '../../app/theme.dart';
import '../../domain/food_score.dart';
import '../../domain/kitchen.dart';
import '../../domain/meal_plans.dart';
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/more.dart';
import '../../widgets/overlays.dart';
import '../nutrition/nutrients_inside.dart';
import '../nutrition/nutrition_store.dart';
import 'kitchen_text.dart';
import 'shopping_lists.dart';
import 'shopping_store.dart';

String _amountOf(RecipeIngredient ingredient, double factor) {
  final scaled = scaleAmount((grams: ingredient.grams, measure: ingredient.measure), factor);
  return amountText(scaled.grams, scaled.measure);
}

/// How good a dish is for health, as a bar and in words. One hue, that of nutrition: the bar shows
/// how much, and never turns red.
class ScoreLine extends StatelessWidget {
  ScoreLine(DishScore score, {super.key}) : _value = score.value, _estimated = score.basis != ScoreBasis.counted, _banded = true;

  /// Of a meal plan or a day of one. The words of the bands are for single foods, so it has none.
  ScoreLine.ofPlan(PlanScore score, {super.key}) : _value = score.value, _estimated = score.estimated, _banded = false;

  final int _value;
  final bool _estimated;
  final bool _banded;

  @override
  Widget build(BuildContext context) {
    final color = context.colors.nutrition;
    // "ok." where a part of it is an estimate.
    final value = t(_estimated ? 'foodScore.about' : 'foodScore.value', {'n': _value});
    final band = _banded ? t('foodScore.bands.${scoreBand(_value).name}') : null;
    return Semantics(
      container: true,
      label: '${t('foodScore.title')}: ${[value, ?band].join(', ')}',
      child: ExcludeSemantics(
        child: Row(
          spacing: 8,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: SizedBox(
                width: 64,
                height: 8,
                child: ColoredBox(
                  color: color.withValues(alpha: 0.22),
                  child: FractionallySizedBox(
                    alignment: Alignment.centerLeft,
                    widthFactor: _value / 100,
                    child: ColoredBox(color: color),
                  ),
                ),
              ),
            ),
            Flexible(
              child: Text.rich(
                TextSpan(
                  children: [
                    TextSpan(
                      text: value,
                      style: TextStyle(fontWeight: FontWeight.w500, color: context.colors.highlighted),
                    ),
                    if (band != null) TextSpan(text: ' · $band'),
                  ],
                ),
                style: context.smallMuted.copyWith(fontFeatures: tabular),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// The score of a dish with what stands behind it: what raises and lowers it, which ingredients do,
/// which were left out, and how it is counted. All of it is what the server said: the phone counts
/// nothing here. It is of the dish, never of who eats it.
class DishScoreCard extends ConsumerWidget {
  const DishScoreCard(this.score, {super.key});
  final DishScore score;

  /// Said of a dish, these two end differently than of a product.
  String _word(ScoreReason reason) => switch (reason) {
    ScoreReason.simple || ScoreReason.processed => t('dishScore.reasons.${reason.wire}'),
    _ => t('foodScore.reasons.${reason.wire}'),
  };

  /// Names of the catalogue have commas in them, so they go as a cook says them, with something else between.
  String _names(List<String> all) => {for (final name in all) kitchenName(name)}.join('; ');

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final content = ref.watch(contentProvider);
    final lines = [
      if (score.raises.isNotEmpty) (t('foodScore.raises'), score.raises.map(_word).join(', ')),
      if (score.lowers.isNotEmpty) (t('foodScore.lowers'), score.lowers.map(_word).join(', ')),
      if (score.raisedBy.isNotEmpty) (t('dishScore.raisedBy'), _names(score.raisedBy)),
      if (score.loweredBy.isNotEmpty) (t('dishScore.loweredBy'), _names(score.loweredBy)),
      // The names come in small letters: an E number has a large one.
      if (score.industrial.isNotEmpty) (t('foodScore.industrial'), score.industrial.join(', ').replaceAllMapped(RegExp(r'\be(?= ?\d{3})'), (_) => 'E')),
    ];
    return AppCard(
      child: Gaps(10, [
        Heading(t('foodScore.title')),
        ScoreLine(score),
        if (lines.isNotEmpty)
          Gaps(4, [
            for (final (label, words) in lines)
              Text.rich(
                TextSpan(
                  children: [
                    TextSpan(text: '$label ', style: context.smallMuted),
                    TextSpan(text: words),
                  ],
                ),
                style: context.small,
              ),
          ]),
        if (score.leftOut.isNotEmpty)
          Text(t('dishScore.leftOut', {'names': _names(score.leftOut)}), style: context.smallMuted)
        else if (score.basis != ScoreBasis.counted)
          Text(t('dishScore.estimated'), style: context.smallMuted),
        Fold(
          t('foodScore.how'),
          child: Gaps(8, [
            for (final key in const ['dishScore.howBody', 'foodScore.howBands', 'dishScore.howOurs', 'foodScore.howGrain', 'dishScore.howNames'])
              Text(t(key), style: context.smallMuted),
            Align(alignment: Alignment.centerLeft, child: EvidenceBadge(content.foodScoreEvidence)),
            Text(t('foodScore.howSure'), style: context.smallMuted),
            Text(t('dishScore.howWhole'), style: context.smallMuted),
            Sources(content.foodScoreSources),
          ]),
        ),
      ]),
    );
  }
}

/// What a portion of a dish and 100 g of it have: the values of a label.
class DishValuesCard extends StatelessWidget {
  const DishValuesCard(this.recipe, {super.key});
  final Recipe recipe;

  @override
  Widget build(BuildContext context) {
    final portionG = recipe.food.servingG ?? 100;
    // An older server, and a copy it left here, do not say what some ingredients leave out.
    final atLeast = {...?recipe.atLeast};
    return AppCard(
      child: Gaps(12, [
        Heading(t('productInside.values')),
        ValuesTable([
          (t('recipes.perPortion', {'size': gramsText(portionG)}), portionOf(recipe.food, portionG)),
          (t('claims.per100g'), portionOf(recipe.food, 100)),
        ], atLeast: atLeast),
        Text(
          [t(recipe.ready ? 'recipes.readyNote' : 'recipes.valuesFrom'), if (atLeast.isNotEmpty) t('recipes.valuesAtLeast')].join(' '),
          style: context.smallMuted,
        ),
      ]),
    );
  }
}

/// The vitamins and minerals in a portion of a dish. Not there with a server that does not count them yet.
class DishNutrientsCard extends ConsumerWidget {
  const DishNutrientsCard(this.recipe, {super.key});
  final Recipe recipe;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final provider = dishNutrientsProvider(recipe.id);
    final answer = ref.watch(provider);
    if (answer case AsyncData(value: null)) return const SizedBox.shrink();
    return AppCard(
      child: Gaps(12, [
        Heading(t('nutrientsInside.title')),
        Answer(
          answer,
          onRetry: () => ref.invalidate(provider),
          builder: (inside) => NutrientsTold(inside, size: gramsText(recipe.food.servingG ?? 100), dish: true, made: true),
        ),
      ]),
    );
  }
}

/// The ingredients for a number of portions; with [onCheck], to tick off while getting them out.
class RecipeIngredients extends StatelessWidget {
  const RecipeIngredients(this.ingredients, {super.key, required this.factor, this.checked = const {}, this.onCheck});
  final List<RecipeIngredient> ingredients;
  final double factor;
  final Set<int> checked;
  final void Function(int index, {required bool on})? onCheck;

  @override
  Widget build(BuildContext context) => Rows([
    for (final (index, ingredient) in ingredients.indexed)
      if (onCheck != null)
        CheckRow(
          kitchenName(ingredient.name),
          description: _amountOf(ingredient, factor),
          value: checked.contains(index),
          onChanged: (on) => onCheck!(index, on: on),
        )
      else
        Row(
          crossAxisAlignment: CrossAxisAlignment.baseline,
          textBaseline: TextBaseline.alphabetic,
          spacing: 12,
          children: [
            Expanded(flex: 3, child: Text(kitchenName(ingredient.name), style: context.body)),
            Expanded(
              flex: 2,
              child: Text(
                _amountOf(ingredient, factor),
                textAlign: TextAlign.end,
                style: context.smallMuted.copyWith(fontFeatures: tabular),
              ),
            ),
          ],
        ),
  ], gap: onCheck == null ? 9 : 2);
}

/// For how many the dish is being made.
class PortionStepper extends StatelessWidget {
  const PortionStepper(this.portions, {super.key, required this.onChanged});
  final int portions;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      IconBtn(LucideIcons.minus, outlined: true, size: 18, label: t('recipes.fewer'), onPressed: portions <= 1 ? null : () => onChanged(portions - 1)),
      ConstrainedBox(
        constraints: const BoxConstraints(minWidth: 84),
        child: Semantics(
          liveRegion: true,
          child: Text(
            t('recipes.portions', const {}, portions),
            textAlign: TextAlign.center,
            style: context.small.copyWith(fontWeight: FontWeight.w500, color: context.colors.highlighted, fontFeatures: tabular),
          ),
        ),
      ),
      IconBtn(LucideIcons.plus, outlined: true, size: 18, label: t('recipes.more'), onPressed: portions >= 50 ? null : () => onChanged(portions + 1)),
    ],
  );
}

/// Which ingredients have to be bought: everything, minus what is at home already.
Future<void> buyFor(BuildContext context, Recipe recipe, double factor) => showSheet<void>(
  context,
  title: t('recipes.buy.title'),
  description: t('recipes.buy.lead'),
  builder: (_) => BuyList(
    toBuy([
      for (final item in recipe.ingredients)
        PlanIngredient(foodId: item.foodId, name: item.name, category: item.category, grams: item.grams, measure: item.measure, factor: factor),
    ]),
  ),
);

/// The foods to buy, each once, and the list they go on.
class BuyList extends ConsumerStatefulWidget {
  const BuyList(this.rows, {super.key});
  final List<WantedFood> rows;

  @override
  ConsumerState<BuyList> createState() => _BuyListState();
}

class _BuyListState extends ConsumerState<BuyList> {
  /// By their foods: the rows may change while the window is open.
  final Set<String> _atHome = {};
  final _picker = GlobalKey<ListPickerState>();
  bool _saving = false;

  List<WantedFood> get _wanted => [...widget.rows.where((row) => !_atHome.contains(row.foodId))];

  Future<void> _save() async {
    setState(() => _saving = true);
    final store = ref.read(shoppingProvider);
    final wanted = _wanted;
    final to = await _picker.currentState!.settle();
    if (to == null) {
      if (mounted) setState(() => _saving = false);
      return;
    }
    final safe = await store.addFoods(wanted, to);
    if (mounted) Navigator.pop(context);
    if (!safe) return;
    toast(t('recipes.buy.added'), icon: LucideIcons.check, actionLabel: t('recipes.buy.open'), onAction: () => openPath('/nutrition/shopping?list=$to'));
  }

  @override
  Widget build(BuildContext context) => Gaps(16, [
    Rows([
      for (final row in widget.rows)
        CheckRow(
          row.name,
          key: ValueKey(row.foodId),
          description: amountText(row.grams, row.measure),
          value: !_atHome.contains(row.foodId),
          onChanged: (wanted) => setState(() => wanted ? _atHome.remove(row.foodId) : _atHome.add(row.foodId)),
        ),
    ], gap: 2),
    ListPicker(key: _picker),
    Btn(t('recipes.buy.confirm'), icon: LucideIcons.shoppingBasket, block: true, loading: _saving, onPressed: _wanted.isEmpty ? null : _save),
  ]);
}

/// A portion of a dish, put into today's diary straight from its recipe.
Future<void> logDish(BuildContext context, Recipe recipe) =>
    showSheet<void>(context, title: t('recipes.log.title'), description: t('recipes.log.lead'), builder: (_) => _Log(recipe));

/// The meal this hour most likely is.
MealSlot _likelyMeal(int hour) => hour < 11
    ? MealSlot.breakfast
    : hour < 17
    ? MealSlot.lunch
    : MealSlot.dinner;

class _Log extends ConsumerStatefulWidget {
  const _Log(this.recipe);
  final Recipe recipe;

  @override
  ConsumerState<_Log> createState() => _LogState();
}

class _LogState extends ConsumerState<_Log> {
  MealSlot _meal = _likelyMeal(DateTime.now().hour);
  double? _portions = 1;

  void _save(double grams) {
    final store = ref.read(nutritionProvider);
    unawaited(store.logFood(store.currentDate, _meal, widget.recipe.food, grams.roundToDouble()));
    Navigator.pop(context);
    toast(t('recipes.log.saved'), icon: LucideIcons.check);
  }

  @override
  Widget build(BuildContext context) {
    final food = widget.recipe.food;
    final grams = (food.servingG ?? 100) * (_portions ?? 0);
    return Gaps(16, [
      Pair(
        Field(
          t('recipes.log.meal'),
          child: Choice(
            value: _meal,
            options: {for (final meal in MealSlot.values) meal: t('meals.${meal.wire}')},
            onChanged: (meal) => setState(() => _meal = meal),
          ),
        ),
        Field(
          t('recipes.log.portions'),
          child: NumberBox(value: _portions, max: 20, label: t('recipes.log.portions'), onChanged: (value) => setState(() => _portions = value)),
        ),
      ),
      if (grams > 0) Text('${formatDecimal(grams, 0)} g · ${portionText(portionOf(food, grams))}', style: context.body.copyWith(fontFeatures: tabular)),
      Btn(t('recipes.log.confirm'), block: true, onPressed: grams.round() > 0 ? () => _save(grams) : null),
    ]);
  }
}
