import 'dart:async';
import 'dart:io';

import 'package:baseline/api/api_client.dart';
import 'package:baseline/app/alarms.dart';
import 'package:baseline/app/app.dart';
import 'package:baseline/app/camera.dart';
import 'package:baseline/app/health.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/session.dart';
import 'package:baseline/app/strap.dart';
import 'package:baseline/app/usage.dart';
import 'package:baseline/domain/content.dart';
import 'package:baseline/domain/nights.dart';
import 'package:baseline/domain/signals.dart';
import 'package:baseline/features/nights/night_sync.dart';
import 'package:baseline/features/nights/strap_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:intl/date_symbol_data_local.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:timezone/data/latest_all.dart' as zones;

import 'fake_server.dart';
import 'fake_strap.dart';
import 'fake_usage.dart';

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

/// What the alarms were asked for. Like Android, it keeps the plan of each group as it was last
/// given, and what was tapped until it is taken in.
class SpyAlarms extends NoAlarms {
  SpyAlarms();

  final Map<String, List<PhoneNotice>> _plans = {};
  final Map<String, Set<int>> _staying = {};

  /// How many times each group was planned.
  final Map<String, int> planned = {};

  /// Those shown at once, apart from every group.
  final List<PhoneNotice> shown = [];

  List<PhoneNotice> of(String group) => _plans[group] ?? const [];
  List<PhoneNotice> get reminders => of(remindersGroup);
  List<PhoneNotice> get workout => of(workoutGroup);
  List<PhoneNotice> get kitchen => of(kitchenGroup);

  /// The numbers of the reminders that were to stay on the screen.
  Set<int> get staying => _staying[remindersGroup] ?? const {};

  @override
  Future<bool> allowed() async => true;
  @override
  Future<void> keep(String group, List<PhoneNotice> notices, {Set<int> stay = const {}}) async {
    _plans[group] = notices;
    _staying[group] = stay;
    planned[group] = (planned[group] ?? 0) + 1;
  }

  @override
  Future<void> show(PhoneNotice notice) async => shown.add(notice);

  /// The moments Dart asked to be woken at, by group, as last given.
  final Map<String, List<DateTime>> wakes = {};
  @override
  Future<void> wakeAt(String group, List<DateTime> moments, {bool exact = false}) async => wakes[group] = moments;

  /// What the notification "now" was given, and the lines of the buttons that were tapped.
  List<NowFrame> now = const [];
  final List<String> ticked = [];
  @override
  Future<void> keepNow(List<NowFrame> frames) async => now = frames;
  @override
  Future<List<String>> ticks() async => [...ticked];
  @override
  Future<void> tookIn(String tick) async => ticked.remove(tick);
  @override
  Future<void> forget() async {
    _plans.clear();
    _staying.clear();
    wakes.clear();
    now = const [];
    ticked.clear();
  }

  /// A tap on the button that says [label], under a planned notification or in the notification
  /// "now": Android writes its line down. Fails when no button says so.
  void press(String label) => ticked.add(
    [
      for (final frame in now.where((frame) => !frame.at.isAfter(DateTime.now())).toList().reversed.take(1)) ...frame.buttons,
      for (final notice in _plans.values.expand((plan) => plan)) ...[
        ...notice.buttons,
        ...?notice.scale?.steps.map((step) => (label: step.name, tick: step.tick)),
      ],
    ].firstWhere((button) => button.label == label).tick,
  );
}

/// A camera in front of which the test holds the codes. Like the real one, it reads only while it is on the screen.
class FakeCamera implements BarcodeCamera {
  bool allows = true;
  bool light = false;
  int settingsOpened = 0;
  ValueChanged<String>? _onCode;
  VoidCallback? _onFailed;

  bool get isOn => find.byKey(const Key('camera')).evaluate().isNotEmpty;
  void see(String code) => _onCode!(code);
  void fail() => _onFailed!();

  @override
  Future<bool> allowed() async => allows;
  @override
  Future<bool> ask() async => allows;
  @override
  Future<void> openSettings() async => settingsOpened++;
  @override
  Widget view({required ValueChanged<String> onCode, required VoidCallback onFailed, required bool light}) {
    _onCode = onCode;
    _onFailed = onFailed;
    this.light = light;
    return const SizedBox.expand(key: Key('camera'));
  }
}

