import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timezone/timezone.dart' as tz;

import '../i18n/texts.dart';

/// Something that rings at a moment.
typedef Ring = ({int id, DateTime at, String title, String? body, String path});

/// What the notification "now" says from a moment on. Without a [title] it is not there. [tick]
/// names what its button ticks off; without it there is no button.
typedef NowFrame = ({DateTime at, String? title, List<String> lines, String? tick, String path});

/// Notifications of this phone. They are planned here and shown by Android itself, also when the
/// app is closed; nothing about them leaves the phone.
abstract interface class Alarms {
  /// [onOpen] gets the screen a tapped notification leads to, [onTicked] is called when something
  /// was ticked off in the notification "now": see [ticks].
  Future<void> start(void Function(String path) onOpen, {required Future<void> Function() onTicked});

  /// Whether Android lets the app show notifications.
  Future<bool> allowed();

  /// Asks the person, through Android. False when they said no, now or before.
  Future<bool> ask();

  /// A timer: rings on time, even when the phone sleeps. With [untilHeard] it rings again and
  /// again until the person reacts: a pot is louder than a phone.
  Future<void> ring(Ring ring, {bool untilHeard = false});

  /// A reminder: comes at about its hour, when it suits the battery.
  Future<void> remind(Ring ring);

  /// The same, at once.
  Future<void> show(Ring ring);
  Future<void> cancel(int id);

  /// The ids of what is planned and has not been shown yet.
  Future<Set<int>> planned();

  /// The quiet notification that says what is on now: what it says from which moment, for days
  /// ahead. Android changes it on time by itself. An empty list takes all of it off the phone.
  Future<void> keepNow(List<NowFrame> frames);

  /// What was ticked off in it and not taken in yet. It waits on the phone until [tookIn].
  Future<List<String>> ticks();
  Future<void> tookIn(String tick);
}

/// Notification.FLAG_INSISTENT of Android.
const _insistent = 4;

class PhoneAlarms implements Alarms {
  static const _now = MethodChannel('baseline/now');

  final _plugin = FlutterLocalNotificationsPlugin();
  AndroidFlutterLocalNotificationsPlugin? get _android => _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();

  @override
  Future<void> start(void Function(String path) onOpen, {required Future<void> Function() onTicked}) async {
    _now.setMethodCallHandler((call) async {
      if (call.method == 'open') onOpen(call.arguments as String);
      if (call.method == 'ticked') await onTicked();
    });
    if (await _now.invokeMethod<String>('opened') case final path?) onOpen(path);

    void open(NotificationResponse? response) {
      final path = response?.payload;
      if (path != null && path.startsWith('/')) onOpen(path);
    }

    await _plugin.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings('ic_notification')),
      onDidReceiveNotificationResponse: open,
    );
    final launch = await _plugin.getNotificationAppLaunchDetails();
    if (launch?.didNotificationLaunchApp ?? false) open(launch?.notificationResponse);
  }

  @override
  Future<bool> allowed() async => await _android?.areNotificationsEnabled() ?? false;

  @override
  Future<bool> ask() async => await _android?.requestNotificationsPermission() ?? false;

  Future<void> _plan(Ring ring, AndroidNotificationDetails details, AndroidScheduleMode mode) => _plugin.zonedSchedule(
    id: ring.id,
    title: ring.title,
    body: ring.body,
    payload: ring.path,
    scheduledDate: tz.TZDateTime.from(ring.at, tz.UTC),
    notificationDetails: NotificationDetails(android: details),
    androidScheduleMode: mode,
  );

  @override
  Future<void> ring(Ring ring, {bool untilHeard = false}) async {
    final exact = await _android?.canScheduleExactNotifications() ?? false;
    await _plan(
      ring,
      AndroidNotificationDetails(
        'timers',
        t('alarms.timers'),
        importance: Importance.max,
        priority: Priority.max,
        category: AndroidNotificationCategory.alarm,
        audioAttributesUsage: AudioAttributesUsage.alarm,
        enableVibration: true,
        vibrationPattern: Int64List.fromList([0, 400, 200, 400]),
        additionalFlags: untilHeard ? Int32List.fromList([_insistent]) : null,
      ),
      exact ? AndroidScheduleMode.exactAllowWhileIdle : AndroidScheduleMode.inexactAllowWhileIdle,
    );
  }

  AndroidNotificationDetails get _reminder => AndroidNotificationDetails('reminders', t('alarms.reminders'), category: AndroidNotificationCategory.reminder);

  @override
  Future<void> remind(Ring ring) => _plan(ring, _reminder, AndroidScheduleMode.inexactAllowWhileIdle);

  @override
  Future<void> show(Ring ring) => _plugin.show(
    id: ring.id,
    title: ring.title,
    body: ring.body,
    payload: ring.path,
    notificationDetails: NotificationDetails(android: _reminder),
  );

  @override
  Future<void> cancel(int id) => _plugin.cancel(id: id);

  @override
  Future<Set<int>> planned() async => {for (final request in await _plugin.pendingNotificationRequests()) request.id};

  /// For the app without a screen (tickedOff in main.dart): all there is to do is [onTicked].
  Future<void> startWithoutScreen(Future<void> Function() onTicked) {
    _now.setMethodCallHandler((call) async {
      if (call.method == 'ticked') await onTicked();
    });
    return _now.invokeMethod<void>('ready');
  }

  @override
  Future<void> keepNow(List<NowFrame> frames) => _now.invokeMethod<void>(
    'keep',
    frames.isEmpty
        ? null
        : jsonEncode({
            'channel': t('now.title'),
            'done': t('now.done'),
            'locked': t('now.locked'),
            'frames': [
              for (final frame in frames)
                {'at': frame.at.millisecondsSinceEpoch, 'title': frame.title, 'lines': frame.lines, 'tick': frame.tick, 'path': frame.path},
            ],
          }),
  );

  @override
  Future<List<String>> ticks() async => await _now.invokeListMethod<String>('ticks') ?? const [];

  @override
  Future<void> tookIn(String tick) => _now.invokeMethod<void>('tookIn', tick);
}

