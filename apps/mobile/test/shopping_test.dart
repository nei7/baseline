/// Many shopping lists: which one is open, what goes on which, and what a server from before them gets.
library;

import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/reloading.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/kitchen.dart';
import 'package:baseline/features/kitchen/shopping_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';
import 'support/fake_server.dart';

const _at = '2026-12-20T10:00:00.000Z';
const _party = NamedList(id: 'party', name: 'Impreza', createdAt: _at, updatedAt: _at);

ShoppingItem _item(String id, String name, {String? on, String? foodId, double? grams}) =>
    ShoppingItem(id: id, listId: on, name: name, foodId: foodId, category: null, grams: grams, measure: null, done: false, createdAt: _at, updatedAt: _at);

const _dish = Recipe(
  id: 'dish',
  name: 'Ryż z jabłkiem',
  ready: false,
  ingredients: [
    RecipeIngredient(foodId: 'rice', name: 'Ryż biały, suchy', grams: 200, measure: null, category: FoodCategory.grains),
    RecipeIngredient(foodId: 'apple', name: 'Jabłko', grams: 300, measure: null, category: FoodCategory.fruits),
  ],
  steps: [],
  servings: 2,
  minutes: 30,
  cookedG: 500,
  atLeast: [],
  score: null,
  pictureId: null,
  food: Food(
    id: 'dish',
    source: FoodSource.recipe,
    name: 'Ryż z jabłkiem',
    namePl: null,
    brand: null,
    category: null,
    kcal: 130,
    proteinG: 2,
    fatG: 1,
    carbsG: 28,
    fiberG: null,
    sugarsG: null,
    satFatG: null,
    saltG: null,
    nutrients: {},
    servingLabel: null,
    servingG: 400,
    barcode: null,
    custom: true,
    archived: false,
    lastGrams: null,
  ),
);

/// The lists as the server keeps them. Like the real one, it refuses things for a list it does not have.
class _Shop {
  _Shop({List<NamedList> lists = const [], List<ShoppingItem> items = const []})
    : lists = {for (final list in lists) list.id: list},
      items = {for (final item in items) item.id: item};

  final Map<String, NamedList> lists;
  final Map<String, ShoppingItem> items;

  static String _id(http.Request request) => request.url.pathSegments.last;

  late final Map<String, Object?> answers = {
    'GET /api/v1/shopping': (http.Request _) => Shopping(lists: [...lists.values], items: [...items.values]).toJson(),
    'PUT /api/v1/shopping/lists/*': (http.Request request) {
      final id = _id(request);
      return (lists[id] = NamedList(id: id, name: (jsonDecode(request.body) as Json)['name'] as String, createdAt: _at, updatedAt: _at)).toJson();
    },
    'DELETE /api/v1/shopping/lists/*': (http.Request request) {
      lists.remove(_id(request));
      items.removeWhere((_, item) => item.listId == _id(request));
      return {'removed': true};
    },
    'PUT /api/v1/shopping/items/*': (http.Request request) {
      final id = _id(request);
      final body = jsonDecode(request.body) as Json;
      final listId = body.containsKey('listId') ? body['listId'] : items[id]?.listId;
      if (listId != null && !lists.containsKey(listId)) return FakeServer.problem(422, 'validation_error');
      return (items[id] = ShoppingItem.fromJson({...body, 'id': id, 'listId': listId, 'createdAt': _at, 'updatedAt': _at})).toJson();
    },
    'GET /api/v1/recipes/dish': _dish.toJson(),
  };
}

