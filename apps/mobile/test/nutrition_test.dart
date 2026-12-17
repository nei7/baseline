import 'dart:async';
import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/theme.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/features/kitchen/kitchen_text.dart';
import 'package:baseline/features/kitchen/kitchen_timers.dart';
import 'package:baseline/features/kitchen/recipe_form.dart';
import 'package:baseline/features/kitchen/shopping_store.dart';
import 'package:baseline/features/nutrition/nutrition_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';

const _rice = Food(
  id: 'rice',
  source: FoodSource.usdaSr,
  name: 'Rice, white, cooked',
  namePl: 'Ryż biały, gotowany',
  brand: null,
  category: FoodCategory.grains,
  kcal: 130,
  proteinG: 2.7,
  fatG: 0.3,
  carbsG: 28,
  fiberG: 0.4,
  sugarsG: null,
  satFatG: null,
  saltG: null,
  nutrients: {},
  servingLabel: null,
  servingG: null,
  custom: false,
  archived: false,
  lastGrams: 180,
);

const _none = Macros(kcal: 0, proteinG: 0, fatG: 0, carbsG: 0, fiberG: 0, sugarsG: 0, satFatG: 0, saltG: 0);

final _dish = Recipe(
  id: 'dish',
  name: 'Ryż z jabłkiem',
  ready: false,
  ingredients: const [
    RecipeIngredient(
      foodId: 'rice',
      name: 'Ryż biały, suchy',
      grams: 200,
      measure: KitchenMeasure(count: 1, unit: MeasureUnit.cup),
      category: FoodCategory.grains,
    ),
    RecipeIngredient(
      foodId: 'apple',
      name: 'Jabłko',
      grams: 300,
      measure: KitchenMeasure(count: 2, unit: MeasureUnit.piece),
      category: FoodCategory.fruits,
    ),
    RecipeIngredient(foodId: 'water', name: 'Woda z kranu', grams: 400, measure: null, category: FoodCategory.beverages),
  ],
  steps: const [
    RecipeStep(text: 'Ugotuj ryż.', timerMin: 12),
    RecipeStep(text: 'Dodaj jabłko.', timerMin: null),
  ],
  minutes: 25,
  cookedG: 800,
  servings: 2,
  food: _rice.copyWith(id: 'dish', namePl: 'Ryż z jabłkiem', source: FoodSource.recipe, servingG: 400.0),
);

