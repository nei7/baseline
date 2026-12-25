import 'dart:async';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/basics.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../../domain/nutrition.dart';

final nutritionProvider = personalStore(NutritionStore.new);

const _recentKey = 'nutrition:recent';
String _dayKey(LocalDate date) => 'nutrition:day:$date';

String foodName(Food food) => food.namePl ?? food.name;

/// The meal diary. An entry is shown at once, with its numbers worked out on the phone by the same
/// rules as on the server, kept on the phone and sent through the outbox; the server's version of
/// the day replaces the local one when everything was sent.
///
/// Searching needs the server. Without a connection the search offers what was eaten lately, which
/// is what most meals are made of.
class NutritionStore extends PersonalStore {
  NutritionStore(super.ref);

  NutritionDay? day;

  /// Foods logged lately, kept for the search without a connection.
  List<Food> recent = const [];
  String? errorKey;

  /// The day a screen waits for: an answer about another one comes too late.
  LocalDate? _wanted;

  Future<void> _keepDay(NutritionDay day) => keep(_dayKey(day.date), day.toJson());

  /// Loads a day: from the server when it answers, otherwise the copy on the phone.
  Future<void> load(LocalDate date) async {
    _wanted = date;
    if (day?.date != date) day = null;
    errorKey = null;
    changed();
    Future<void> takeKept() async {
      final stored = day == null ? await kept(_dayKey(date), NutritionDay.fromJson) : null;
      if (stored != null && day == null && _wanted == date) {
        day = stored;
        changed();
      }
    }

    await takeKept();
    try {
      await sendFirst();
      final asked = changes;
      final fresh = await api.getNutritionDay(date: date);
      if (isGone || _wanted != date) return;
      // Something was logged while the answer was on its way: the load after it brings the right one.
      if (outdated(asked) && day != null) return;
      day = fresh;
      await _keepDay(fresh);
      if (!isGone) {
        await db.forgetOthers('nutrition:day:', [
          for (final near in {currentDate, addDays(currentDate, -1), date}) _dayKey(near),
        ]);
      }
    } on Object catch (error) {
      if (_wanted == date && day == null) errorKey = problemMessageKey(error);
    }
    changed();
  }

  Future<void> loadRecent() async {
    try {
      recent = (await api.searchFoods(q: '')).items;
      await _keepRecent();
    } on Object {
      if (recent.isEmpty) recent = (await kept(_recentKey, FoodList.fromJson))?.items ?? const [];
    }
    changed();
  }

  Future<void> _keepRecent() => keep(_recentKey, FoodList(items: recent).toJson());

  /// Foods for what was typed. Without a connection: what was eaten lately, narrowed by the words.
  Future<({List<Food> items, bool offline})> search(String query) async {
    try {
      return (items: (await api.searchFoods(q: query)).items, offline: false);
    } on Object {
      if (recent.isEmpty) recent = (await kept(_recentKey, FoodList.fromJson))?.items ?? const [];
      final words = plainText(query).split(RegExp(r'\s+')).where((word) => word.isNotEmpty);
      bool matches(Food food) {
        final text = plainText('${food.namePl ?? ''} ${food.name} ${food.brand ?? ''}');
        return words.every(text.contains);
      }

      return (items: [...recent.where(matches)], offline: true);
    }
  }

  /// Shows a change of a day at once and keeps it. The day on the screen may be another one: a dish
  /// is logged to today straight from its recipe.
  Future<void> _change(LocalDate date, List<DiaryEntry> Function(List<DiaryEntry> entries) change) async {
    NutritionDay apply(NutritionDay day) {
      final entries = change(day.entries);
      return day.copyWith(entries: entries, totals: sumMacros(entries));
    }

    if (day case final shown? when shown.date == date) {
      final next = day = apply(shown);
      changed();
      return _keepDay(next);
    }
    if (await kept(_dayKey(date), NutritionDay.fromJson) case final stored?) await _keepDay(apply(stored));
  }

  /// Takes the server's day when the changes are through. false when one could not even be stored.
  Future<bool> _settle(LocalDate date, List<Future<bool?>> sent) async {
    final answers = await Future.wait(sent);
    final lost = answers.contains(null);
    if (!isGone && day?.date == date && (lost || answers.every((answer) => answer ?? false))) {
      if (lost) day = null;
      await load(date);
    }
    return !lost;
  }

  Future<bool?> _put(String id, DiaryEntryInput input) => queue('PUT', ApiPath.putDiaryEntry(id: id), 'diary:$id', input.toJson());

  DiaryEntry _entry(LocalDate date, MealSlot meal, {required String name, required Macros macros, String? foodId, double? grams}) {
    final now = DateTime.now().toUtc().toIso8601String();
    return DiaryEntry(
      id: newId(),
      date: date,
      meal: meal,
      kind: foodId == null ? DiaryEntryKind.quick : DiaryEntryKind.food,
      foodId: foodId,
      name: name,
      grams: grams,
      kcal: macros.kcal,
      proteinG: macros.proteinG,
      fatG: macros.fatG,
      carbsG: macros.carbsG,
      fiberG: macros.fiberG,
      sugarsG: macros.sugarsG,
      satFatG: macros.satFatG,
      saltG: macros.saltG,
      createdAt: now,
      updatedAt: now,
    );
  }

