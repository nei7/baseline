// The scenarios on an emulator, against a real API (apps/api/scripts/e2e-server.ts): a throwaway
// database, one account and a stand-in for Claude. Run them with `pnpm mobile:e2e`.
import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:baseline/api/api_client.dart';
import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/alarms.dart';
import 'package:baseline/app/app.dart';
import 'package:baseline/app/health.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/session.dart';
import 'package:baseline/app/usage.dart';
import 'package:baseline/domain/content.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/ids.dart';
import 'package:baseline/domain/nights.dart';
import 'package:baseline/domain/notices.dart';
import 'package:baseline/domain/signals.dart';
import 'package:baseline/domain/ticks.dart';
import 'package:baseline/domain/training.dart';
import 'package:baseline/domain/words.dart';
import 'package:baseline/features/assistant/week_text.dart';
import 'package:baseline/features/kitchen/kitchen_timers.dart';
import 'package:baseline/features/kitchen/meal_plan_parts.dart';
import 'package:baseline/features/kitchen/recipe_parts.dart';
import 'package:baseline/features/plan/planner_store.dart';
import 'package:baseline/features/reminders/reminder_keeper.dart';
import 'package:baseline/features/reminders/week_ready.dart';
import 'package:baseline/features/scores/today_cards.dart';
import 'package:baseline/features/screen/screen_store.dart';
import 'package:baseline/features/time/time_page.dart';
import 'package:baseline/features/training/rest_timer.dart';
import 'package:baseline/features/training/training_store.dart';
import 'package:baseline/features/training/workout_page.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/main.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/day_timeline.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:baseline/widgets/night_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';
import 'package:integration_test/integration_test.dart';
import 'package:sqflite/sqflite.dart';

const _server = String.fromEnvironment('BASELINE_URL', defaultValue: 'http://10.0.2.2:8799');
const _email = 'ala@example.test';
const _password = 'correct horse battery staple';

/// Every connection the app opens goes through here: it is written down, and refused while the
/// phone is "offline", as it would be with no signal.
class _Network extends HttpOverrides {
  final Set<String> reached = {};
  final List<Socket> _sockets = [];

  bool get online => _online;
  bool _online = true;

  /// Losing the signal breaks the open connections too. An answer that still came through would
  /// tell the app that the signal is back, and a change could leave the phone after all.
  set online(bool value) {
    _online = value;
    if (value) return;
    for (final socket in _sockets) {
      socket.destroy();
    }
    _sockets.clear();
  }

  @override
  HttpClient createHttpClient(SecurityContext? context) => super.createHttpClient(context)
    ..connectionFactory = (uri, proxyHost, proxyPort) async {
      reached.add('${uri.host}:${uri.port}');
      if (!online) throw const SocketException('No connection (the test is offline)');
      final connecting = await (uri.scheme == 'https' ? SecureSocket.startConnect(uri.host, uri.port) : Socket.startConnect(uri.host, uri.port));
      unawaited(connecting.socket.then((socket) => online ? _sockets.add(socket) : socket.destroy(), onError: (_) {}));
      return connecting;
    };

  /// For the test's own look at the server, which has a signal whatever the phone has.
  HttpClient direct() => super.createHttpClient(null);
}

class _MemorySecrets implements SecretStore {
  String? kept;
  @override
  Future<String?> read() async => kept;
  @override
  Future<void> write(String value) async => kept = value;
}

/// Health Connect with what the app of a strap left in it. Writing there takes another app with
/// another permission, so the scenario has its own.
class _Strap implements HealthStore {
  _Strap(this.records);
  final HealthRecords records;
  bool _allowed = false;

  @override
  void start(Future<void> Function() onHour) {}
  @override
  Future<bool> available() async => true;
  @override
  Future<bool> allowed([HealthKind kind = HealthKind.sleep]) async => kind == HealthKind.sleep && _allowed;
  @override
  Future<bool> ask([HealthKind kind = HealthKind.sleep]) async => _allowed = true;
  @override
  Future<bool?> allowedWhileClosed() async => _allowed;
  @override
  Future<bool> askWhileClosed() async => _allowed;
  @override
  Future<void> syncHourly({required bool on}) async {}
  @override
  Future<void> syncOn() async {}
  @override
  Future<void> openSettings() async {}
  @override
  Future<HealthRecords> read(DateTime from, DateTime to) async => records;
  @override
  Future<SignalRecords> signals({required DateTime to, DateTime? stepsFrom, DateTime? heartFrom}) async => const SignalRecords();
}

final _network = _Network();

/// Draws frames until [finder] shows up. A real phone and a real server take real time.
Future<void> _until(WidgetTester tester, Finder finder, {Duration within = const Duration(seconds: 20)}) async {
  final end = DateTime.now().add(within);
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 100));
    if (finder.evaluate().isNotEmpty) return;
    await Future<void>.delayed(const Duration(milliseconds: 100));
  }
  final shown = find.byType(Text).evaluate().map((element) => (element.widget as Text).data).nonNulls;
  throw TestFailure('Not on the screen after ${within.inSeconds} s: $finder\nOn the screen: ${shown.join(' | ')}');
}

/// Lets a page finish coming in: while it moves, it takes no touch.
Future<void> _still(WidgetTester tester) async {
  try {
    await tester.pumpAndSettle(const Duration(milliseconds: 100), EnginePhase.sendSemanticsUpdate, const Duration(seconds: 5));
  } on FlutterError {
    // Something keeps moving (a spinner): whatever is still is still enough.
  }
}

/// Taps once nothing is in the way: the keyboard of the phone comes up in its own time and moves the page.
Future<void> _tap(WidgetTester tester, Finder finder) async {
  await _until(tester, finder);
  final end = DateTime.now().add(const Duration(seconds: 10));
  do {
    await _still(tester);
    await tester.ensureVisible(finder.first);
    await _still(tester);
  } while (finder.first.hitTestable().evaluate().isEmpty && DateTime.now().isBefore(end));
  await tester.tap(finder.first);
  await tester.pump(const Duration(milliseconds: 300));
}

/// Opens the app as a person does: what is kept on the phone is [secrets] and the databases.
Future<void> _open(
  WidgetTester tester,
  _MemorySecrets secrets, {
  Alarms alarms = const NoAlarms(),
  HealthStore health = const NoHealth(),
  UsageStore usage = const NoUsage(),
}) async {
  await tester.pumpWidget(
    await baseline(http.Client(), secrets, LocalDb('baseline-e2e-device.db'), server: _server, alarms: alarms, health: health, usage: usage),
  );
  await tester.pump(const Duration(milliseconds: 500));
}

