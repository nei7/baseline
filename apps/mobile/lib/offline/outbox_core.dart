/// The outbox: changes the person made that the server has not confirmed yet. Every change is
/// written here first and sent from here, in the order it was made. Requests are safe to repeat, so
/// a change whose answer got lost is simply sent again. The same as apps/web/app/offline/outbox-core.ts.
library;

import 'dart:async';
import 'dart:math';

import '../api/schema.g.dart';

enum OpState { pending, dead }

class OutboxOp {
  const OutboxOp({
    required this.id,
    required this.method,
    required this.path,
    required this.key,
    this.body,
    this.attempts = 0,
    this.nextAttemptAt = 0,
    this.state = OpState.pending,
    this.lastError,
  });

  /// A UUIDv7, so ids sort in the order the changes were made.
  final String id;
  final String method;
  final String path;
  final Json? body;

  /// What the change is about, for example `habit-log:<habit>:<day>`. A newer change with the
  /// same key replaces an older one that was not sent yet: only the last state matters.
  final String key;
  final int attempts;

  /// Not to be sent before this moment (milliseconds since the epoch).
  final int nextAttemptAt;

  /// `dead`: the server refused it for good; kept so the person can be told.
  final OpState state;
  final String? lastError;

  OutboxOp _with({int? attempts, int? nextAttemptAt, OpState? state, String? lastError}) => OutboxOp(
    id: id,
    method: method,
    path: path,
    body: body,
    key: key,
    attempts: attempts ?? this.attempts,
    nextAttemptAt: nextAttemptAt ?? this.nextAttemptAt,
    state: state ?? this.state,
    lastError: lastError ?? this.lastError,
  );
}

abstract interface class OutboxStore {
  Future<List<OutboxOp>> all();
  Future<void> put(OutboxOp op);
  Future<void> delete(String id);
}

sealed class SendOutcome {
  const SendOutcome();

  /// How the answer to a request decides the fate of a change.
  factory SendOutcome.ofStatus(int status) {
    if (status >= 200 && status < 300) return const Sent();
    if (status == 401) return const Pause();
    if (status == 408 || status == 425 || status == 429 || status >= 500) return Retry('http $status');
    return Rejected('http $status');
  }
}

class Sent extends SendOutcome {
  const Sent();
}

/// No connection, a server error, too many requests: try again later.
class Retry extends SendOutcome {
  const Retry(this.error);
  final String error;
}

/// The session ended. Nothing is wrong with the change; it waits for the next login.
class Pause extends SendOutcome {
  const Pause();
}

/// The server understood and said no. Sending it again cannot help.
class Rejected extends SendOutcome {
  const Rejected(this.error);
  final String error;
}

typedef Waiting = ({int pending, int dead});

/// 1 s, 2 s, 4 s ... up to a minute.
int retryDelay(int attempts) => min(60000, 1000 * pow(2, min(10, max(0, attempts - 1))).toInt());

int _now() => DateTime.now().millisecondsSinceEpoch;

class Outbox {
  Outbox({required this.store, required this.send, required this.newId, this.now = _now});
  final OutboxStore store;
  final Future<SendOutcome> Function(OutboxOp op) send;
  final String Function() newId;
  final int Function() now;

  /// The end of the line of passes: each new one starts when the one before it has finished.
  Future<void> _lastPass = Future.value();

  Future<void> enqueue({required String method, required String path, required String key, Json? body}) async {
    for (final older in await store.all()) {
      if (older.key == key && older.state == OpState.pending) await store.delete(older.id);
    }
    await store.put(OutboxOp(id: newId(), method: method, path: path, key: key, body: body));
  }

  Future<Waiting> _pass() async {
    final ops = [...await store.all()]..sort((a, b) => a.id.compareTo(b.id));
    sending:
    for (final op in ops) {
      if (op.state == OpState.dead) continue;
      // Order matters: a change that has to wait holds back the ones made after it.
      if (op.nextAttemptAt > now()) break;
      switch (await send(op)) {
        case Sent():
          await store.delete(op.id);
        case Rejected(:final error):
          await store.put(op._with(state: OpState.dead, lastError: error));
        case Pause():
          break sending;
        case Retry(:final error):
          final attempts = op.attempts + 1;
          await store.put(op._with(attempts: attempts, nextAttemptAt: now() + retryDelay(attempts), lastError: error));
          break sending;
      }
    }
    return counts();
  }

  /// Sends what can be sent. Passes never overlap, and every call gets a pass of its own that
  /// starts after it, so a change stored just before the call is never left behind.
  Future<Waiting> flush() {
    final mine = _lastPass.then((_) => _pass());
    _lastPass = mine.then((_) {}, onError: (_) {});
    return mine;
  }

  Future<Waiting> counts() async {
    final ops = await store.all();
    return (pending: ops.where((op) => op.state == OpState.pending).length, dead: ops.where((op) => op.state == OpState.dead).length);
  }

  /// Forgets the changes the server refused, after the person was told about them.
  Future<void> discardDead() async {
    for (final op in await store.all()) {
      if (op.state == OpState.dead) await store.delete(op.id);
    }
  }

  /// Lets waiting changes go at once, for when the connection is known to be back.
  Future<void> retryNow() async {
    for (final op in await store.all()) {
      if (op.state == OpState.pending && op.nextAttemptAt > 0) await store.put(op._with(nextAttemptAt: 0));
    }
  }
}
