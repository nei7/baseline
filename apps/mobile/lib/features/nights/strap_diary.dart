import 'dart:convert';
import 'dart:isolate';

import 'package:collection/collection.dart';
import 'package:flutter/services.dart';
import 'package:timezone/timezone.dart' as tz;

import '../../api/schema.g.dart';
import '../../domain/dates.dart';
import '../../domain/nights.dart';
import '../../domain/signals.dart';
import '../../domain/sleep_stages.dart';
import '../../domain/strap_day.dart';
import '../../domain/strap_frames.dart';
import '../../domain/strap_sleep.dart';
import '../../offline/local_db.dart';

/// The strap a person has paired with this phone, as it was at the last visit.
class PairedStrap {
  const PairedStrap({required this.address, required this.serial, required this.firmware, this.battery, this.visitedAt, this.emptied = false});

  factory PairedStrap.fromJson(Json json) => PairedStrap(
    address: json['address']! as String,
    serial: json['serial']! as String,
    firmware: json['firmware']! as String,
    battery: json['battery'] as int?,
    visitedAt: json['visitedAt'] == null ? null : DateTime.parse(json['visitedAt']! as String),
    emptied: json['emptied']! as bool,
  );

  /// Where it is found over Bluetooth.
  final String address;
  final String serial;
  final String firmware;

  /// Per cent.
  final int? battery;

  /// When something was last fetched from it, and whether that was all it had.
  final DateTime? visitedAt;
  final bool emptied;

  /// WHOOP MG is the same strap with an ECG, and speaks the same.
  String get name => serial.startsWith('5AM') ? 'WHOOP MG' : 'WHOOP 5.0';

  /// What the server knows it by: there an id is made of letters, digits, dots, dashes and underscores.
  String get tracker => '$countedHerePrefix${(serial.isEmpty ? address : serial).replaceAll(RegExp('[^A-Za-z0-9._-]'), '-')}';

  Json toJson() => {
    'address': address,
    'serial': serial,
    'firmware': firmware,
    'battery': battery,
    'visitedAt': visitedAt?.toUtc().toIso8601String(),
    'emptied': emptied,
  };
}

/// The nights worked out so far. From the first day to the last there are no others, and the nights
/// of days that begin before [since] can no longer be worked out anew.
typedef _Nights = ({LocalDate from, LocalDate to, int since, List<NightInput> nights});

/// Hours next to a night in which the strap wrote nothing down, and what had happened to it, when it said so.
typedef MissingHours = ({DateTime from, DateTime to, StrapEvent? why});

/// A day worked out of the seconds, and whether the server has it as it is.
typedef KeptDay = ({StrapDay day, bool sent});

/// What the phone keeps of a strap. The strap forgets what it gave away, so the phone is the only
/// place where the last seconds are, until the nights made of them are on the server. Seconds stay
/// for as long as a night may still change because of them, nights as long as those of other apps are read.
class StrapDiary {
  StrapDiary(this._db, this._zone);

  final LocalDb _db;
  final tz.Location _zone;

  static const _strapKey = 'strap';
  static const _nightsKey = 'strap-nights';
  static const _missingKey = 'strap-missing';
  static const _daysKept = 30;

  /// Days with their steps and their pulse, one by one. Every five seconds of the pulse are kept with
  /// them for two weeks: a workout may be written down, or reach the server, long after it was.
  static const _dayKey = 'strap-day-';
  static const _workoutsKey = 'strap-workouts';
  static const _notesKey = 'strap-notes';
  static const _wholeDaysKept = 14;

  /// A second dated outside of this is a slip of the clock in the strap, and belongs to no day.
  static const _longestAgo = Duration(days: 60);
  static const _ahead = Duration(days: 1);

  /// So close to the beginning of a hole, in seconds, what happened to the strap is why there is one.
  static const _aroundHole = 300;

  Future<PairedStrap?> strap() => _db.read(_strapKey, (json) => PairedStrap.fromJson(json! as Json));

  Future<void> setStrap(PairedStrap strap) => _db.write(_strapKey, strap.toJson());

  /// The strap and everything that came from it.
  Future<void> forget() async {
    await _db.forget(_strapKey);
    await _db.forget(_nightsKey);
    await _db.forget(_missingKey);
    await _db.forget(_workoutsKey);
    await _db.forget(_notesKey);
    await _db.forgetOthers(_dayKey, const []);
    await _db.forgetSeconds();
  }