void main() {
  setUpAll(prepare);

  /// The card of a list, by what it says to somebody who hears the screen.
  Finder card(String name) => find.bySemanticsLabel(RegExp('^${RegExp.escape(name)}(,|\$)'));
  ShoppingStore storeOf(Phone phone) => phone.container.read(shoppingProvider);

  Future<void> choose(WidgetTester tester, String name) => tap(tester, card(name));
  String waiting(String name, int n) => '$name, ${n == 0 ? t('shopping.lists.nothing') : t('shopping.lists.waiting', {'n': n})}';

  Finder inSheet(Finder what) => find.descendant(of: find.byType(BottomSheet), matching: what);

  Future<void> nameIt(WidgetTester tester, String name) async {
    await tester.enterText(inSheet(find.byType(TextField)), name);
    await tap(tester, inSheet(find.text(t('common.save'))));
  }

  Future<void> addByHand(WidgetTester tester, String name) async {
    await tester.enterText(find.widgetWithText(TextField, t('shopping.add')), name);
    await tap(tester, find.text(t('shopping.addButton')));
  }

  Iterable<String> changesOf(Phone phone) => phone.server.requests
      .where((request) => request.method != 'GET')
      .map((request) {
        final body = request.body.isEmpty ? const <String, dynamic>{} : jsonDecode(request.body) as Json;
        return [request.method, request.url.pathSegments[3], ?body['name'], if (body.containsKey('listId')) 'on ${body['listId']}'].join(' ');
      })
      .where((line) => line.contains(' lists') || line.contains(' items'));

  testWidgets('one list is open at a time, things go on that one, and the phone remembers which', (tester) async {
    final shop = _Shop(
      lists: [_party],
      items: [
        _item('bread', 'Chleb'),
        _item('ice', 'Lód', on: 'party'),
      ],
    );
    final phone = await openAt(tester, '/nutrition/shopping', shop.answers);
    expect(find.text('Chleb'), findsOneWidget);
    expect(find.text('Lód'), findsNothing);
    expect(find.bySemanticsLabel(waiting(t('shopping.lists.main'), 1)), findsOneWidget);
    expect(find.bySemanticsLabel(waiting('Impreza', 1)), findsOneWidget);
    expect(find.byTooltip(t('shopping.lists.more', {'name': 'Impreza'})), findsNothing, reason: 'the main list is neither renamed nor removed');

    await choose(tester, 'Impreza');
    expect(find.text('Chleb'), findsNothing);
    await addByHand(tester, 'Sok');
    await tap(tester, find.bySemanticsLabel(t('shopping.take', {'name': 'Lód'})));
    expect(find.bySemanticsLabel(waiting('Impreza', 1)), findsOneWidget, reason: 'what is in the basket does not wait');
    expect(shop.items.values.map((item) => (item.name, item.listId, item.done)), [('Chleb', null, false), ('Lód', 'party', true), ('Sok', 'party', false)]);

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(phone.restart);
    phone.server.online = false;
    await tester.pumpWidget(phone.app);
    await settle(tester);
    phone.container.read(routerProvider).go('/nutrition/shopping');
    await settle(tester);
    expect(find.text('Sok'), findsOneWidget);
    expect(find.text('Chleb'), findsNothing);
    await close(tester, phone);
  });

  testWidgets('a thing ticked off on the main list stays there', (tester) async {
    final shop = _Shop(lists: [_party], items: [_item('bread', 'Chleb')]);
    final phone = await openAt(tester, '/nutrition/shopping', shop.answers);
    await tap(tester, find.bySemanticsLabel(t('shopping.take', {'name': 'Chleb'})));
    expect((shop.items['bread']!.done, shop.items['bread']!.listId), (true, null));
    await close(tester, phone);
  });

  testWidgets('the main list has its card also when it is the only one, and a new one needs a name', (tester) async {
    final shop = _Shop(items: [_item('bread', 'Chleb')]);
    final phone = await openAt(tester, '/nutrition/shopping', shop.answers);
    expect(find.bySemanticsLabel(waiting(t('shopping.lists.main'), 1)), findsOneWidget);
    await tap(tester, find.text(t('shopping.lists.new')));
    await tap(tester, inSheet(find.text(t('common.save'))));
    expect(find.text(t('shopping.lists.nameRequired')), findsOneWidget);
    await nameIt(tester, ' Działka ');
    expect(find.byType(BottomSheet), findsNothing);
    expect(storeOf(phone).opened?.name, 'Działka');
    expect(find.text('Chleb'), findsNothing);
    expect(shop.lists.values.single.name, 'Działka');
    await close(tester, phone);
  });

  testWidgets('a list begun, filled and renamed with no signal reaches the server whole and in order', (tester) async {
    final shop = _Shop();
    final phone = await openAt(tester, '/nutrition/shopping', shop.answers);
    phone.server.online = false;
    await tap(tester, find.text(t('shopping.lists.new')));
    await nameIt(tester, 'Dzialka');
    await addByHand(tester, 'Węgiel');
    await tap(tester, find.byTooltip(t('shopping.lists.more', {'name': 'Dzialka'})));
    await tap(tester, find.text(t('shopping.lists.rename')));
    await nameIt(tester, 'Działka');
    final outbox = phone.container.read(outboxProvider);
    expect(outbox.pending, 3);

    phone.server.online = true;
    await begin(tester, outbox.retryNow);
    final id = storeOf(phone).current;
    expect(changesOf(phone), ['PUT lists Dzialka', 'PUT items Węgiel on $id', 'PUT lists Działka']);
    expect((outbox.pending, outbox.dead), (0, 0));
    expect(shop.lists.values.single.name, 'Działka');
    expect(shop.items.values.single.listId, id);
    await close(tester, phone);
  });

  testWidgets('removing a list asks first, and takes what is on it and nothing else', (tester) async {
    final shop = _Shop(
      lists: [_party],
      items: [
        _item('bread', 'Chleb'),
        _item('ice', 'Lód', on: 'party'),
      ],
    );
    final phone = await openAt(tester, '/nutrition/shopping?list=party', shop.answers);
    expect(find.text('Lód'), findsOneWidget, reason: 'the address names the list');
    final more = find.byTooltip(t('shopping.lists.more', {'name': 'Impreza'}));
    await tap(tester, more);
    await tap(tester, find.text(t('shopping.lists.remove')));
    expect(find.text(t('shopping.lists.removeTitle', {'name': 'Impreza'})), findsOneWidget);
    await tap(tester, find.text(t('common.cancel')));
    expect(shop.lists, hasLength(1));
    await tap(tester, more);
    await tap(tester, find.text(t('shopping.lists.remove')));
    await tap(tester, find.text(t('shopping.lists.remove')));
    expect(shop.lists, isEmpty);
    expect(find.text('Chleb'), findsOneWidget);
    expect(find.text('Lód'), findsNothing);
    expect(card('Impreza'), findsNothing);
    await close(tester, phone);
  });

  testWidgets('a list removed on another device gives way to the main one', (tester) async {
    final shop = _Shop(
      lists: [_party],
      items: [
        _item('bread', 'Chleb'),
        _item('ice', 'Lód', on: 'party'),
      ],
    );
    final phone = await openAt(tester, '/nutrition/shopping?list=party', shop.answers);
    shop.lists.clear();
    shop.items.remove('ice');
    await begin(tester, storeOf(phone).load);
    expect(storeOf(phone).current, isNull);
    expect(find.text('Chleb'), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('coming back to the app does not open the list of the address again', (tester) async {
    final shop = _Shop(
      lists: [_party],
      items: [
        _item('bread', 'Chleb'),
        _item('ice', 'Lód', on: 'party'),
      ],
    );
    final phone = await openAt(tester, '/nutrition/shopping?list=party', shop.answers);
    await choose(tester, t('shopping.lists.main'));
    phone.container.read(resumedProvider.notifier).state++;
    await settle(tester);
    expect(find.text('Chleb'), findsOneWidget);
    expect(find.text('Lód'), findsNothing);
    await close(tester, phone);
  });

  testWidgets('a server from before there were many has the main list, and nothing speaks of others', (tester) async {
    final old = {..._item('bread', 'Chleb').toJson()}..remove('listId');
    final phone = await openAt(tester, '/nutrition/shopping', {
      'GET /api/v1/shopping/items': {
        'items': [old],
      },
      'PUT /api/v1/shopping/items/*': old,
      'GET /api/v1/recipes/dish': _dish.toJson(),
    });
    expect(find.text('Chleb'), findsOneWidget);
    expect(card(t('shopping.lists.main')), findsNothing);
    expect(find.text(t('shopping.lists.new')), findsNothing);
    await addByHand(tester, 'Masło');
    expect(changesOf(phone), ['PUT items Masło']);

    phone.container.read(routerProvider).go('/nutrition/recipes/dish');
    await settle(tester);
    await tap(tester, find.text(t('recipes.toShopping')));
    expect(find.text(t('shopping.lists.which')), findsNothing);
    phone.server.online = false;
    await tap(tester, find.text(t('recipes.buy.confirm')));
    expect(storeOf(phone).items.map((item) => item.name), ['Chleb', 'Ryż biały', 'Jabłko']);
    await close(tester, phone);
  });

  testWidgets('the list kept by the app before the update is there without a signal', (tester) async {
    final phone = (await tester.runAsync(() => Phone.start(const {})))!;
    final old = {..._item('bread', 'Chleb').toJson()}..remove('listId');
    await tester.runAsync(
      () => phone.container.read(localDbProvider).write('shopping:items', {
        'items': [old],
      }),
    );
    phone.server.online = false;
    await begin(tester, storeOf(phone).load);
    expect(storeOf(phone).items.single.name, 'Chleb');
    expect(storeOf(phone).knowsLists, isFalse);
    await close(tester, phone);
  });

  testWidgets('the ingredients of a recipe go on the list the person picks, and the message leads to it', (tester) async {
    final shop = _Shop(
      lists: [_party],
      items: [
        _item('rice', 'Ryż biały', foodId: 'rice', grams: 100),
        _item('more', 'Ryż biały', on: 'party', foodId: 'rice', grams: 50),
      ],
    );
    final phone = await openAt(tester, '/nutrition/recipes/dish', shop.answers);
    await tap(tester, find.text(t('recipes.toShopping')));
    await choose(tester, 'Impreza');
    await tap(tester, find.text(t('recipes.buy.confirm')));
    expect(find.byType(BottomSheet), findsNothing);
    expect(shop.items.values.map((item) => (item.name, item.listId, item.grams)), [
      ('Ryż biały', null, 100),
      ('Ryż biały', 'party', 250),
      ('Jabłko', 'party', 300),
    ]);
    expect(storeOf(phone).current, isNull, reason: 'the open one is not changed by that');
    await tap(tester, find.text(t('recipes.buy.open')));
    expect(storeOf(phone).current, 'party');
    expect(find.text('Jabłko'), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('a new list is named in the window of a recipe, and is begun before things go on it', (tester) async {
    final shop = _Shop();
    final phone = await openAt(tester, '/nutrition/recipes/dish', shop.answers);
    await tap(tester, find.text(t('recipes.toShopping')));
    await choose(tester, t('shopping.lists.new'));
    await tap(tester, find.text(t('recipes.buy.confirm')));
    expect(find.text(t('shopping.lists.nameRequired')), findsOneWidget);
    expect(changesOf(phone), isEmpty);
    await tester.enterText(inSheet(find.byType(TextField)), 'Na weekend');
    await tap(tester, find.text(t('recipes.buy.confirm')));
    final id = shop.lists.keys.single;
    expect(changesOf(phone), ['PUT lists Na weekend', 'PUT items Ryż biały on $id', 'PUT items Jabłko on $id']);
    expect(phone.container.read(outboxProvider).dead, 0);
    await close(tester, phone);
  });

  test('a thing keeps its list when it becomes a change', () {
    final input = shoppingInput(_item('ice', 'Lód', on: 'party')).copyWith(done: true);
    expect((input.listId, input.toJson()['listId']), ('party', 'party'));
  });
}
