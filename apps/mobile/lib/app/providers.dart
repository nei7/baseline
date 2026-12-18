/// What the whole app shares. Everything that belongs to a person hangs on [userIdProvider], so
/// logging out, or in as somebody else, starts it all anew with nothing of the person before.
library;

import 'dart:async';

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

  Future<void> load() async {
    theme = await _db.read('theme', (json) => ThemeMode.values.byName(json! as String)) ?? theme;
    reminders = await _db.read('reminders', (json) => json! as bool) ?? reminders;
    now = await _db.read('now', (json) => json! as bool) ?? now;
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
}