/// Closes the app the way Android kills it: nothing in memory survives, only what was written down.
Future<void> _kill(WidgetTester tester) async {
  await tester.pumpWidget(const SizedBox());
  await tester.pump(const Duration(milliseconds: 500));
}

/// The server as seen from outside the app: Ala's profile, and her workouts.
Future<Session> _ala() async {
  final session = Session(Api(IOClient(_network.direct())), _MemorySecrets());
  await session.signIn(_server, _email, _password);
  return session;
}

/// The title and the first line of the notification "now" in Android at this moment, null when there is none.
Future<String?> _nowNotice() async {
  final notice = (await PhoneAlarms().shown()).where((notice) => notice['channel'] == 'now').firstOrNull;
  return notice == null ? null : '${notice['title']}\n${notice['text']}';
}

Future<void> _untilNotice(WidgetTester tester, Object expected, {Duration within = const Duration(seconds: 20)}) async {
  final says = wrapMatcher(expected);
  final end = DateTime.now().add(within);
  while (!says.matches(await _nowNotice(), {}) && DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 500));
  }
  expect(await _nowNotice(), says);
}

/// The notification with this title on a channel of Android, as [PhoneAlarms.shown] says it; null when there is none.
Future<Json?> _notice(String channel, [String? title]) async =>
    (await PhoneAlarms().shown()).where((notice) => notice['channel'] == channel && (title == null || notice['title'] == title)).firstOrNull;

/// Waits until Android shows it, or shows it no more. With [frames] off nothing is drawn meanwhile:
/// an app that is off the screen draws nothing, and waiting for a frame there would never end.
Future<Json?> _untilShown(
  WidgetTester tester,
  String channel, {
  String? title,
  bool gone = false,
  bool frames = true,
  Duration within = const Duration(seconds: 20),
}) async {
  final end = DateTime.now().add(within);
  while (DateTime.now().isBefore(end)) {
    final notice = await _notice(channel, title);
    if ((notice == null) == gone) return notice;
    await (frames ? tester.pump(const Duration(milliseconds: 300)) : Future<void>.delayed(const Duration(milliseconds: 300)));
  }
  final shown = [for (final notice in await PhoneAlarms().shown()) '${notice['channel']}: ${notice['title']} ${notice['buttons']}'];
  throw TestFailure('${gone ? 'Still' : 'Not'} among the notifications after ${within.inSeconds} s: $channel ${title ?? ''}\nShown: ${shown.join(' | ')}');
}

/// Waits until the server says so.
Future<void> _untilTrue(WidgetTester tester, Future<bool> Function() asked, String what, {Duration within = const Duration(seconds: 20)}) async {
  final end = DateTime.now().add(within);
  while (!await asked()) {
    if (DateTime.now().isAfter(end)) throw TestFailure('Not so after ${within.inSeconds} s: $what');
    await tester.pump(const Duration(milliseconds: 300));
  }
}