/// Where the person puts a file, and where they choose one: the test says whether they do, and sees
/// what was in it.
class FakeFiles extends FilePickerPlatform {
  bool agrees = true;
  final Map<String, Uint8List> saved = {};

  /// What they choose. null: they change their mind.
  Uint8List? chosen;

  @override
  Future<PlatformFile?> pickFile({
    String? dialogTitle,
    String? initialDirectory,
    FileType type = FileType.any,
    List<String>? allowedExtensions,
    Function(FilePickerStatus)? onFileLoading,
    int compressionQuality = 0,
    AndroidOptions androidOptions = const AndroidOptions(),
    DarwinOptions darwinOptions = const DarwinOptions(),
    WindowsOptions windowsOptions = const WindowsOptions(),
    LinuxOptions linuxOptions = const LinuxOptions(),
    WebOptions webOptions = const WebOptions(),
  }) async => switch (chosen) {
    final bytes? => _ChosenFile(bytes),
    null => null,
  };

  @override
  Future<void> clearTemporaryFiles() async {}

  @override
  Future<Uri?> saveFile({
    required String fileName,
    required Uint8List bytes,
    required String mimeType,
    String? dialogTitle,
    String? initialDirectory,
    List<String>? allowedExtensions,
    Function(FilePickerStatus)? onFileSaving,
    DarwinOptions darwinOptions = const DarwinOptions(),
    WindowsOptions windowsOptions = const WindowsOptions(),
    LinuxOptions linuxOptions = const LinuxOptions(),
    WebOptions webOptions = const WebOptions(),
  }) async {
    if (!agrees) return null;
    saved[fileName] = bytes;
    return Uri.parse('content://files/$fileName');
  }
}

final class _ChosenFile extends PlatformFile {
  _ChosenFile(this._bytes);
  final Uint8List _bytes;
  @override
  Future<Uint8List> readAsBytes() async => _bytes;
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// Health Connect with the nights the test puts in it.
class FakeHealth implements HealthStore {
  bool exists = true;

  /// What the person answers when asked, and what Android lets the app do now.
  bool agrees = true;
  bool allows = false;
  bool fails = false;
  int asked = 0;

  /// Steps and the pulse, when Android lets the app read them.
  final Set<HealthKind> allowsMore = {};
  SignalRecords signalRecords = const SignalRecords();

  /// From which moments steps and the pulse were read, each time.
  final List<(DateTime?, DateTime?)> signalReads = [];

  /// The same about reading while the app is closed; null on an Android that cannot do it.
  bool agreesWhileClosed = true;
  bool? allowsWhileClosed = false;

  /// Whether Android sees to it every hour, and what it calls in the open app then.
  bool hourly = false;
  late Future<void> Function() onHour;
  HealthRecords records = const HealthRecords();

  /// Between which moments it was read, each time.
  final List<(DateTime, DateTime)> reads = [];
  int settingsOpened = 0;

  @override
  void start(Future<void> Function() onHour) => this.onHour = onHour;
  @override
  Future<bool> available() async => exists;
  @override
  Future<bool> allowed([HealthKind kind = HealthKind.sleep]) async => kind == HealthKind.sleep ? allows : allowsMore.contains(kind);
  @override
  Future<bool> ask([HealthKind kind = HealthKind.sleep]) async {
    asked++;
    if (agrees) await askWhileClosed();
    if (kind == HealthKind.sleep) return allows = agrees;
    if (agrees) allowsMore.add(kind);
    return agrees;
  }

  @override
  Future<bool?> allowedWhileClosed() async => allowsWhileClosed;
  @override
  Future<bool> askWhileClosed() async {
    if (allowsWhileClosed != null) allowsWhileClosed = agreesWhileClosed;
    return allowsWhileClosed ?? false;
  }

  @override
  Future<void> syncHourly({required bool on}) async => hourly = on;

  /// How many times the app asked to go on although the person left it.
  int wentOn = 0;
  @override
  Future<void> syncOn() async => wentOn++;

