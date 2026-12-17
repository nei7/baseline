import 'dart:io';

import 'package:baseline/api/api_client.dart';
import 'package:baseline/app/alarms.dart';
import 'package:baseline/app/app.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/session.dart';
import 'package:baseline/domain/content.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:intl/date_symbol_data_local.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:timezone/data/latest_all.dart' as zones;

import 'fake_server.dart';

late Content content;

/// For `setUpAll` of the tests that need more than one function.
Future<void> prepare() async {
  TestWidgetsFlutterBinding.ensureInitialized();
  sqfliteFfiInit();
  databaseFactory = databaseFactoryFfiNoIsolate;
  await databaseFactory.setDatabasesPath((await Directory.systemTemp.createTemp('baseline-test')).path);
  zones.initializeTimeZones();
  await initializeDateFormatting('pl');
  texts = await Texts.load();
  content = await Content.load();
}

/// Lets what was started (the database, an answer of the server) come to its end and be drawn.
/// Whatever touches the database outside a build has to start inside `tester.runAsync`.
Future<void> settle(WidgetTester tester) async {
  for (var round = 0; round < 10; round++) {
    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 10)));
    await tester.pump(const Duration(milliseconds: 10));
  }
}

/// What the alarms were asked for.
class SpyAlarms extends NoAlarms {
  SpyAlarms();
  final List<Ring> rings = [];
  final Map<int, Ring> reminders = {};
  final List<int> cancelled = [];
  @override
  Future<bool> allowed() async => true;
  @override
  Future<void> ring(Ring ring, {bool untilHeard = false}) async => rings.add(ring);
  @override
  Future<void> remind(Ring ring) async => reminders[ring.id] = ring;
  @override
  Future<void> cancel(int id) async {
    cancelled.add(id);
    reminders.remove(id);
  }

  @override
  Future<Set<int>> planned() async => {...reminders.keys};
}

/// A phone on which Ala is logged in, with nothing kept on it.
class Phone {
  Phone._(this.server, this._secrets, this.alarms, this.container);

  static Future<Phone> start(Map<String, Object?> answers) async {
    await LocalDb.deleteFor(ala.user.id);
    final server = FakeServer({
      'GET /api/v1/me': ala.toJson(),
      'POST /api/auth/sign-in/email': (http.Request _) => http.Response('{}', 200, headers: {'set-auth-token': 'one'}),
      ...answers,
    });
    final secrets = MemorySecrets();
    final session = Session(Api(server.client), secrets);
    await session.signIn('https://baseline.example.com', 'ala@example.test', 'secret');
    final alarms = SpyAlarms();
    return Phone._(server, secrets, alarms, _containerFor(session, alarms));
  }

  static ProviderContainer _containerFor(Session session, Alarms alarms) => ProviderContainer(
    overrides: [
      sessionProvider.overrideWith((_) => session),
      contentProvider.overrideWithValue(content),
      deviceProvider.overrideWith((_) => DeviceSettings(LocalDb.inMemory())),
      alarmsProvider.overrideWithValue(alarms),
    ],
  );

  final FakeServer server;
  final MemorySecrets _secrets;
  final SpyAlarms alarms;
  ProviderContainer container;

  /// Closes the app as Android does it, and opens it again: what was only in memory is gone.
  Future<void> restart() async {
    container.dispose();
    final session = Session(Api(server.client), _secrets);
    await session.restore();
    container = _containerFor(session, alarms);
  }

  Widget get app => UncontrolledProviderScope(container: container, child: const BaselineApp());
}
