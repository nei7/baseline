import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/features/today/today_page.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';

void main() {
  setUpAll(prepare);

  testWidgets('logging out leads from under the tabs to the login screen', (tester) async {
    final phone = await openAt(tester, '/settings', {'POST /api/auth/sign-out': <String, Object?>{}});
    expect(find.byType(NavigationBar), findsOneWidget);

    await begin(tester, phone.container.read(sessionProvider).signOut);
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text(t('auth.login.email')), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
    await close(tester, phone);
  });

  testWidgets('an address no screen has leads to the day', (tester) async {
    final phone = await openAt(tester, '/settings', const {});
    // What the notifications of 0.6.0 carried, and Flutter took for a link.
    phone.container.read(routerProvider).go('baseline://open/1');
    await settle(tester);
    expect(tester.takeException(), isNull);
    expect(find.byType(TodayPage), findsOneWidget);
    await close(tester, phone);
  });
}
