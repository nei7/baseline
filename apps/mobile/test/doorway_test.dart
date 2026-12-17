import 'package:baseline/api/api_client.dart';
import 'package:baseline/app/app.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/session.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';
import 'support/fake_server.dart';

void main() {
  setUpAll(prepare);

  testWidgets('help opens before logging in, and the back key of the phone leads out of it', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    final server = FakeServer({});
    final container = ProviderContainer(
      overrides: [
        sessionProvider.overrideWith((_) => Session(Api(server.client), MemorySecrets(), firstServer: 'https://baseline.example.com')),
        contentProvider.overrideWithValue(content),
        deviceProvider.overrideWith((_) => DeviceSettings(LocalDb.inMemory())),
      ],
    );
    await tester.pumpWidget(UncontrolledProviderScope(container: container, child: const BaselineApp()));
    await settle(tester);
    expect(find.text(t('auth.login.email')), findsOneWidget);

    await tap(tester, find.text(t('nav.help')));
    expect(find.text(t('help.call', {'number': content.crisis.emergencyNumber})), findsOneWidget);

    await tester.binding.handlePopRoute();
    await settle(tester);
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text(t('auth.login.email')), findsOneWidget, reason: 'back on the login screen');

    await tap(tester, find.text(t('nav.help')));
    await tap(tester, find.byTooltip(t('common.back')));
    expect(find.text(t('auth.login.email')), findsOneWidget, reason: 'the arrow on the screen does the same');

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() async => container.dispose());
  });
}
