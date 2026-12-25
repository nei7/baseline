/// Meal plans: one document each that can be changed without a signal, next to what only the server
/// can say of it, and what a server from before them gets.
library;

import 'dart:async';
import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/reloading.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/meal_plans.dart';
import 'package:baseline/domain/nutrition.dart';
import 'package:baseline/features/kitchen/meal_plan_parts.dart';
import 'package:baseline/features/kitchen/meal_plans_store.dart';
import 'package:baseline/features/kitchen/recipe_parts.dart';
import 'package:baseline/features/nutrition/macro_meters.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';

Macros _macros(double kcal, double protein) =>
    Macros(kcal: kcal, proteinG: protein, fatG: 5, carbsG: 20, fiberG: null, sugarsG: null, satFatG: null, saltG: null);

ReadyRecipe _ready(String id, String name, double kcal, List<MealSlot> meals) => ReadyRecipe(
  id: id,
  name: name,
  minutes: 20,
  servings: 2,
  meals: meals,
  meatless: true,
  ingredients: const [],
  portionG: 400,
  kcal: kcal,
  proteinG: 20,
  fatG: 5,
  carbsG: 20,
  score: null,
);

final _soup = _ready('soup', 'Zupa z soczewicy', 500, const [MealSlot.lunch, MealSlot.dinner]);
final _oats = _ready('oats', 'Owsianka', 400, const [MealSlot.breakfast]);

const _apple = Food(
  id: 'apple',
  source: FoodSource.usdaSr,
  name: 'Apple',
  namePl: 'Jabłko',
  brand: null,
  category: FoodCategory.fruits,
  kcal: 52,
  proteinG: 0.3,
  fatG: 0.2,
  carbsG: 14,
  fiberG: 2.4,
  sugarsG: null,
  satFatG: null,
  saltG: null,
  nutrients: {},
  servingLabel: 'sztuka',
  servingG: 180,
  barcode: null,
  custom: false,
  archived: false,
  lastGrams: null,
);

const _targets = NutritionTargets(kcal: 2000, proteinG: 100, fatG: 70, carbsG: 250, fiberG: 25, method: null, effectiveFrom: '2026-12-01');

MealPlanItem _soupItem(String id, {MealSlot meal = MealSlot.lunch, double portions = 1}) => MealPlanItem(
  id: id,
  meal: meal,
  foodId: 'soup',
  name: _soup.name,
  portions: portions,
  grams: 400 * portions,
  macros: _macros(500 * portions, 20 * portions),
);

/// The plans as the server keeps them. Like the real one, it works out what is in an item itself,
/// takes no document that is not newer than its own, and refuses an amount that is said twice or not at all.
class _Kitchen {
  _Kitchen([List<MealPlan> plans = const []]) : plans = {for (final plan in plans) plan.id: plan};

  final Map<String, MealPlan> plans;

  /// What was asked of it, in the order it was.
  final List<Json> rated = [];
  final List<Json> proposed = [];
  NutritionTargets? targets = _targets;

  static const lentils = PlanIngredient(
    foodId: 'lentils',
    name: 'Soczewica czerwona, sucha',
    category: FoodCategory.legumes,
    grams: 100,
    measure: null,
    factor: 1,
  );

  static MealPlanItem _item(MealPlanItemInput item) {
    if ((item.portions == null) == (item.grams == null)) throw StateError('portions or grams');
    final isApple = item.foodId == 'apple';
    final grams = item.grams ?? item.portions! * 400;
    return MealPlanItem(
      id: item.id,
      meal: item.meal,
      foodId: item.foodId,
      name: isApple ? 'Jabłko' : (item.foodId == 'soup' ? _soup : _oats).name,
      portions: item.portions,
      grams: grams,
      macros: isApple ? portionOf(_apple, grams) : _macros((item.foodId == 'soup' ? 500 : 400) * grams / 400, 20 * grams / 400),
    );
  }

