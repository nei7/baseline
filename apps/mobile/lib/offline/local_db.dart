import 'dart:convert';

import 'package:sqflite/sqflite.dart';

import '../api/schema.g.dart';
import 'outbox_core.dart';

/// What the app keeps on this phone: the outbox, and answers kept on purpose so that a screen can
/// open without a connection. One database per person, named after their id, so that logging out
/// and in as somebody else never shows the first person's data.
class LocalDb implements OutboxStore {
  LocalDb(this.name);

  /// For the moments when nobody is logged in: nothing reaches the disk.
  LocalDb.inMemory() : name = inMemoryDatabasePath;

  static String nameFor(String userId) => 'baseline-$userId.db';
  static Future<void> deleteFor(String userId) => deleteDatabase(nameFor(userId));

  final String name;
  Future<Database>? _opening;
  Future<Database> get _db => _opening ??= openDatabase(
    name,
    version: 1,
    singleInstance: false,
    onCreate: (db, _) async {
      await db.execute(
        'create table outbox (id text primary key, method text not null, path text not null, body text, key text not null, '
        'attempts integer not null, next_attempt_at integer not null, state text not null, last_error text)',
      );
      await db.execute('create table cache (key text primary key, value text not null, saved_at integer not null)');
    },
  );

  Future<void> close() async {
    final opening = _opening;
    if (opening != null) await (await opening).close();
  }

  // ---- changes waiting to be sent ----

  @override
  Future<List<OutboxOp>> all() async => [
    for (final row in await (await _db).query('outbox', orderBy: 'id'))
      OutboxOp(
        id: row['id']! as String,
        method: row['method']! as String,
        path: row['path']! as String,
        body: row['body'] == null ? null : jsonDecode(row['body']! as String) as Json,
        key: row['key']! as String,
        attempts: row['attempts']! as int,
        nextAttemptAt: row['next_attempt_at']! as int,
        state: OpState.values.byName(row['state']! as String),
        lastError: row['last_error'] as String?,
      ),
  ];

  @override
  Future<void> put(OutboxOp op) async {
    await (await _db).insert('outbox', {
      'id': op.id,
      'method': op.method,
      'path': op.path,
      'body': op.body == null ? null : jsonEncode(op.body),
      'key': op.key,
      'attempts': op.attempts,
      'next_attempt_at': op.nextAttemptAt,
      'state': op.state.name,
      'last_error': op.lastError,
    }, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  @override
  Future<void> delete(String id) async {
    await (await _db).delete('outbox', where: 'id = ?', whereArgs: [id]);
  }

  // ---- answers kept on purpose ----

  /// null when nothing is kept, and also when what is kept was written by another version of the
  /// app and cannot be read any more: the screen then asks the server.
  Future<T?> read<T>(String key, T Function(Object? json) make) async {
    final rows = await (await _db).query('cache', columns: ['value'], where: 'key = ?', whereArgs: [key]);
    if (rows.isEmpty) return null;
    try {
      return make(jsonDecode(rows.single['value']! as String));
    } on ContractMismatch {
      return null;
    } on TypeError {
      return null;
    }
  }

  /// The copy under the last of the keys that begin with [prefix]: for days, the latest one.
  Future<T?> readLast<T>(String prefix, T Function(Object? json) make) async {
    final rows = await (await _db).query(
      'cache',
      columns: ['key'],
      where: 'substr(key, 1, ?) = ?',
      whereArgs: [prefix.length, prefix],
      orderBy: 'key desc',
      limit: 1,
    );
    return rows.isEmpty ? null : read(rows.single['key']! as String, make);
  }

  Future<void> write(String key, Object? value) async {
    await (await _db).insert('cache', {
      'key': key,
      'value': jsonEncode(value),
      'saved_at': DateTime.now().millisecondsSinceEpoch,
    }, conflictAlgorithm: ConflictAlgorithm.replace);
  }

  Future<void> forget(String key) async {
    await (await _db).delete('cache', where: 'key = ?', whereArgs: [key]);
  }

  /// Days that are over are not kept for ever: removes the copies under [prefix] apart from [keep].
  Future<void> forgetOthers(String prefix, Iterable<String> keep) async {
    final kept = keep.toList();
    await (await _db).delete(
      'cache',
      where: 'substr(key, 1, ?) = ? and key not in (${List.filled(kept.length, '?').join(', ')})',
      whereArgs: [prefix.length, prefix, ...kept],
    );
  }
}
