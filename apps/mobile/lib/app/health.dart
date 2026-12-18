import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../domain/nights.dart';

/// Health Connect, the store of health data inside Android, where the apps of straps and watches
/// write down nights. Baseline only reads from it, and only when the person switched that on here
/// and allowed it in Android.
abstract interface class HealthStore {
  /// Whether the phone has it as a part of Android: from version 14 on.
  Future<bool> available();

  /// Whether Android lets the app read sleep. The rest (heart rate, breathing) may be refused: a
  /// night is then shown without it.
  Future<bool> allowed();

  /// Asks the person, through Android. False when they said no, now or before.
  Future<bool> ask();

  /// Opens the place in Android where they can change their mind.
  Future<void> openSettings();

  /// What was written down between two moments, by any app. Throws a [PlatformException] when Android fails to read it.
  Future<HealthRecords> read(DateTime from, DateTime to);
}

/// HealthReader.kt
class PhoneHealth implements HealthStore {
  const PhoneHealth();
  static const _channel = MethodChannel('baseline/health');

  Future<bool> _yes(String question) async => await _channel.invokeMethod<bool>(question) ?? false;

  @override
  Future<bool> available() => _yes('available');
  @override
  Future<bool> allowed() => _yes('allowed');
  @override
  Future<bool> ask() => _yes('ask');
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
  Future<bool> available() async => false;
  @override
  Future<bool> allowed() async => false;
  @override
  Future<bool> ask() async => false;
  @override
  Future<void> openSettings() async {}
  @override
  Future<HealthRecords> read(DateTime from, DateTime to) async => const HealthRecords();
}

final healthProvider = Provider<HealthStore>((ref) => const NoHealth());
