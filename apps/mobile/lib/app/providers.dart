/// What the whole app shares. Everything that belongs to a person hangs on [userIdProvider], so
/// logging out, or in as somebody else, starts it all anew with nothing of the person before.
library;

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../domain/content.dart';
import '../offline/local_db.dart';
import '../offline/outbox.dart';
import 'session.dart';
import 'store.dart';

/// These three are made before the first screen (see main.dart).
final sessionProvider = ChangeNotifierProvider<Session>((ref) => throw UnimplementedError());
final contentProvider = Provider<Content>((ref) => throw UnimplementedError());
final deviceProvider = ChangeNotifierProvider<DeviceSettings>((ref) => throw UnimplementedError());

final apiProvider = Provider<Api>((ref) => ref.read(sessionProvider).api);

final userIdProvider = Provider<String?>((ref) => ref.watch(sessionProvider.select((session) => session.userId)));

/// What is kept on the phone for the person.
final localDbProvider = Provider<LocalDb>((ref) {
  final userId = ref.watch(userIdProvider);
  final db = userId == null ? LocalDb.inMemory() : LocalDb(LocalDb.nameFor(userId));
  ref.onDispose(() => unawaited(db.close()));
  return db;
});

final outboxProvider = ChangeNotifierProvider<OutboxQueue>((ref) => OutboxQueue(ref.watch(localDbProvider), ref.watch(apiProvider)));

/// Choices that belong to this phone and not to the account.
class DeviceSettings extends Store {
  DeviceSettings(this._db);
  final LocalDb _db;

  ThemeMode theme = ThemeMode.system;

  /// Whether this phone shows reminders.
  bool reminders = false;

  /// Whether it shows the notification "now".
  bool now = false;

  /// Whether it reads nights from Health Connect, and the apps among them it leaves out, because
  /// the person removed them here.
  bool health = false;
  Set<String> healthLeftOut = const {};

  /// What measures the nights of the person, by id and the main one first, as the server last said:
  /// without a connection it tells which night of a day counts.
  List<String> trackers = const [];

  Future<void> load() async {
    theme = await _db.read('theme', (json) => ThemeMode.values.byName(json! as String)) ?? theme;
    reminders = await _db.read('reminders', (json) => json! as bool) ?? reminders;
    now = await _db.read('now', (json) => json! as bool) ?? now;
    health = await _db.read('health', (json) => json! as bool) ?? health;
    healthLeftOut = await _db.read('healthLeftOut', (json) => {...(json! as List).cast<String>()}) ?? healthLeftOut;
    trackers = await _db.read('trackers', (json) => [...(json! as List).cast<String>()]) ?? trackers;
  }

  Future<void> setTheme(ThemeMode mode) async {
    theme = mode;
    changed();
    await _db.write('theme', mode.name);
  }

  Future<void> setReminders({required bool on}) async {
    reminders = on;
    changed();
    await _db.write('reminders', on);
  }

  Future<void> setNow({required bool on}) async {
    now = on;
    changed();
    await _db.write('now', on);
  }

  /// Switched off, it forgets the apps too: whoever switches it on again starts anew.
  Future<void> setHealth({required bool on}) async {
    health = on;
    changed();
    await _db.write('health', on);
    if (on) return;
    await setHealthLeftOut(const {});
    await setTrackers(const []);
  }

  Future<void> setHealthLeftOut(Set<String> apps) async {
    healthLeftOut = apps;
    changed();
    await _db.write('healthLeftOut', [...apps]);
  }

  Future<void> setTrackers(List<String> ids) async {
    if (listEquals(ids, trackers)) return;
    trackers = ids;
    changed();
    await _db.write('trackers', ids);
  }
}
