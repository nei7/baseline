import 'dart:convert';
import 'dart:typed_data';

import 'package:sqflite/sqflite.dart';

import '../api/schema.g.dart';
import 'outbox_core.dart';

/// What the app keeps on this phone: the outbox, answers kept on purpose so that a screen can open
/// without a connection, photographs that were seen, and the last days of a strap, second by second.
/// One database per person, named after their id, so that logging out and in as somebody else never
/// shows the first person's data.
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
    version: 4,
    singleInstance: false,
    onCreate: (db, _) async {
      await db.execute(
        'create table outbox (id text primary key, method text not null, path text not null, body text, key text not null, '
        'attempts integer not null, next_attempt_at integer not null, state text not null, last_error text)',
      );
      await db.execute('create table cache (key text primary key, value text not null, saved_at integer not null)');
      await _addStrap(db);
      await _addPictures(db);
    },
    onUpgrade: (db, before, _) async {
      if (before < 2) {
        await _addStrap(db);
      } else if (before < 3) {
        // Those that are there were kept before the steps were: they took 20 bytes each.
        await db.execute('alter table strap_seconds add column size integer not null default 20');
      }
      if (before < 4) await _addPictures(db);
    },
  );

  static Future<void> _addPictures(Database db) => db.execute('create table pictures (id text primary key, webp blob not null, saved_at integer not null)');

  static Future<void> _addStrap(Database db) async {
    await db.execute('create table strap_seconds (first integer not null, last integer not null, packed blob not null, size integer not null)');
    // Both ends are in it, so finding a stretch of time does not go through the seconds themselves.
    await db.execute('create index strap_seconds_span on strap_seconds (last, first)');
  }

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

  /// The keys that begin with [prefix], in order.
  Future<List<String>> keys(String prefix) async => [
    for (final row in await (await _db).query('cache', columns: ['key'], where: 'substr(key, 1, ?) = ?', whereArgs: [prefix.length, prefix], orderBy: 'key'))
      row['key']! as String,
  ];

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

  // ---- photographs ----

  /// How many are kept: those that came last. With about 200 kB each they stay below 40 MB.
  static const mostPictures = 200;

  /// Android cannot read a row above 2 MB back. What the server sends is far smaller.
  static const _largestPicture = 1500000;

  Future<Uint8List?> picture(String id) async =>
      (await (await _db).query('pictures', columns: ['webp'], where: 'id = ?', whereArgs: [id])).firstOrNull?['webp'] as Uint8List?;

  /// A photograph never changes under its id, so there is nothing to refresh later.
  Future<void> keepPicture(String id, Uint8List webp) async {
    if (webp.length > _largestPicture) return;
    final db = await _db;
    await db.insert('pictures', {'id': id, 'webp': webp, 'saved_at': DateTime.now().millisecondsSinceEpoch}, conflictAlgorithm: ConflictAlgorithm.replace);
    await db.execute('delete from pictures where id not in (select id from pictures order by saved_at desc, id desc limit $mostPictures)');
  }

  // ---- the last days of a strap ----

  /// Seconds from [first] to [last], packed together with [size] bytes each (see strap_sleep.dart).
  /// When this is done they are on the disk for good.
  Future<void> keepSeconds(int first, int last, Uint8List packed, {required int size}) async {
    await (await _db).insert('strap_seconds', {'first': first, 'last': last, 'packed': packed, 'size': size});
  }

  /// All that has seconds between two moments in it, and possibly others next to them, with how many bytes each takes.
  Future<List<({Uint8List packed, int size})>> seconds(int from, int to) async => [
    for (final row in await (await _db).query(
      'strap_seconds',
      columns: ['packed', 'size'],
      where: 'last >= ? and first < ?',
      whereArgs: [from, to],
      orderBy: 'rowid',
    ))
      (packed: row['packed']! as Uint8List, size: row['size']! as int),
  ];

  /// The first and the last second there is.
  Future<(int, int)?> secondsSpan() async {
    final row = (await (await _db).rawQuery('select min(first) as first, max(last) as last from strap_seconds')).single;
    return row['first'] == null ? null : (row['first']! as int, row['last']! as int);
  }

  Future<void> forgetSeconds({int? before}) async {
    await (await _db).delete('strap_seconds', where: before == null ? null : 'last < ?', whereArgs: before == null ? null : [before]);
  }

  // ---- what is over ----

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
