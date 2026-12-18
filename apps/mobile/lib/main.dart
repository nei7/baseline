import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:http/http.dart' as http;
import 'package:intl/date_symbol_data_local.dart';
import 'package:timezone/data/latest_all.dart' as zones;

import 'api/api_client.dart';
import 'app/alarms.dart';
import 'app/app.dart';
import 'app/camera.dart';
import 'app/providers.dart';
import 'app/session.dart';
import 'domain/content.dart';
import 'i18n/texts.dart';
import 'offline/local_db.dart';

/// The address the login screen starts with, set when the app is built.
const _server = String.fromEnvironment('BASELINE_URL');

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(await baseline(http.Client(), KeystoreSecrets(), LocalDb('baseline-device.db'), alarms: PhoneAlarms(), camera: const PhoneCamera()));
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
}) async {
  zones.initializeTimeZones();
  await initializeDateFormatting('pl');
  texts = await Texts.load();
  final content = await Content.load();
  final session = Session(Api(client), secrets, firstServer: serverAddress(server) ?? '');
  final device = DeviceSettings(deviceDb);
  await (session.restore(), device.load()).wait;
  return ProviderScope(
    overrides: [
      sessionProvider.overrideWith((_) => session),
      contentProvider.overrideWithValue(content),
      deviceProvider.overrideWith((_) => device),
      alarmsProvider.overrideWithValue(alarms),
      cameraProvider.overrideWithValue(camera),
    ],
    child: const BaselineApp(),
  );
}