void main() {
  setUpAll(prepare);

  String today() => dateOf(DateTime.now().subtract(const Duration(hours: 3)));
  NutritionDay empty(LocalDate date) => NutritionDay(date: date, entries: const [], totals: _none, targets: null);

  Map<String, Object?> answers() => {
    for (final back in [0, 1]) 'GET /api/v1/nutrition/days/${addDays(today(), -back)}': empty(addDays(today(), -back)).toJson(),
    'GET /api/v1/foods': {
      'items': [_rice.toJson()],
    },
    'GET /api/v1/shopping/items': {'items': <Object>[]},
    'GET /api/v1/recipes/dish': _dish.toJson(),
  };

  Future<Phone> open(WidgetTester tester, String path, {bool online = true}) async {
    tester.view.physicalSize = const Size(1080, 6000);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    final phone = (await tester.runAsync(() => Phone.start(answers())))!;
    phone.server.online = online;
    await tester.pumpWidget(phone.app);
    await settle(tester);
    phone.container.read(routerProvider).go(path);
    await settle(tester);
    return phone;
  }

  /// Starts something outside the screen. It may wait for what the screen began, so it is not awaited here.
  Future<void> begin(WidgetTester tester, Future<void> Function() what) async {
    await tester.runAsync(() async => unawaited(what()));
    await settle(tester);
  }

  Future<void> close(WidgetTester tester, Phone phone) async {
    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() async => phone.container.dispose());
  }

  Future<void> tap(WidgetTester tester, Finder finder) async {
    await tester.tap(finder);
    await settle(tester);
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump(const Duration(milliseconds: 400));
  }

  testWidgets('a food is searched for, weighed and logged; the offline day is sent later', (tester) async {
    final phone = await open(tester, '/nutrition');
    phone.server.online = false;
    await tap(tester, find.text(t('nutrition.addTo.lunch')));
    expect(find.text(t('nutrition.add.offline')), findsOneWidget);
    await tap(tester, find.text('Ryż biały, gotowany'));
    expect(find.widgetWithText(TextField, '180'), findsOneWidget, reason: 'the amount starts from the last one');
    await tester.enterText(find.widgetWithText(TextField, '180'), '150,5');
    await tester.pump();
    expect(find.textContaining('196 kcal'), findsOneWidget);
    await tap(tester, find.text(t('nutrition.add.confirm')));
    expect(find.text(t('nutrition.add.lead')), findsNothing, reason: 'both windows are done');
    expect(find.text('196 kcal'), findsNWidgets(3), reason: 'the entry, the meal and the day');
    expect(phone.container.read(outboxProvider).pending, 1);

    phone.server.online = true;
    final store = phone.container.read(nutritionProvider);
    final entry = store.day!.entries.single;
    phone.server.answers['PUT /api/v1/diary/${entry.id}'] = (Object _) => entry.toJson();
    await begin(tester, phone.container.read(outboxProvider).retryNow);
    final sent = phone.server.requests.lastWhere((request) => request.method == 'PUT');
    expect(jsonDecode(sent.body), {'kind': 'food', 'date': today(), 'meal': 'lunch', 'foodId': 'rice', 'grams': 150.5});
    await close(tester, phone);
  });

  testWidgets('a dish logged from its recipe lands in today, whatever day was looked at', (tester) async {
    final phone = await open(tester, '/nutrition');
    phone.server.online = false;
    final store = phone.container.read(nutritionProvider);
    await begin(tester, () => store.load(addDays(today(), -1)));
    await begin(tester, () => store.logFood(today(), MealSlot.dinner, _dish.food, 400));
    expect(store.day?.entries ?? const [], isEmpty);
    await begin(tester, () => store.load(today()));
    expect(store.day!.entries.single.name, 'Ryż z jabłkiem');
    expect(store.day!.totals.kcal, 520);
    await close(tester, phone);
  });

  testWidgets('ingredients go to the list for the chosen portions, without the water', (tester) async {
    final phone = await open(tester, '/nutrition/recipes/dish');
    await tap(tester, find.byTooltip(t('recipes.more')));
    await tap(tester, find.byTooltip(t('recipes.more')));
    expect(find.textContaining('400 g · 2 szklanki'), findsOneWidget);
    phone.server.online = false;
    await tap(tester, find.text(t('recipes.toShopping')));
    expect(find.textContaining('Woda'), findsOneWidget, reason: 'only on the recipe underneath');
    await tap(tester, find.descendant(of: find.byType(BottomSheet), matching: find.text('Jabłko')));
    await tap(tester, find.text(t('recipes.buy.confirm')));
    final items = phone.container.read(shoppingProvider).items;
    expect(items.map((item) => (item.name, item.grams, item.measure?.count)), [('Ryż biały', 400, 2)]);
    await close(tester, phone);
  });

  testWidgets('cooking goes step by step, and its timer outlives the app', (tester) async {
    final phone = await open(tester, '/nutrition/recipes/dish/cook?portions=2');
    await tap(tester, find.text(t('recipes.cook.start')));
    expect(find.text('Ugotuj ryż.'), findsOneWidget);
    await tap(tester, find.text(t('recipes.cook.setTimer', {'time': '12 min'})));
    final ring = phone.alarms.rings.single;
    expect(ring.path, '/nutrition/recipes/dish/cook?portions=2&step=1');
    expect(ring.at.difference(DateTime.now()).inSeconds, inInclusiveRange(700, 720));
    await tap(tester, find.text(t('recipes.cook.next')));
    expect(find.text('Dodaj jabłko.'), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(phone.restart);
    final cancelled = phone.alarms.cancelled.length;
    await tester.pumpWidget(phone.app);
    await settle(tester);
    expect(find.text(t('recipes.timers.name', {'n': 1, 'dish': 'Ryż z jabłkiem'})), findsOneWidget);
    await tap(tester, find.text(t('recipes.timers.stop')));
    expect(phone.alarms.cancelled.skip(cancelled), [ring.id]);
    expect(phone.container.read(kitchenTimersProvider).timers, isEmpty);
    await close(tester, phone);
  });

  testWidgets('a recipe pasted from elsewhere becomes steps', (tester) async {
    final phone = (await tester.runAsync(() => Phone.start(answers())))!;
    RecipeInput? sent;
    tester.view.physicalSize = const Size(1080, 8000);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: phone.container,
        child: MaterialApp(
          theme: appTheme(Brightness.light),
          home: Scaffold(
            body: PageBody(
              children: [
                RecipeForm(
                  recipe: _dish,
                  onSubmit: (input) async {
                    sent = input;
                    return true;
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
    await tap(tester, find.text(t('recipes.addStep')));
    await tester.enterText(find.widgetWithText(TextField, t('recipes.stepPlaceholder')).last, '1. Obierz jabłka.\n2) Pokrój je.\n\n- Zamieszaj.');
    await tester.pump();
    expect(find.text('Pokrój je.'), findsOneWidget);
    await tester.enterText(find.widgetWithText(TextField, 'Ugotuj ryż.'), 'Ugotuj ryż.\n');
    await tester.pump();
    expect(find.text(t('recipes.step', {'n': 6})), findsNothing, reason: 'a new line typed by hand stays in its step');
    await tap(tester, find.text(t('recipes.save')));
    expect(sent!.steps.map((step) => step.text), ['Ugotuj ryż.', 'Dodaj jabłko.', 'Obierz jabłka.', 'Pokrój je.', 'Zamieszaj.']);
    expect(sent!.steps.first.timerMin, 12);
    expect(sent!.ingredients.map((item) => item.grams), [200, 300, 400]);
    await close(tester, phone);
  });

  test('amounts read as in a kitchen', () {
    expect(amountText(15, const KitchenMeasure(count: 1.5, unit: MeasureUnit.tbsp)), '15 g · 1½ łyżki');
    expect(amountText(220, const KitchenMeasure(count: 4, unit: MeasureUnit.piece)), '220 g · 4 sztuki');
    expect(amountText(1250, null), '1,25 kg');
    expect(timeText(0.5), '0,5 min');
    expect(timeText(90), '1 h 30 min');
  });
}
