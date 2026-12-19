import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../api/api_client.dart';
import '../api/problem.dart';
import '../api/schema.g.dart';
import '../domain/dates.dart';
import '../i18n/texts.dart';
import '../offline/local_db.dart';
import '../offline/outbox.dart';
import '../widgets/overlays.dart';
import 'providers.dart';
import 'session.dart';
import 'store.dart';

/// A store with the data of the logged-in person. Make its provider with [personalStore], so that
/// it goes away together with them.
abstract class PersonalStore extends Store {
  PersonalStore(Ref ref) : api = ref.read(apiProvider), session = ref.read(sessionProvider), db = ref.read(localDbProvider), outbox = ref.read(outboxProvider);

  final Api api;
  final Session session;
  final LocalDb db;
  final OutboxQueue outbox;

  /// Counts the changes made here, so that an answer that was on its way meanwhile is known to be out of date.
  int changes = 0;

  LocalDate get currentDate => session.today();

  /// Changes still waiting would be missing from the server's answer and vanish from the screen,
  /// so they go first.
  Future<void> sendFirst() async {
    if (!await outbox.flush()) throw ApiProblem.network;
  }

  /// Whether what the server answered is older than what is on the screen.
  bool outdated(int asked) => asked != changes || outbox.pending > 0;

  /// Puts a change into the outbox. null when it could not even be stored on the phone, which
  /// the person is told: showing it as done would be a lie.
  Future<bool?> queue(String method, String path, String key, [Json? body]) async {
    changes++;
    try {
      return await outbox.change(method: method, path: path, key: key, body: body);
    } on Exception catch (error) {
      if (isGone) return false;
      debugPrint('A change could not be stored: $error');
      toast(t('sync.failed'), body: t('sync.failedBody'), icon: LucideIcons.triangleAlert);
      return null;
    }
  }

  /// Keeps an answer on the phone. The screen works without the copy; it just cannot open offline next time.
  Future<void> keep(String key, Object? value) async {
    if (isGone) return;
    try {
      await db.write(key, value);
    } on Exception catch (error) {
      debugPrint('$key could not be kept: $error');
    }
  }

  Future<T?> kept<T>(String key, T Function(Json json) make) => fromPhone(() => db.read(key, (value) => make(value! as Json)));

  /// What [read] finds on the phone. null also when it cannot be read: most often the person has logged out meanwhile.
  Future<T?> fromPhone<T>(Future<T?> Function() read) async {
    if (isGone) return null;
    try {
      return await read();
    } on Exception {
      return null;
    }
  }
}

ChangeNotifierProvider<S> personalStore<S extends PersonalStore>(S Function(Ref ref) make) => ChangeNotifierProvider<S>((ref) {
  ref.watch(userIdProvider);
  return make(ref);
});
