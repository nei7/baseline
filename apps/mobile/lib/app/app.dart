import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../widgets/overlays.dart';
import 'alarms.dart';
import 'providers.dart';
import 'reloading.dart';
import 'router.dart';
import 'theme.dart';

class BaselineApp extends ConsumerStatefulWidget {
  const BaselineApp({super.key});

  @override
  ConsumerState<BaselineApp> createState() => _BaselineAppState();
}

class _BaselineAppState extends ConsumerState<BaselineApp> {
  late final AppLifecycleListener _lifecycle;

  @override
  void initState() {
    super.initState();
    // Opening the app, coming back to it and hearing from the server again are the moments worth
    // trying to send what waits.
    _lifecycle = AppLifecycleListener(onResume: _comeBack, onHide: () => unawaited(ref.read(timerBookProvider).handOver()));
    unawaited(ref.read(alarmsProvider).start(openPath));
    ref.read(apiProvider).onBackOnline = () {
      unawaited(_askWhoIsIn());
      unawaited(ref.read(outboxProvider).retryNow());
    };
    unawaited(Future(_askWhoIsIn));
  }

  Future<void> _askWhoIsIn() async {
    final session = ref.read(sessionProvider);
    try {
      await session.refresh();
    } on Object {
      // Nobody is known and the server said nothing of use: the login screen says what is wrong.
    }
  }

  void _comeBack() {
    unawaited(ref.read(timerBookProvider).takeBack());
    unawaited(_askWhoIsIn());
    unawaited(ref.read(outboxProvider).retryNow());
    ref.read(resumedProvider.notifier).state++;
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp.router(
    title: 'Baseline',
    debugShowCheckedModeBanner: false,
    scaffoldMessengerKey: messengerKey,
    theme: appTheme(Brightness.light),
    darkTheme: appTheme(Brightness.dark),
    themeMode: ref.watch(deviceProvider.select((device) => device.theme)),
    locale: const Locale('pl'),
    supportedLocales: const [Locale('pl')],
    localizationsDelegates: GlobalMaterialLocalizations.delegates,
    routerConfig: ref.watch(routerProvider),
  );
}
