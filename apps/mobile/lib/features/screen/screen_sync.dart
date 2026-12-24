/// The time this phone was in use, on its way to the server. Like nights, steps and the pulse it never
/// waits in the outbox, and nothing of it is kept on the phone: Android remembers the last days by
/// itself, so all of them are read and sent each time, and the server knows which are news.
library;

import 'package:flutter/foundation.dart';

import '../../api/api_client.dart';
import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../app/session.dart';
import '../../app/usage.dart';
import '../../domain/dates.dart';
import '../../domain/screen.dart';
import '../../i18n/texts.dart';

/// Whether the person wants it read here, and Android lets the app.
Future<bool> screenRead(UsageStore usage, DeviceSettings device) async => device.screen && (await usage.allowed() ?? false);

/// Reads how this phone was used, and sends its days under the name its steps go by. The problem,
/// when there was one worth a word. Throws when Android fails to hand it over.
Future<Object?> sendScreen(Api api, UsageStore usage, Session session, DeviceSettings device) async {
  if (!await screenRead(usage, device)) return null;
  final now = DateTime.now();
  final records = await usage.read(
    from: now.subtract(const Duration(days: maxScreenDays)),
    to: now,
  );
  final days = screenDays(records, readAt: now, zone: zoneNamed(session.timeZone));
  if (days.isEmpty) return null;
  try {
    await api.syncScreen(
      body: ScreenInput(
        tracker: TrackerInput(id: await device.phoneTracker(), name: t('signals.phone')),
        days: days,
      ),
    );
    return null;
  } on Object catch (error) {
    debugPrint('The time in front of the screen did not reach the server: $error');
    // A server from before it took this has no such route, and one out of reach is asked again the
    // next time. Neither is anything the person can do something about.
    return error is ApiProblem && (error.isNetwork || error.status == 404) ? null : error;
  }
}
