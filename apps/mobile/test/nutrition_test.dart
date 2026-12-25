import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/alarms.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/theme.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/features/kitchen/kitchen_text.dart';
import 'package:baseline/features/kitchen/kitchen_timers.dart';
import 'package:baseline/features/kitchen/recipe_form.dart';
import 'package:baseline/features/kitchen/recipe_parts.dart';
import 'package:baseline/features/kitchen/shopping_store.dart';
import 'package:baseline/features/nutrition/nutrition_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';
import 'support/fake_server.dart';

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
  barcode: null,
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
  pictureId: null,
  food: _rice.copyWith(id: 'dish', namePl: 'Ryż z jabłkiem', source: FoodSource.recipe, servingG: 400.0),
  score: null,
);

const _score = DishScore(
  value: 47,
  raises: [ScoreReason.simple, ScoreReason.fruit],
  lowers: [ScoreReason.refined],
  industrial: ['lecytyny', 'e322'],
  basis: ScoreBasis.estimated,
  raisedBy: ['Jabłko'],
  loweredBy: ['Ryż biały, suchy', 'Masło, świeże'],
  leftOut: ['Sos ranch'],
);

const _hummus = ReadyRecipe(
  id: 'hummus',
  name: 'Hummus',
  minutes: 10,
  servings: 4,
  meals: [MealSlot.snack],
  meatless: true,
  ingredients: ['Ciecierzyca z puszki, odsączona'],
  portionG: 100,
  kcal: 220,
  proteinG: 8,
  fatG: 12,
  carbsG: 18,
  score: DishScore(value: 90, raises: [ScoreReason.legumes], lowers: [], industrial: [], basis: ScoreBasis.counted, raisedBy: [], loweredBy: [], leftOut: []),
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
    'GET /api/v1/shopping': {'lists': <Object>[], 'items': <Object>[]},
    'GET /api/v1/recipes/dish': _dish.toJson(),
  };

  Future<Phone> open(WidgetTester tester, String path) => openAt(tester, path, answers());

  testWidgets('a food is searched for, weighed and logged; the offline day is sent later', (tester) async {
    final phone = await open(tester, '/nutrition');
    phone.server.online = false;
    await tap(tester, find.text(t('nutrition.addTo.lunch')));
    expect(find.text(t('nutrition.add.offline')), findsOneWidget);
    await tap(tester, find.text('Ryż biały, gotowany'));
    expect(find.widgetWithText(TextField, '180'), findsOneWidget, reason: 'the amount starts from the last one');
    await tester.enterText(find.widgetWithText(TextField, '180'), '150,5');
    await tester.pump();
    expect(find.textContaining('196 kcal'), findsNWidgets(2), reason: 'in the line under the amount and in the table');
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

  testWidgets('a food about to be logged says what is in the amount chosen', (tester) async {
    final phone = await openAt(tester, '/nutrition', {
      ...answers(),
      'GET /api/v1/foods/rice/nutrients': const ProductNutrients(
        nutrients: NutrientsInside(
          from: NutrientsFrom.table,
          grams: 100,
          nutrients: [NutrientAmount(key: ReferenceKey.mn, amount: 0.5, reference: 3)],
          added: [],
          unknown: [],
          leftOut: [],
        ),
      ).toJson(),
    });
    await tap(tester, find.text(t('nutrition.addTo.lunch')));
    await tap(tester, find.text('Ryż biały, gotowany'));
    expect(find.text(t('productInside.values')), findsOneWidget);
    expect(find.text('180 g'), findsOneWidget);
    expect(find.text('234 kcal'), findsOneWidget);
    expect(find.text('130 kcal'), findsOneWidget);
    expect(phone.server.log, isNot(contains('GET /api/v1/foods/rice/nutrients')), reason: 'only when somebody asks');
    await tap(tester, find.text(t('nutrientsInside.title')));
    expect(find.text(t('nutrientsInside.lead.product', {'size': '180 g'})), findsOneWidget);
    expect(find.text(t('nutrientsInside.amount', {'value': '0,9', 'unit': 'mg'})), findsOneWidget);
    expect(find.text('30%'), findsOneWidget);
    expect(find.text(t('nutrientsInside.from.table')), findsOneWidget);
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

  testWidgets('a dish says how it scores and why, in a list and on its page', (tester) async {
    final phone = await openAt(tester, '/nutrition/recipes', {
      ...answers(),
      'GET /api/v1/recipes': {
        'items': [_dish.copyWith(score: _score).toJson()],
      },
      'GET /api/v1/recipes/ready': {
        'items': [
          _hummus.toJson(),
          _hummus.copyWith(id: 'pancakes', name: 'Naleśniki', score: _score).toJson(),
          _hummus.copyWith(id: 'secret', name: 'Zagadka', score: null).toJson(),
        ],
      },
      'GET /api/v1/recipes/dish': _dish.copyWith(score: _score).toJson(),
    });
    String said(int value, String band, {bool about = false}) =>
        '${t('foodScore.title')}: ${t(about ? 'foodScore.about' : 'foodScore.value', {'n': value})}, ${t('foodScore.bands.$band')}';
    expect(find.bySemanticsLabel(RegExp(RegExp.escape(said(47, 'moderate', about: true)))), findsOneWidget);

    await tap(tester, find.text(t('recipes.tabs.ready')));
    expect(find.byType(ScoreLine), findsNWidgets(2), reason: 'a dish nobody can score has no bar');
    expect(find.text('Zagadka'), findsOneWidget);
    await tap(tester, find.text(t('foodScore.filter', {'n': 70})));
    expect(find.text('Hummus'), findsOneWidget);
    expect(find.text('Naleśniki'), findsNothing);
    expect(find.text('Zagadka'), findsNothing);

    await tap(tester, find.text(t('recipes.tabs.own')));
    await tap(tester, find.text('Ryż z jabłkiem'));
    String line(String label, String words) => '$label $words';
    expect(find.text(line(t('foodScore.raises'), 'mało przetworzone, owoce'), findRichText: true), findsOneWidget);
    expect(find.text(line(t('dishScore.raisedBy'), 'Jabłko'), findRichText: true), findsOneWidget);
    expect(find.text(line(t('dishScore.loweredBy'), 'Ryż biały; Masło'), findRichText: true), findsOneWidget);
    expect(find.text(line(t('foodScore.industrial'), 'lecytyny, E322'), findRichText: true), findsOneWidget);
    expect(find.text(t('dishScore.leftOut', {'names': 'Sos ranch'})), findsOneWidget);
    expect(find.text(t('dishScore.howWhole')), findsNothing);
    await tap(tester, find.text(t('foodScore.how')));
    expect(find.text(t('dishScore.howWhole')), findsOneWidget);
    expect(find.textContaining('Food Compass 2.0 is an improved'), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('a recipe says what a portion has of energy, of vitamins and of minerals', (tester) async {
    NutrientAmount of(ReferenceKey key, double amount) => NutrientAmount(key: key, amount: amount, reference: 10);
    final phone = await openAt(tester, '/nutrition/recipes/dish', {
      ...answers(),
      'GET /api/v1/recipes/dish': _dish.copyWith(atLeast: [OptionalMacro.fiberG]).toJson(),
      'GET /api/v1/recipes/dish/nutrients': NutrientsInside(
        from: NutrientsFrom.ingredients,
        grams: 400,
        nutrients: [
          of(ReferenceKey.vitC, 2.5),
          of(ReferenceKey.b1, 0.1),
          for (final (at, key) in const [
            ReferenceKey.ca,
            ReferenceKey.fe,
            ReferenceKey.mg,
            ReferenceKey.p,
            ReferenceKey.k,
            ReferenceKey.zn,
            ReferenceKey.cu,
            ReferenceKey.mn,
          ].indexed)
            of(key, 1.0 + at),
        ],
        added: const [],
        unknown: const [ReferenceKey.vitK],
        leftOut: const ['Sos ranch'],
      ).toJson(),
    });
    expect(find.text(t('recipes.perPortion', {'size': '400 g'})), findsOneWidget);
    expect(find.text('520 kcal'), findsOneWidget);
    expect(find.text('130 kcal'), findsOneWidget);
    expect(find.text(t('productInside.atLeast', {'value': '1,6 g'})), findsOneWidget);
    expect(find.text(t('productInside.unknown')), findsNWidgets(3), reason: 'sugars, saturated fat and salt');
    expect(find.textContaining(t('recipes.valuesAtLeast')), findsOneWidget);

    expect(find.text(t('nutrientsInside.title')), findsOneWidget);
    expect(find.text(t('nutrients.names.vit_c')), findsOneWidget);
    expect(find.text('25%'), findsOneWidget);
    expect(find.text(t('nutrientsInside.traces', {'names': t('nutrientsInside.brief.b1')})), findsOneWidget);
    expect(find.text(t('nutrientsInside.unknown', {'names': t('nutrientsInside.brief.vit_k')})), findsOneWidget);
    expect(find.text(t('nutrientsInside.leftOut', {'names': 'Sos ranch'})), findsOneWidget);
    expect(find.text(t('nutrients.names.mn')), findsOneWidget, reason: 'the most of a day goes first');
    expect(find.text(t('nutrients.names.ca')), findsNothing);
    await tap(tester, find.text(t('common.showAll', {'n': 9})));
    expect(find.text(t('nutrients.names.ca')), findsOneWidget);
    await tap(tester, find.text(t('nutrientsInside.how')));
    expect(find.text(t('nutrientsInside.howCooking')), findsOneWidget);
    expect(find.textContaining('FoodData Central'), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('vitamins that did not come can be asked for again, and the recipe stays', (tester) async {
    final phone = await openAt(tester, '/nutrition/recipes/dish', {
      ...answers(),
      'GET /api/v1/recipes/dish/nutrients': FakeServer.problem(500, 'internal_error'),
    });
    expect(find.text(t('errors.internal_error')), findsOneWidget);
    expect(find.text(t('recipes.toShopping')), findsOneWidget);
    phone.server.answers['GET /api/v1/recipes/dish/nutrients'] = const NutrientsInside(
      from: NutrientsFrom.ingredients,
      grams: 400,
      nutrients: [],
      added: [],
      unknown: ReferenceKey.values,
      leftOut: [],
    ).toJson();
    await tap(tester, find.descendant(of: find.byType(DishNutrientsCard), matching: find.text(t('common.retry'))));
    expect(find.text(t('nutrientsInside.none.dish')), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('a server that does not know the score of dishes leaves the recipes as they were', (tester) async {
    Map<String, Object?> older(Map<String, dynamic> json) => {...json}..remove('score');
    final phone = await openAt(tester, '/nutrition/recipes', {
      ...answers(),
      'GET /api/v1/recipes': {
        'items': [older(_dish.toJson())],
      },
      'GET /api/v1/recipes/ready': {
        'items': [older(_hummus.toJson())],
      },
      'GET /api/v1/recipes/dish': older(_dish.toJson()),
    });
    expect(find.text('Ryż z jabłkiem'), findsOneWidget);
    expect(find.byType(ScoreLine), findsNothing);
    await tap(tester, find.text(t('recipes.tabs.ready')));
    expect(find.text('Hummus'), findsOneWidget);
    expect(find.text(t('foodScore.filter', {'n': 70})), findsNothing, reason: 'it would only empty the list');
    await tap(tester, find.text(t('recipes.tabs.own')));
    await tap(tester, find.text('Ryż z jabłkiem'));
    expect(find.text(t('recipes.toShopping')), findsOneWidget);
    expect(find.text(t('foodScore.title')), findsNothing);
    expect(find.text(t('nutrientsInside.title')), findsNothing, reason: 'an older server does not count them');
    expect(find.text(t('productInside.values')), findsOneWidget);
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
    final ring = phone.alarms.kitchen.single;
    expect(ring.path, '/nutrition/recipes/dish/cook?portions=2&step=1');
    expect(ring.at.difference(DateTime.now()).inSeconds, inInclusiveRange(700, 720));
    expect((ring.untilHeard, ring.exact, ring.quiet), (true, true, false), reason: 'on the screen the app counts down itself, and Android only rings');
    expect(ring.buttons.map((button) => button.label), [t('recipes.timers.more'), t('recipes.timers.stop')]);
    expect('${ring.locked}', isNot(contains('Ryż')), reason: 'a locked screen does not say what is cooking');
    await tap(tester, find.text(t('recipes.cook.next')));
    expect(find.text('Dodaj jabłko.'), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(phone.restart);
    final planned = phone.alarms.planned[kitchenGroup]!;
    await tester.pumpWidget(phone.app);
    await settle(tester);
    expect(find.text(t('recipes.timers.name', {'n': 1, 'dish': 'Ryż z jabłkiem'})), findsOneWidget);
    expect(phone.alarms.planned[kitchenGroup], greaterThan(planned), reason: 'Android is told again when the app starts');
    expect(phone.alarms.kitchen.single.at.millisecondsSinceEpoch, ring.at.millisecondsSinceEpoch);
    await tap(tester, find.text(t('recipes.timers.stop')));
    expect(phone.alarms.kitchen, isEmpty);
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
