import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/reloading.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/features/nutrition/nutrition_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';
import 'support/fake_server.dart';

const _code = '5902057001748';
const _kefir = Food(
  id: 'kefir',
  source: FoodSource.custom,
  name: 'Kefir',
  namePl: null,
  brand: 'Mleczarnia',
  category: null,
  kcal: 51,
  proteinG: 3.4,
  fatG: 2,
  carbsG: 4.7,
  fiberG: null,
  sugarsG: 4.7,
  satFatG: 1.2,
  saltG: 0.1,
  nutrients: {},
  servingLabel: 'porcja',
  servingG: 420,
  barcode: _code,
  custom: true,
  archived: false,
  lastGrams: null,
);
const _known = BarcodeProduct(
  name: 'Kefir',
  brand: 'Mleczarnia',
  kcal: 51,
  proteinG: 3.4,
  fatG: 2,
  carbsG: 4.7,
  fiberG: null,
  sugarsG: 4.7,
  satFatG: 1.2,
  saltG: 0.1,
  servingG: 420,
);
const _none = Macros(kcal: 0, proteinG: 0, fatG: 0, carbsG: 0, fiberG: 0, sugarsG: 0, satFatG: 0, saltG: 0);

Map<String, Object?> _lookup(BarcodeOutcome outcome, {Food? food, BarcodeProduct? product}) =>
    BarcodeLookup(barcode: _code, outcome: outcome, food: food, product: product).toJson();

void main() {
  setUpAll(prepare);

  Future<Phone> scanner(WidgetTester tester, {Object? answer, List<Food> recent = const [], bool camera = true}) async {
    final today = dateOf(DateTime.now().subtract(const Duration(hours: 3)));
    final phone = await openAt(tester, '/nutrition', {
      for (final back in [0, 1])
        'GET /api/v1/nutrition/days/${addDays(today, -back)}': NutritionDay(
          date: addDays(today, -back),
          entries: const [],
          totals: _none,
          targets: null,
        ).toJson(),
      'GET /api/v1/foods': FoodList(items: recent).toJson(),
      'GET /api/v1/foods/barcode/$_code': answer,
    });
    phone.camera.allows = camera;
    await tap(tester, find.text(t('nutrition.addTo.lunch')));
    await tap(tester, find.text(t('scan.open')));
    return phone;
  }

  Future<void> see(WidgetTester tester, Phone phone, String code) async {
    phone.camera.see(code);
    await settle(tester);
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pump(const Duration(milliseconds: 400));
  }

  Iterable<String> asked(Phone phone) => phone.server.log.where((line) => line.contains('/barcode/'));

  testWidgets('a product saved before is one look away from its amount', (tester) async {
    final phone = await scanner(tester, answer: _lookup(BarcodeOutcome.own, food: _kefir));
    // A glimpse that does not add up asks nobody.
    await see(tester, phone, '5902057001749');
    expect(asked(phone), isEmpty);
    expect(phone.camera.isOn, isTrue);

    phone.camera.see(_code);
    await see(tester, phone, _code);
    expect(asked(phone), hasLength(1), reason: 'the packet is still in view, and is looked up once');
    expect(find.text(t('nutrition.add.amountTitle')), findsOneWidget);
    expect(find.widgetWithText(TextField, '420'), findsOneWidget);
    expect(find.text(t('scan.title')), findsNothing);
    await close(tester, phone);
  });

  testWidgets('a product from Open Food Facts is looked over, saved with its code, and weighed', (tester) async {
    final phone = await scanner(tester, answer: _lookup(BarcodeOutcome.found, product: _known));
    phone.server.answers['PUT /api/v1/foods/*'] = _kefir.toJson();
    await see(tester, phone, _code);
    expect(find.text(t('scan.checkLead')), findsOneWidget);
    expect(find.textContaining('Open Food Facts'), findsOneWidget, reason: 'the source is named');
    expect(phone.camera.isOn, isFalse, reason: 'the camera rests under the form');
    await tester.enterText(find.widgetWithText(TextField, '51'), '52');
    await tap(tester, find.text(t('nutrition.custom.save')));
    final sent = jsonDecode(phone.server.requests.lastWhere((request) => request.method == 'PUT').body) as Map<String, dynamic>;
    expect(sent, containsPair('barcode', _code));
    expect(sent, containsPair('kcal', 52));
    expect(sent, containsPair('servingLabel', 'porcja'));
    expect(find.text(t('nutrition.add.amountTitle')), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('a form closed without saving leads back, and the camera waits to be asked', (tester) async {
    final phone = await scanner(tester, answer: _lookup(BarcodeOutcome.found, product: _known));
    await see(tester, phone, _code);
    await tap(tester, find.text(t('nutrition.add.back')));
    expect(phone.camera.isOn, isFalse);
    expect(find.widgetWithText(Btn, t('scan.check')), findsOneWidget);
    await tap(tester, find.text(t('scan.again')));
    expect(phone.camera.isOn, isTrue);
    await close(tester, phone);
  });

  testWidgets('an unknown product is typed in from the label, with its code', (tester) async {
    for (final outcome in [BarcodeOutcome.unknown, BarcodeOutcome.unavailable, BarcodeOutcome.disabled]) {
      final phone = await scanner(tester, answer: _lookup(outcome));
      await see(tester, phone, _code);
      expect(find.text(t('scan.outcomes.${outcome.wire}')), findsOneWidget);
      await tap(tester, find.text(t('scan.fromLabel')));
      expect(find.text(t('nutrition.custom.lead')), findsOneWidget);
      expect(find.text(t('scan.kept', {'barcode': _code})), findsOneWidget);
      await close(tester, phone);
    }
  });

  testWidgets('without the camera the digits are typed', (tester) async {
    final phone = await scanner(tester, answer: _lookup(BarcodeOutcome.own, food: _kefir), camera: false);
    expect(find.text(t('scan.denied')), findsOneWidget);
    expect(phone.camera.isOn, isFalse);
    await tap(tester, find.text(t('scan.settings')));
    expect(phone.camera.settingsOpened, 1);

    // The answer was changed in the settings of the phone.
    phone.camera.allows = true;
    phone.container.read(resumedProvider.notifier).state++;
    await settle(tester);
    expect(phone.camera.isOn, isTrue);
    phone.camera.fail();
    await settle(tester);
    expect(find.text(t('scan.failed')), findsOneWidget);

    final field = find.byType(TextField).last;
    await tester.enterText(field, '5902057001749');
    await tap(tester, find.text(t('scan.find')));
    expect(find.text(t('scan.invalid')), findsOneWidget);
    await tester.enterText(field, '5 902057 001748');
    await tap(tester, find.text(t('scan.find')));
    expect(find.text(t('nutrition.add.amountTitle')), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('without a connection it knows what was eaten lately, and says so about the rest', (tester) async {
    final phone = await scanner(tester, recent: [_kefir]);
    phone.server.online = false;
    await see(tester, phone, '96385074');
    expect(find.text(t('scan.offline')), findsOneWidget);
    await tap(tester, find.text(t('scan.again')));
    await see(tester, phone, _code);
    expect(find.text(t('nutrition.add.amountTitle')), findsOneWidget);

    // A server that refuses is not a missing connection.
    phone.server.online = true;
    phone.server.answers['GET /api/v1/foods/barcode/$_code'] = (http.Request _) => FakeServer.problem(500, 'internal_error');
    expect(() => phone.container.read(nutritionProvider).byBarcode(_code), throwsA(anything));
    await settle(tester);
    await close(tester, phone);
  });
}
