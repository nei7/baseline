/// Steps and the pulse, on their way from this phone to the server: each hour or piece of a day as one
/// number. Which tracker counts where is worked out only by the server
/// (packages/shared/src/domain/signals.ts); the numbers below are the same as there.
library;

import 'dart:math';
import 'dart:typed_data';

import 'package:timezone/timezone.dart' as tz;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'nights.dart';

const hoursInDay = 24;

/// The pulse of a day is kept in pieces this long, in minutes.
const pieceMin = 5;
const piecesInDay = hoursInDay * 60 ~/ pieceMin;

/// That of a workout in shorter ones, in seconds.
const workoutPieceSec = 5;

const (int, int) pulseRange = (25, 230);
const (int, int) calmHrvRange = (1, 400);
const mostStepsAnHour = 15000;

/// The steps a phone counted by itself. The ids of such trackers begin with this.
const phoneStepsPrefix = 'baseline.phone.';
bool countedByPhone(String tracker) => tracker.startsWith(phoneStepsPrefix);

/// What a piece of a day, or an hour of it, is called on the clock of the person: the day and the minutes since midnight.
(LocalDate, int) clockAt(int second, tz.Location zone) {
  final local = tz.TZDateTime.fromMillisecondsSinceEpoch(zone, second * 1000);
  return (dateOf(local), local.hour * 60 + local.minute);
}

/// The beginning of a day and of the next one, in seconds. A day on which the clocks change is longer or shorter.
(int, int) dayBounds(LocalDate day, tz.Location zone) =>
    (momentOf(day, '00:00', zone).millisecondsSinceEpoch ~/ 1000, momentOf(addDays(day, 1), '00:00', zone).millisecondsSinceEpoch ~/ 1000);

int? pulseWithin(num? value) => value == null || value < pulseRange.$1 || value > pulseRange.$2 ? null : jsRound(value.toDouble()).toInt();

// ---- what other apps left in Health Connect ------------------------------------------------------

/// Steps somebody made from one moment to another, in seconds, as an app or the phone wrote them down.
typedef StepSpan = ({String source, int start, int end, int count});

/// The pulse as an app measured it: the moments, in seconds, and beats a minute, side by side.
typedef PulseSamples = ({Int64List at, Int64List beats});

class SignalRecords {
  const SignalRecords({this.steps = const [], this.heart = const {}, this.apps = const {}});
  final List<StepSpan> steps;

  /// By the app that measured it.
  final Map<String, PulseSamples> heart;

  /// What the apps are called, by their packages.
  final Map<String, String> apps;
}

/// The phone itself: the first name is that of the system, the second the one it has had since the middle of 2026.
bool _isPhone(String source) => source == 'android' || source.startsWith('com.android.healthconnect.phone.');

/// The longest id and name the server takes.
const _longestId = 200;
const _longestName = 120;

/// How the server is to call what measured: the phone by [phone], an app by its package.
TrackerInput? trackerFor(String source, Map<String, String> apps, {required TrackerInput phone}) {
  if (_isPhone(source)) return phone;
  if (source.isEmpty || source.length > _longestId) return null;
  final label = apps[source]?.trim() ?? '';
  final name = label.isEmpty ? source : label;
  return TrackerInput(id: source, name: name.length <= _longestName ? name : name.substring(0, _longestName));
}

/// The steps of each app by the hour, from [first] on. An hour nothing was written down in is not
/// known: an app does not say whether it was a watch on its charger or somebody sitting.
List<StepsInput> stepsToSend(
  SignalRecords records, {
  required LocalDate first,
  required tz.Location zone,
  required TrackerInput phone,
  Set<String> leftOut = const {},
}) {
  final found = <String, (TrackerInput, Map<LocalDate, List<int?>>)>{};
  for (final (:source, :start, :end, :count) in records.steps) {
    final tracker = trackerFor(source, records.apps, phone: phone);
    if (tracker == null || leftOut.contains(tracker.id) || count < 0 || end < start) continue;
    final days = (found[tracker.id] ??= (tracker, {})).$2;
    // Over the hours it spans, by how much of it lies in each. The parts add up to what was counted.
    var (from, given) = (start, 0);
    do {
      final next = min(end, (from ~/ 900 + 1) * 900);
      final upTo = end == start ? count : (count * (next - start)) ~/ (end - start);
      final (date, minute) = clockAt(from, zone);
      if (date >= first) {
        final hours = days[date] ??= List.filled(hoursInDay, null);
        hours[minute ~/ 60] = (hours[minute ~/ 60] ?? 0) + upTo - given;
      }
      (from, given) = (next, upTo);
    } while (from < end);
  }
  return [
    for (final (tracker, days) in found.values)
      if (days.isNotEmpty)
        StepsInput(
          tracker: tracker,
          days: [
            for (final date in days.keys.toList()..sort())
              StepDayInput(
                date: date,
                steps: [for (final hour in days[date]!) hour == null ? null : min(hour, mostStepsAnHour)],
                wornMin: List.filled(hoursInDay, null),
              ),
          ],
        ),
  ];
}

/// The pulse of each app in pieces of a day, from [first] on. Nothing tells whether the body was still.
List<HeartInput> heartToSend(SignalRecords records, {required LocalDate first, required tz.Location zone, Set<String> leftOut = const {}}) => [
  for (final MapEntry(key: source, value: (:at, :beats)) in records.heart.entries)
    if (trackerFor(
          source,
          records.apps,
          phone: const TrackerInput(id: phoneStepsPrefix, name: ''),
        )
        case final tracker? when !leftOut.contains(tracker.id) && !_isPhone(source))
      if (_heartDays(at, beats, first, zone) case final days when days.isNotEmpty) HeartInput(tracker: tracker, days: days),
];

