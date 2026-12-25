/// Recipes in the kitchen and the shopping list. The same as packages/shared/src/domain/recipes.ts
/// and shopping.ts; the app works with them without a connection.
library;

import 'dart:math';

import '../api/schema.g.dart';
import 'basics.dart';

typedef Amount = ({double grams, KitchenMeasure? measure});

double _toStep(double value, double step) => max(step, jsRound(value / step) * step);

/// An amount for more or fewer portions, rounded to what a kitchen scale and a spoon can do. The
/// amount of the recipe itself is left exactly as it was written.
Amount scaleAmount(Amount amount, double factor) {
  if (factor == 1) return amount;
  final scaled = amount.grams * factor;
  final measure = amount.measure;
  final count = (measure?.count ?? 0) * factor;
  return (
    grams: _toStep(
      scaled,
      scaled >= 100
          ? 5
          : scaled >= 10
          ? 1
          : 0.5,
    ),
    measure: measure?.copyWith(count: _toStep(count, count >= 10 ? 1 : 0.25)),
  );
}

final _state = RegExp(r', (?:surow|such|odsączon|obran|śwież)(?:[aeyi])$', unicode: true);

/// The name of a food on a recipe or a shopping list, without the state the numbers are for.
String kitchenName(String name) => name.replaceFirst(_state, '');

const maxStepLength = 1000;
const maxSteps = 40;

final _stepWord = RegExp(r'^krok\s*\d{1,2}\s*[.:)–-]?\s*', caseSensitive: false, unicode: true);
final _bullet = RegExp(r'^(?:\d{1,2}\s*[.):](?!\d)|[-–—•*·])\s*', unicode: true);

/// Steps out of a pasted text: one per line, without the numbers and bullets they had.
List<String> splitSteps(String text) => [
  for (final line in text.split(RegExp(r'\r?\n')))
    if (line.trim().replaceFirst(_stepWord, '').replaceFirst(_bullet, '').trim() case final step when step.isNotEmpty)
      step.length > maxStepLength ? step.substring(0, maxStepLength) : step,
];

// ---- shopping ----

/// The parts of a shop, in the order a list shows them.
enum Aisle { produce, bakery, dairy, meat, fish, dry, canned, seasoning, sweets, drinks, frozen, other }

final _inTin = RegExp(r' (?:z puszki|ze słoika)(?:,|$)', unicode: true);
final _frozen = RegExp(r' mrożon[aey](?:,|$)', unicode: true);

Aisle aisleOf(String name, FoodCategory? category) {
  if (category == null) return Aisle.other;
  if (_inTin.hasMatch(name)) return Aisle.canned;
  if (_frozen.hasMatch(name)) return Aisle.frozen;
  return switch (category) {
    FoodCategory.vegetables || FoodCategory.fruits => Aisle.produce,
    FoodCategory.baked => Aisle.bakery,
    FoodCategory.dairyEggs => Aisle.dairy,
    FoodCategory.poultry || FoodCategory.beef || FoodCategory.pork || FoodCategory.lambGame || FoodCategory.sausages => Aisle.meat,
    FoodCategory.fish => Aisle.fish,
    FoodCategory.grains || FoodCategory.legumes || FoodCategory.nutsSeeds => Aisle.dry,
    FoodCategory.fatsOils || FoodCategory.spices || FoodCategory.soupsSauces => Aisle.seasoning,
    FoodCategory.sweets || FoodCategory.snacks => Aisle.sweets,
    FoodCategory.beverages => Aisle.drinks,
    FoodCategory.meals => Aisle.other,
  };
}

typedef WantedFood = ({String foodId, String name, FoodCategory? category, double grams, KitchenMeasure? measure});

/// Grams add up; spoons and pieces only with their own kind, otherwise the weight alone is true.
ShoppingItemInput _add(ShoppingItemInput entry, WantedFood wanted) {
  final (there, more) = (entry.measure, wanted.measure);
  return entry.copyWith(
    grams: jsRound(((entry.grams ?? 0) + wanted.grams) * 10) / 10,
    measure: there != null && more != null && there.unit == more.unit ? there.copyWith(count: jsRound((there.count + more.count) * 100) / 100) : null,
  );
}

ShoppingItemInput shoppingInput(ShoppingItem item) => ShoppingItemInput(
  listId: item.listId,
  name: item.name,
  foodId: item.foodId,
  category: item.category,
  grams: item.grams,
  measure: item.measure,
  done: item.done,
);

/// What the list has to become to hold the wanted foods too, by the id of the row: only the rows
/// that are new or that changed. A food that still waits to be bought gets more of it; one already
/// in the basket stays as it is, and the food is listed again.
Map<String, ShoppingItemInput> addToShopping(Iterable<ShoppingItem> list, Iterable<WantedFood> wanted, String Function() makeId) {
  final changed = <String, ShoppingItemInput>{};
  final open = <String, (String id, ShoppingItemInput entry)>{
    for (final item in list)
      if (!item.done && item.foodId != null) item.foodId!: (item.id, shoppingInput(item)),
  };
  for (final food in wanted) {
    final there = open[food.foodId];
    final (id, entry) = there != null
        ? (there.$1, _add(there.$2, food))
        : (makeId(), ShoppingItemInput(name: food.name, foodId: food.foodId, category: food.category, grams: food.grams, measure: food.measure, done: false));
    open[food.foodId] = (id, entry);
    changed[id] = entry;
  }
  return changed;
}

/// What comes out of the tap (its name in the food catalogue): an ingredient, but nothing to buy.
const tapWater = 'Woda z kranu';