  /// Stores a burst; done when it is on the disk for good. The moment of its last second, when it has any.
  Future<DateTime?> keep(List<StrapSecond> seconds, [List<StrapNote> notes = const []]) async {
    final now = DateTime.now();
    final (from, to) = (_at(now.subtract(_longestAgo)), _at(now.add(_ahead)));
    if (notes.isNotEmpty) await _keepNotes([...await _notes(), ...notes.where((note) => note.at >= from && note.at < to)]);
    final dated = seconds.where((second) => second.at >= from && second.at < to);
    if (dated.isEmpty) return null;
    final moments = dated.map((second) => second.at);
    final last = moments.max;
    await _db.keepSeconds(moments.min, last, packSeconds(dated), size: secondBytes);
    return _moment(last);
  }

  /// The moment of the last of all seconds.
  Future<DateTime?> reaches() async {
    final span = await _db.secondsSpan();
    return span == null ? null : _moment(span.$2);
  }

  LocalDate dayOf(DateTime moment) => dateOf(tz.TZDateTime.from(moment, _zone));

  Future<List<StrapNote>> _notes() async =>
      await _db.read(
        _notesKey,
        (json) => [for (final [at as int, event as String] in (json! as List).cast<List<Object?>>()) StrapNote(at, StrapEvent.values.byName(event))],
      ) ??
      const [];
  Future<void> _keepNotes(Iterable<StrapNote> notes) => _db.write(_notesKey, [
    for (final StrapNote(:at, :event) in notes) [at, event.name],
  ]);

  /// Works out the nights of the last days anew, and lets go of the seconds that can no longer
  /// change any. A day of which the strap did not see the whole is left out, unless its night was
  /// there from beginning to end: the server may know better (another phone, or this one before the
  /// app was installed anew). [told] is when the strap had no more to tell, if it got as far as that.
  Future<void> workOut({DateTime? told}) async {
    final span = await _db.secondsSpan();
    if (span == null) return;
    final known = await _read();
    final (first, last) = (dayOf(_moment(span.$1)), dayOf(_moment(span.$2)));
    LocalDate wholeSince(int moment) {
      var day = first;
      while (strapWindow(day, _zone).$1 < moment) {
        day = addDays(day, 1);
      }
      return day;
    }

    await _workOutDays(first, last, known?.since);
    final model = await rootBundle.load('assets/sleep/stages.bin');
    final nights = {for (final night in known?.nights ?? const <NightInput>[]) night.date: night};
    final (missing, notes) = (<LocalDate, List<MissingHours>>{}, await _notes());
    for (var day = known == null ? first : wholeSince(known.since); day <= last; day = addDays(day, 1)) {
      final (from, to) = strapWindow(day, _zone);
      final (:night, :holes) = await _apart(await _seconds(from, to), day, _zone, told, model);
      night == null ? nights.remove(day) : nights[day] = night;
      if (holes.isNotEmpty) missing[day] = [for (final (from, to) in holes) (from: from, to: to, why: _why(from, notes))];
    }
    await _db.write(_missingKey, {
      for (final MapEntry(key: day, value: holes) in missing.entries)
        day: [
          for (final (:from, :to, :why) in holes) [_at(from), _at(to), why?.name],
        ],
    });
    final days = nights.keys.sorted((a, b) => a.compareTo(b));
    final from = known?.from ?? [wholeSince(span.$1), ?days.firstOrNull].min;
    if (from > last) return;
    final oldest = addDays(last, -_daysKept);
    final since = strapWindow(addDays(last, -1), _zone).$1;
    await _db.write(_nightsKey, {
      'from': from < oldest ? oldest : from,
      'to': last,
      'since': since,
      'nights': [
        for (final day in days)
          if (day >= oldest) nights[day]!.toJson(),
      ],
    });
    await _db.forgetSeconds(before: since);
    if (notes.isNotEmpty) await _keepNotes(notes.where((note) => note.at >= since));
  }

  /// One that was taken off to be charged was both unworn and charging, and the charger says more.
  static StrapEvent? _why(DateTime hole, List<StrapNote> notes) {
    final then = {
      for (final StrapNote(:at, :event) in notes)
        if ((at - _at(hole)).abs() <= _aroundHole) event,
    };
    return StrapEvent.values.firstWhereOrNull(then.contains);
  }