  /// Logs an amount of a food. Resolves to whether it is safe, on the server or on this phone.
  Future<bool> logFood(LocalDate date, MealSlot meal, Food food, double grams) async {
    final entry = _entry(date, meal, name: foodName(food), macros: portionOf(food, grams), foodId: food.id, grams: grams);
    // Into the outbox first: once it is there, closing the app cannot lose it.
    final sent = _put(entry.id, DiaryEntryInputFood(date: date, meal: meal, foodId: food.id, grams: grams));
    // Eaten now: first among the foods offered next time, with this amount.
    recent = [food.copyWith(lastGrams: grams), ...recent.where((other) => other.id != food.id)].take(30).toList();
    await (_change(date, (entries) => [...entries, entry]), _keepRecent()).wait;
    return _settle(date, [sent]);
  }

  /// Logs numbers typed in directly, without a food.
  Future<bool> logQuick(LocalDate date, MealSlot meal, {required String name, required double kcal, double? proteinG, double? fatG, double? carbsG}) async {
    final macros = Macros(kcal: kcal, proteinG: proteinG ?? 0, fatG: fatG ?? 0, carbsG: carbsG ?? 0, fiberG: null, sugarsG: null, satFatG: null, saltG: null);
    final entry = _entry(date, meal, name: name, macros: macros);
    final sent = _put(entry.id, DiaryEntryInputQuick(date: date, meal: meal, name: name, kcal: kcal, proteinG: proteinG, fatG: fatG, carbsG: carbsG));
    await _change(date, (entries) => [...entries, entry]);
    return _settle(date, [sent]);
  }

  /// Puts what was planned into a day: with the numbers of the plan, until the server answers with the
  /// foods' own. Resolves to whether all of it is safe.
  Future<bool> logPlanned(LocalDate date, List<MealPlanItem> planned) async {
    final entries = [for (final item in planned) _entry(date, item.meal, name: item.name, macros: item.macros, foodId: item.foodId, grams: item.grams)];
    final sent = [for (final entry in entries) _put(entry.id, DiaryEntryInputFood(date: date, meal: entry.meal, foodId: entry.foodId!, grams: entry.grams!))];
    await _change(date, (there) => [...there, ...entries]);
    return _settle(date, sent);
  }

  /// Changes how much of a food an entry has.
  Future<void> changeGrams(DiaryEntry entry, double grams) async {
    final (foodId, before) = (entry.foodId, entry.grams);
    if (foodId == null || before == null || before == 0) return;
    // The entry's own numbers are scaled for now; the server answers with the food's.
    final macros = portionOf(entry, (grams / before) * 100);
    final next = entry.copyWith(
      grams: grams,
      kcal: macros.kcal,
      proteinG: macros.proteinG,
      fatG: macros.fatG,
      carbsG: macros.carbsG,
      fiberG: macros.fiberG,
      sugarsG: macros.sugarsG,
      satFatG: macros.satFatG,
      saltG: macros.saltG,
    );
    final sent = _put(entry.id, DiaryEntryInputFood(date: entry.date, meal: entry.meal, foodId: foodId, grams: grams));
    await _change(entry.date, (entries) => [for (final other in entries) other.id == entry.id ? next : other]);
    await _settle(entry.date, [sent]);
  }

  /// Puts the same things into a meal as on the day before. Answers with how many there were.
  Future<int> copyFromDayBefore(LocalDate date, MealSlot meal) async {
    final before = await api.getNutritionDay(date: addDays(date, -1));
    final same = [...before.entries.where((entry) => entry.meal == meal)];
    if (same.isEmpty || isGone) return 0;
    final now = DateTime.now().toUtc().toIso8601String();
    final copies = [for (final entry in same) entry.copyWith(id: newId(), date: date, createdAt: now, updatedAt: now)];
    final sent = [
      for (final copy in copies)
        _put(copy.id, switch ((copy.foodId, copy.grams)) {
          (final foodId?, final grams?) => DiaryEntryInputFood(date: date, meal: meal, foodId: foodId, grams: grams),
          // A food that is gone since is copied by its numbers.
          _ => DiaryEntryInputQuick(date: date, meal: meal, name: copy.name, kcal: copy.kcal, proteinG: copy.proteinG, fatG: copy.fatG, carbsG: copy.carbsG),
        }),
    ];
    await _change(date, (entries) => [...entries, ...copies]);
    unawaited(_settle(date, sent));
    return same.length;
  }

  Future<void> removeEntry(DiaryEntry entry) async {
    final sent = queue('DELETE', ApiPath.deleteDiaryEntry(id: entry.id), 'diary:${entry.id}');
    await _change(entry.date, (entries) => [...entries.where((other) => other.id != entry.id)]);
    await _settle(entry.date, [sent]);
  }

  /// The product behind a barcode. Without a connection: the one eaten lately, when it has this code.
  Future<BarcodeLookup> byBarcode(String barcode) async {
    try {
      return await api.lookUpBarcode(barcode: barcode);
    } on ApiProblem catch (problem) {
      if (!problem.isNetwork) rethrow;
      if (recent.isEmpty) recent = (await kept(_recentKey, FoodList.fromJson))?.items ?? const [];
      final known = recent.where((food) => food.barcode == barcode).firstOrNull;
      if (known == null) rethrow;
      return BarcodeLookup(barcode: barcode, outcome: BarcodeOutcome.own, food: known, product: null);
    }
  }

  // The person's own products and the targets are set rarely and need a connection.

  Future<Food> saveFood(String id, FoodInput input) => api.putFood(id: id, body: input);

  Future<void> saveTargets(NutritionTargetsInput input) async {
    final saved = await api.putNutritionTargets(body: input);
    if (day case final shown? when shown.date.compareTo(saved.effectiveFrom) >= 0) {
      final next = day = shown.copyWith(targets: saved);
      changed();
      await _keepDay(next);
    }
  }
}