  static List<MealPlanDay> _days(Object? days) => [
    for (final day in days! as List)
      if (MealPlanDayInput.fromJson(day as Json) case final day) MealPlanDay(id: day.id, items: [...day.items.map(_item)]),
  ];

  /// Any number will do, as long as it is another one when something is added.
  static PlanScore? _score(Iterable<MealPlanItem> items) => items.isEmpty
      ? null
      : PlanScore(value: 40 + items.length, raisedBy: ['Zupa z soczewicy'], loweredBy: ['Ryż biały, suchy'], leftOut: const ['Kawa'], estimated: true);

  late final Map<String, Object?> answers = {
    'GET /api/v1/meal-plans': (http.Request _) => {
      'items': [for (final plan in plans.values) plan.toJson()],
    },
    'PUT /api/v1/meal-plans/*': (http.Request request) {
      final id = request.url.pathSegments.last;
      final input = MealPlanInput.fromJson(jsonDecode(request.body) as Json);
      if (plans[id] case final there? when input.rev <= there.rev) return there.toJson();
      final days = _days((jsonDecode(request.body) as Json)['days']);
      return (plans[id] = MealPlan(
        id: id,
        rev: input.rev,
        name: input.name,
        days: days,
        score: _score(days.expand((day) => day.items)),
        updatedAt: '2026-12-25T10:00:00.000Z',
      )).toJson();
    },
    'DELETE /api/v1/meal-plans/*': (http.Request request) {
      plans.remove(request.url.pathSegments.last);
      return {'removed': true};
    },
    'POST /api/v1/meal-plans/rating': (http.Request request) {
      final body = jsonDecode(request.body) as Json;
      rated.add(body);
      final days = _days(body['days']);
      return MealPlanRating(
        score: _score(days.expand((day) => day.items)),
        days: [for (final day in days) MealPlanDayRating(id: day.id, totals: totalsOf(day.items), score: _score(day.items))],
        targets: targets,
        nutrients: const PlanNutrients(
          low: [
            PlanLowNutrient(
              key: ReferenceKey.vitC,
              amount: 40,
              reference: 95,
              richIn: [PlanRichFood(name: 'Papryka czerwona', grams: 100, amount: 120)],
            ),
          ],
          enough: 12,
          unknown: [],
          leftOut: [],
        ),
      ).toJson();
    },
    'POST /api/v1/meal-plans/proposal': (http.Request request) {
      final body = jsonDecode(request.body) as Json;
      proposed.add(body);
      return MealPlanProposal(
        days: [
          for (final day in _days(body['days']))
            if (!day.items.any((item) => item.meal == MealSlot.lunch)) MealPlanDay(id: day.id, items: [_soupItem('proposed-${proposed.length}-${day.id}')]),
        ],
        kcal: 2000,
        ownTargets: true,
      ).toJson();
    },
    'POST /api/v1/meal-plans/ingredients': (http.Request request) => MealPlanIngredients(
      days: [
        for (final day in _days((jsonDecode(request.body) as Json)['days']))
          PlanDayIngredients(
            id: day.id,
            lines: [for (final item in day.items) lentils.copyWith(factor: item.portions)],
          ),
      ],
    ).toJson(),
    'GET /api/v1/recipes': {'items': <Object>[]},
    'GET /api/v1/recipes/ready': {
      'items': [_soup.toJson(), _oats.toJson()],
    },
    'GET /api/v1/foods': {
      'items': [_apple.toJson()],
    },
    'GET /api/v1/shopping': {'lists': <Object>[], 'items': <Object>[]},
    'PUT /api/v1/shopping/items/*': (http.Request request) => ShoppingItem.fromJson({
      ...jsonDecode(request.body) as Json,
      'id': request.url.pathSegments.last,
      'createdAt': '2026-12-25T10:00:00.000Z',
      'updatedAt': '2026-12-25T10:00:00.000Z',
    }).toJson(),
  };
}

