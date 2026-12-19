import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/features/mind/mind_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';

Map<String, Object?> _answers() => {
  'GET /api/v1/journal': {'items': <Object>[]},
  'GET /api/v1/checkins': {'items': <Object>[]},
};

void main() {
  setUpAll(prepare);

  testWidgets('leaving a half-written entry asks first', (tester) async {
    final phone = await openAt(tester, '/mind', _answers());
    final router = phone.container.read(routerProvider);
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

  test('the journal leaves nothing behind once sent', () async {
    final phone = await Phone.start(_answers());
    final store = phone.container.read(mindProvider);
    await store.load();
    const input = JournalEntryInput(date: '2026-12-17', kind: JournalKind.free, title: null, body: 'Tylko dla mnie', answers: {});
    phone.server.answers['PUT /api/v1/journal/entry'] = {'ok': true};
    expect(await store.saveEntry('entry', input), isTrue);
    final db = phone.container.read(localDbProvider);
    expect(await db.all(), isEmpty);

    phone.server.online = false;
    await phone.restart();
    final again = phone.container.read(mindProvider);
    await again.load();
    expect(again.entries, isEmpty);
    expect(again.errorKey, isNotNull);
    phone.container.dispose();
  });

  test('a safety plan kept by an older version of the app goes from the phone', () async {
    final phone = await Phone.start(_answers());
    final db = phone.container.read(localDbProvider);
    await db.write('mind:safety-plan', {'plan': null});
    await phone.container.read(mindProvider).load();
    expect(await db.readLast('mind:', (value) => value), isNull);
    phone.container.dispose();
  });
}
