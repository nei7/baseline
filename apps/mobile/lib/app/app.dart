import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../features/assistant/assistant_store.dart';
import '../features/nights/nights_store.dart';
import '../features/nights/signals_store.dart';
import '../features/nights/strap_store.dart';
import '../features/reminders/reminder_keeper.dart';
import '../features/reminders/week_ready.dart';
import '../features/screen/screen_store.dart';
import '../features/training/workout_notice.dart';
import '../widgets/overlays.dart';
import 'alarms.dart';
import 'health.dart';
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
    _lifecycle = AppLifecycleListener(onResume: _comeBack, onHide: _leaveScreen);
    unawaited(ref.read(alarmsProvider).start(openPath, onTicked: _takeTicks));
    ref.read(healthProvider).start(_syncNights);
    ref.read(apiProvider).onBackOnline = () {
      unawaited(_askWhoIsIn());
      unawaited(ref.read(outboxProvider).retryNow());
    };
    unawaited(Future(_askWhoIsIn));
    ref.listenManual(userIdProvider, (before, now) {
      if (now != null) unawaited(Future(_refreshReminders));
      if (now != null) unawaited(Future(_followWorkout));
      if (now != null) unawaited(Future(_askOfAssistant));
      if (now != null) unawaited(Future(_visitStrap));
      if (now != null) unawaited(Future(_sendScreen));
      if (before != null && now == null) {
        unawaited(ref.read(alarmsProvider).forget());
        unawaited(ref.read(healthProvider).syncHourly(on: false));
      }
    }, fireImmediately: true);
  }

  /// Nothing to do for a person who is not logged in: what was tapped went with the notifications.
  Future<void> _takeTicks() async {
    if (mounted && ref.read(userIdProvider) != null) await ref.read(reminderKeeperProvider).takeTicks();
    // Android asks at the end of a timed set too, and at the moments the review of the week may be written.
    await _followWorkout();
    if (mounted && ref.read(userIdProvider) != null) await ref.read(weekReadyProvider).refresh();
  }

  /// The notification of a workout is there from the start: the app may be left on any screen.
  Future<void> _followWorkout() async {
    if (mounted && ref.read(userIdProvider) != null) await ref.read(workoutNoticeProvider).catchUp();
  }

  /// Whether the server has an assistant, and whether the review it writes by itself on Monday is there.
  Future<void> _askOfAssistant() async {
    if (mounted && ref.read(userIdProvider) != null) await ref.read(assistantProvider).loadState();
    if (mounted && ref.read(userIdProvider) != null) await ref.read(weekReadyProvider).refresh();
  }

  /// Opening the app is when somebody wants to see how they slept, and how much they walked.
  Future<void> _visitStrap() async {
    if (mounted && ref.read(userIdProvider) != null) await ref.read(strapProvider).visit();
    if (mounted && ref.read(userIdProvider) != null) await ref.read(signalsProvider).loadAnew();
  }

  /// How the phone itself was used goes to the server at the same moments. It is short work, and
  /// does not wait for the strap.
  Future<void> _sendScreen() async {
    if (mounted && ref.read(userIdProvider) != null) await ref.read(screenProvider).load();
  }

  /// The app may lie behind others for days without being closed.
  Future<void> _syncNights() async {
    await _sendScreen();
    await _visitStrap();
    if (mounted && ref.read(userIdProvider) != null) await ref.read(nightsProvider).loadAnew();
  }

  Future<void> _refreshReminders() async {
    // Also with reminders off: a tap on a button of a timer may be waiting.
    if (mounted && ref.read(userIdProvider) != null) await ref.read(reminderKeeperProvider).refresh();
  }

  void _leaveScreen() {
    unawaited(ref.read(timerBookProvider).leave());
    if (ref.exists(reminderKeeperProvider)) unawaited(ref.read(reminderKeeperProvider).planNow());
    if (ref.exists(strapProvider) && ref.read(strapProvider).visiting) unawaited(ref.read(healthProvider).syncOn());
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
    unawaited(ref.read(timerBookProvider).comeBack());
    unawaited(_askWhoIsIn());
    unawaited(ref.read(outboxProvider).retryNow());
    unawaited(_refreshReminders());
    unawaited(_askOfAssistant());
    unawaited(_visitStrap());
    unawaited(_sendScreen());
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