/// Replaced in main.dart; on its own it does nothing, which is what tests want.
class NoAlarms implements Alarms {
  const NoAlarms();
  @override
  Future<void> start(void Function(String path) onOpen, {required Future<void> Function() onTicked}) async {}
  @override
  Future<bool> allowed() async => false;
  @override
  Future<bool> ask() async => false;
  @override
  Future<void> ring(Ring ring, {bool untilHeard = false}) async {}
  @override
  Future<void> remind(Ring ring) async {}
  @override
  Future<void> show(Ring ring) async {}
  @override
  Future<void> cancel(int id) async {}
  @override
  Future<Set<int>> planned() async => const {};
  @override
  Future<void> keepNow(List<NowFrame> frames) async {}
  @override
  Future<List<String>> ticks() async => const [];
  @override
  Future<void> tookIn(String tick) async {}
}

final alarmsProvider = Provider<Alarms>((ref) => const NoAlarms());

/// The timers that are counting. While the app is on the screen each shows itself; when the app
/// goes to the back, they are handed to Android, and taken back when it returns.
class TimerBook {
  TimerBook(this._alarms);
  final Alarms _alarms;
  final Map<Object, Iterable<Ring> Function()> _sources = {};
  final Set<int> _handed = {};
  bool _asked = false;

  void add(Object owner, Iterable<Ring> Function() rings) => _sources[owner] = rings;
  void remove(Object owner) => _sources.remove(owner);

  /// Asked when the first timer starts: then it is clear what the permission is for.
  Future<void> askOnce() async {
    if (_asked) return;
    _asked = true;
    if (!await _alarms.allowed()) await _alarms.ask();
  }

  Future<void> handOver() async {
    final now = DateTime.now();
    for (final ring in [for (final rings in _sources.values) ...rings()]) {
      if (!ring.at.isAfter(now)) continue;
      _handed.add(ring.id);
      await _alarms.ring(ring);
    }
  }

  Future<void> takeBack() async {
    final ids = {..._handed};
    _handed.clear();
    for (final id in ids) {
      await _alarms.cancel(id);
    }
  }
}

final timerBookProvider = Provider<TimerBook>((ref) => TimerBook(ref.watch(alarmsProvider)));

/// Two short shakes, for a timer that ends while the app is on the screen.
Future<void> shake() async {
  try {
    await const MethodChannel('baseline/device').invokeMethod<void>('shake');
  } on Exception catch (error) {
    debugPrint('No vibration: $error');
  }
}
