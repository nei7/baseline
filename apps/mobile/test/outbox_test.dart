/// The same cases as apps/web/tests/unit/outbox.test.ts: both apps queue changes the same way.
library;

import 'dart:async';

import 'package:baseline/offline/local_db.dart';
import 'package:baseline/offline/outbox_core.dart';
import 'package:flutter_test/flutter_test.dart' hide Retry;
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

const _gone = (pending: 0, dead: 0);

/// An outbox on a real database whose sends are answered from a script, with a clock the test moves.
class _Harness {
  _Harness([FutureOr<SendOutcome> Function(OutboxOp op)? answers]) {
    outbox = Outbox(
      store: store,
      now: () => time,
      newId: () => 'op-${(++_counter).toString().padLeft(3, '0')}',
      send: (op) async {
        final outcome = await (answers?.call(op) ?? const Sent());
        if (outcome is Sent) sent.add('${op.method} ${op.path}');
        return outcome;
      },
    );
  }

  final store = LocalDb.inMemory();
  final sent = <String>[];
  late final Outbox outbox;
  int time = 1000;
  int _counter = 0;

  Future<void> tick(String habit, {String method = 'PUT'}) => outbox.enqueue(
    method: method,
    path: '/api/v1/habits/$habit/logs/2026-12-16',
    key: 'habit-log:$habit:2026-12-16',
    body: method == 'PUT' ? {'status': 'done'} : null,
  );
}

void main() {
  setUpAll(() {
    sqfliteFfiInit();
    databaseFactory = databaseFactoryFfi;
  });

  test('sends changes in the order they were made and forgets them once sent', () async {
    final h = _Harness();
    await h.tick('a');
    await h.tick('b');
    await h.tick('c');
    expect(await h.outbox.flush(), _gone);
    expect(h.sent.map((line) => line.split('/')[4]), ['a', 'b', 'c']);
    expect(await h.store.all(), isEmpty);
  });

  test('keeps only the last of several changes to the same thing', () async {
    final h = _Harness();
    await h.tick('a');
    await h.tick('a', method: 'DELETE');
    await h.tick('b');
    await h.outbox.flush();
    expect(h.sent, ['DELETE /api/v1/habits/a/logs/2026-12-16', 'PUT /api/v1/habits/b/logs/2026-12-16']);
  });

  test('never runs two passes at once', () async {
    var inFlight = 0;
    var most = 0;
    final h = _Harness((_) async {
      most = ++inFlight > most ? inFlight : most;
      await Future<void>.delayed(const Duration(milliseconds: 5));
      inFlight--;
      return const Sent();
    });
    await h.tick('a');
    await h.tick('b');
    await Future.wait([h.outbox.flush(), h.outbox.flush(), h.outbox.flush()]);
    expect(most, 1);
    expect(h.sent, hasLength(2));
  });

  test('sends a change made while a pass is running, without waiting for another occasion', () async {
    final firstIsOut = Completer<void>();
    final h = _Harness((op) async {
      // The first request stays in the air until the test lets it land.
      if (op.path.contains('/a/')) await firstIsOut.future;
      return const Sent();
    });
    await h.tick('a');
    final first = h.outbox.flush();
    await Future<void>.delayed(const Duration(milliseconds: 20));
    // Made after the running pass had already read the queue.
    await h.tick('b');
    final second = h.outbox.flush();
    firstIsOut.complete();
    await first;
    expect(await second, _gone);
    expect(h.sent, hasLength(2));
  });

  test('without a connection waits, holds back later changes, and tries again later', () async {
    var online = false;
    final h = _Harness((_) => online ? const Sent() : const Retry('network'));
    await h.tick('a');
    await h.tick('b');
    expect(await h.outbox.flush(), (pending: 2, dead: 0));
    // Too early: nothing is even attempted.
    online = true;
    h.time += 500;
    await h.outbox.flush();
    expect(h.sent, isEmpty);
    h.time += 600;
    expect(await h.outbox.flush(), _gone);
    expect(h.sent, hasLength(2));
  });

  test('can be told the connection is back', () async {
    var online = false;
    final h = _Harness((_) => online ? const Sent() : const Retry('network'));
    await h.tick('a');
    await h.outbox.flush();
    online = true;
    await h.outbox.retryNow();
    await h.outbox.flush();
    expect(h.sent, hasLength(1));
  });

  test('doubles the pause up to a minute', () {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(retryDelay), [1000, 2000, 4000, 8000, 16000, 32000, 60000, 60000]);
  });

  test('sets aside a change the server refuses and carries on with the rest', () async {
    final h = _Harness((op) => op.path.contains('/bad/') ? const Rejected('http 422') : const Sent());
    await h.tick('a');
    await h.tick('bad');
    await h.tick('c');
    expect(await h.outbox.flush(), (pending: 0, dead: 1));
    expect(h.sent, hasLength(2));
    await h.outbox.discardDead();
    expect(await h.outbox.counts(), _gone);
  });

  test('does not let a refused change block a newer one for the same thing', () async {
    var refuse = true;
    final h = _Harness((_) => refuse ? const Rejected('http 422') : const Sent());
    await h.tick('a');
    await h.outbox.flush();
    refuse = false;
    await h.tick('a');
    expect(await h.outbox.flush(), (pending: 0, dead: 1));
    expect(h.sent, hasLength(1));
  });

  test('keeps everything and stops when the session has ended', () async {
    final h = _Harness((_) => const Pause());
    await h.tick('a');
    await h.tick('b');
    expect(await h.outbox.flush(), (pending: 2, dead: 0));
  });

  test('reads the status of an answer the way the queue needs', () {
    expect(SendOutcome.ofStatus(200), isA<Sent>());
    expect(SendOutcome.ofStatus(204), isA<Sent>());
    expect(SendOutcome.ofStatus(401), isA<Pause>());
    for (final status in [408, 429, 500, 502, 503]) {
      expect(SendOutcome.ofStatus(status), isA<Retry>(), reason: '$status');
    }
    for (final status in [400, 403, 404, 409, 422]) {
      expect(SendOutcome.ofStatus(status), isA<Rejected>(), reason: '$status');
    }
  });

  test('a kept answer that this version cannot read counts as none', () async {
    final db = LocalDb.inMemory();
    await db.write('today:2026-12-17', {'x': 1});
    expect(await db.read('today:2026-12-17', (json) => json! as Map<String, dynamic>), {'x': 1});
    expect(await db.read('today:2026-12-17', (json) => json! as String), isNull);
    expect(await db.read('missing', (json) => json), isNull);
    await db.write('today:2026-12-16', 1);
    await db.write('body:weight', 1);
    await db.forgetOthers('today:', ['today:2026-12-17']);
    expect(await db.read('today:2026-12-16', (json) => json), isNull);
    expect(await db.read('body:weight', (json) => json), 1);
  });
}