  @override
  Future<void> openSettings() async => settingsOpened++;
  @override
  Future<HealthRecords> read(DateTime from, DateTime to) async {
    reads.add((from, to));
    if (fails) throw PlatformException(code: 'unreadable');
    return records;
  }

  @override
  Future<SignalRecords> signals({required DateTime to, DateTime? stepsFrom, DateTime? heartFrom}) async {
    signalReads.add((stepsFrom, heartFrom));
    if (fails) throw PlatformException(code: 'unreadable');
    return SignalRecords(
      steps: stepsFrom == null ? const [] : signalRecords.steps,
      heart: heartFrom == null ? const {} : signalRecords.heart,
      apps: signalRecords.apps,
    );
  }
}

/// A phone on which Ala is logged in, with nothing kept on it.
class Phone {
  Phone._(this.server, this._secrets, this._settings, this.alarms, this.camera, this.health, this.usage, this.strap, this.container);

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
    final camera = FakeCamera();
    final health = FakeHealth();
    final usage = FakeUsage();
    final strap = FakeStrap();
    final settings = LocalDb.inMemory();
    return Phone._(
      server,
      secrets,
      settings,
      alarms,
      camera,
      health,
      usage,
      strap,
      _containerFor(session, DeviceSettings(settings), alarms, camera, health, usage, strap),
    );
  }

  static ProviderContainer _containerFor(
    Session session,
    DeviceSettings device,
    Alarms alarms,
    BarcodeCamera camera,
    HealthStore health,
    UsageStore usage,
    StrapRadio strap,
  ) => ProviderContainer(
    overrides: [
      sessionProvider.overrideWith((_) => session),
      contentProvider.overrideWithValue(content),
      deviceProvider.overrideWith((_) => device),
      alarmsProvider.overrideWithValue(alarms),
      cameraProvider.overrideWithValue(camera),
      healthProvider.overrideWithValue(health),
      usageProvider.overrideWithValue(usage),
      strapRadioProvider.overrideWithValue(strap),
      strapPaceProvider.overrideWithValue(quick),
    ],
  );

  final FakeServer server;
  final MemorySecrets _secrets;
  final LocalDb _settings;
  final SpyAlarms alarms;
  final FakeCamera camera;
  final FakeHealth health;
  final FakeUsage usage;
  final FakeStrap strap;
  ProviderContainer container;

  /// Closes the app as Android does it, and opens it again: what was only in memory is gone.
  Future<void> restart() async {
    container.dispose();
    final session = Session(Api(server.client), _secrets);
    await session.restore();
    final device = DeviceSettings(_settings);
    await device.load();
    container = _containerFor(session, device, alarms, camera, health, usage, strap);
  }

  /// What Android starts about every hour while the app is closed.
  Future<void> whileClosed() => syncWhileClosed(server.client, _secrets, _settings, health, usage, strap, alarms, pace: quick);

  Widget get app => UncontrolledProviderScope(container: container, child: const BaselineApp());
}

/// The app with the screen at [path] open, on a phone tall enough to hold all of it.
Future<Phone> openAt(WidgetTester tester, String path, Map<String, Object?> answers) async {
  tester.view.physicalSize = const Size(1080, 6000);
  tester.view.devicePixelRatio = 2.625;
  addTearDown(tester.view.reset);
  final phone = (await tester.runAsync(() => Phone.start(answers)))!;
  await tester.pumpWidget(phone.app);
  await settle(tester);
  phone.container.read(routerProvider).go(path);
  await settle(tester);
  return phone;
}

/// Starts something outside the screen. It may wait for what the screen began, so it is not awaited here.
Future<void> begin(WidgetTester tester, Future<void> Function() what) async {
  await tester.runAsync(() async => unawaited(what()));
  await settle(tester);
}

Future<void> tap(WidgetTester tester, Finder finder) async {
  await tester.tap(finder);
  await settle(tester);
  await tester.pump(const Duration(milliseconds: 400));
  await tester.pump(const Duration(milliseconds: 400));
}

Future<void> close(WidgetTester tester, Phone phone) async {
  await tester.pumpWidget(const SizedBox());
  await tester.runAsync(() async => phone.container.dispose());
}
