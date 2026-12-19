import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../domain/nights.dart';
import '../domain/signals.dart';

/// What can be read apart from the rest: the person switches each on by itself, and Android asks about each.
enum HealthKind { sleep, steps, heart }

/// Health Connect, the store of health data inside Android, where the apps of straps and watches
/// write down nights, steps and the pulse, and the phone its own steps. Baseline only reads from it, and only when the person switched that on here
/// and allowed it in Android.
abstract interface class HealthStore {
  /// [onHour] is called about every hour once [syncHourly] is on, while the app is open, on the
  /// screen or behind it. For a closed app see nightsWhileClosed in main.dart.
  void start(Future<void> Function() onHour);

  /// Whether the phone has it as a part of Android: from version 14 on.
  Future<bool> available();

  /// Whether Android lets the app read it. What comes along with sleep (resting heart rate,
  /// breathing) may be refused: a night is then shown without it.
  Future<bool> allowed([HealthKind kind = HealthKind.sleep]);

  /// Asks the person, through Android. False when they said no, now or before.
  Future<bool> ask([HealthKind kind = HealthKind.sleep]);

  /// Whether Android also lets the app read while it is closed: the person decides about that
  /// separately. null when this Android cannot do it.
  Future<bool?> allowedWhileClosed();

  /// Asks for that alone.
  Future<bool> askWhileClosed();

  /// Has Android see to it about every hour that new nights are passed on, also after the phone was
  /// restarted, or no longer.
  Future<void> syncHourly({required bool on});

  /// Has Android let the app finish a round that is under way when the person leaves it. Otherwise
  /// an app nobody looks at is put to sleep within seconds.
  Future<void> syncOn();

  /// Opens the place in Android where they can change their mind.
  Future<void> openSettings();

  /// What was written down between two moments, by any app. Throws a [PlatformException] when Android fails to read it.
  Future<HealthRecords> read(DateTime from, DateTime to);

  /// The same about steps and the pulse, each from its own moment, or not at all.
  Future<SignalRecords> signals({required DateTime to, DateTime? stepsFrom, DateTime? heartFrom});
}

/// HealthReader.kt
class PhoneHealth implements HealthStore {
  const PhoneHealth();
  static const _channel = MethodChannel('baseline/health');

  @override
  void start(Future<void> Function() onHour) => _channel.setMethodCallHandler((call) async {
    if (call.method == 'sync') await onHour();
  });

  /// For the app without a screen (nightsWhileClosed in main.dart): all there is to do is [onHour].
  Future<void> startWithoutScreen(Future<void> Function() onHour) {
    start(onHour);
    return _channel.invokeMethod<void>('ready');
  }

  Future<bool> _yes(String question, [String? about]) async => await _channel.invokeMethod<bool>(question, about) ?? false;

  @override
  Future<bool> available() => _yes('available');
  @override
  Future<bool> allowed([HealthKind kind = HealthKind.sleep]) => _yes('allowed', kind.name);
  @override
  Future<bool> ask([HealthKind kind = HealthKind.sleep]) => _yes('ask', kind.name);
  @override
  Future<bool?> allowedWhileClosed() => _channel.invokeMethod<bool>('allowedWhileClosed');
  @override
  Future<bool> askWhileClosed() => _yes('askWhileClosed');
  @override
  Future<void> syncHourly({required bool on}) => _channel.invokeMethod<void>('syncHourly', on);
  @override
  Future<void> syncOn() => _channel.invokeMethod<void>('syncOn');
  @override
  Future<void> openSettings() => _channel.invokeMethod<void>('openSettings');

  @override
  Future<HealthRecords> read(DateTime from, DateTime to) async {
    final found = (await _channel.invokeMapMethod<String, Object?>('read', {'from': from.millisecondsSinceEpoch, 'to': to.millisecondsSinceEpoch}))!;
    return HealthRecords(
      sleep: [
        for (final item in _items(found['sleep']))
          SleepSession(
            source: item['source']! as String,
            start: _moment(item['start']),
            end: _moment(item['end']),
            offset: _offset(item['offset']),
            modified: _moment(item['modified']),
            stages: [
              for (final stage in item['stages']! as List)
                if (stage case [final int kind, final int start, final int end])
                  // A kind added to Android after this was written is sleep of an unknown sort.
                  (stage: kind < SleepStage.values.length ? SleepStage.values[kind] : SleepStage.unknown, start: _moment(start), end: _moment(end)),
            ],
          ),
      ],
      restingHr: _samples(found['restingHr']),
      hrv: _samples(found['hrv']),
      breaths: _samples(found['breaths']),
      apps: (found['apps']! as Map).cast<String, String>(),
    );
  }

  @override
  Future<SignalRecords> signals({required DateTime to, DateTime? stepsFrom, DateTime? heartFrom}) async {
    final found = (await _channel.invokeMapMethod<String, Object?>('signals', {
      'to': to.millisecondsSinceEpoch,
      'stepsFrom': stepsFrom?.millisecondsSinceEpoch,
      'heartFrom': heartFrom?.millisecondsSinceEpoch,
    }))!;
    return SignalRecords(
      steps: [
        for (final item in _items(found['steps']))
          (source: item['source']! as String, start: item['start']! as int, end: item['end']! as int, count: item['count']! as int),
      ],
      heart: {
        for (final MapEntry(:key, :value) in (found['heart']! as Map).entries)
          if (value case {'at': final Int64List at, 'beats': final Int64List beats}) key as String: (at: at, beats: beats),
      },
      apps: (found['apps']! as Map).cast<String, String>(),
    );
  }

  static Iterable<Map<Object?, Object?>> _items(Object? list) => (list! as List).cast<Map<Object?, Object?>>();
  static DateTime _moment(Object? millis) => DateTime.fromMillisecondsSinceEpoch(millis! as int, isUtc: true);
  static Duration _offset(Object? seconds) => Duration(seconds: seconds! as int);
  static List<Sample> _samples(Object? list) => [
    for (final item in _items(list))
      Sample(source: item['source']! as String, at: _moment(item['at']), offset: _offset(item['offset']), value: (item['value']! as num).toDouble()),
  ];
}

class NoHealth implements HealthStore {
  const NoHealth();
  @override
  void start(Future<void> Function() onHour) {}
  @override
  Future<bool> available() async => false;
  @override
  Future<bool> allowed([HealthKind kind = HealthKind.sleep]) async => false;
  @override
  Future<bool> ask([HealthKind kind = HealthKind.sleep]) async => false;
  @override
  Future<bool?> allowedWhileClosed() async => null;
  @override
  Future<bool> askWhileClosed() async => false;
  @override
  Future<void> syncHourly({required bool on}) async {}
  @override
  Future<void> syncOn() async {}
  @override
  Future<void> openSettings() async {}
  @override
  Future<HealthRecords> read(DateTime from, DateTime to) async => const HealthRecords();
  @override
  Future<SignalRecords> signals({required DateTime to, DateTime? stepsFrom, DateTime? heartFrom}) async => const SignalRecords();
}

final healthProvider = Provider<HealthStore>((ref) => const NoHealth());
