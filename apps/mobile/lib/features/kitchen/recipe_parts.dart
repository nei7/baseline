/// What the recipe, the cooking and the shopping have in common.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../api/schema.g.dart';
import '../../app/router.dart';
import '../../app/theme.dart';
import '../../domain/kitchen.dart';
import '../../domain/nutrition.dart';
import '../../domain/words.dart';
import '../../i18n/texts.dart';
import '../../widgets/basics.dart';
import '../../widgets/inputs.dart';
import '../../widgets/overlays.dart';
import '../nutrition/nutrition_store.dart';
import 'kitchen_text.dart';
import 'shopping_store.dart';

String _amountOf(RecipeIngredient ingredient, double factor) {
  final scaled = scaleAmount((grams: ingredient.grams, measure: ingredient.measure), factor);
  return amountText(scaled.grams, scaled.measure);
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
Future<void> buyFor(BuildContext context, Recipe recipe, double factor) =>
    showSheet<void>(context, title: t('recipes.buy.title'), description: t('recipes.buy.lead'), builder: (_) => _Buy(recipe, factor));

class _Buy extends ConsumerStatefulWidget {
  const _Buy(this.recipe, this.factor);
  final Recipe recipe;
  final double factor;

  @override
  ConsumerState<_Buy> createState() => _BuyState();
}

class _BuyState extends ConsumerState<_Buy> {
  late final List<WantedFood> _rows = [
    for (final ingredient in widget.recipe.ingredients)
      if (ingredient.name != tapWater)
        if (scaleAmount((grams: ingredient.grams, measure: ingredient.measure), widget.factor) case final amount)
          (foodId: ingredient.foodId, name: kitchenName(ingredient.name), category: ingredient.category, grams: amount.grams, measure: amount.measure),
  ];
  final Set<int> _atHome = {};
  bool _saving = false;

  Future<void> _save() async {
    setState(() => _saving = true);
    final safe = await ref.read(shoppingProvider).addFoods([
      for (final (index, row) in _rows.indexed)
        if (!_atHome.contains(index)) row,
    ]);
    if (mounted) Navigator.pop(context);
    if (safe) toast(t('recipes.buy.added'), icon: LucideIcons.check, actionLabel: t('recipes.buy.open'), onAction: () => openPath('/nutrition/shopping'));
  }

  @override
  Widget build(BuildContext context) => Gaps(16, [
    Rows([
      for (final (index, row) in _rows.indexed)
        CheckRow(
          row.name,
          description: amountText(row.grams, row.measure),
          value: !_atHome.contains(index),
          onChanged: (wanted) => setState(() => wanted ? _atHome.remove(index) : _atHome.add(index)),
        ),
    ], gap: 2),
    Btn(t('recipes.buy.confirm'), icon: LucideIcons.shoppingBasket, block: true, loading: _saving, onPressed: _atHome.length == _rows.length ? null : _save),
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