List<HeartDayInput> _heartDays(Int64List at, Int64List beats, LocalDate first, tz.Location zone) {
  final days = <LocalDate, List<(int, int)?>>{};
  // A watch may write every second: the clock is asked once for each piece.
  int? block;
  var (date, piece) = ('', 0);
  for (var index = 0; index < at.length; index++) {
    final pulse = pulseWithin(beats[index]);
    if (pulse == null) continue;
    final here = at[index] ~/ (pieceMin * 60);
    if (here != block) {
      block = here;
      final (day, minute) = clockAt(here * pieceMin * 60, zone);
      (date, piece) = (day, minute ~/ pieceMin);
    }
    if (date < first) continue;
    final pieces = days[date] ??= List.filled(piecesInDay, null);
    final (sum, count) = pieces[piece] ?? (0, 0);
    pieces[piece] = (sum + pulse, count + 1);
  }
  final nothing = List<int?>.filled(piecesInDay, null);
  return [
    for (final date in days.keys.toList()..sort())
      HeartDayInput(
        date: date,
        beats: [
          for (final piece in days[date]!)
            if (piece case (final sum, final count)) jsRound(sum / count).toInt() else null,
        ],
        stillBeats: nothing,
        hrv: nothing,
      ),
  ];
}

// ---- the pulse of a workout ----------------------------------------------------------------------

/// The pulse through a workout, one value for every [workoutPieceSec] seconds, from what [pulseAt]
/// says about a moment. null when it says nothing about any.
List<int?>? workoutBeats(DateTime startedAt, DateTime finishedAt, int? Function(int second) pulseAt) {
  final from = startedAt.millisecondsSinceEpoch ~/ 1000;
  final length = min((finishedAt.millisecondsSinceEpoch ~/ 1000 - from) ~/ workoutPieceSec, hoursInDay * 3600 ~/ workoutPieceSec);
  final beats = [for (var piece = 0; piece < length; piece++) pulseAt(from + piece * workoutPieceSec)];
  return beats.any((pulse) => pulse != null) ? beats : null;
}

/// Answers for [workoutBeats] from what an app measured: the mean of the values in those seconds.
int? Function(int second) pulseOf(PulseSamples samples) {
  final pieces = <int, (int, int)>{};
  for (var index = 0; index < samples.at.length; index++) {
    final pulse = pulseWithin(samples.beats[index]);
    if (pulse == null) continue;
    final piece = samples.at[index] ~/ workoutPieceSec;
    final (sum, count) = pieces[piece] ?? (0, 0);
    pieces[piece] = (sum + pulse, count + 1);
  }
  return (second) => switch (pieces[second ~/ workoutPieceSec]) {
    null => null,
    (final sum, final count) => jsRound(sum / count).toInt(),
  };
}

// ---- what the server made of them ----------------------------------------------------------------

/// `07:05` for 425 minutes since midnight, and `24:00` for the end of the day.
String minuteText(num minute) => '${'${minute ~/ 60}'.padLeft(2, '0')}:${'${minute.floor() % 60}'.padLeft(2, '0')}';

/// The names of the trackers that gave something, each once, in the order of the list.
List<String> namesOf(List<Tracker> trackers, Iterable<String?> ids) {
  final there = ids.toSet();
  return [
    for (final tracker in trackers)
      if (there.contains(tracker.id)) tracker.name,
  ];
}

/// The trackers one can choose the main one from, for a signal: those that measured it, or have one
/// joined to them that did. One that has sent nothing yet may be meant to send nights.
List<Tracker> choicesFor(List<Tracker> trackers, Signal signal) {
  bool knows(Tracker tracker) => tracker.measures.contains(signal) || (signal == Signal.sleep && (tracker.hasKey || tracker.measures.isEmpty));
  return [
    for (final tracker in trackers)
      if (tracker.joinedTo == null &&
          (tracker.mainFor.contains(signal) || trackers.any((other) => shownUnder(trackers, other.id) == tracker.id && knows(other))))
        tracker,
  ];
}

/// What each tracker counted by itself, day by day, the main one first. Those joined together have one
/// line, and on a day several of them counted it is the first of them that counts.
List<({String tracker, List<DayValue> points})> stepLines(List<StepDay> days, List<Tracker> trackers) {
  final lines = <String, List<DayValue>>{};
  for (final StepDay(:date, :sources) in days) {
    final there = <String, int>{};
    for (final StepSource(:tracker, :total) in sources) {
      there.putIfAbsent(shownUnder(trackers, tracker), () => total);
    }
    for (final MapEntry(key: line, :value) in there.entries) {
      (lines[line] ??= []).add((date: date, value: value.toDouble()));
    }
  }
  bool isMain(String id) => trackers.any((tracker) => tracker.id == id && tracker.mainFor.contains(Signal.steps));
  return [
    for (final main in [true, false])
      for (final MapEntry(key: tracker, value: points) in lines.entries)
        if (isMain(tracker) == main) (tracker: tracker, points: points),
  ];
}

/// When the sets of a workout were ticked off, in minutes since it began.
List<double> setMinutes(List<WorkoutExercise> exercises, String startedAt) => [
  for (final entry in exercises)
    for (final set in entry.sets)
      if (set.completedAt case final at?) DateTime.parse(at).difference(DateTime.parse(startedAt)).inMilliseconds / 60000,
]..sort();
