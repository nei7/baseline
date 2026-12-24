import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/schema.g.dart';
import '../i18n/texts.dart';

/// A button of a notification: what it says, and the line a tap on it writes down. What the line
/// means is read in one place, domain/ticks.dart.
typedef NoticeButton = ({String label, String tick});

/// One step of a scale: what stands on it, what it is called for somebody who does not see it,
/// and the line a tap on it writes down.
typedef NoticeStep = ({String label, String name, String tick});

/// A scale in the open notification: one touch for each step, and a word at either end.
typedef NoticeScale = ({List<NoticeStep> steps, String low, String high});

/// What a locked screen says instead, on a phone that hides what notifications hold.
typedef LockedNotice = ({String title, String? body});

/// What the notification "now" says from a moment on. Without a [title] it is not there.
typedef NowFrame = ({DateTime at, String? title, List<String> lines, List<NoticeButton> buttons, String path});

/// reminders  come at about their hour, when it suits the battery, and slide in over the screen
/// timers     come on the second, and ring
/// workout    the same, for the one notification of a workout in progress: apart from the others in the
///            settings of the phone and on its screen, where Android 16 may keep it on top
///
/// Android lets the person set each up apart, under these names. Which channel of Android stands
/// behind a kind is its business (Notices.kt): reminders got a second one, because the first could
/// not slide in, and with it the person's choice of its sound started anew.
enum NoticeChannel { reminders, timers, workout }

/// One notification and the moment it comes at. All of it is decided here; Android only shows it
/// (Notices.kt).
@immutable
class PhoneNotice {
  const PhoneNotice({
    required this.id,
    required this.at,
    required this.channel,
    required this.title,
    this.body,
    required this.path,
    this.buttons = const [],
    this.scale,
    this.locked,
    this.until,
    this.exact = false,
    this.untilHeard = false,
    this.quiet = false,
    this.ongoing = false,
    this.countsTo,
    this.countsFrom,
  });

  /// Its place among the notifications of the app. Two with the same number follow one another
  /// in that place: the later one takes over when its moment comes.
  final int id;
  final DateTime at;
  final NoticeChannel channel;
  final String title;
  final String? body;

  /// The screen a tap on it opens.
  final String path;

  /// At most three: Android shows no more.
  final List<NoticeButton> buttons;
  final NoticeScale? scale;
  final LockedNotice? locked;

  /// From this moment on it is of no use: it is not shown any more if its own moment was missed,
  /// and goes from the screen by itself.
  final DateTime? until;

  /// On the second, and not when it suits the battery.
  final bool exact;

  /// It rings again and again until the person reacts: a pot is louder than a phone.
  final bool untilHeard;

  /// No sound, no vibration and nothing sliding in over what the person is doing.
  final bool quiet;

  /// It stays until it is taken off, and a tap on a button takes only the buttons: what comes of
  /// the tap is shown in the same place.
  final bool ongoing;

  /// The moment a countdown in it runs to.
  final DateTime? countsTo;

  /// The moment a clock in it counts up from.
  final DateTime? countsFrom;

  Json toJson() => {
    'id': id,
    'at': at.millisecondsSinceEpoch,
    'channel': channel.name,
    'title': title,
    'body': body,
    'path': path,
    'buttons': [for (final (:label, :tick) in buttons) _button(label, tick)],
    if (scale case (:final steps, :final low, :final high))
      'scale': {
        'steps': [
          for (final (:label, :name, :tick) in steps) {'label': label, 'name': name, 'tick': tick},
        ],
        'low': low,
        'high': high,
      },
    if (locked case (:final title, :final body)) 'locked': {'title': title, 'body': body},
    'until': ?until?.millisecondsSinceEpoch,
    if (exact) 'exact': true,
    if (untilHeard) 'insistent': true,
    if (quiet) 'quiet': true,
    if (ongoing) 'ongoing': true,
    'countsTo': ?countsTo?.millisecondsSinceEpoch,
    'countsFrom': ?countsFrom?.millisecondsSinceEpoch,
  };

  static Json _button(String label, String tick) => {'label': label, 'tick': tick};

  @override
  bool operator ==(Object other) => other is PhoneNotice && jsonEncode(other.toJson()) == jsonEncode(toJson());

