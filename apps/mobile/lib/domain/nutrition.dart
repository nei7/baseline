/// What a portion contains, what a day adds up to, and a starting point for daily targets. The
/// same as packages/shared/src/domain/nutrition.ts, where it says what is measured and what is a convention.
library;

import 'dart:math';

import '../api/schema.g.dart';
import 'basics.dart';

/// Rounds the way a person would: 0.35 g in 150 g rounds to 0.53, although the computer holds it
/// as 0.52499999999999991.
double _round(double value, int digits) {
  final factor = pow(10, digits).toDouble();
  return jsRound(value * factor * (1 + 2.220446049250313e-16)) / factor;
}

/// What [grams] of a food contain, from its values per 100 g.
Macros portionOf(MacroValues per100, double grams) {
  final share = max(0.0, grams) / 100;
  double? scaled(double? value, int digits) => value == null ? null : _round(value * share, digits);
  return Macros(
    kcal: _round(per100.kcal * share, 1),
    proteinG: _round(per100.proteinG * share, 2),
    fatG: _round(per100.fatG * share, 2),
    carbsG: _round(per100.carbsG * share, 2),
    fiberG: scaled(per100.fiberG, 2),
    sugarsG: scaled(per100.sugarsG, 2),
    satFatG: scaled(per100.satFatG, 2),
    saltG: scaled(per100.saltG, 3),
  );
}

/// What several entries add up to. A value an entry does not know counts as nothing, so the sums
/// of fibre, sugars, saturated fat and salt are "at least this much".
Macros sumMacros(Iterable<MacroValues> items) {
  double total(double? Function(MacroValues item) pick) => items.fold(0, (sum, item) => sum + (pick(item) ?? 0));
  return Macros(
    kcal: _round(total((item) => item.kcal), 1),
    proteinG: _round(total((item) => item.proteinG), 1),
    fatG: _round(total((item) => item.fatG), 1),
    carbsG: _round(total((item) => item.carbsG), 1),
    fiberG: _round(total((item) => item.fiberG), 1),
    sugarsG: _round(total((item) => item.sugarsG), 1),
    satFatG: _round(total((item) => item.satFatG), 1),
    saltG: _round(total((item) => item.saltG), 2),
  );
}

typedef Ingredient = ({MacroValues per100, Map<String, double> nutrients, double grams});

/// What 100 g of a dish contain, from its ingredients and the weight of the finished dish. A
/// value no ingredient knows stays unknown; one that only some know is "at least this much".
({Macros macros, Map<String, double> nutrients}) dishPer100(List<Ingredient> ingredients, double cookedG) {
  double all(double? Function(Ingredient item) pick) => ingredients.fold(0, (sum, item) => sum + ((pick(item) ?? 0) * item.grams) / cookedG);
  double? optional(double? Function(MacroValues food) pick, int digits) =>
      ingredients.every((item) => pick(item.per100) == null) ? null : _round(all((item) => pick(item.per100)), digits);
  return (
    macros: Macros(
      kcal: _round(all((item) => item.per100.kcal), 1),
      proteinG: _round(all((item) => item.per100.proteinG), 2),
      fatG: _round(all((item) => item.per100.fatG), 2),
      carbsG: _round(all((item) => item.per100.carbsG), 2),
      fiberG: optional((food) => food.fiberG, 2),
      sugarsG: optional((food) => food.sugarsG, 2),
      satFatG: optional((food) => food.satFatG, 2),
      saltG: optional((food) => food.saltG, 3),
    ),
    nutrients: {
      for (final key in {for (final item in ingredients) ...item.nutrients.keys}) key: _round(all((item) => item.nutrients[key]), 3),
    },
  );
}

// ---- a starting point for daily targets ----

const activityFactors = {
  ActivityLevel.sedentary: 1.2,
  ActivityLevel.light: 1.375,
  ActivityLevel.moderate: 1.55,
  ActivityLevel.high: 1.725,
  ActivityLevel.veryHigh: 1.9,
};

/// The fastest change of weight the app will plan for, in percent of body weight per week.
const maxRatePercent = {WeightAim.lose: 1.0, WeightAim.maintain: 0.0, WeightAim.gain: 0.5};

/// The range of protein the app offers, in grams per kilogram of body weight per day.
const proteinPerKg = (min: 1.6, max: 2.2, start: 1.8);

