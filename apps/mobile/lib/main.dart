import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:intl/date_symbol_data_local.dart';
import 'package:timezone/data/latest_all.dart' as zones;

import 'api/api_client.dart';
import 'app/alarms.dart';
import 'app/app.dart';
import 'app/camera.dart';
import 'app/health.dart';
import 'app/providers.dart';
import 'app/session.dart';
import 'app/strap.dart';
import 'app/usage.dart';
import 'domain/content.dart';
import 'features/assistant/assistant_store.dart';
import 'features/kitchen/kitchen_timers.dart';
import 'features/nights/night_sync.dart';
import 'features/reminders/reminder_keeper.dart';
import 'features/reminders/week_ready.dart';
import 'features/training/workout_notice.dart';
import 'i18n/texts.dart';
import 'offline/local_db.dart';

/// The address the login screen starts with, set when the app is built.
const _server = String.fromEnvironment('BASELINE_URL');

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(
    await baseline(
      http.Client(),
      KeystoreSecrets(),
      LocalDb('baseline-device.db'),
      alarms: PhoneAlarms(),
      camera: const PhoneCamera(),
      health: const PhoneHealth(),
      usage: const PhoneUsage(),
      strap: PhoneStrap(),
    ),
  );
}

/// Runs without a screen, when a button of a notification was tapped and the app is closed, at
/// the moments the review of the week may be written, and when the app was replaced by a newer one
/// (NowReceiver.kt). It has a few seconds: a change goes into the outbox first, then to the server,
/// then the review is looked for, and what changed elsewhere is taken in on the way. The
/// notifications are planned anew.
@pragma('vm:entry-point')
Future<void> tickedOff() async {
  WidgetsFlutterBinding.ensureInitialized();
  DartPluginRegistrant.ensureInitialized();
  final alarms = PhoneAlarms();
  ProviderContainer? running;
  var ticks = 0;
  // Another tick may come while the one before is still being sent: they share the stores.
  Future<ProviderContainer>? starting;
  await alarms.startWithoutScreen(() async {
    ticks++;
    starting ??=
        prepared(
          http.Client(),
          KeystoreSecrets(),
          LocalDb('baseline-device.db'),
          alarms: alarms,
          // Nothing is on the screen: Android shows the timers that count.
        ).then(
          (overrides) =>
              ProviderContainer(overrides: [...overrides, timerBookProvider.overrideWith((ref) => TimerBook(ref.watch(alarmsProvider), away: true))]),
        );
    try {
      final container = running = await starting!;
      // What was tapped first, then what Android may have woken Dart for: the rest can run out of time.
      if (container.read(userIdProvider) != null) await container.read(reminderKeeperProvider).takeTicks();
      if (container.read(userIdProvider) != null) await container.read(workoutNoticeProvider).catchUp();
      if (container.read(userIdProvider) != null) await container.read(weekReadyProvider).refresh();
      if (container.read(userIdProvider) != null) await container.read(reminderKeeperProvider).refresh();
      // Whether the review is still written by itself may have changed in a browser.
      if (container.read(userIdProvider) != null) await container.read(assistantProvider).loadState();
      // The timers too are told to Android again: a version before this one asked another way.
      if (container.read(userIdProvider) != null) await container.read(kitchenTimersProvider).restored;
      // Finished in a browser meanwhile, a workout is shown no more.
      if (container.read(userIdProvider) != null) await container.read(workoutNoticeProvider).catchUp();
      // The session may have ended meanwhile: nothing of the person stays in sight.
      if (container.read(userIdProvider) == null) await alarms.forget();
    } finally {
      if (--ticks == 0) {
        starting = null;
        running?.dispose();
      }
    }
  });
}

/// Runs without a screen, about every hour, when nights are read on this phone and the app is closed
/// (NightsJob.kt): the strap is visited, and what it and other apps have since goes to the server,
/// and so does how the phone itself was used.
@pragma('vm:entry-point')
Future<void> nightsWhileClosed() async {
  WidgetsFlutterBinding.ensureInitialized();
  DartPluginRegistrant.ensureInitialized();
  zones.initializeTimeZones();
  texts = await Texts.load();
  const health = PhoneHealth();
  final strap = PhoneStrap();
  await health.startWithoutScreen(() async {
    final (client, device) = (http.Client(), LocalDb('baseline-device.db'));
    try {
      await syncWhileClosed(client, KeystoreSecrets(), device, health, const PhoneUsage(), strap, PhoneAlarms());
    } finally {
      client.close();
      await device.close();
    }
  });
}

/// The app, ready to show its first screen. What it reaches for outside itself is passed in, which
/// is what makes it testable.
Future<Widget> baseline(
  http.Client client,
  SecretStore secrets,
  LocalDb deviceDb, {
  String server = _server,
  Alarms alarms = const NoAlarms(),
  BarcodeCamera camera = const NoCamera(),
  HealthStore health = const NoHealth(),
  UsageStore usage = const NoUsage(),
  StrapRadio strap = const NoStrap(),
}) async => ProviderScope(
  overrides: await prepared(client, secrets, deviceDb, server: server, alarms: alarms, camera: camera, health: health, usage: usage, strap: strap),
  child: const BaselineApp(),
);

/// What has to be read before anything else can work: the texts, who is logged in, the choices of this phone.
Future<List<Override>> prepared(
  http.Client client,
  SecretStore secrets,
  LocalDb deviceDb, {
  String server = _server,
  Alarms alarms = const NoAlarms(),
  BarcodeCamera camera = const NoCamera(),
  HealthStore health = const NoHealth(),
  UsageStore usage = const NoUsage(),
  StrapRadio strap = const NoStrap(),
}) async {
  zones.initializeTimeZones();
  await initializeDateFormatting('pl');
  texts = await Texts.load();
  final content = await Content.load();
  final session = Session(Api(client), secrets, firstServer: serverAddress(server) ?? '');
  final device = DeviceSettings(deviceDb);
  await (session.restore(), device.load()).wait;
  return [
    sessionProvider.overrideWith((_) => session),
    contentProvider.overrideWithValue(content),
    deviceProvider.overrideWith((_) => device),
    alarmsProvider.overrideWithValue(alarms),
    cameraProvider.overrideWithValue(camera),
    healthProvider.overrideWithValue(health),
    usageProvider.overrideWithValue(usage),
    strapRadioProvider.overrideWithValue(strap),
  ];
}