  @override
  int get hashCode => Object.hash(id, at);

  @override
  String toString() => jsonEncode(toJson());
}

/// Notifications of this phone. They are planned here and shown by Android itself, also when the
/// app is closed; nothing about them leaves the phone.
abstract interface class Alarms {
  /// [onOpen] gets the screen a tapped notification leads to, [onTicked] is called when a button
  /// of one was tapped: see [ticks].
  Future<void> start(void Function(String path) onOpen, {required Future<void> Function() onTicked});

  /// Whether Android lets the app show notifications.
  Future<bool> allowed();

  /// Asks the person, through Android. False when they said no, now or before.
  Future<bool> ask();

  /// The notifications of one [group] from now on. Android shows each at its moment by itself, also
  /// after the phone was restarted. What the group had before and is not among them goes, from the
  /// screen too, unless [stay] names it: those whose moment has passed and that may still be there.
  /// One of those that Android has not got round to showing yet is shown at once.
  Future<void> keep(String group, List<PhoneNotice> notices, {Set<int> stay = const {}});

  /// One at once, apart from every group.
  Future<void> show(PhoneNotice notice);

  /// Moments of one [group] at which nothing is shown: Android wakes Dart instead, the open app or
  /// one without a screen, and `onTicked` of [start] is called. For what only the person's server
  /// can tell. What is to be done then is not said here: whoever asked knows by the clock.
  /// [exact]: on the second, and not when it suits the battery.
  Future<void> wakeAt(String group, List<DateTime> moments, {bool exact = false});

  /// The quiet notification that says what is on now: what it says from which moment, for days
  /// ahead. Android changes it on time by itself. An empty list takes all of it off the phone.
  Future<void> keepNow(List<NowFrame> frames);

  /// The lines of the buttons that were tapped and not taken in yet. Each waits on the phone until [tookIn].
  Future<List<String>> ticks();
  Future<void> tookIn(String tick);

  /// Nobody is logged in any more: nothing planned, nothing on the screen and no tap that waits stays.
  Future<void> forget();
}

/// The groups of [Alarms.keep], each kept by its own store.
const remindersGroup = 'reminders';

/// Named as when it held only the rest: a plan of the version before is replaced, not left behind.
const workoutGroup = 'rest';
const setGroup = 'set';
const kitchenGroup = 'kitchen';
const weekGroup = 'week';

/// The places of the moments of [Alarms.wakeAt]. Nothing is ever shown in them.
const _wakeIds = 37;

class PhoneAlarms implements Alarms {
  static const _android = MethodChannel('baseline/now');

  @override
  Future<void> start(void Function(String path) onOpen, {required Future<void> Function() onTicked}) async {
    _android.setMethodCallHandler((call) async {
      if (call.method == 'open') onOpen(call.arguments as String);
      if (call.method == 'ticked') await onTicked();
    });
    if (await _android.invokeMethod<String>('opened') case final path?) onOpen(path);
  }

  @override
  Future<bool> allowed() async => await _android.invokeMethod<bool>('allowed') ?? false;

  @override
  Future<bool> ask() async => await _android.invokeMethod<bool>('ask') ?? false;

  /// For the app without a screen (tickedOff in main.dart): all there is to do is [onTicked].
  Future<void> startWithoutScreen(Future<void> Function() onTicked) {
    _android.setMethodCallHandler((call) async {
      if (call.method == 'ticked') await onTicked();
    });
    return _android.invokeMethod<void>('ready');
  }

  /// What Android calls the kinds in its settings.
  Json get _channels => {for (final channel in NoticeChannel.values) channel.name: t('alarms.${channel.name}')};

  @override
  Future<void> keep(String group, List<PhoneNotice> notices, {Set<int> stay = const {}}) => _android.invokeMethod<void>(
    'keepNotices',
    jsonEncode({
      'group': group,
      'channels': _channels,
      'notices': [for (final notice in notices) notice.toJson()],
      'stay': [...stay],
    }),
  );

  @override
  Future<void> show(PhoneNotice notice) => _android.invokeMethod<void>('showNotice', jsonEncode({'channels': _channels, 'notice': notice.toJson()}));

