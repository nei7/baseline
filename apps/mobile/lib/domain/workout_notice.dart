/// What the notification of a workout says while the app is off the screen: the rest that counts,
/// the set that comes next, the clock of a set that is timed. All of it is worked out ahead, up to
/// the next thing only the person can do, so Android can show it with the app closed. The words
/// are put on it in features/training/workout_notice.dart.
library;

import '../api/schema.g.dart';
import 'training.dart';

/// A workout nobody has touched for so long was forgotten: its notification goes.
const workoutForgottenAfter = Duration(hours: 3);

/// The clock of a set that is timed. [targetSec] is null when it counts up until it is stopped.
typedef SetClock = ({String setId, DateTime startsAt, int? targetSec});

/// Where a set is in a workout.
typedef SetPlace = ({WorkoutExercise entry, int index});

/// The set a person comes to next: after the last one done, in the same exercise, or in the next one
/// of its superset, and only then further on. Sets that were passed over come at the end. null when
/// there is nothing left to do.
SetPlace? nextSet(Workout workout) {
  final entries = workout.exercises;
  SetPlace? open(WorkoutExercise entry) {
    final index = entry.sets.indexWhere((set) => set.completedAt == null);
    return index < 0 ? null : (entry: entry, index: index);
  }

  var (last, at) = (-1, '');
  for (final (index, entry) in entries.indexed) {
    for (final set in entry.sets) {
      // The same instant twice: the later exercise is the one that was done last.
      if (set.completedAt case final done? when done.compareTo(at) >= 0) (last, at) = (index, done);
    }
  }
  if (last < 0) return entries.map(open).nonNulls.firstOrNull;

  final group = entries[last].supersetGroup;
  final onwards = [...entries.skip(last + 1), ...entries.take(last + 1)];
  return [
    // The partners of a superset take turns, starting with the one after the set just done.
    if (group != null) ...onwards.where((entry) => entry.supersetGroup == group),
    entries[last],
    ...onwards,
  ].map(open).nonNulls.firstOrNull;
}

/// A set that waits to be done, with the numbers it would be ticked off with.
typedef SetAhead = ({
  WorkoutExercise entry,
  Exercise? exercise,
  WorkoutSet set,

  /// Which of its kind it is, and how many of them there are: warm-ups are counted apart.
  int number,
  int of,

  /// Written down, suggested, or the same as last time.
  double? weightKg,
  int? reps,

  /// How long a timed set is to last; null when nothing says.
  int? targetSec,

  /// Counted by time.
  bool timed,

  /// Nothing has to be typed in before it can be ticked off.
  bool ready,
});

SetAhead aheadAt(Workout workout, SetPlace place, Map<String, Exercise> exercises, ExerciseHistory? Function(String exerciseId) historyOf) {
  final (:entry, :index) = place;
  final set = entry.sets[index];
  final exercise = exercises[entry.exerciseId];
  final tracking = exercise?.tracking ?? Tracking.weightReps;
  final history = historyOf(entry.exerciseId);
  final expected = expectedSet(index, exerciseGuide(entry.prescription, tracking, history, workout.date).suggestion, history);
  final timed = tracking == Tracking.duration;
  final alike = [
    for (final other in entry.sets)
      if (other.type == set.type) other.id,
  ];
  return (
    entry: entry,
    exercise: exercise,
    set: set,
    number: alike.indexOf(set.id) + 1,
    of: alike.length,
    weightKg: timed ? null : set.weightKg ?? expected.weightKg,
    reps: timed ? null : set.reps ?? expected.reps,
    targetSec: timed ? timedTarget(set.durationSec, expected.durationSec, entry.prescription, exercise?.category ?? ExerciseCategory.strength) : null,
    timed: timed,
    ready:
        !timed &&
        toggleSet(entry, index, tracking: tracking, history: history, date: workout.date, now: DateTime.fromMillisecondsSinceEpoch(0)).missing == null,
  );
}

enum WorkoutMoment {
  /// Between two sets; the frame counts down to the end of the rest.
  rest,

  /// The next set is to be done.
  next,

  /// A few seconds to get into position; the frame counts down to the beginning of the set.
  prepare,

  /// The set is timed: the frame counts down to its end, or up from its beginning.
  hold,

  /// Every set is ticked off.
  done,
}

/// What the notification says from [at] on. [loud]: it comes by itself, and has to be heard.
typedef WorkoutFrame = ({DateTime at, WorkoutMoment moment, bool loud, SetAhead? set, DateTime? countsTo, DateTime? countsFrom});

/// The frames from [now] on. A timed set that ends by itself is written down by the app when it is
/// next awake; until then they already say what will be true: the rest after it, and the next set.
List<WorkoutFrame> workoutFrames(
  Workout workout, {
  required DateTime now,
  required DateTime? restEndsAt,
  required SetClock? clock,
  required Map<String, Exercise> exercises,
  required ExerciseHistory? Function(String exerciseId) historyOf,
}) {
  final frames = <WorkoutFrame>[];
  void add(DateTime at, WorkoutMoment moment, {SetAhead? set, DateTime? countsTo, DateTime? countsFrom}) {
    final loud = at.isAfter(now);
    frames.add((at: loud ? at : now, moment: moment, loud: loud, set: set, countsTo: countsTo, countsFrom: countsFrom));
  }

  var (current, rest, from) = (workout, restEndsAt, now);
  final place = clock == null ? null : placeOf(workout, clock.setId);
  if (clock != null && place != null && place.entry.sets[place.index].completedAt == null) {
    final set = aheadAt(workout, place, exercises, historyOf);
    if (clock.startsAt.isAfter(now)) add(now, WorkoutMoment.prepare, set: set, countsTo: clock.startsAt);
    final target = clock.targetSec;
    if (target == null) {
      add(clock.startsAt, WorkoutMoment.hold, set: set, countsFrom: clock.startsAt);
      return frames;
    }
    final end = clock.startsAt.add(Duration(seconds: target));
    if (end.isAfter(now)) add(clock.startsAt, WorkoutMoment.hold, set: set, countsTo: end);
    current = withTimedSet(workout, clock.setId, target, end);
    rest = end.add(Duration(seconds: restAfter(place.entry)));
    from = end;
  }

  final next = nextSet(current);
  if (next == null) {
    add(from, WorkoutMoment.done);
    return frames;
  }
  final set = aheadAt(current, next, exercises, historyOf);
  if (rest != null && rest.isAfter(from) && rest.isAfter(now)) {
    add(from, WorkoutMoment.rest, set: set, countsTo: rest);
    from = rest;
  }
  add(from, WorkoutMoment.next, set: set);
  return frames;
}
