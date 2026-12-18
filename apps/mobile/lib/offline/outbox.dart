import 'dart:async';

import '../api/api_client.dart';
import '../api/problem.dart';
import '../api/schema.g.dart';
import '../app/store.dart';
import '../domain/ids.dart';
import 'outbox_core.dart';

/// The queue of changes not yet confirmed by the server, for the logged-in person. [change] is
/// what screens call instead of a request: it stores the change and tries to send it.
class OutboxQueue extends Store {
  OutboxQueue(OutboxStore store, this._api) {
    _outbox = Outbox(store: store, send: _send, newId: newId);
    // Android says nothing about a server that is back, so while something waits it is tried
    // every half a minute, besides every opening of the app and every answer that comes again.
    _timer = Timer.periodic(const Duration(seconds: 30), (_) {
      if (pending > 0) unawaited(flush());
    });
    unawaited(_start());
  }

  final Api _api;
  late final Outbox _outbox;
  late final Timer _timer;

  int pending = 0;
  int dead = 0;

  /// Whether the changes have been waiting long enough to tell the person. With a connection each one
  /// is sent in a moment, and a notice that comes and goes makes the whole screen jump.
  bool held = false;
  Timer? _patience;

  Future<void> _start() async {
    _show(await _outbox.counts());
    if (pending > 0) await flush();
  }

  Future<SendOutcome> _send(OutboxOp op) async {
    if (isGone || _api.token == null) return const Pause();
    try {
      return SendOutcome.ofStatus((await _api.exchange(op.method, op.path, body: op.body)).statusCode);
    } on ApiProblem {
      return const Retry('network');
    }
  }

  void _show(Waiting counts) {
    if (isGone) return;
    if (counts.pending == pending && counts.dead == dead) return;
    pending = counts.pending;
    dead = counts.dead;
    if (pending == 0) {
      _patience?.cancel();
      _patience = null;
      held = false;
    } else {
      _patience ??= Timer(const Duration(seconds: 1), () {
        held = true;
        changed();
      });
    }
    changed();
  }

  /// Sends what is waiting. Resolves to whether everything is now on the server.
  Future<bool> flush() async {
    if (isGone) return false;
    final counts = await _outbox.flush();
    _show(counts);
    return counts.pending == 0;
  }

  /// Stores a change and tries to send it at once.
  Future<bool> change({required String method, required String path, required String key, Json? body}) async {
    await _outbox.enqueue(method: method, path: path, key: key, body: body);
    _show(await _outbox.counts());
    return flush();
  }

  Future<bool> retryNow() async {
    if (isGone) return false;
    await _outbox.retryNow();
    return flush();
  }

  Future<void> discardDead() async {
    await _outbox.discardDead();
    _show(await _outbox.counts());
  }

  @override
  void dispose() {
    _timer.cancel();
    _patience?.cancel();
    super.dispose();
  }
}