  /// The same for the steps and the pulse of each day. One that began before [since] has lost a part
  /// of its seconds, and is there already from when it had them all.
  Future<void> _workOutDays(LocalDate first, LocalDate last, int? since) async {
    for (var date = first; date <= last; date = addDays(date, 1)) {
      final (from, to) = dayBounds(date, _zone);
      if (since != null && from < since) continue;
      final day = await _dayApart(await _seconds(from, to), date, _zone);
      if (day == null || _alike((await _day(date))?.day, day)) continue;
      await _keepDay(day, sent: false);
    }
    final oldest = '$_dayKey${addDays(last, -_wholeDaysKept)}';
    await _db.forgetOthers(_dayKey, (await _db.keys(_dayKey)).where((key) => key >= oldest));
  }

  static Future<StrapDay?> _dayApart(List<Uint8List> packed, LocalDate day, tz.Location zone) => Isolate.run(() => strapDay(packed, day: day, zone: zone));

  static bool _alike(StrapDay? a, StrapDay b) => a != null && jsonEncode(a.toJson()) == jsonEncode(b.toJson());

  Future<KeptDay?> _day(LocalDate date) => _db.read('$_dayKey$date', (json) {
    final kept = json! as Json;
    return (day: StrapDay.fromJson(kept), sent: kept['sent']! as bool);
  });

  Future<void> _keepDay(StrapDay day, {required bool sent}) => _db.write('$_dayKey${day.date}', {...day.toJson(), 'sent': sent});

  /// The days worked out so far, oldest first.
  Future<List<KeptDay>> days() async => [for (final key in await _db.keys(_dayKey)) ?await _day(key.substring(_dayKey.length))];

  /// The server has [day]. A visit may have added to it meanwhile, and then it has to be sent again.
  Future<void> daySent(StrapDay day) async {
    if (_alike((await _day(day.date))?.day, day)) await _keepDay(day, sent: true);
  }

  /// Which workouts the server has the pulse of, each with what was sent of it.
  Future<Map<String, String>> workoutsSent() async => await _db.read(_workoutsKey, (json) => (json! as Json).cast<String, String>()) ?? const {};
  Future<void> setWorkoutsSent(Map<String, String> sent) => _db.write(_workoutsKey, sent);

  Future<List<Uint8List>> _seconds(int from, int to) async => [for (final (:packed, :size) in await _db.seconds(from, to)) secondsOf(packed, size)];

  /// Away from the screen: there are over a hundred thousand seconds in a day and a half. What the
  /// work can see goes there with it, and a database cannot, so this stands by itself.
  static Future<SeenNight> _apart(List<Uint8List> packed, LocalDate day, tz.Location zone, DateTime? told, ByteData model) =>
      Isolate.run(() => strapNight(packed, day: day, zone: zone, told: told, model: StageModel.read(model)));

  /// What the server is told of [strap]. null until there is something to tell.
  Future<NightsInput?> nightsOf(PairedStrap strap) async {
    final known = await _read();
    if (known == null) return null;
    return NightsInput(
      tracker: TrackerInput(id: strap.tracker, name: strap.name),
      complete: DaySpan(from: known.from, to: known.to),
      nights: known.nights,
    );
  }

  /// What is missing next to the nights of the last days, by the day: there is no night then.
  Future<Map<LocalDate, List<MissingHours>>> missing() async =>
      await _db.read(
        _missingKey,
        (json) => {
          for (final MapEntry(key: day, value: holes) in (json! as Json).entries)
            day: [
              for (final [from as int, to as int, why as String?] in (holes! as List).cast<List<Object?>>())
                (from: _moment(from), to: _moment(to), why: why == null ? null : StrapEvent.values.byName(why)),
            ],
        },
      ) ??
      const {};

  Future<_Nights?> _read() => _db.read(_nightsKey, (json) {
    final kept = json! as Json;
    return (
      from: kept['from']! as LocalDate,
      to: kept['to']! as LocalDate,
      since: kept['since']! as int,
      nights: [for (final night in kept['nights']! as List) NightInput.fromJson(night as Json)],
    );
  });

  static int _at(DateTime moment) => moment.millisecondsSinceEpoch ~/ 1000;
  static DateTime _moment(int at) => DateTime.fromMillisecondsSinceEpoch(at * 1000, isUtc: true);
}
