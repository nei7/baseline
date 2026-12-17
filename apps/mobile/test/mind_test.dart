import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/theme.dart';
import 'package:baseline/features/mind/mind_store.dart';
import 'package:baseline/features/mind/questionnaire_page.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';

const _plan = SafetyPlan(
  warningSigns: ['Nie śpię'],
  coping: [],
  distractions: [],
  supporters: [SafetyPlanContact(name: 'Ola', phone: '600 100 200')],
  professionals: [],
  safePlace: [],
  reasons: [],
  updatedAt: '2026-12-01T08:00:00.000Z',
);

Map<String, Object?> _answers() => {
  'GET /api/v1/journal': {'items': <Object>[]},
  'GET /api/v1/checkins': {'items': <Object>[]},
  'GET /api/v1/questionnaires/phq9/responses': {'items': <Object>[]},
  'GET /api/v1/questionnaires/gad7/responses': {'items': <Object>[]},
  'GET /api/v1/safety-plan': {'plan': _plan.toJson()},
};

const _areas = {'level': 1, 'xp': 0, 'xpIntoLevel': 0, 'xpForNext': 100};

void main() {
  setUpAll(prepare);

  Future<Phone> open(WidgetTester tester, Map<String, Object?> answers, Widget? page) async {
    tester.view.physicalSize = const Size(1080, 14000);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    final phone = (await tester.runAsync(() => Phone.start(answers)))!;
    await tester.pumpWidget(
      page == null
          ? phone.app
          : UncontrolledProviderScope(
              container: phone.container,
              child: MaterialApp(
                theme: appTheme(Brightness.light),
                home: Scaffold(body: page),
              ),
            ),
    );
    await settle(tester);
    return phone;
  }

  Future<void> close(WidgetTester tester, Phone phone) async {
    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() async => phone.container.dispose());
  }

  /// "Wcale" to everything, and "Kilka dni" to the question about death.
  Future<void> answer(WidgetTester tester) async {
    for (var item = 0; item < 9; item++) {
      await tester.tap(find.text(content.frequencyAnswers[item == 8 ? 1 : 0]).at(item));
      await tester.pump();
    }
    await tester.tap(find.text(t('questionnaires.submit')));
    await settle(tester);
  }

  testWidgets('thoughts of death bring the help lines at the lowest score, and nothing celebrates', (tester) async {
    final phone = await open(tester, {
      ..._answers(),
      'PUT /api/v1/questionnaires/phq9/responses/${_today()}': (http.Request request) => {
        'response': {
          'questionnaire': 'phq9',
          'date': _today(),
          'answers': (jsonDecode(request.body) as Map)['answers'],
          'difficulty': null,
          'score': 1,
          'severity': 'minimal',
          'followUp': true,
          'selfHarm': true,
          'updatedAt': '2026-12-17T08:00:00.000Z',
        },
        'xpGained': 10,
        'progress': {
          'overall': _areas,
          'areas': {'strength': _areas, 'nutrition': _areas, 'mind': _areas, 'organisation': _areas},
        },
      },
    }, const QuestionnairePage('phq9'));
    for (final (index, item) in content.questionnaire(QuestionnaireId.phq9).items.indexed) {
      expect(find.text('${index + 1}. $item'), findsOneWidget);
    }
    await answer(tester);
    expect(find.text(t('questionnaires.selfHarmTitle')), findsOneWidget);
    for (final line in content.crisis.lines) {
      expect(find.text(t('help.call', {'number': line.phoneLabel})), findsOneWidget);
    }
    expect(find.textContaining('XP'), findsNothing);
    await close(tester, phone);
  });

  testWidgets('the help does not wait for a connection', (tester) async {
    final phone = await open(tester, _answers(), const QuestionnairePage('phq9'));
    phone.server.online = false;
    await answer(tester);
    expect(find.text(t('questionnaires.selfHarmTitle')), findsOneWidget);
    expect(find.text(t('help.call', {'number': content.crisis.emergencyNumber})), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('leaving a half-written entry asks first', (tester) async {
    final phone = await open(tester, _answers(), null);
    final router = phone.container.read(routerProvider);
    router.go('/mind');
    await settle(tester);
    openPath('/mind/journal/new?kind=free');
    await settle(tester);
    await tester.pump(const Duration(seconds: 1));
    await tester.enterText(find.byType(TextField).first, 'Dziś było');
    await tester.pump();

    router.go('/plan');
    await settle(tester);
    await tester.pump(const Duration(seconds: 1));
    expect(find.text(t('unsaved.title')), findsOneWidget);
    await tester.tap(find.text(t('common.cancel')));
    await settle(tester);
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Dziś było'), findsOneWidget);

    router.go('/plan');
    await settle(tester);
    await tester.tap(find.text(t('unsaved.leave')));
    await settle(tester);
    await tester.pump(const Duration(seconds: 1));
    expect(router.state.uri.path, '/plan');
    await close(tester, phone);
  });

  test('the safety plan opens without a connection; the journal leaves nothing behind once sent', () async {
    final phone = await Phone.start(_answers());
    final store = phone.container.read(mindProvider);
    await store.load();
    await store.loadPlan();
    const input = JournalEntryInput(date: '2026-12-17', kind: JournalKind.free, title: null, body: 'Tylko dla mnie', answers: {});
    phone.server.answers['PUT /api/v1/journal/entry'] = {'ok': true};
    expect(await store.saveEntry('entry', input), isTrue);
    final db = phone.container.read(localDbProvider);
    expect(await db.all(), isEmpty);

    phone.server.online = false;
    await phone.restart();
    final again = phone.container.read(mindProvider);
    await again.load();
    await again.loadPlan();
    expect(again.plan?.supporters.single.phone, '600 100 200');
    expect(again.entries, isEmpty);
    expect(again.errorKey, isNotNull);
    phone.container.dispose();
  });
}

String _today() => DateTime.now().subtract(const Duration(hours: 3)).toIso8601String().substring(0, 10);