  @override
  Future<void> wakeAt(String group, List<DateTime> moments, {bool exact = false}) => _android.invokeMethod<void>(
    'keepNotices',
    jsonEncode({
      'group': group,
      'channels': _channels,
      'notices': [
        for (final (index, at) in moments.indexed) {'id': _wakeIds + index, 'at': at.millisecondsSinceEpoch, 'asks': true, if (exact) 'exact': true},
      ],
      'stay': const <int>[],
    }),
  );

  @override
  Future<void> keepNow(List<NowFrame> frames) => _android.invokeMethod<void>(
    'keep',
    frames.isEmpty
        ? null
        : jsonEncode({
            'channel': t('now.title'),
            'locked': t('now.locked'),
            'frames': [
              for (final frame in frames)
                {
                  'at': frame.at.millisecondsSinceEpoch,
                  'title': frame.title,
                  'lines': frame.lines,
                  'buttons': [
                    for (final (:label, :tick) in frame.buttons) {'label': label, 'tick': tick},
                  ],
                  'path': frame.path,
                },
            ],
          }),
  );

  @override
  Future<List<String>> ticks() async => await _android.invokeListMethod<String>('ticks') ?? const [];

  @override
  Future<void> tookIn(String tick) => _android.invokeMethod<void>('tookIn', tick);

  @override
  Future<void> forget() => _android.invokeMethod<void>('forget');

  /// What Android shows of the app at this moment, each as its number, channel, title, text, the
  /// words on its buttons and whether it has a scale. For the scenarios on the emulator. The line
  /// above the reminders is told only when it is asked for.
  Future<List<Json>> shown({bool above = false}) async => [
    for (final notice in await _android.invokeListMethod<Map<Object?, Object?>>('shown') ?? const <Map<Object?, Object?>>[])
      if (above || notice['above'] != true) notice.cast<String, Object?>(),
  ];

  /// Sends what a finger on a button of the notification [id] sends: the button that says [label],
  /// or the step of its scale that writes down [tick], which is the [index]th thing to touch there.
  /// With neither, a finger on the notification itself, which opens the app.
  /// False when Android shows no such button. For the scenarios on the emulator too: nobody can
  /// reach into the notifications of Android from inside the app.
  Future<bool> press(int id, {String? label, String? tick, int index = 0}) async =>
      await _android.invokeMethod<bool>('press', {'id': id, 'label': label, 'tick': tick, 'index': index}) ?? false;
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
  Future<void> keep(String group, List<PhoneNotice> notices, {Set<int> stay = const {}}) async {}
  @override
  Future<void> show(PhoneNotice notice) async {}
  @override
  Future<void> wakeAt(String group, List<DateTime> moments, {bool exact = false}) async {}
  @override
  Future<void> keepNow(List<NowFrame> frames) async {}
  @override
  Future<List<String>> ticks() async => const [];
  @override
  Future<void> tookIn(String tick) async {}
  @override
  Future<void> forget() async {}
}

final alarmsProvider = Provider<Alarms>((ref) => const NoAlarms());

/// The timers that are counting. While the app is on the screen each shows itself. When it leaves,
/// Android shows them, with their buttons, and stops when it returns: whoever keeps timers plans
/// them anew at both moments.
class TimerBook {
  TimerBook(this._alarms, {this.away = false});
  final Alarms _alarms;
  final Map<Object, Future<void> Function()> _owners = {};
  bool _asked = false;

  /// Whether the app is off the screen, or has none.
  bool away;

  void add(Object owner, Future<void> Function() plan) => _owners[owner] = plan;
  void remove(Object owner) => _owners.remove(owner);

  /// Asked when the first timer starts: then it is clear what the permission is for.
  Future<void> askOnce() async {
    if (_asked) return;
    _asked = true;
    if (!await _alarms.allowed()) await _alarms.ask();
  }

  Future<void> leave() => _turn(away: true);
  Future<void> comeBack() => _turn(away: false);

  Future<void> _turn({required bool away}) async {
    this.away = away;
    for (final plan in [..._owners.values]) {
      await plan();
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

/// One short sound, over the music in the headphones: for the last seconds of a timed set, when
/// nobody looks at the phone. [long] at its end.
Future<void> beep({bool long = false}) async {
  try {
    await const MethodChannel('baseline/device').invokeMethod<void>('beep', long);
  } on Exception catch (error) {
    debugPrint('No sound: $error');
  }
}
