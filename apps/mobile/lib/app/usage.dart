import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../domain/screen.dart';

/// What Android remembers of how the phone was used. Baseline only reads it, and only when the
/// person switched that on here and allowed it on a page of the system's settings: Android has no
/// question to ask for this, as it has for the camera.
abstract interface class UsageStore {
  /// Whether the person let the app see it. null when this Android cannot do it: before version 9
  /// it does not say when the phone was locked.
  Future<bool?> allowed();

  /// Opens the page of the system's settings where the person allows it. False when this phone has no such page.
  Future<bool> openAccess();

  /// What happened between two moments. Nothing, until the phone is unlocked for the first time
  /// after it started. Throws a [PlatformException] when Android fails to read it.
  Future<UsageRecords> read({required DateTime from, required DateTime to});
}

/// UsageReader.kt
class PhoneUsage implements UsageStore {
  const PhoneUsage();
  static const _channel = MethodChannel('baseline/usage');

  @override
  Future<bool?> allowed() => _channel.invokeMethod<bool>('allowed');

  @override
  Future<bool> openAccess() async => await _channel.invokeMethod<bool>('openAccess') ?? false;

  @override
  Future<UsageRecords> read({required DateTime from, required DateTime to}) async {
    final found = (await _channel.invokeMapMethod<String, Object?>('read', {
      'from': from.millisecondsSinceEpoch,
      'to': to.millisecondsSinceEpoch,
      'kinds': [for (final kind in UsageKind.values) kind.number],
    }))!;
    return UsageRecords(
      at: found['at']! as Int64List,
      kinds: found['kinds']! as Int32List,
      screens: found['screens']! as Int32List,
      screenNames: (found['screenNames']! as List).cast<String>(),
      names: (found['names']! as Map).cast<String, String>(),
      homes: (found['homes']! as List).cast<String>().toSet(),
    );
  }
}

class NoUsage implements UsageStore {
  const NoUsage();
  @override
  Future<bool?> allowed() async => null;
  @override
  Future<bool> openAccess() async => false;
  @override
  Future<UsageRecords> read({required DateTime from, required DateTime to}) async => UsageRecords(at: Int64List(0), kinds: Int32List(0), screens: Int32List(0));
}

final usageProvider = Provider<UsageStore>((ref) => const NoUsage());