/// Tells the app what Android tells it when it leaves the screen or comes back.
Future<void> _becomes(WidgetTester tester, List<AppLifecycleState> states) async {
  for (final state in states) {
    await tester.binding.defaultBinaryMessenger.handlePlatformMessage('flutter/lifecycle', const StringCodec().encodeMessage('$state'), (_) {});
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  // A tap that misses is a scenario that did not happen.
  WidgetController.hitTestWarningShouldBeFatal = true;

  setUpAll(() async {
    HttpOverrides.global = _network;
    await deleteDatabase('baseline-e2e-device.db');
    // A fresh server has the account but not the answers of the first screen.
    final ala = await _ala();
    if (ala.profile == null) {
      await ala.api.putProfile(
        body: const Profile(displayName: 'Ala', locale: AppLocale.pl, timeZone: 'Europe/Warsaw', dayStartHour: 3, sex: null, birthDate: null, heightCm: null),
      );
    }
    await LocalDb.deleteFor(ala.userId!);
    _network.reached.clear();
  });

  testWidgets('a workout started with no signal reaches the server, even after the app is killed', (tester) async {
    _network.online = true;
    final secrets = _MemorySecrets();
    await _open(tester, secrets);
    await _until(tester, find.byType(TextField));
    await _still(tester);
    final fields = find.byType(TextField);
    await tester.enterText(fields.at(1), _email);
    await tester.enterText(fields.at(2), _password);
    await _tap(tester, find.widgetWithText(Btn, t('auth.login.submit')));
    await _tap(tester, find.text(t('nav.training')));
    await _until(tester, find.text(t('training.freeWorkout')));

    // An exercise says how it is done and which muscles it uses, with the drawings the app carries.
    await _tap(tester, find.text(t('training.links.exercises')));
    await _until(tester, find.byType(TextField));
    await tester.enterText(find.byType(TextField).first, 'deska plank');
    await _tap(tester, find.text('Deska (plank)'));
    await _until(tester, find.text(t('training.guide.title')));
    await _until(tester, find.text(t('training.muscleMap.title')));
    expect(find.byType(Image), findsWidgets);
    expect(tester.takeException(), isNull);
    await tester.binding.handlePopRoute();
    await _until(tester, find.byType(TextField));
    // Looked for by a part of a muscle, which is then drawn on the body.
    await tester.enterText(find.byType(TextField).first, 'wyciskanie sztangi');
    await _tap(tester, find.text(t('training.picker.allMuscles')));
    await _still(tester);
    // Where it stands on the open list: scrolled to, it would hide under the bar of the page, as the list opens over its field.
    await tester.tap(find.text(t('muscleParts.upper_chest')).last);
    await _still(tester);
    await _tap(tester, find.text('Wyciskanie sztangi na ławce skośnej'));
    await _until(tester, find.text(t('training.muscleMap.title')));
    await tester.ensureVisible(find.text(t('training.muscleMap.parts')));
    await _still(tester);
    expect(find.text(t('muscleParts.upper_chest')), findsOneWidget);
    expect(find.text(t('muscleParts.front_delts')), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.binding.handlePopRoute();
    await _until(tester, find.byType(TextField));
    await tester.binding.handlePopRoute();
    await _until(tester, find.text(t('training.freeWorkout')));

    _network.online = false;
    await _tap(tester, find.widgetWithText(Btn, t('training.freeWorkout')));
    await _until(tester, find.text(t('training.freeWorkout')));
    await tester.pump(const Duration(seconds: 1));
    await _kill(tester);

    final ala = await _ala();
    final today = ala.today(DateTime.now());
    expect(
      (await ala.api.listWorkouts(from: today, to: today)).items,
      isEmpty,
      reason: 'it could not have left the phone',
    );

    _network.online = true;
    await _open(tester, secrets);
    await _tap(tester, find.text(t('nav.training')));
    final end = DateTime.now().add(const Duration(seconds: 30));
    var workouts = <WorkoutSummary>[];
    while (workouts.isEmpty && DateTime.now().isBefore(end)) {
      await tester.pump(const Duration(milliseconds: 500));
      workouts = (await ala.api.listWorkouts(from: today, to: today)).items;
    }
    expect(workouts.map((workout) => workout.name), [t('training.freeWorkout')]);
    await _kill(tester);
  });

  testWidgets('a product is found by its barcode, saved, and found again without asking anybody', (tester) async {
    _network.online = true;
    final secrets = _MemorySecrets();
    await _open(tester, secrets);
    await _until(tester, find.byType(TextField));
    await _still(tester);
    final login = find.byType(TextField);
    await tester.enterText(login.at(1), _email);
    await tester.enterText(login.at(2), _password);
    await _tap(tester, find.widgetWithText(Btn, t('auth.login.submit')));

    // The camera is a plugin of its own; here the digits are typed, as they can be on any phone.
    Future<void> scan() async {
      await _tap(tester, find.text(t('nutrition.addTo.lunch')));
      await _tap(tester, find.text(t('scan.open')));
      await _until(tester, find.text(t('scan.denied')));
      await _still(tester);
      await tester.enterText(find.byType(TextField).last, '5902057001748');
      await _tap(tester, find.text(t('scan.find')));
    }

    await _tap(tester, find.text(t('nav.nutrition')));
    await scan();
    await _until(tester, find.text(t('scan.checkLead')));
    expect(find.widgetWithText(TextField, 'Kefir'), findsOneWidget);
    await _tap(tester, find.text(t('nutrition.custom.save')));
    await _tap(tester, find.text(t('nutrition.add.confirm')));
    await _until(tester, find.text('Kefir'));

    await scan();
    await _until(tester, find.text(t('nutrition.add.amountTitle')));
    expect(find.text(t('scan.checkLead')), findsNothing);
    final ala = await _ala();
    final again = await ala.api.lookUpBarcode(barcode: '5902057001748');
    expect((again.outcome, again.food?.name, again.food?.lastGrams), (BarcodeOutcome.own, 'Kefir', 420));
    await _kill(tester);
  });

  testWidgets('a night of a strap reaches the server once, and stands on the first screen', (tester) async {
    _network.online = true;
    final ala = await _ala();
    final today = ala.today(DateTime.now());
    final start = momentOf(addDays(today, -1), '22:40', zoneNamed(ala.timeZone)).add(const Duration(seconds: 17, milliseconds: 250));
    var at = start;
    StageSpan stage(SleepStage stage, int minutes) => (stage: stage, start: at, end: at = at.add(Duration(minutes: minutes)));
    final stages = [
      stage(SleepStage.light, 190),
      stage(SleepStage.deep, 80),
      stage(SleepStage.awake, 12),
      stage(SleepStage.light, 60),
      stage(SleepStage.rem, 90),
    ];
    Sample sample(double value) => Sample(source: 'test.strap', at: start.add(const Duration(hours: 3)), offset: const Duration(hours: 1), value: value);
    final strap = _Strap(
      HealthRecords(
        sleep: [SleepSession(source: 'test.strap', start: start, end: at, offset: const Duration(hours: 1), modified: at, stages: stages)],
        restingHr: [sample(52)],
        hrv: [sample(64.2371)],
        breaths: [sample(14.06)],
        apps: const {'test.strap': 'Edge'},
      ),
    );

    final secrets = _MemorySecrets();
    await _open(tester, secrets, health: strap);
    await _until(tester, find.byType(TextField));
    await _still(tester);
    final login = find.byType(TextField);
    await tester.enterText(login.at(1), _email);
    await tester.enterText(login.at(2), _password);
    await _tap(tester, find.widgetWithText(Btn, t('auth.login.submit')));
    await _tap(tester, find.byTooltip(t('nav.settings')));
    final row = find.text(t('health.here'));
    await tester.scrollUntilVisible(row, 400, scrollable: find.byType(Scrollable).hitTestable().first);
    await _tap(tester, row);
    // The card lists what the server knows, so the night is there already.
    await _until(tester, find.textContaining(t('trackers.nights', const {}, 1)));
    expect(find.text('Edge'), findsOneWidget);
    Future<List<Night>> saved() async => (await ala.api.listNights(from: today, to: today)).items;
    final night = (await saved()).single;
    expect((night.asleepMin, night.deepMin, night.remMin, night.lightMin), (420, 80, 90, 250));
    expect((night.restingHr, night.hrvMs, night.breathsPerMin, night.tracker), (52, 64.2, 14.1, 'test.strap'));
    // The same night in the table the phone saves to a file.
    final line = utf8.decode(await ala.api.download(ApiPath.exportNights())).split('\r\n')[1];
    expect(line, startsWith('$today;Edge;${addDays(today, -1)} 22:40;'));
    expect(line, endsWith(';420;80;90;250;52;64,2;14,1'));
    // The timeline went with the night, a letter for each half minute, and the server gives it back when asked about the day.
    final timeline = '${'l' * 380}${'d' * 160}${'a' * 24}${'l' * 120}${'r' * 180}';
    expect((await ala.api.getNight(date: today)).stages, timeline);
    // Nothing measured a pulse through the day and there is one night: the server says what a load would take, and the phone can read that.
    final load = await ala.api.listLoad(from: addDays(today, -29), to: today);
    expect(load.items, isEmpty);
    expect(load.basis, isNull);
    expect(load.missing, [LoadMissing.resting, LoadMissing.highest]);

    // Sent again after the app is opened anew, it is the same night and nothing changes.
    await _kill(tester);
    await _open(tester, secrets, health: strap);
    await _until(tester, find.text('${t('nights.last')}: 7 h'));
    await tester.pump(const Duration(seconds: 2));
    expect((await saved()).single.updatedAt, night.updatedAt);
    // The server gave the night a sleep score, and the first screen shows that number in a ring. A recovery
    // takes more nights than one, and nothing measured a pulse: those two rings say why they are empty.
    final scored = (await ala.api.listScores(from: today, to: today)).items.single;
    final rings = find.byType(ScoresTodayCard);
    await _until(tester, find.descendant(of: rings, matching: find.text('${scored.sleep!.score}')));
    expect(find.descendant(of: rings, matching: find.text(t('scores.bands.sleep.${scored.sleep!.band.wire}'))), findsOneWidget);
    expect((scored.recovery, scored.strain, scored.stress), (null, null, null));
    expect(find.descendant(of: rings, matching: find.text(t('scores.today.noRecovery'))), findsOneWidget);
    expect(find.descendant(of: rings, matching: find.text(t('scores.today.noStrain'))), findsOneWidget);
    // The page about sleep draws the timeline of the night, which only the server keeps.
    await _tap(tester, find.widgetWithText(Btn, t('nights.open')));
    await _until(tester, find.byType(NightChart));
    expect(tester.widget<NightChart>(find.byType(NightChart)).stages, timeline);
    await _kill(tester);
  });

  testWidgets('the notification "now" says what comes next, changes on time and goes when it is switched off', (tester) async {
    _network.online = true;
    final ala = await _ala();
    // The next full minute that leaves time to get there.
    final soon = DateTime.now().add(const Duration(seconds: 100));
    final hour = clockIn(zoneNamed('Europe/Warsaw'), soon);
    Future<void> plan(String title, String? time) => ala.api.putPlannerItem(
      id: newId(),
      body: newPlanInput(PlannerKind.task, ala.today(DateTime.now()), title).copyWith(time: time),
    );
    await plan('Kupić chleb', null);
    await plan('Telefon do Ani', hour);

    // The script lets the app show notifications, as a person would in the question Android asks.
    final alarms = PhoneAlarms();
    final secrets = _MemorySecrets();
    await _open(tester, secrets, alarms: alarms);
    await _until(tester, find.byType(TextField));
    await _still(tester);
    final login = find.byType(TextField);
    await tester.enterText(login.at(1), _email);
    await tester.enterText(login.at(2), _password);
    await _tap(tester, find.widgetWithText(Btn, t('auth.login.submit')));
    await _until(tester, find.text('Kupić chleb'));
    expect(await alarms.allowed(), isTrue, reason: 'scripts/mobile.sh gives the permission');
    expect(await _nowNotice(), isNull, reason: 'it is off until asked for');

    await _tap(tester, find.byTooltip(t('nav.settings')));
    final row = find.text(t('now.here'));
    await tester.scrollUntilVisible(row, 400, scrollable: find.byType(Scrollable).hitTestable().first);
    await _tap(tester, row);
    await _untilNotice(tester, '${t('now.open', {'n': 2})}\n${t('now.next', {'time': hour, 'name': 'Telefon do Ani'})}');

    // Nothing is on yet, and the bread has no hour, so it never will be: the list has a button for each of them.
    final listed = (await _notice('now'))!;
    final bread = t('now.tick', {'name': 'Kupić chleb'});
    expect(listed['buttons'], [
      t('now.tick', {'name': 'Telefon do Ani'}),
      bread,
    ]);
    expect(await alarms.press(listed['id']! as int, label: bread), isTrue);
    final today = ala.today(DateTime.now());
    await _untilTrue(
      tester,
      () async => (await ala.api.listPlanner(from: today, to: today)).items.any((item) => item.title == 'Kupić chleb' && item.doneDate == today),
      'the task without an hour is done on the server',
    );

    await _untilNotice(tester, startsWith(t('now.current', {'name': 'Telefon do Ani'})), within: const Duration(seconds: 130));

    await _tap(tester, row);
    await _untilNotice(tester, isNull);
    await _kill(tester);
  });

  // The buttons are pressed by sending what Android would send for a finger on them (PhoneAlarms.press):
  // a scenario runs inside the app and cannot reach into the notifications of Android. All that
  // follows the finger is the real thing: the receiver, what it writes down, Dart taking it in.
  testWidgets('what stands under a notification does what it says: a habit, an hour more, a mood, a timer', (tester) async {
    _network.online = true;
    final ala = await _ala();
    final alarms = PhoneAlarms();
    final secrets = _MemorySecrets();
    await _open(tester, secrets, alarms: alarms);
    await _until(tester, find.byType(TextField));
    await _still(tester);
    final login = find.byType(TextField);
    await tester.enterText(login.at(1), _email);
    await tester.enterText(login.at(2), _password);
    await _tap(tester, find.widgetWithText(Btn, t('auth.login.submit')));
    await _tap(tester, find.byTooltip(t('nav.settings')));
    final on = find.widgetWithText(Btn, t('reminders.switchOn'));
    await tester.scrollUntilVisible(on, 400, scrollable: find.byType(Scrollable).hitTestable().first);

    final content = await Content.load();
    String word(NoticeAction action) => content.noticeButtons[action]!;
    final today = ala.today(DateTime.now());
    expect((await ala.api.listCheckins(from: today, to: today)).items, isEmpty);
    // The next full minute that leaves the phone time to plan: Android shows nothing whose moment has passed.
    final ahead = DateTime.now().add(const Duration(seconds: 25));
    final moment = ahead.add(Duration(seconds: 60 - ahead.second));
    final hour = clockIn(zoneNamed('Europe/Warsaw'), moment);
    final walk = newId();
    await ala.api.putPlannerItem(id: newId(), body: newPlanInput(PlannerKind.task, today, 'Oddać książki'));
    await ala.api.putHabit(
      id: walk,
      body: HabitInput(
        name: 'Spacer po obiedzie',
        kind: HabitKind.boolean,
        area: Area.mind,
        unit: null,
        target: null,
        minimalTarget: null,
        cue: null,
        minimalLabel: null,
        schedule: const HabitScheduleDaily(),
        templateId: null,
        time: hour,
        effectiveFrom: today,
      ),
    );
    await ala.api.putReminders(
      body: ReminderSettings(plan: hour, workout: null, checkin: hour),
    );
    await ala.api.putHabitReminders(body: const HabitReminders(on: true, names: true));

    await _tap(tester, on);

    // The one sent to try them out has the buttons of a reminder, and a tap on one is answered with a word.
    final tryOut = find.widgetWithText(Btn, t('reminders.test'));
    await tester.scrollUntilVisible(tryOut, 200, scrollable: find.byType(Scrollable).hitTestable().first);
    await _tap(tester, tryOut);
    final sample = (await _untilShown(tester, 'reminders', title: content.reminders['test']!.title))!;
    expect(sample['buttons'], [word(NoticeAction.later), word(NoticeAction.quiet)]);
    expect((sample['text'], sample['scale']), (t('reminders.sample'), false));
    // Android lets it slide in over the screen, where its buttons are in view.
    expect(sample['importance'], 4);
    expect(await alarms.press(sample['id']! as int, label: word(NoticeAction.quiet)), isTrue);
    await _untilShown(tester, 'reminders', title: content.reminders['test']!.title, gone: true);
    await _untilShown(tester, 'reminders', title: t('reminders.tried'));
    await _untilShown(tester, 'reminders', title: t('reminders.tried'), gone: true);

    // Reminders do not come on the second: Android may keep one back for about as long as it was still ahead.
    const late = Duration(seconds: 200);
    final habit = (await _untilShown(tester, 'reminders', title: 'Spacer po obiedzie', within: late))!;
    final plan = (await _untilShown(tester, 'reminders', title: content.reminders['plan']!.title, within: late))!;
    final checkin = (await _untilShown(tester, 'reminders', title: content.reminders['checkin']!.title, within: late))!;
    final hourLeft = laterAt(hour, 3) != null;
    expect(habit['buttons'], [word(NoticeAction.done), if (hourLeft) word(NoticeAction.later), word(NoticeAction.skip)]);
    expect(plan['buttons'], [if (hourLeft) word(NoticeAction.later), word(NoticeAction.quiet)]);
    expect((plan['scale'], checkin['scale']), (false, true));
    expect([habit['importance'], plan['importance'], checkin['importance']], [4, 4, 4]);

    // The habit is kept from under its reminder.
    expect(await alarms.press(habit['id']! as int, label: word(NoticeAction.done)), isTrue);
    await _untilTrue(
      tester,
      () async => (await ala.api.getToday(date: today)).habits.any((item) => item.habit.id == walk && item.log?.status == HabitLogStatus.done),
      'the habit is kept on the server',
    );
    await _untilShown(tester, 'reminders', title: 'Spacer po obiedzie', gone: true);
    expect(await alarms.press(habit['id']! as int, label: word(NoticeAction.done)), isFalse, reason: 'the button went with the tap');

    // The plan can wait an hour: it leaves the screen, and the others stay.
    if (hourLeft) {
      expect(await alarms.press(plan['id']! as int, label: word(NoticeAction.later)), isTrue);
      await _untilShown(tester, 'reminders', title: content.reminders['plan']!.title, gone: true);
      expect(await _notice('reminders', content.reminders['checkin']!.title), isNotNull);
    }

    // The mood from the scale: a check-in with nothing else in it, and a word that it is saved.
    final steps = (checkin['buttons']! as List).length;
    expect(await alarms.press(checkin['id']! as int, tick: MoodTick(today, 4).text, index: steps + 3), isTrue);
    await _untilShown(tester, 'reminders', title: t('reminders.saved'));
    await _untilTrue(tester, () async => (await ala.api.listCheckins(from: today, to: today)).items.isNotEmpty, 'the check-in is on the server');
    final saved = (await ala.api.listCheckins(from: today, to: today)).items.single;
    expect((saved.mood, saved.energy, saved.stress, saved.note), (4, null, null, null));
    await _untilShown(tester, 'reminders', title: content.reminders['checkin']!.title, gone: true);
    await _untilShown(tester, 'reminders', title: t('reminders.saved'), gone: true);

    // A timer of the kitchen counts down in a notification once the app is off the screen, and is
    // switched off from there.
    final kitchen = ProviderScope.containerOf(tester.element(find.byType(BaselineApp))).read(kitchenTimersProvider);
    await kitchen.start(label: 'Krok 2 · Ryż', path: '/nutrition', minutes: 5);
    expect(await _notice('timers'), isNull, reason: 'on the screen the app counts down itself');
    await _becomes(tester, [AppLifecycleState.inactive, AppLifecycleState.hidden]);
    final timer = (await _untilShown(tester, 'timers', frames: false))!;
    expect((timer['title'], timer['ongoing']), ('Krok 2 · Ryż', true));
    expect(timer['buttons'], [t('recipes.timers.more'), t('recipes.timers.stop')]);
    expect(await alarms.press(timer['id']! as int, label: t('recipes.timers.stop')), isTrue);
    await _untilShown(tester, 'timers', gone: true, frames: false);
    expect(kitchen.timers, isEmpty);
    await _becomes(tester, [AppLifecycleState.inactive, AppLifecycleState.resumed]);
    await tester.pump(const Duration(milliseconds: 500));

    // Switched off, nothing of it stays planned or shown.
    await _tap(tester, find.widgetWithText(Btn, t('reminders.switchOff')));
    await _untilShown(tester, 'reminders', gone: true);
    await ala.api.putHabitReminders(body: const HabitReminders(on: false, names: false));
    await _kill(tester);
  });

  // The app is off the screen for most of it: what is seen is what Android shows, and what is touched is its buttons.
  testWidgets('a workout goes on in one notification, apart from the reminders, and a touch on it leads back', (tester) async {
    _network.online = true;
    final alarms = PhoneAlarms();
    final secrets = _MemorySecrets();
    await _open(tester, secrets, alarms: alarms);
    await _until(tester, find.byType(TextField));
    await _still(tester);
    final login = find.byType(TextField);
    await tester.enterText(login.at(1), _email);
    await tester.enterText(login.at(2), _password);
    await _tap(tester, find.widgetWithText(Btn, t('auth.login.submit')));
    await _until(tester, find.text(t('nav.training')));
    final app = ProviderScope.containerOf(tester.element(find.byType(BaselineApp)));
    final training = app.read(trainingProvider);
    await training.load();
    Exercise named(String key) => training.exercises.firstWhere((exercise) => exercise.sourceKey == key);
    final (press, plank) = (named('Barbell_Bench_Press_-_Medium_Grip'), named('Plank'));
    WorkoutExercise planned(String exerciseId, int restSec, List<WorkoutSet> sets) => WorkoutExercise(
      id: newId(),
      exerciseId: exerciseId,
      supersetGroup: null,
      note: null,
      prescription: Prescription(
        sets: sets.length,
        repMin: 8,
        repMax: 12,
        targetRir: 2,
        restSec: restSec,
        progression: const Progression(type: ProgressionType.none, incrementKg: 0),
      ),
      sets: sets,
    );
    final started = training.active ?? await training.start(null, t('training.freeWorkout'));
    await training.commit(
      started.copyWith(
        rev: started.rev + 1,
        exercises: [
          planned(press.id, 12, [for (var n = 0; n < 2; n++) newWorkoutSet(newId()).copyWith(weightKg: 60, reps: 10)]),
          planned(plank.id, 10, [newWorkoutSet(newId()).copyWith(durationSec: 8)]),
        ],
      ),
    );
    List<bool> done() => [
      for (final entry in training.active!.exercises)
        for (final set in entry.sets) set.completedAt != null,
    ];

    // On the screen the plank has a clock of its own. Stopped while getting ready, it writes nothing down.
    final router = app.read(routerProvider);
    unawaited(router.push('/training/workout/${training.active!.id}'));
    await _tap(tester, find.widgetWithText(Btn, formatClock(8)));
    await _until(tester, find.text(t('training.setClock.prepare')));
    for (var n = 0; n < 30; n++) {
      await tester.pump(const Duration(milliseconds: 100));
      await Future<void>.delayed(const Duration(milliseconds: 20));
    }
    // Straight from Android, which says so when it cannot.
    await const MethodChannel('baseline/device').invokeMethod<void>('beep', true);
    await tester.tap(find.widgetWithText(Btn, t('common.cancel')));
    await tester.pump(const Duration(milliseconds: 300));
    expect(done(), [false, false, false]);
    router.go('/');
    await _untilTrue(tester, () async => find.byType(WorkoutPage).evaluate().isEmpty, 'the workout is off the screen');

    // A few habits have reminded of themselves before the workout.
    final now = DateTime.now();
    await alarms.keep(remindersGroup, [
      for (final (index, habit) in ['Spacer', 'Czytanie', 'Woda', 'Rozciąganie'].indexed)
        PhoneNotice(id: 10 + index, at: now, channel: NoticeChannel.reminders, title: habit, path: '/', until: now.add(const Duration(hours: 1)), quiet: true),
    ]);
    await _becomes(tester, [AppLifecycleState.inactive, AppLifecycleState.hidden]);
    Future<Json> says(String title) async => (await _untilShown(tester, 'workout', title: title, frames: false))!;

    final next = await says(press.namePl!);
    expect((next['text'], next['ongoing'], next['bundle']), ('Seria 1 z 2 · 60 kg × 10', true, 'workout'));
    expect(next['buttons'], [t('training.notice.done')]);
    expect(next['asksForTop'], isTrue);
    final beside = [
      for (final notice in await alarms.shown())
        if (notice['channel'] == 'reminders') notice['bundle'],
    ];
    expect(beside, List.filled(4, 'reminders'));
    final place = next['id']! as int;

    expect(await alarms.press(place, label: t('training.notice.done')), isTrue);
    final rest = await says(t('training.rest.label'));
    expect(rest['buttons'], [t('training.rest.longer'), t('training.rest.skip')]);
    expect(done(), [true, false, false]);
    // The end of the rest takes the place of the countdown, and stays.
    await says(press.namePl!);
    await Future<void>.delayed(const Duration(seconds: 3));
    expect((await says(press.namePl!))['text'], 'Seria 2 z 2 · 60 kg × 10');

    expect(await alarms.press(place, label: t('training.notice.done')), isTrue);
    await says(t('training.rest.label'));
    expect(await alarms.press(place, label: t('training.rest.skip')), isTrue);
    expect((await says(plank.namePl!))['buttons'], [t('training.setClock.start')]);
    expect(await alarms.press(place, label: t('training.setClock.start')), isTrue);
    expect((await says(t('training.setClock.prepare')))['buttons'], [t('common.cancel')]);
    expect((await says(plank.namePl!))['buttons'], [t('training.setClock.stop')]);
    await says(t('training.notice.allDone'));
    await Future<void>.delayed(const Duration(seconds: 1));
    expect(done(), [true, true, true]);
    expect(training.active!.exercises.last.sets.single.durationSec, 8);

    // The way back goes through Android: the notification sends its intent to the open app.
    expect(await alarms.press(place), isTrue);
    await Future<void>.delayed(const Duration(seconds: 2));
    await _becomes(tester, [AppLifecycleState.inactive, AppLifecycleState.resumed]);
    await _until(tester, find.byType(WorkoutPage));
    await _untilShown(tester, 'workout', gone: true);
    await alarms.keep(remindersGroup, const []);
    await _untilShown(tester, 'reminders', gone: true);
    await _untilTrue(tester, () async => (await alarms.shown(above: true)).every((notice) => notice['above'] != true), 'nothing is left above the reminders');
    app.read(restTimerProvider).stop();
    await training.remove(training.active!.id);
    await _kill(tester);
  });

  testWidgets('a week is written and read on its page, and the phone says that the Monday review is there', (tester) async {
    _network.online = true;
    final ala = await _ala();
    final alarms = PhoneAlarms();
    final content = await Content.load();
    final today = ala.today(DateTime.now());
    final monday = startOfIsoWeek(today);
    // Something to write about, this week and in one that is long over.
    final earlier = addDays(monday, -14);
    PlannerItemInput done(String title, LocalDate date) => newPlanInput(PlannerKind.task, date, title).copyWith(doneDate: date);
    await ala.api.putPlannerItem(id: newId(), body: done('Podlać kwiaty', today));
    await ala.api.putPlannerItem(id: newId(), body: done('Umyć okna', addDays(earlier, 2)));

    await _open(tester, _MemorySecrets(), alarms: alarms);
    await _until(tester, find.byType(TextField));
    await _still(tester);
    final login = find.byType(TextField);
    await tester.enterText(login.at(1), _email);
    await tester.enterText(login.at(2), _password);
    await _tap(tester, find.widgetWithText(Btn, t('auth.login.submit')));

    // The assistant reads nothing before a yes.
    await _tap(tester, find.byTooltip(t('nav.assistant')));
    await _tap(tester, find.widgetWithText(Btn, t('assistant.consent.agree')));
    final card = find.widgetWithText(AppCard, t('assistant.summary.title.week'));
    await _tap(tester, find.descendant(of: card, matching: find.widgetWithText(Btn, t('assistant.summary.write'))));
    const headline = 'Tydzień z kilkoma zrobionymi rzeczami.';
    await _until(tester, find.text(headline));

    // The whole week: the sentences of the model next to what the app counted.
    await _tap(tester, find.widgetWithText(Btn, t('assistant.week.open')));
    await _until(tester, find.text('To był spokojny tydzień. Najwięcej działo się w jego środku.'));
    expect(find.text(weekText(monday, today)), findsWidgets);
    final review = await ala.api.getAssistantWeek(date: monday);
    expect((review.facts.over, review.facts.to), (false, today));
    final plan = find.byKey(ValueKey('$monday:plan'));
    expect(find.descendant(of: plan, matching: find.text('Zadania z planu znikały jedno po drugim.')), findsOneWidget);
    for (final number in weekNumbers(review.facts, WeekArea.plan)) {
      expect(
        find.descendant(of: plan, matching: find.text(number.value)),
        findsWidgets,
        reason: 'the number of the app: ${number.key}',
      );
    }
    expect(find.text('Kroków było podobnie jak zwykle.'), findsNothing, reason: 'no paragraph without numbers: nobody counted steps');
    expect(tester.takeException(), isNull);

    // The server is asked to write on Mondays by itself.
    await _tap(tester, find.byTooltip(t('common.back')));
    await _tap(tester, find.byTooltip(t('assistant.settings.title')));
    await _tap(tester, find.text(t('assistant.week.auto.switch')));
    await _untilTrue(tester, () async => (await ala.api.getAssistant()).weekly.on, 'the server writes the week on Mondays');
    await _until(tester, find.text((await ala.api.getAssistant()).weekly.time));

    // Nobody sends the phone a word: Android wakes Dart at the moments the server may be done, and
    // Dart asks. The clock here is turned back to a Monday with a review that was due, because the
    // rule goes by the day of the week; the moment itself is a real one, kept by Android.
    final container = ProviderScope.containerOf(tester.element(find.byType(BaselineApp)));
    final zone = zoneNamed('Europe/Warsaw');
    final ready = container.read(weekReadyProvider)..clock = () => momentOf(addDays(earlier, 9), '12:00', zone);
    expect(await container.read(reminderKeeperProvider).switchOn(), isTrue);
    await ala.api.putAssistantSummary(kind: SummaryKind.week, date: addDays(earlier, 6));
    final word = content.reminders['week']!;
    expect(await _notice('reminders', word.title), isNull, reason: 'on a Wednesday nothing is due');
    ready.clock = () => momentOf(addDays(earlier, 7), '09:00', zone);
    await alarms.wakeAt(weekGroup, [DateTime.now().add(const Duration(seconds: 8))]);
    final told = (await _untilShown(tester, 'reminders', title: word.title, within: const Duration(seconds: 200)))!;
    expect((told['id'], told['text'], told['scale']), (weekReadyId, word.body, false));
    expect(told['buttons'], isEmpty);

    // A tap on it, as Android hands it over, opens that week.
    await tester.binding.defaultBinaryMessenger.handlePlatformMessage(
      'baseline/now',
      const StandardMethodCodec().encodeMethodCall(MethodCall('open', '${word.url}/$earlier')),
      (_) {},
    );
    await _until(tester, find.text(weekText(earlier, today)));
    await _until(tester, find.text(headline));
    expect((await ala.api.getAssistantWeek(date: earlier)).facts.over, isTrue);

    // Logging out takes all of it off the phone.
    await ala.api.putAssistantWeekly(body: AssistantWeekly(on: false, time: (await ala.api.getAssistant()).weekly.time));
    await _tap(tester, find.byTooltip(t('nav.settings')));
    await _tap(tester, find.widgetWithText(Btn, t('nav.signOut')));
    await _until(tester, find.widgetWithText(Btn, t('auth.login.submit')));
    await _untilShown(tester, 'reminders', gone: true);
    await _kill(tester);
  });

  testWidgets('a second shopping list and a meal plan are made with no signal in between, and one is bought for on the other', (tester) async {
    _network.online = true;
    final secrets = _MemorySecrets();
    await _open(tester, secrets);
    await _until(tester, find.byType(TextField));
    await _still(tester);
    final login = find.byType(TextField);
    await tester.enterText(login.at(1), _email);
    await tester.enterText(login.at(2), _password);
    await _tap(tester, find.widgetWithText(Btn, t('auth.login.submit')));
    final ala = await _ala();
    Finder inSheet(Finder what) => find.descendant(of: find.byType(BottomSheet).last, matching: what);
    Future<void> to(String page) async {
      await _until(tester, find.text(t('nav.nutrition')));
      // "Dziś" has a card with the same word: the bar below comes last.
      await _tap(tester, find.text(t('nav.nutrition')).last);
      await _tap(tester, find.widgetWithText(Btn, t(page)));
    }

    // A list begun with no signal, with a thing on it, is on the server once the app is opened with one.
    await to('shopping.title');
    await _until(tester, find.text(t('shopping.lists.main')));
    _network.online = false;
    await _tap(tester, find.text(t('shopping.lists.new')));
    await _still(tester);
    await tester.enterText(inSheet(find.byType(TextField)), 'Impreza');
    await _tap(tester, inSheet(find.widgetWithText(Btn, t('common.save'))));
    await _until(tester, find.text('Impreza'));
    await _still(tester);
    await tester.enterText(find.widgetWithText(TextField, t('shopping.add')), 'Lód');
    await _tap(tester, find.widgetWithText(Btn, t('shopping.addButton')));
    await _until(tester, find.text('Lód'));
    await tester.pump(const Duration(seconds: 1));
    await _kill(tester);
    expect((await ala.api.getShopping()).lists, isEmpty, reason: 'it could not have left the phone');
    _network.online = true;
    await _open(tester, secrets);
    await _untilTrue(tester, () async {
      final shopping = await ala.api.getShopping();
      final party = shopping.lists.where((list) => list.name == 'Impreza').firstOrNull;
      return party != null && shopping.items.any((item) => item.name == 'Lód' && item.listId == party.id);
    }, 'the second list is on the server with what is on it');

    // A plan of two days, filled by the server and scored by it.
    Future<MealPlan?> plan() async => (await ala.api.listMealPlans()).items.where((plan) => plan.name == 'Dni treningowe').firstOrNull;
    await to('mealPlans.title');
    await _tap(tester, find.widgetWithText(Btn, t('mealPlans.new')));
    await _still(tester);
    await tester.enterText(inSheet(find.byType(TextField)).first, 'Dni treningowe');
    await tester.enterText(inSheet(find.byType(TextField)).last, '2');
    await _tap(tester, inSheet(find.widgetWithText(Btn, t('mealPlans.begin'))));
    await _until(tester, find.text(t('mealPlans.emptyPlan')));
    await _tap(tester, find.widgetWithText(Btn, t('mealPlans.propose.open')));
    await _tap(tester, inSheet(find.widgetWithText(Btn, t('mealPlans.propose.confirm'))));
    await _until(tester, find.descendant(of: find.byType(PlanScoreCard), matching: find.byType(ScoreLine)));
    await _untilTrue(tester, () async {
      final days = (await plan())?.days;
      return days?.length == 2 && days!.every((day) => day.items.isNotEmpty);
    }, 'the plan is on the server with what was proposed');

    // With no signal it is changed all the same, and only the score waits.
    _network.online = false;
    await _tap(tester, find.byTooltip(t('mealPlans.dayMore', {'n': 1})));
    await _tap(tester, find.text(t('mealPlans.copyDay')));
    await _until(tester, find.text(t('mealPlans.day', {'n': 3})));
    await _until(tester, find.text(t('mealPlans.ratingOffline')));
    await _kill(tester);
    expect((await plan())!.days, hasLength(2), reason: 'it could not have left the phone');
    _network.online = true;
    await _open(tester, secrets);
    await _untilTrue(tester, () async => (await plan())!.days.length == 3, 'the copied day is on the server');

    // What goes into it is bought on the second list, and a day of it goes to the diary.
    await to('mealPlans.title');
    await _tap(tester, find.text('Dni treningowe'));
    await _tap(tester, find.widgetWithText(Btn, t('recipes.toShopping')));
    await _until(tester, inSheet(find.byType(CheckRow)));
    await _tap(tester, inSheet(find.text('Impreza')));
    await _tap(tester, inSheet(find.widgetWithText(Btn, t('recipes.buy.confirm'))));
    await _untilTrue(tester, () async {
      final shopping = await ala.api.getShopping();
      final bought = shopping.items.where((item) => item.foodId != null);
      return bought.length > 1 && bought.every((item) => item.listId == shopping.lists.single.id);
    }, 'the ingredients are on the second list');
    await _tap(tester, find.byTooltip(t('mealPlans.dayMore', {'n': 1})));
    await _tap(tester, find.text(t('mealPlans.toDiary')));
    await _tap(tester, inSheet(find.widgetWithText(Btn, t('mealPlans.diary.confirm'))));
    final planned = (await plan())!.days.first.items.map((item) => item.foodId).toSet();
    await _untilTrue(tester, () async {
      final day = await ala.api.getNutritionDay(date: ala.today(DateTime.now()));
      return day.entries.map((entry) => entry.foodId).toSet().containsAll(planned);
    }, 'the planned day is in the diary');
    expect(tester.takeException(), isNull);
    await _kill(tester);
  });

  // The last scenario: it leaves a habit and a link with WakaTime on the server. Android lets an app
  // read the use of the phone on a page of its settings; `pnpm mobile:e2e` allows it from outside.
  testWidgets('a day stands on one clock from what Android and WakaTime know, and a rule over it keeps a habit', (tester) async {
    _network.online = true;
    final ala = await _ala();
    final today = ala.today(DateTime.now());
    const usage = PhoneUsage();
    await _untilTrue(tester, () async => await usage.allowed() ?? false, 'the app may read the use of the phone');
    // UsageReader.kt on a real Android: what it hands over names this app, which is in front right now.
    final now = DateTime.now();
    final records = await usage.read(from: now.subtract(const Duration(hours: 2)), to: now);
    expect(records.screenNames.where((screen) => screen.startsWith('io.github.nei7.baseline')), isNotEmpty);
    // The server asks a stand-in for WakaTime, which takes one token. It counts days from midnight and has two hours of
    // coding today and one the day before, which is still Ala's today when it is not three yet.
    final coded = today == localDateAt(now, 'Europe/Warsaw', 0) ? 7200 : 3600;
    final link = await ala.api.putCodingLink(body: const CodingLinkInput(token: 'waka_tok_e2e'));
    expect((link.linked, link.problem), (true, null));
    expect((await ala.api.getTimeDay(date: today)).coding?.seconds, coded);

    await _open(tester, _MemorySecrets(), usage: usage);
    await _until(tester, find.byType(TextField));
    await _still(tester);
    final login = find.byType(TextField);
    await tester.enterText(login.at(1), _email);
    await tester.enterText(login.at(2), _password);
    await _tap(tester, find.widgetWithText(Btn, t('auth.login.submit')));

    // The first screen says the coding of today and leads to the day on one clock.
    final card = find.byType(TimeTodayCard);
    await _until(tester, find.descendant(of: card, matching: find.textContaining('${coded ~/ 3600} h')));
    await _tap(tester, find.descendant(of: card, matching: find.text(t('time.open'))));
    await _until(tester, find.byType(DayTimeline));
    await _still(tester);

    // This phone's own use, once switched on, goes to the server at once. A phone whose memory
    // begins today sends nothing yet, because that day may be cut short.
    final container = ProviderScope.containerOf(tester.element(find.byType(BaselineApp)));
    expect(await container.read(screenProvider).switchOn(), isTrue);
    final month = await ala.api.listTime(from: addDays(today, -30), to: today);
    final withPhone = [
      for (final day in month.days)
        if (day.screenSec != null) day.date,
    ];
    if (withPhone.isNotEmpty) expect(withPhone, contains(today));

    // A habit kept by a rule over that day: at least an hour of coding. The form tries the rule on
    // the last four weeks before anything is saved.
    Finder field(String label) => find.ancestor(of: find.text(label), matching: find.byType(Field)).first;
    container.read(routerProvider).go('/habits/new');
    await _until(tester, find.text(t('habits.rule.byRule')));
    await tester.enterText(find.descendant(of: field(t('habits.form.name')), matching: find.byType(TextField)), 'Godzina kodu');
    await _tap(tester, find.text(t('habits.rule.byRule')));
    await _until(tester, find.text(t('habits.rule.source')));
    tester.widget<DropdownButton<String>>(find.descendant(of: field(t('habits.rule.source')), matching: find.byType(DropdownButton<String>))).onChanged!(
      'coding_minutes',
    );
    await tester.pump(const Duration(milliseconds: 300));
    await tester.enterText(find.descendant(of: field(t('habits.rule.amount')), matching: find.byType(TextField)), '60');
    await _until(tester, find.textContaining('Nawyk zaliczyłby się'));
    await _tap(tester, find.widgetWithText(Btn, t('habits.create')));

    // The rule keeps it from what WakaTime has for today, and the first screen has the habit.
    await _untilTrue(tester, () async {
      final kept = (await ala.api.getToday(date: today)).habits.where((item) => item.habit.name == 'Godzina kodu').firstOrNull;
      return kept?.log?.status == HabitLogStatus.done && kept?.counted?.value == coded ~/ 60;
    }, 'the rule kept the habit from the coding of today');
    container.read(routerProvider).go('/');
    await _until(tester, find.text('Godzina kodu'));

    // The phone is left as it was found: nothing goes on reading it once the scenarios are over.
    await container.read(screenProvider).switchOff();
    await _tap(tester, find.byTooltip(t('nav.settings')));
    await _until(tester, find.textContaining(t('coding.state.on')));
    await _tap(tester, find.widgetWithText(Btn, t('nav.signOut')));
    await _until(tester, find.widgetWithText(Btn, t('auth.login.submit')));
    await _kill(tester);
  });

  tearDownAll(() {
    final server = Uri.parse(_server);
    expect(_network.reached, everyElement('${server.host}:${server.port}'), reason: 'the app talks to its own server and nobody else');
  });
}
