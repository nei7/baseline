/// Nights on their way from Health Connect to the server. The open app takes them there when somebody
/// looks at it (NightsStore), and Android has it done about every hour when nobody does. They never
/// wait in the outbox: that would be a copy of them on the phone, and they can be read again.
library;

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

import '../../api/api_client.dart';
import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/alarms.dart';
import '../../app/health.dart';
import '../../app/providers.dart';
import '../../app/session.dart';
import '../../domain/dates.dart';
import '../../domain/nights.dart';
import '../../offline/local_db.dart';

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

/// The hourly round of a closed app. All there is of the app then is who is logged in and the
/// choices of this phone.
Future<void> syncWhileClosed(http.Client client, SecretStore secrets, LocalDb deviceDb, HealthStore health, Alarms alarms) async {
  final (session, device) = (Session(Api(client), secrets), DeviceSettings(deviceDb));
  await (session.restore(), device.load()).wait;
  final may = session.userId != null && device.health && await health.allowed() && (await health.allowedWhileClosed() ?? false);
  if (may) await sendNights(session.api, await readNights(health, session, device));
  // The session may have ended meanwhile: nothing of the person stays in sight.
  if (session.userId == null) await alarms.keepNow(const []);
  // The last thing done, because Android stops whatever runs for something it is told to forget.
  if (!may || session.userId == null) await health.syncHourly(on: false);
}
