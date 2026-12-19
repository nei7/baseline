import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/dates.dart';
import 'package:http/http.dart' as http;

import 'fake_server.dart';

/// A server that keeps the nights and the check-ins it is sent.
class NightServer {
  /// By tracker, the main one first, and then by day.
  final Map<String, Map<LocalDate, Json>> nights = {};
  final Map<String, String> _names = {};

  /// What a tracker is joined to.
  final Map<String, String> joined = {};

  /// The main tracker first, and each followed by those joined to it.
  List<String> get _order => [
    for (final id in nights.keys)
      if (!joined.containsKey(id)) ...[
        id,
        for (final other in nights.keys)
          if (joined[other] == id) other,
      ],
  ];

  /// What the phone sent, each time.
  final List<NightsInput> got = [];
  final List<Json> checkins = [];

  /// A tracker whose nights it does not take.
  String? refuses;

  static const at = '2026-12-18T08:00:00.000Z';

  Object _take(http.Request request) {
    final input = NightsInput.fromJson(jsonDecode(request.body) as Json);
    got.add(input);
    final NightsInput(:tracker, :complete) = input;
    if (tracker!.id == refuses) return FakeServer.problem(422, 'validation_error');
    _names[tracker.id] = tracker.name;
    final kept = nights.putIfAbsent(tracker.id, () => {});
    final days = {for (final night in input.nights) night.date};
    final gone = [
      for (final date in kept.keys)
        if (complete != null && date >= complete.from && date <= complete.to && !days.contains(date)) date,
    ];
    gone.forEach(kept.remove);
    var saved = 0;
    for (final night in input.nights) {
      final next = {...night.toJson(), 'tracker': tracker.id, 'updatedAt': at};
      if (jsonEncode(kept[night.date]) != jsonEncode(next)) saved++;
      kept[night.date] = next;
    }
    return {'saved': saved, 'removed': gone.length};
  }

  Json get _trackers => {
    'items': [
      for (final (index, id) in _order.indexed)
        Tracker(
          id: id,
          name: _names[id] ?? id,
          hasKey: !id.contains('.'),
          nights: nights[id]!.length,
          lastNight: nights[id]!.keys.lastOrNull,
          syncedAt: at,
          main: index == 0,
          joinedTo: joined[id],
        ).toJson(),
    ],
  };

  Map<String, Object?> get answers => {
    'GET /api/v1/nights': (http.Request request) {
      final {'from': from, 'to': to} = request.url.queryParameters;
      final counted = <LocalDate, Json>{};
      for (final id in _order) {
        for (final MapEntry(key: date, value: night) in nights[id]!.entries) {
          if (date >= from && date <= to) counted.putIfAbsent(date, () => night);
        }
      }
      return {
        'items': [for (final date in counted.keys.toList()..sort()) counted[date]],
      };
    },
    'PUT /api/v1/nights': _take,
    'GET /api/v1/trackers': (http.Request _) => _trackers,
    'PUT /api/v1/trackers/main': (http.Request request) {
      final id = (jsonDecode(request.body) as Json)['id']! as String;
      final rest = {...nights}..remove(id);
      final main = nights[id]!;
      nights
        ..clear()
        ..[id] = main
        ..addAll(rest);
      return _trackers;
    },
    // Only what something is joined to has a longer path.
    'PUT /api/v1/trackers/*': (http.Request request) {
      final id = request.url.pathSegments[request.url.pathSegments.length - 2];
      final to = (jsonDecode(request.body) as Json)['to'] as String?;
      to == null ? joined.remove(id) : joined[id] = to;
      return _trackers;
    },
    'DELETE /api/v1/trackers/*': (http.Request request) {
      nights.remove(request.url.pathSegments.last);
      return {'id': request.url.pathSegments.last};
    },
    'GET /api/v1/today': (http.Request request) {
      const start = LevelProgress(level: 1, xp: 0, intoLevel: 0, levelSpan: 100, fraction: 0);
      final date = request.url.queryParameters['date']!;
      return Today(
        date: date,
        mode: DayMode.normal,
        checkin: checkins.isEmpty ? null : Checkin.fromJson({...checkins.last, 'date': date, 'updatedAt': at}),
        habits: const [],
        progress: const Progress(
          overall: start,
          areas: AreaLevels(strength: start, nutrition: start, mind: start, organisation: start),
        ),
      ).toJson();
    },
    'PUT /api/v1/checkins/*': (http.Request request) {
      checkins.add(jsonDecode(request.body) as Json);
      return <String, Object?>{};
    },
    'GET /api/v1/journal': {'items': <Object>[]},
    'GET /api/v1/checkins': {'items': <Object>[]},
  };
}
