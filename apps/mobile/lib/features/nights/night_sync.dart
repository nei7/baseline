/// Nights on their way to the server: those other apps left in Health Connect, and those of the strap
/// this phone reads itself. The open app takes them there when somebody looks at it (NightsStore),
/// and Android has it done about every hour when nobody does. They never wait in the outbox: all of
/// the last weeks are sent each time, and the server knows which are news.
library;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;

import '../../api/api_client.dart';
import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/alarms.dart';
import '../../app/health.dart';
import '../../app/providers.dart';
import '../../app/session.dart';
import '../../app/strap.dart';
import '../../app/usage.dart';
import '../../domain/dates.dart';
import '../../domain/nights.dart';
import '../../offline/local_db.dart';
import '../screen/screen_sync.dart';
import 'signal_sync.dart';
import 'strap_diary.dart';
import 'strap_talk.dart';
import 'strap_visit.dart';

/// How far back the phone is read. Android shows an app nothing from more than 30 days before it
/// was first allowed to look.
const daysRead = 30;

/// What straps and watches left on this phone, app by app. Throws when Android fails to hand it over.
Future<List<NightsInput>> readNights(HealthStore health, Session session, DeviceSettings device) async {
  // From noon, when hardly anybody sleeps: the first night read has to be whole.
  final from = momentOf(addDays(session.today(), -daysRead), '12:00', zoneNamed(session.timeZone));
  return nightsToSend(await health.read(from, DateTime.now()), leftOut: device.healthLeftOut);
}

/// How many nights were news to the server, and why it did not get all of them, when it did not.
typedef SentNights = ({int changed, Object? problem});

Future<SentNights> sendNights(Api api, List<NightsInput> nights) async {
  var changed = 0;
  Object? problem;
  for (final input in nights) {
    try {
      final answer = await api.syncNights(body: input);
      changed += answer.saved + answer.removed;
    } on Object catch (error) {
      debugPrint('The nights of ${input.tracker?.id} did not reach the server: $error');
      problem ??= error;
      // What is wrong with the nights of one app does not keep back those of another.
      if (error is! ApiProblem || error.status != 422) break;
    }
  }
  return (changed: changed, problem: problem);
}

/// How long the strap is visited while nobody looks: Android gives a job ten minutes, and then stops
/// it wherever it is. What is left waits in the strap for the next hour.
const _longestVisit = Duration(minutes: 7);

/// The hourly round of a closed app. All there is of the app then is who is logged in, the choices
/// of this phone, and what it keeps of the strap.
Future<void> syncWhileClosed(
  http.Client client,
  SecretStore secrets,
  LocalDb deviceDb,
  HealthStore health,
  UsageStore usage,
  StrapRadio radio,
  Alarms alarms, {
  StrapPace pace = const StrapPace(),
}) async {
  final (session, device) = (Session(Api(client), secrets), DeviceSettings(deviceDb));
  await (session.restore(), device.load()).wait;
  final person = session.userId;
  final mayRead = person != null && (await health.allowedWhileClosed() ?? false);
  final sleep = mayRead && device.health && await health.allowed();
  final signals = mayRead ? await signalsRead(health, device) : (steps: false, heart: false);
  // How the phone was used is not in Health Connect, so nothing there has to let a closed app in.
  final screen = person != null && await screenRead(usage, device);
  final reads = sleep || signals.steps || signals.heart || screen;
  for (final (wanted, what) in [
    (sleep, () async => sendNights(session.api, await readNights(health, session, device))),
    (signals.steps || signals.heart, () => sendAppSignals(session.api, health, session, device)),
    (screen, () => sendScreen(session.api, usage, session, device)),
  ]) {
    if (!wanted) continue;
    try {
      await what();
    } on PlatformException catch (error) {
      // The next hour may be better, and the strap has nothing to do with it.
      debugPrint('The phone could not be read: $error');
    }
  }
  final visits = session.userId != null && await _visitWhileClosed(session, radio, pace);
  // The session may have ended meanwhile: nothing of the person stays in sight.
  if (session.userId == null) await alarms.forget();
  // The last thing done, because Android stops whatever runs for something it is told to forget.
  if (!(reads || visits) || session.userId == null) await health.syncHourly(on: false);
}

/// Fetches what is new in the strap, and sends its nights with the steps and the pulse of its days. False when the person has none.
Future<bool> _visitWhileClosed(Session session, StrapRadio radio, StrapPace pace) async {
  final db = LocalDb(LocalDb.nameFor(session.userId!));
  try {
    final diary = StrapDiary(db, zoneNamed(session.timeZone));
    if (await diary.strap() == null) return false;
    final time = Stopwatch()..start();
    try {
      await visitStrap(radio, diary, until: () => time.elapsed > _longestVisit, pace: pace);
    } on StrapProblem catch (problem) {
      // Out of reach, most often: the nights that are here may still be news to the server.
      debugPrint('The visit to the strap ended: $problem');
    }
    final strap = await diary.strap();
    if (strap == null) return false;
    if (await diary.nightsOf(strap) case final nights?) await sendNights(session.api, [nights]);
    await sendStrapSignals(session.api, diary, strap);
    return true;
  } finally {
    await db.close();
  }
}
