/// Meal plans on the phone: changing the days, and what they add up to. The same as
/// apps/web/app/utils/meal-plans.ts and buying.ts. How good the days are, dishes for the empty meals
/// and what goes into the dishes only the server works out.
library;

import '../api/schema.g.dart';
import 'basics.dart';
import 'ids.dart';
import 'kitchen.dart';
import 'nutrition.dart';

const maxPlanDays = 14;

/// In one day of a plan.
const maxPlanItems = 40;

/// For one person at one meal. More would also weigh more than an entry of the diary may.
const maxPlanPortions = 8.0;

/// How much of something: a dish by its portions, anything else by its weight. Never both.
typedef PlanAmount = ({double? portions, double? grams});

/// What the server takes: what is in an item and how much a dish weighs, it works out itself.
List<MealPlanDayInput> planDaysOf(Iterable<MealPlanDay> days) => [
  for (final day in days)
    MealPlanDayInput(
      id: day.id,
      items: [
        for (final item in day.items)
          MealPlanItemInput(id: item.id, meal: item.meal, foodId: item.foodId, portions: item.portions, grams: item.portions == null ? item.grams : null),
      ],
    ),
];

MealPlanDay emptyDay() => MealPlanDay(id: newId(), items: const []);
MealPlanDay copyOfDay(MealPlanDay day) => MealPlanDay(
  id: newId(),
  items: [for (final item in day.items) item.copyWith(id: newId())],
);

double _round1(double value) => jsRound(value * 10) / 10;

/// A food put into a meal, with its numbers worked out like on the server.
MealPlanItem planItemOf(Food food, PlanAmount amount, MealSlot meal) {
  final grams = amount.grams ?? _round1(amount.portions! * (food.servingG ?? 100));
  return MealPlanItem(
    id: newId(),
    meal: meal,
    foodId: food.id,
    name: food.namePl ?? food.name,
    portions: amount.portions,
    grams: grams,
    macros: portionOf(food, grams),
  );
}

/// The same with another amount: its own numbers are scaled until the server answers with the food's.
MealPlanItem withAmount(MealPlanItem item, PlanAmount amount) {
  final factor = switch ((amount.portions, item.portions)) {
    (final next?, final now?) => next / now,
    _ => (amount.grams ?? item.grams) / item.grams,
  };
  return item.copyWith(portions: amount.portions, grams: _round1(item.grams * factor), macros: portionOf(item.macros, factor * 100));
}

/// The meals of a day in their order, the empty ones too.
Map<MealSlot, List<MealPlanItem>> mealsOfDay(MealPlanDay day) => {
  for (final meal in MealSlot.values) meal: [...day.items.where((item) => item.meal == meal)],
};

Macros totalsOf(Iterable<MealPlanItem> items) => sumMacros(items.map((item) => item.macros));

/// What a day brings on average: days that are still empty do not count.
Macros? averageDay(Iterable<MealPlanDay> days) {
  final filled = [...days.where((day) => day.items.isNotEmpty)];
  return filled.isEmpty ? null : portionOf(totalsOf(filled.expand((day) => day.items)), 100 / filled.length);
}

enum BesideTarget { near, under, over }

/// Closer than this to a target is at the target: no recipe is weighed out better.
const _close = 0.05;

/// How the energy of a planned day stands to the target, in round numbers: a plan is no measurement.
({BesideTarget key, int kcal}) besideTarget(double kcal, num target) {
  final off = kcal - target;
  if (off.abs() <= _close * target) return (key: BesideTarget.near, kcal: 0);
  final about = jsRound(off.abs() / 50).toInt() * 50;
  return (key: off < 0 ? BesideTarget.under : BesideTarget.over, kcal: about < 50 ? 50 : about);
}

/// What has to be bought for the ingredients: each food once, called as in a kitchen, and no water from the tap.
List<WantedFood> toBuy(Iterable<PlanIngredient> lines) {
  final wanted = [
    for (final line in lines)
      if (line.name != tapWater)
        if (scaleAmount((grams: line.grams, measure: line.measure), line.factor) case final amount)
          (foodId: line.foodId, name: kitchenName(line.name), category: line.category, grams: amount.grams, measure: amount.measure),
  ];
  return [
    for (final item in addToShopping(const [], wanted, newId).values)
      (foodId: item.foodId!, name: item.name, category: item.category, grams: item.grams!, measure: item.measure),
  ];
}