MealPlan _plan(List<List<MealPlanItem>> days, {String id = 'week', String name = 'Zwykły tydzień', PlanScore? score}) => MealPlan(
  id: id,
  rev: 3,
  name: name,
  days: [for (final (index, items) in days.indexed) MealPlanDay(id: '$id-${index + 1}', items: items)],
  score: score,
  updatedAt: '2026-12-25T10:00:00.000Z',
);

void main() {
  setUpAll(prepare);

  final field = find.byType(TextField);
  Finder inSheet(Finder what) => find.descendant(of: find.byType(BottomSheet).last, matching: what);
  Finder button(String label) => find.widgetWithText(Btn, label);
  Finder dayCard(int n) => find.byWidgetPredicate((widget) => widget is AppCard && widget.label == t('mealPlans.day', {'n': n}));
  Finder inDay(int n, Finder what) => find.descendant(of: dayCard(n), matching: what);
  Finder scoreIs(Finder card, int n) =>
      find.descendant(of: card, matching: find.bySemanticsLabel('${t('foodScore.title')}: ${t('foodScore.about', {'n': n})}'));
  String addTo(int n, MealSlot meal) => t('mealPlans.addNamed', {'n': n, 'meal': t('meals.${meal.wire}')});
  Finder itemOf(int n, String name) => inDay(n, find.bySemanticsLabel(t('mealPlans.item.open', {'name': name})));
  MealPlansStore storeOf(Phone phone) => phone.container.read(mealPlansProvider);
  Iterable<Json> saved(Phone phone) => phone.server.requests
      .where((request) => request.method == 'PUT' && request.url.path.contains('/meal-plans/'))
      .map((request) => jsonDecode(request.body) as Json);

  /// Something on the page is counted a moment after the last change.
  Future<void> afterAWhile(WidgetTester tester, [Duration pause = const Duration(milliseconds: 500)]) async {
    await tester.pump(pause);
    await settle(tester);
  }

  /// The menu of a day or of the plan, and what is chosen in it.
  Future<void> choose(WidgetTester tester, String menu, String what) async {
    await tap(tester, find.byTooltip(menu));
    await tap(tester, find.text(what));
  }

  testWidgets('a plan is begun with a name and days, filled by a proposal, and scored', (tester) async {
    final kitchen = _Kitchen();
    final phone = await openAt(tester, '/nutrition/plans', kitchen.answers);
    expect(find.text(t('mealPlans.empty')), findsOneWidget);
    await tap(tester, button(t('mealPlans.new')));
    await tap(tester, button(t('mealPlans.begin')));
    expect(find.text(t('mealPlans.nameRequired')), findsOneWidget);
    await tester.enterText(field.first, ' Dni treningowe ');
    await tester.enterText(field.last, '2');
    await tap(tester, button(t('mealPlans.begin')));

    expect(find.text('Dni treningowe'), findsWidgets);
    expect(kitchen.plans.values.single.name, 'Dni treningowe');
    expect(kitchen.plans.values.single.days, hasLength(2));
    expect(find.text(t('mealPlans.emptyPlan')), findsOneWidget);
    expect(kitchen.rated, isEmpty, reason: 'there is nothing to rate');

    await tap(tester, button(t('mealPlans.propose.open')));
    expect(kitchen.proposed.single['meatless'], false);
    expect(find.text(t('mealPlans.propose.aim', {'kcal': '2000'})), findsOneWidget);
    await tap(tester, find.text(t('mealPlans.propose.meatless')));
    expect(kitchen.proposed.last['meatless'], true);
    await tap(tester, button(t('mealPlans.propose.another')));
    expect(kitchen.proposed.map((asked) => asked['seed']).toSet(), hasLength(3));
    expect(kitchen.plans.values.single.days.expand((day) => day.items), isEmpty, reason: 'nothing is added before the person says so');
    await tap(tester, button(t('mealPlans.propose.confirm')));
    await afterAWhile(tester);

    expect(find.byType(BottomSheet), findsNothing);
    expect(kitchen.plans.values.single.days.map((day) => day.items.map((item) => (item.name, item.portions))), [
      [('Zupa z soczewicy', 1.0)],
      [('Zupa z soczewicy', 1.0)],
    ]);
    expect(scoreIs(find.byType(PlanScoreCard), 42), findsOneWidget);
    expect(
      find.descendant(of: find.byType(MacroMeters), matching: find.textContaining('500')),
      findsWidgets,
      reason: 'the average day',
    );
    await close(tester, phone);
  });

  testWidgets('the score says what is behind it, in no words of the bands, and a day stands beside the target', (tester) async {
    final kitchen = _Kitchen([
      _plan([
        [_soupItem('a'), _soupItem('b', meal: MealSlot.dinner, portions: 3)],
        [],
      ]),
    ]);
    final phone = await openAt(tester, '/nutrition/plans/week', kitchen.answers);
    expect(kitchen.rated, hasLength(1), reason: 'the answer of the server brings the same days');
    expect(scoreIs(find.byType(PlanScoreCard), 42), findsOneWidget);
    expect(find.text('${t('mealPlans.score.loweredBy')} Ryż biały', findRichText: true), findsOneWidget);
    expect(find.text(t('mealPlans.score.leftOut', {'names': 'Kawa'})), findsOneWidget);
    for (final band in ['often', 'moderate', 'seldom']) {
      if (texts.has('foodScore.bands.$band')) expect(find.textContaining(t('foodScore.bands.$band')), findsNothing);
    }
    expect(inDay(1, find.textContaining(t('mealPlans.target.near'))), findsOneWidget);
    expect(scoreIs(dayCard(1), 42), findsOneWidget);
    expect(inDay(2, find.byType(ScoreLine)), findsNothing, reason: 'an empty day has none');
    expect(find.text(t('nutrition.setTargets')), findsNothing);

    await tap(tester, find.text(t('foodScore.how')));
    expect(find.text(t('mealPlans.score.how.scale')), findsOneWidget);
    final low = find.text(t('mealPlans.nutrients.title', const {}, 1));
    await tester.ensureVisible(low);
    await settle(tester);
    await tap(tester, low);
    expect(find.text(t('nutrients.richIn', {'foods': 'Papryka czerwona'})), findsOneWidget);
    expect(find.text(t('mealPlans.nutrients.honest')), findsOneWidget);

    kitchen.targets = null;
    phone.container.read(resumedProvider.notifier).state++;
    await settle(tester);
    expect(find.text(t('nutrition.setTargets')), findsOneWidget, reason: 'coming back asks again');
    await close(tester, phone);
  });

  testWidgets('a dish is added in portions and a food in grams, changed and taken out', (tester) async {
    final kitchen = _Kitchen([
      _plan([[]]),
    ]);
    final phone = await openAt(tester, '/nutrition/plans/week', kitchen.answers);
    await tap(tester, find.byTooltip(addTo(1, MealSlot.lunch)));
    expect(inSheet(find.text('Zupa z soczewicy')), findsOneWidget);
    expect(inSheet(find.text('Owsianka')), findsNothing, reason: 'it is for breakfast');
    await tap(tester, inSheet(find.text('Zupa z soczewicy')));
    await tester.enterText(inSheet(field), '1,5');
    await settle(tester);
    expect(inSheet(find.textContaining('750 kcal')), findsOneWidget);
    await tap(tester, inSheet(button(t('nutrition.add.confirm'))));
    expect(find.byType(BottomSheet), findsNothing);

    await tap(tester, find.byTooltip(addTo(1, MealSlot.snack)));
    await tap(tester, inSheet(find.text('Jabłko')));
    await tap(tester, inSheet(find.text(t('nutrition.add.serving', {'label': 'sztuka', 'grams': '180'}))));
    await tap(tester, inSheet(button(t('nutrition.add.confirm'))));
    expect(saved(phone).last['days'], [
      {
        'id': 'week-1',
        'items': [
          {'id': isA<String>(), 'meal': 'lunch', 'foodId': 'soup', 'portions': 1.5, 'grams': null},
          {'id': isA<String>(), 'meal': 'snack', 'foodId': 'apple', 'portions': null, 'grams': 180},
        ],
      },
    ]);
    expect(inDay(1, find.text(t('mealPlans.portions', {'n': '1,5'}, 1.5))), findsOneWidget);
    expect(inDay(1, find.text('180 g')), findsOneWidget);

    await tap(tester, itemOf(1, 'Zupa z soczewicy'));
    await tester.enterText(inSheet(field), '');
    await settle(tester);
    expect(tester.widget<Btn>(inSheet(button(t('common.save')))).onPressed, isNull);
    await tester.enterText(inSheet(field), '2');
    await settle(tester);
    await tap(tester, inSheet(button(t('common.save'))));
    expect(kitchen.plans['week']!.days.single.items.first.portions, 2);
    await tap(tester, itemOf(1, 'Jabłko'));
    expect(find.text(t('mealPlans.item.recipe')), findsNothing, reason: 'an apple has no recipe');
    await tap(tester, inSheet(button(t('mealPlans.item.remove'))));
    expect(kitchen.plans['week']!.days.single.items.map((item) => item.name), ['Zupa z soczewicy']);
    expect(kitchen.plans['week']!.rev, 7);
    await afterAWhile(tester);
    expect(scoreIs(find.byType(PlanScoreCard), 41), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('days are copied, added and removed, and the last one stays', (tester) async {
    final kitchen = _Kitchen([
      _plan([
        [_soupItem('a')],
      ]),
    ]);
    final phone = await openAt(tester, '/nutrition/plans/week', kitchen.answers);
    await tap(tester, find.byTooltip(t('mealPlans.dayMore', {'n': 1})));
    expect(find.text(t('mealPlans.removeDay')), findsNothing);
    await tap(tester, find.text(t('mealPlans.copyDay')));
    await tap(tester, button(t('mealPlans.addDay')));
    final days = kitchen.plans['week']!.days;
    expect(days.map((day) => day.items.length), [1, 1, 0]);
    expect(
      {
        for (final day in days) day.id,
        for (final day in days)
          for (final item in day.items) item.id,
      },
      hasLength(5),
      reason: 'a copy has ids of its own',
    );
    await choose(tester, t('mealPlans.dayMore', {'n': 1}), t('mealPlans.removeDay'));
    expect(kitchen.plans['week']!.days.map((day) => day.id), [days[1].id, days[2].id]);

    await begin(tester, () => storeOf(phone).change('week', days: [for (var day = 0; day < maxPlanDays; day++) emptyDay()]));
    expect(button(t('mealPlans.addDay')), findsNothing);
    await close(tester, phone);
  });

  testWidgets('with no signal the days are changed all the same, the score waits, and one change is sent', (tester) async {
    final kitchen = _Kitchen([
      _plan([
        [_soupItem('a')],
        [],
      ], score: const PlanScore(value: 41, raisedBy: [], loweredBy: [], leftOut: [], estimated: false)),
    ]);
    final phone = await openAt(tester, '/nutrition/plans/week', kitchen.answers);
    phone.server.online = false;
    await choose(tester, t('mealPlans.dayMore', {'n': 1}), t('mealPlans.copyDay'));
    await tap(tester, button(t('mealPlans.addDay')));
    await afterAWhile(tester);
    expect(dayCard(4), findsOneWidget);
    expect(find.text(t('mealPlans.ratingOffline')), findsOneWidget);
    expect(inDay(1, find.byType(ScoreLine)), findsNothing, reason: 'what was said of the days before is not true of these');
    final outbox = phone.container.read(outboxProvider);
    expect(outbox.pending, 1, reason: 'the newer change takes the place of the one that waits');
    final plan = storeOf(phone).find('week')!;
    expect((plan.rev, plan.isRated, plan.score), (5, false, null));
    await tap(tester, button(t('mealPlans.propose.open')));
    expect(inSheet(find.text(t('errors.network'))), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(phone.restart);
    await tester.pumpWidget(phone.app);
    await settle(tester);
    phone.container.read(routerProvider).go('/nutrition/plans/week');
    await settle(tester);
    expect(dayCard(4), findsOneWidget, reason: 'the phone kept it');
    expect(storeOf(phone).find('week')!.isRated, isFalse, reason: 'unknown is not the same as none');

    phone.server.online = true;
    await begin(tester, phone.container.read(outboxProvider).retryNow);
    // The page asks again by itself, without anybody touching it.
    await afterAWhile(tester, const Duration(seconds: 31));
    expect(saved(phone).map((body) => body['rev']), [5]);
    expect(kitchen.plans['week']!.days, hasLength(4));
    expect(scoreIs(find.byType(PlanScoreCard), 42), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('a plan is named anew and keeps its score, is duplicated, and asks before it goes', (tester) async {
    const score = PlanScore(value: 41, raisedBy: [], loweredBy: [], leftOut: [], estimated: false);
    final kitchen = _Kitchen([
      _plan([
        [_soupItem('a')],
      ], score: score),
    ]);
    final phone = await openAt(tester, '/nutrition/plans', kitchen.answers);
    expect(find.bySemanticsLabel('${t('foodScore.title')}: ${t('foodScore.value', {'n': 41})}'), findsOneWidget);
    await tap(tester, find.text('Zwykły tydzień'));
    phone.server.online = false;
    await choose(tester, t('mealPlans.more'), t('mealPlans.rename'));
    await tester.enterText(field, 'Tydzień pracy');
    await tap(tester, button(t('common.save')));
    expect((storeOf(phone).find('week')!.name, storeOf(phone).find('week')!.score?.value), ('Tydzień pracy', 41));

    phone.server.online = true;
    await begin(tester, phone.container.read(outboxProvider).retryNow);
    await choose(tester, t('mealPlans.more'), t('mealPlans.duplicate'));
    final called = t('mealPlans.copyName', {'name': 'Tydzień pracy'});
    expect(find.text(called), findsWidgets);
    expect(kitchen.plans.values.map((plan) => plan.name), ['Tydzień pracy', called]);

    await choose(tester, t('mealPlans.more'), t('mealPlans.remove'));
    expect(find.text(t('mealPlans.removeTitle', {'name': called})), findsOneWidget);
    await tap(tester, button(t('common.cancel')));
    expect(kitchen.plans, hasLength(2));
    await choose(tester, t('mealPlans.more'), t('mealPlans.remove'));
    await tap(tester, button(t('mealPlans.remove')));
    expect(kitchen.plans.keys, ['week']);
    expect(find.text('Tydzień pracy'), findsWidgets, reason: 'back at the one it was a copy of');
    expect(find.text(t('mealPlans.gone')), findsNothing);
    await close(tester, phone);
  });

  testWidgets('what to buy is for the chosen days and people, each food once', (tester) async {
    final kitchen = _Kitchen([
      _plan([
        [_soupItem('a')],
        [_soupItem('b', portions: 2)],
        [],
        [_soupItem('c')],
      ]),
    ]);
    final phone = await openAt(tester, '/nutrition/plans/week', kitchen.answers);
    await tap(tester, button(t('recipes.toShopping')));
    expect(inSheet(find.byType(Chip2)), findsNWidgets(3), reason: 'an empty day needs nothing');
    expect(inSheet(find.text('400 g')), findsOneWidget);
    await tap(tester, inSheet(find.text(t('mealPlans.day', {'n': 4}))));
    expect(inSheet(find.text('300 g')), findsOneWidget);
    await tester.enterText(inSheet(field), '3');
    await settle(tester);
    expect(inSheet(find.text('900 g')), findsOneWidget);
    await tap(tester, inSheet(find.text('Soczewica czerwona')));
    expect(tester.widget<Btn>(inSheet(button(t('recipes.buy.confirm')))).onPressed, isNull, reason: 'all of it is at home');
    await tap(tester, inSheet(find.text('Soczewica czerwona')));
    await tap(tester, inSheet(button(t('recipes.buy.confirm'))));
    final bought = phone.server.requests.where((request) => request.url.path.contains('/shopping/items/')).map((request) => jsonDecode(request.body) as Json);
    expect(bought.map((item) => (item['foodId'], item['name'], item['grams'])), [('lentils', 'Soczewica czerwona', 900)]);
    await close(tester, phone);
  });

  testWidgets('a planned day goes to the diary without the meals that are left out', (tester) async {
    final today = dateOf(DateTime.now().subtract(const Duration(hours: 3)));
    final kitchen = _Kitchen([
      _plan([
        [_soupItem('a'), _soupItem('b', meal: MealSlot.dinner, portions: 1.5)],
      ]),
    ]);
    final phone = await openAt(tester, '/nutrition/plans/week', {
      ...kitchen.answers,
      'GET /api/v1/nutrition/days/$today': NutritionDay(date: today, entries: const [], totals: _macros(0, 0), targets: null).toJson(),
    });
    phone.server.online = false;
    await choose(tester, t('mealPlans.dayMore', {'n': 1}), t('mealPlans.toDiary'));
    expect(tester.widget<DateBox>(find.byType(DateBox)).last, today, reason: 'the diary has no days to come');
    await tap(tester, inSheet(find.text(t('meals.lunch'))));
    await tap(tester, inSheet(button(t('mealPlans.diary.confirm'))));
    expect(find.text(t('recipes.log.saved')), findsOneWidget);

    phone.server.online = true;
    await begin(tester, phone.container.read(outboxProvider).retryNow);
    final logged = phone.server.requests.where((request) => request.url.path.contains('/api/v1/diary/')).map((request) => jsonDecode(request.body));
    expect(logged, [
      {'kind': 'food', 'date': today, 'meal': 'dinner', 'foodId': 'soup', 'grams': 600},
    ]);
    await close(tester, phone);
  });

  testWidgets('a change made while the server was answering is not undone by the answer', (tester) async {
    final kitchen = _Kitchen([
      _plan([[]]),
    ]);
    final phone = await openAt(tester, '/nutrition/plans/week', kitchen.answers);
    final held = Completer<void>();
    final before = {
      'items': [for (final plan in kitchen.plans.values) plan.toJson()],
    };
    phone.server.answers['GET /api/v1/meal-plans'] = (http.Request _) async {
      await held.future;
      return before;
    };
    await begin(tester, storeOf(phone).load);
    phone.server.online = false;
    await tap(tester, button(t('mealPlans.addDay')));
    held.complete();
    await settle(tester);
    expect(storeOf(phone).find('week')!.days, hasLength(2));
    await close(tester, phone);
  });

  testWidgets('a server from before them has no way to them on the page of food, and an address says so plainly', (tester) async {
    final kitchen = _Kitchen();
    final today = dateOf(DateTime.now().subtract(const Duration(hours: 3)));
    final day = NutritionDay(date: today, entries: const [], totals: _macros(0, 0), targets: null).toJson();

    final newer = await openAt(tester, '/nutrition', {...kitchen.answers, 'GET /api/v1/nutrition/days/$today': day});
    await tap(tester, button(t('mealPlans.title')));
    expect(find.text(t('mealPlans.empty')), findsOneWidget);
    await close(tester, newer);

    final older = await openAt(tester, '/nutrition', {'GET /api/v1/nutrition/days/$today': day});
    expect(button(t('recipes.title')), findsOneWidget);
    expect(button(t('mealPlans.title')), findsNothing);
    for (final address in ['/nutrition/plans', '/nutrition/plans/week']) {
      older.container.read(routerProvider).go(address);
      await settle(tester);
      expect(find.text(t('errors.not_found')), findsWidgets);
      expect(button(t('mealPlans.new')), findsNothing);
    }
    await close(tester, older);
  });

  testWidgets('a plan that is not there says so once the server was asked', (tester) async {
    final phone = await openAt(tester, '/nutrition/plans/nobody', _Kitchen().answers);
    expect(find.text(t('mealPlans.gone')), findsOneWidget);
    await close(tester, phone);
  });
}
