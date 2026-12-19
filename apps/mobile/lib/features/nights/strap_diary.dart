import 'dart:isolate';
import 'dart:typed_data';

import 'package:collection/collection.dart';
import 'package:timezone/timezone.dart' as tz;

import '../../api/schema.g.dart';
import '../../domain/dates.dart';
import '../../domain/nights.dart';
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

/// What the phone keeps of a strap. The strap forgets what it gave away, so the phone is the only
/// place where the last seconds are, until the nights made of them are on the server. Seconds stay
/// for as long as a night may still change because of them, nights as long as those of other apps are read.
class StrapDiary {
  StrapDiary(this._db, this._zone);

  final LocalDb _db;
  final tz.Location _zone;

  static const _strapKey = 'strap';
  static const _nightsKey = 'strap-nights';
  static const _daysKept = 30;

  /// A second dated outside of this is a slip of the clock in the strap, and belongs to no day.
  static const _longestAgo = Duration(days: 60);
  static const _ahead = Duration(days: 1);

  Future<PairedStrap?> strap() => _db.read(_strapKey, (json) => PairedStrap.fromJson(json! as Json));

  Future<void> setStrap(PairedStrap strap) => _db.write(_strapKey, strap.toJson());

  /// The strap and everything that came from it.
  Future<void> forget() async {
    await _db.forget(_strapKey);
    await _db.forget(_nightsKey);
    await _db.forgetSeconds();
  }

  /// Stores a burst; done when it is on the disk for good. The moment of its last second, when it has any.
  Future<DateTime?> keep(List<StrapSecond> seconds) async {
    final now = DateTime.now();
    final (from, to) = (_at(now.subtract(_longestAgo)), _at(now.add(_ahead)));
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

  /// Works out the nights of the last days anew, and lets go of the seconds that can no longer
  /// change any. A day of which the strap did not see the whole is left out, unless its night was
  /// there from beginning to end: the server may know better (another phone, or this one before the
  /// app was installed anew).
  Future<void> workOut() async {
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

    final nights = {for (final night in known?.nights ?? const <NightInput>[]) night.date: night};
    for (var day = known == null ? first : wholeSince(known.since); day <= last; day = addDays(day, 1)) {
      final (from, to) = strapWindow(day, _zone);
      final night = await _apart(await _seconds(from, to), day, _zone);
      night == null ? nights.remove(day) : nights[day] = night;
    }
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
  }

  Future<List<Uint8List>> _seconds(int from, int to) async => [for (final (:packed, :size) in await _db.seconds(from, to)) secondsOf(packed, size)];

  /// Away from the screen: there are over a hundred thousand seconds in a day and a half. What the
  /// work can see goes there with it, and a database cannot, so this stands by itself.
  static Future<NightInput?> _apart(List<Uint8List> packed, LocalDate day, tz.Location zone) => Isolate.run(() => strapNight(packed, day: day, zone: zone));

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
