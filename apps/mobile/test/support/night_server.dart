import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/load.dart';
import 'package:baseline/domain/signals.dart';
import 'package:http/http.dart' as http;

import 'fake_server.dart';

/// A server that keeps the nights and the check-ins it is sent.
class NightServer {
  /// By tracker, the main one first, and then by day.
  final Map<String, Map<LocalDate, Json>> nights = {};

  /// What the trackers are called. One nobody named goes by its id.
  final Map<String, String> names = {};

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

  /// Steps and the pulse it was sent, each time, the workouts it knows, and the pulse of those.
  final List<StepsInput> steps = [];
  final List<HeartInput> hearts = [];
  final List<WorkoutSummary> workouts = [];
  final List<(String, WorkoutHeartInput)> workoutHearts = [];

  /// What it answers about steps, the pulse of days, and trackers that measure those and no nights.
  List<StepDay> counted = const [];
  final Map<LocalDate, HeartDay> pulse = {};
  List<Tracker> others = const [];

  /// The pulse through nights, by day, and the days whose timeline and pulse were asked for, each time.
  final Map<LocalDate, NightHeart> nightHearts = {};
  final List<LocalDate> looked = [];

  /// A server from before a night could be asked for by its day.
  bool older = false;

  /// Which tracker was chosen for what.
  final List<(String, String)> chosen = [];

  /// A tracker whose nights it does not take.
  String? refuses;

  /// What it answers about the load of the days that end on one, by that day. Of other days it knows
  /// which had a pulse, and nothing to work a load out from.
  final Map<LocalDate, LoadReport> loads = {};

  /// Between which days the load was asked for, each time.
  final List<(LocalDate, LocalDate)> loadsAsked = [];

  /// The scores it has, by day. null: a server from before there were scores, which knows no such address.
  Map<LocalDate, ScoreDay>? scores;

  /// Between which days the scores were asked for, each time.
  final List<(LocalDate, LocalDate)> scoresAsked = [];

  /// The aims of a person. null: a server from before there were aims.
  List<Aim>? aims;

  /// For which day the aims were asked for, each time, and what was set, by the kind in the address.
  final List<LocalDate> aimsAsked = [];
  final List<(String, AimInput)> aimsSet = [];

  static const at = '2026-12-18T08:00:00.000Z';

  /// What the real one takes for the timeline of a night: its letters, a day of them at most, and
  /// none for a half minute that begins when the night is over.
  static bool _takes(NightInput night) {
    final stages = night.stages;
    if (stages == null) return true;
    final length = DateTime.parse(night.endedAt).millisecondsSinceEpoch - DateTime.parse(night.startedAt).millisecondsSinceEpoch;
    return RegExp(r'^[aldrs-]{1,2880}$').hasMatch(stages) && (stages.length - 1) * 30000 < length;
  }