const _kcalPerKg = 7700;
const _fatShare = 0.275;
const _fatMinPerKg = 0.6;
const _fibrePer1000Kcal = 14;

typedef SuggestedTargets = ({int kcal, int proteinG, int fatG, int carbsG, int fiberG, int restingKcal, int maintenanceKcal, bool raisedToResting});

/// Daily targets to start from. Energy is the day's estimated need, moved by the chosen pace and
/// never below resting energy (Mifflin and St Jeor 1990). Protein comes first, then fat, and
/// carbohydrate takes what is left.
SuggestedTargets suggestTargets({
  required Sex sex,
  required int ageYears,
  required double heightCm,
  required double weightKg,
  required ActivityLevel activity,
  required WeightAim goal,
  required double ratePercent,
  required double protein,
  double? measuredKcal,
}) {
  final resting = 10 * weightKg + 6.25 * heightCm - 5 * ageYears + (sex == Sex.male ? 5 : -161);
  final maintenance = measuredKcal ?? resting * activityFactors[activity]!;
  final rate = clampNum(ratePercent, 0.0, maxRatePercent[goal]!);
  final perDay = ((rate / 100) * weightKg * _kcalPerKg) / 7;
  final wanted = switch (goal) {
    WeightAim.lose => maintenance - perDay,
    WeightAim.gain => maintenance + perDay,
    WeightAim.maintain => maintenance,
  };
  final kcal = jsRound(max(wanted, resting) / 10).toInt() * 10;
  final proteinG = jsRound(clampNum(protein, proteinPerKg.min, proteinPerKg.max) * weightKg).toInt();
  final fatG = jsRound(max((kcal * _fatShare) / 9, _fatMinPerKg * weightKg)).toInt();
  return (
    kcal: kcal,
    proteinG: proteinG,
    fatG: fatG,
    carbsG: max(0, jsRound((kcal - 4 * proteinG - 9 * fatG) / 4).toInt()),
    fiberG: jsRound((kcal / 1000) * _fibrePer1000Kcal).toInt(),
    restingKcal: jsRound(resting).toInt(),
    maintenanceKcal: jsRound(maintenance).toInt(),
    raisedToResting: wanted < resting,
  );
}

/// Below this share of what is enough for a day a dish has next to nothing of it.
const traceShare = 0.03;

/// Rows of a group shown before the rest is asked for. For one or two more it is not worth asking.
const _firstRows = 5;

typedef NutrientRow = ({ReferenceKey key, double amount, double share});

/// Vitamins or minerals of a dish as a screen shows them: the most of a day first, then the names of
/// those it has next to nothing of, that were added, and that nobody knows.
typedef NutrientGroup = ({
  String key,
  List<NutrientRow> rows,

  /// How many of the rows to show at first.
  int first,
  List<ReferenceKey> traces,
  List<ReferenceKey> added,
  List<ReferenceKey> unknown,
});

/// The keys have the vitamins first.
bool _isVitamin(ReferenceKey key) => key.index < ReferenceKey.ca.index;

/// The same as nutrientGroups in packages/shared/src/domain/nutrients.ts.
List<NutrientGroup> nutrientGroups({required List<NutrientAmount> nutrients, required List<ReferenceKey> added, required List<ReferenceKey> unknown}) => [
  for (final key in const ['vitamins', 'minerals'])
    () {
      bool isOfIt(ReferenceKey one) => _isVitamin(one) == (key == 'vitamins');
      final own = [
        for (final one in nutrients)
          if (isOfIt(one.key)) (key: one.key, amount: one.amount, share: one.amount / one.reference),
      ];
      final rows = [...own.where((row) => row.share >= traceShare)]
        ..sort((a, b) => a.share == b.share ? a.key.index.compareTo(b.key.index) : b.share.compareTo(a.share));
      return (
        key: key,
        rows: rows,
        first: rows.length <= _firstRows + 2 ? rows.length : _firstRows,
        traces: [
          for (final row in own)
            if (row.share < traceShare) row.key,
        ],
        added: [...added.where(isOfIt)],
        unknown: [...unknown.where(isOfIt)],
      );
    }(),
];

/// Below this share of the reference a nutrient is shown as one to look at.
const lowShare = 0.7;

/// Below this share of the energy covered by foods with known nutrients the report says it is rough.
const fairCoverage = 0.7;