  Object _take(http.Request request) {
    final input = NightsInput.fromJson(jsonDecode(request.body) as Json);
    got.add(input);
    final NightsInput(:tracker, :complete) = input;
    if (tracker!.id == refuses || !input.nights.every(_takes)) return FakeServer.problem(422, 'validation_error');
    names[tracker.id] = tracker.name;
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
          name: names[id] ?? id,
          hasKey: !id.contains('.'),
          nights: nights[id]!.length,
          lastNight: nights[id]!.keys.lastOrNull,
          syncedAt: at,
          main: index == 0,
          measures: [if (nights[id]!.isNotEmpty) Signal.sleep],
          mainFor: [if (index == 0) Signal.sleep],
          joinedTo: joined[id],
        ).toJson(),
      for (final tracker in others) tracker.toJson(),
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
    // The night that counts on a day, with the timeline its tracker sent and the pulse of that time.
    'GET /api/v1/nights/*': (http.Request request) {
      final date = request.url.pathSegments.last;
      looked.add(date);
      final night = _order.map((id) => nights[id]![date]).nonNulls.firstOrNull;
      if (older || night == null) return FakeServer.problem(404, 'not_found');
      return {'night': night, 'stages': night['stages'], 'heart': nightHearts[date]?.toJson()};
    },
    'GET /api/v1/trackers': (http.Request _) => _trackers,
    'PUT /api/v1/trackers/main': (http.Request request) {
      final {'id': id as String, 'signal': signal as String} = jsonDecode(request.body) as Json;
      chosen.add((id, signal));
      if (signal != 'sleep') return _trackers;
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
    'PUT /api/v1/steps': (http.Request request) {
      steps.add(StepsInput.fromJson(jsonDecode(request.body) as Json));
      return {'saved': steps.last.days.length};
    },
    'GET /api/v1/steps': (http.Request _) => StepList(items: counted).toJson(),
    'PUT /api/v1/heart': (http.Request request) {
      hearts.add(HeartInput.fromJson(jsonDecode(request.body) as Json));
      return {'saved': hearts.last.days.length};
    },
    'GET /api/v1/heart/*': (http.Request request) {
      final date = request.url.pathSegments.last;
      const none = <int?>[];
      return (pulse[date] ??
              HeartDay(
                date: date,
                beats: none,
                trackers: const [],
                average: null,
                highest: null,
                usual: null,
                usualDays: 0,
                aroused: const [],
                levels: const [],
                stress: null,
              ))
          .toJson();
    },
    'GET /api/v1/load': (http.Request request) {
      final {'from': from, 'to': to} = request.url.queryParameters;
      loadsAsked.add((from, to));
      LoadDay unknown(HeartDay day) {
        final measured = day.beats.nonNulls.length * pieceMin.toDouble();
        return LoadDay(date: day.date, load: null, strain: null, strainBand: null, zoneMin: null, measuredMin: measured, whole: measured >= wholeDayMin);
      }

      final report =
          loads[to] ??
          LoadReport(
            items: [
              for (final date in pulse.keys.toList()..sort())
                if (date >= from && date <= to && pulse[date]!.average != null) unknown(pulse[date]!),
            ],
            basis: null,
            missing: const [LoadMissing.resting, LoadMissing.highest],
            usual: null,
            usualStrain: null,
            usualDays: 0,
            recent: null,
            before: null,
          );
      return report.toJson();
    },
    'GET /api/v1/scores': (http.Request request) {
      final {'from': from, 'to': to} = request.url.queryParameters;
      scoresAsked.add((from, to));
      final days = scores;
      if (days == null) return FakeServer.problem(404, 'not_found');
      return ScoreReport(
        items: [
          for (final date in days.keys.toList()..sort())
            if (date >= from && date <= to) days[date]!,
        ],
      ).toJson();
    },
    'GET /api/v1/aims': (http.Request request) {
      final date = request.url.queryParameters['date']!;
      aimsAsked.add(date);
      final items = aims;
      return items == null ? FakeServer.problem(404, 'not_found') : Aims(date: date, items: items).toJson();
    },
    // Like the real one, it keeps the switch and the number and says the rest again.
    'PUT /api/v1/aims/*': (http.Request request) {
      final kind = request.url.pathSegments.last;
      final input = AimInput.fromJson(jsonDecode(request.body) as Json);
      aimsSet.add((kind, input));
      final items = aims;
      if (items == null) return FakeServer.problem(404, 'not_found');
      aims = [
        for (final aim in items)
          aim.kind.wire == kind
              ? aim.copyWith(active: input.active, amount: input.amount, value: input.active ? aim.value : null, met: input.active && aim.met)
              : aim,
      ];
      return Aims(date: input.date, items: aims!).toJson();
    },
    'GET /api/v1/workouts': (http.Request request) {
      final {'from': from, 'to': to} = request.url.queryParameters;
      return WorkoutList(items: [...workouts.where((workout) => workout.date >= from && workout.date <= to)]).toJson();
    },
    'PUT /api/v1/workouts/*': (http.Request request) {
      workoutHearts.add((request.url.pathSegments[3], WorkoutHeartInput.fromJson(jsonDecode(request.body) as Json)));
      return const WorkoutHeart(
        beats: [],
        everySec: 5,
        average: null,
        highest: null,
        trackers: [],
        load: null,
        strain: null,
        strainBand: null,
        zoneMin: null,
      ).toJson();
    },
    'GET /api/v1/journal': {'items': <Object>[]},
    'GET /api/v1/checkins': {'items': <Object>[]},
  };
}
