/// Strength training: what a set is worth, what to load next time, which sets are records. The
/// same as packages/shared/src/domain/training.ts (which says what here is a convention and not a
/// measurement) and apps/web/app/utils/training.ts: the gym often has no connection.
library;

import 'dart:math';

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'muscles.dart';
import 'words.dart';

/// Rest after a set when the plan does not say.
const defaultRestSec = 120;

/// Reps left before failure that an exercise put in a plan starts with: hard, but not to failure.
const defaultTargetRir = 2;

/// How many steps a person's own exercise may be described in.
const maxExerciseSteps = 20;

/// Time to get from the phone into position before the clock of a set starts.
const setPrepareSec = 5;

/// The last seconds of a timed set, each with a short sound: nobody looks at a phone in a plank.
const setLastSec = 3;

const noBests = Bests(weight: null, e1rm: null, volume: null, reps: null);

/// The kinds a person looks for an exercise by. The catalogue tells the strength sports apart, which
/// nobody in a gym does, and files rolling under stretching, which it is not.
enum ExerciseKind { strength, stretching, rolling, cardio, jumps }

ExerciseKind exerciseKind({required String name, required ExerciseCategory category, required Equipment equipment}) => switch (category) {
  // "SMR", self-myofascial release, is how the catalogue names rolling without a foam roll too.
  ExerciseCategory.stretching => equipment == Equipment.foamRoll || name.endsWith('-SMR') ? ExerciseKind.rolling : ExerciseKind.stretching,
  ExerciseCategory.cardio => ExerciseKind.cardio,
  ExerciseCategory.plyometrics => ExerciseKind.jumps,
  _ => ExerciseKind.strength,
};

ExerciseKind kindOf(Exercise exercise) => exerciseKind(name: exercise.name, category: exercise.category, equipment: exercise.equipment);

/// The kinds a person can say their own exercise is, and how each is kept. Rolling is stretching with a foam roll.
const ownExerciseCategories = [ExerciseCategory.strength, ExerciseCategory.stretching, ExerciseCategory.cardio, ExerciseCategory.plyometrics];

/// One set as it was done.
class PerformedSet implements SetValues {
  const PerformedSet({required this.type, required this.weightKg, required this.reps, required this.rir, required this.durationSec, required this.completed});
  PerformedSet.of(SetValues set, {required this.completed})
    : type = set.type,
      weightKg = set.weightKg,
      reps = set.reps,
      rir = set.rir,
      durationSec = set.durationSec;

  @override
  final SetType type;

  /// The load; for a body-weight exercise the load added to the body.
  @override
  final double? weightKg;
  @override
  final int? reps;
  @override
  final int? rir;
  @override
  final int? durationSec;
  final bool completed;

  /// A set that did some work: done, and with reps or time in it.
  bool get isWorkDone => completed && ((reps ?? 0) > 0 || (durationSec ?? 0) > 0);

  /// A set that carries the progression: done, with reps, and neither a warm-up nor a drop set.
  bool get _carries => isWorkDone && (reps ?? 0) > 0 && (type == SetType.working || type == SetType.amrap);

  double get _load => weightKg ?? 0;
}

PerformedSet asPerformed(WorkoutSet set) => PerformedSet.of(set, completed: set.completedAt != null);

/// The sets of one exercise in one workout.
class DoneSession {
  DoneSession({required this.workoutId, required this.date, required this.sets});
  final String workoutId;
  final LocalDate date;
  final List<PerformedSet> sets;

  late final List<PerformedSet> _carrying = [
    for (final set in sets)
      if (set._carries) set,
  ];
  double get _topLoad => _carrying.map((set) => set._load).reduce(max);
}

/// What was done before, in the shape the progression rules read.
List<DoneSession> pastSessions(ExerciseHistory? history) => [
  for (final session in history?.sessions ?? const <PastSession>[])
    DoneSession(workoutId: session.workoutId, date: session.date, sets: [for (final set in session.sets) PerformedSet.of(set, completed: true)]),
];

double _round(double value, int digits) {
  final factor = pow(10, digits).toDouble();
  return jsRound(value * factor) / factor;
}

/// Loads are compared after rounding to this, so 82.5 and 82.50000001 are the same load.
double roundLoad(double kg) => _round(kg, 2);

/// The one-rep max by Epley's formula; null when the set says too little.
double? estimateOneRepMax(double? loadKg, int? reps) {
  if (loadKg == null || reps == null || loadKg <= 0 || reps < 1 || reps > 12) return null;
  return reps == 1 ? roundLoad(loadKg) : roundLoad(loadKg * (1 + reps / 30));
}

/// The load a set moved. With body-weight exercises that is the body plus what was added, and it
/// is unknown as long as the weight of the body is.
double? effectiveLoad(Tracking tracking, double? weightKg, double? bodyweightKg) => switch (tracking) {
  Tracking.weightReps => weightKg != null && weightKg > 0 ? roundLoad(weightKg) : null,
  Tracking.bodyweightReps => bodyweightKg != null && bodyweightKg > 0 ? roundLoad(bodyweightKg + (weightKg ?? 0)) : null,
  Tracking.duration => null,
};

// ---- what to load next time ----

enum SuggestionReason {
  /// No earlier session to go by.
  firstTime('first_time'),

  /// Every set reached the goal last time: more load, back to the bottom of the range.
  increase('increase'),

  /// Every set left clearly more in reserve than the plan asks for: more load already now.
  spare('spare'),

  /// Last time was lighter on purpose: back to the load before it.
  afterLighter('after_lighter'),

  /// Same load, more reps than last time.
  addReps('add_reps'),

  /// Same as last time.
  repeat('repeat');

  const SuggestionReason(this.wire);
  final String wire;
}

/// The load (null: none to suggest) and the reps to aim for in each set.
typedef Suggestion = ({double? weightKg, int reps, SuggestionReason reason});

/// Sessions are always given newest first.
List<DoneSession> _telling(List<DoneSession> history) => [
  for (final session in history)
    if (session._carrying.isNotEmpty) session,
];

/// The most recent session of the exercise that has sets to go by.
DoneSession? lastSession(List<DoneSession> history) => _telling(history).firstOrNull;

/// Reps in reserve above the plan, in every set, that make the load too light.
const _spareRir = 2;

/// The load and reps to aim for today, from the plan and the last session. Never a decrease:
/// after a bad day it is the same load again, and after a lighter session the load from before it.
Suggestion suggestNext(Prescription prescription, List<DoneSession> history) {
  final sessions = _telling(history);
  if (sessions.isEmpty) return (weightKg: null, reps: prescription.repMin, reason: SuggestionReason.firstTime);
  if (sessions.length > 1 && _isLighter(sessions[0], sessions[1]) && findStall(sessions.sublist(1)) != null) {
    final back = _nextAfter(prescription, sessions[1]);
    if (back.reason == SuggestionReason.increase || back.reason == SuggestionReason.spare) return back;
    final same = _nextAfter(prescription.copyWith(progression: const Progression(type: ProgressionType.none, incrementKg: 0)), sessions[1]);
    return (weightKg: same.weightKg, reps: same.reps, reason: SuggestionReason.afterLighter);
  }
  return _nextAfter(prescription, sessions.first);
}

Suggestion _nextAfter(Prescription plan, DoneSession last) {
  final top = last._topLoad;
  final atTop = last._carrying.where((set) => set._load == top).take(plan.sets).toList();
  final fewest = atTop.map((set) => set.reps ?? 0).reduce(min);
  final load = top > 0 ? roundLoad(top) : null;
  final Progression(:type, :incrementKg) = plan.progression;

  if (type == ProgressionType.none) return (weightKg: load, reps: clampNum(fewest, plan.repMin, plan.repMax), reason: SuggestionReason.repeat);

  final goal = type == ProgressionType.linear ? plan.repMin : plan.repMax;
  final more = (weightKg: roundLoad(top + incrementKg), reps: plan.repMin);
  if (atTop.length >= plan.sets && fewest >= goal && incrementKg > 0) return (weightKg: more.weightKg, reps: more.reps, reason: SuggestionReason.increase);

  final targetRir = plan.targetRir;
  final toSpare =
      targetRir != null && atTop.length >= plan.sets && fewest >= plan.repMin && atTop.every((set) => set.rir != null && set.rir! >= targetRir + _spareRir);
  if (toSpare && top > 0 && incrementKg > 0) return (weightKg: more.weightKg, reps: more.reps, reason: SuggestionReason.spare);

  if (type == ProgressionType.linear) return (weightKg: load, reps: plan.repMin, reason: SuggestionReason.repeat);
  // One more rep than the weakest set of last time, inside the range.
  return (weightKg: load, reps: clampNum(fewest + 1, plan.repMin, plan.repMax), reason: SuggestionReason.addReps);
}

// ---- when an exercise stands still ----

/// Both have to pass without a step forward.
const stallSessions = 4;
const stallDays = 21;

/// After a longer gap the count starts again: coming back is not standing still.
const _longestGapDays = 21;

/// How many of the latest sessions of an exercise are kept on the device.
const sessionsAtHand = 12;

/// A session at this share of the load before it, or below, was a lighter one.
const _lighterAtMost = 0.925;
const _lighterBy = 0.1;
const _defaultStepKg = 2.5;

bool _isLighter(DoneSession session, DoneSession before) => before._topLoad > 0 && session._topLoad <= before._topLoad * _lighterAtMost;

/// Was the session a step forward: a load never used before, or at its load (or above it) more
/// reps than ever, in total or in one set?
bool _isStepForward(DoneSession session, Iterable<DoneSession> earlier) {
  final load = session._topLoad;
  ({int total, int most}) at(DoneSession other) {
    final reps = [
      for (final set in other._carrying)
        if (set._load >= load) set.reps ?? 0,
    ];
    return (total: reps.fold(0, (sum, value) => sum + value), most: reps.fold(0, max));
  }

  final now = at(session);
  final before = earlier.map(at).toList();
  return now.total > before.map((other) => other.total).fold(0, max) || now.most > before.map((other) => other.most).fold(0, max);
}

/// [since] is the last session that was a step forward, [sessions] how many came after it.
typedef Stall = ({LocalDate since, int sessions});

/// Has the exercise been standing still? Looks only at the sessions since the last long break and
/// since the last lighter session. With [today], an exercise left alone for long has no answer.
Stall? findStall(List<DoneSession> history, [LocalDate? today]) {
  final sessions = _telling(history);
  final run = <DoneSession>[];
  for (final (index, session) in sessions.indexed) {
    final older = index + 1 < sessions.length ? sessions[index + 1] : null;
    if (older != null && _isLighter(session, older)) break;
    run.add(session);
    if (older != null && diffDays(older.date, session.date) > _longestGapDays) break;
  }
  if (run.isEmpty) return null;
  // The oldest session is the starting point; the newest one that beat all before it counts.
  var forward = 0;
  while (forward < run.length - 1 && !_isStepForward(run[forward], run.skip(forward + 1))) {
    forward++;
  }
  if (forward < stallSessions || diffDays(run[forward].date, run.first.date) < stallDays) return null;
  if (today != null && diffDays(run.first.date, today) > _longestGapDays) return null;
  return (since: run[forward].date, sessions: forward);
}

/// The same exercise made lighter for one session: about a tenth off the last load, in steps the
/// plan uses, and the bottom of the rep range. null when there is no load to take off.
({double weightKg, int reps})? lighterSession(Prescription prescription, List<DoneSession> history) {
  final top = lastSession(history)?._topLoad ?? 0;
  if (top <= 0) return null;
  final step = prescription.progression.incrementKg > 0 ? prescription.progression.incrementKg : _defaultStepKg;
  final steps = max(_round((top * (1 - _lighterAtMost)) / step, 6).ceil(), jsRound((top * _lighterBy) / step).toInt());
  final weightKg = roundLoad(top - steps * step);
  return weightKg > 0 ? (weightKg: weightKg, reps: prescription.repMin) : null;
}

// ---- records ----

double? _most(Iterable<double> values) => values.isEmpty ? null : values.reduce(max);

/// The best of the sets of one exercise in one session. Warm-ups never count.
Bests sessionBests(Iterable<PerformedSet> sets, Tracking tracking, double? bodyweightKg) {
  final done = sets.where((set) => set.isWorkDone && set.type != SetType.warmup && (set.reps ?? 0) > 0).toList();
  final loaded = [
    for (final set in done)
      if (effectiveLoad(tracking, set.weightKg, bodyweightKg) case final load?) (load: load, reps: set.reps!),
  ];
  return Bests(
    weight: _most(loaded.map((set) => set.load)),
    e1rm: _most(loaded.map((set) => estimateOneRepMax(set.load, set.reps)).nonNulls),
    volume: loaded.isEmpty ? null : _round(loaded.fold(0, (sum, set) => sum + set.load * set.reps), 1),
    reps: tracking == Tracking.bodyweightReps ? _most(done.map((set) => set.reps!.toDouble())) : null,
  );
}

double? bestOf(Bests bests, RecordKind kind) => switch (kind) {
  RecordKind.weight => bests.weight,
  RecordKind.e1rm => bests.e1rm,
  RecordKind.volume => bests.volume,
  RecordKind.reps => bests.reps,
};

/// The kinds in which a session beat everything before it. A kind with nothing before it sets no
/// record: the first session of an exercise is the starting point.
List<WorkoutRecord> newRecords(String exerciseId, Bests session, Bests before) => [
  for (final kind in RecordKind.values)
    if ((bestOf(session, kind), bestOf(before, kind)) case (final value?, final previous?) when value > previous)
      WorkoutRecord(exerciseId: exerciseId, kind: kind, value: value, previous: previous),
];

Bests _mergeBests(Bests a, Bests b) {
  double? best(RecordKind kind) => _most([bestOf(a, kind), bestOf(b, kind)].nonNulls);
  return Bests(weight: best(RecordKind.weight), e1rm: best(RecordKind.e1rm), volume: best(RecordKind.volume), reps: best(RecordKind.reps));
}

// ---- which day of the plan is next ----

/// The day of the plan to offer now: the one meant for this weekday if there is one, otherwise
/// the one after the day trained last, in the order of the plan.
T? nextPlanDay<T>(List<T> days, int weekday, String? lastDayId, {required String Function(T day) idOf, required List<int> Function(T day) weekdaysOf}) {
  if (days.isEmpty) return null;
  for (final day in days) {
    if (weekdaysOf(day).contains(weekday)) return day;
  }
  final last = days.indexWhere((day) => idOf(day) == lastDayId);
  return days[(last + 1) % days.length];
}

ProgramDay? nextProgramDay(Program program, int weekday, String? lastDayId) =>
    nextPlanDay(program.days, weekday, lastDayId, idOf: (day) => day.id, weekdaysOf: (day) => day.weekdays);

// ---- exercises ----

/// The name to show: Polish where the catalogue has one.
String exerciseName(Exercise? exercise) => exercise?.namePl ?? exercise?.name ?? '';

/// A typed word this long or longer also matches by its stem, as Polish words change their endings.
const _stemFromLength = 5;

final _notWord = RegExp(r'[^\p{L}\p{N}]+', unicode: true);

/// Exercises matching what was typed: every word has to be in the Polish or the English name. The
/// person's own come first, then those with a Polish name, then names that start with what was
/// typed, then the alphabet. A match by the stem only comes last.
List<Exercise> searchExercises(Iterable<Exercise> list, {required String query, ExerciseKind? kind, MusclePlace? place, Equipment? equipment, int limit = 60}) {
  final words = plainText(query).split(RegExp(r'\s+')).where((word) => word.isNotEmpty).toList();
  final scored = <({Exercise exercise, int rank, String name})>[];
  for (final exercise in list) {
    if (exercise.archived) continue;
    if (kind != null && kindOf(exercise) != kind) continue;
    if (place != null && !isForPlace(exercise, place)) continue;
    if (equipment != null && exercise.equipment != equipment) continue;
    final name = plainText(exerciseName(exercise));
    final haystack = '$name ${plainText(exercise.name)}';
    final inexact = words.where((word) => !haystack.contains(word)).toList();
    if (inexact.isNotEmpty) {
      final parts = haystack.split(_notWord);
      if (!inexact.every((word) => word.length >= _stemFromLength && parts.any((part) => part.startsWith(word.substring(0, word.length - 2))))) continue;
    }
    final starts = words.isNotEmpty && name.startsWith(words.first);
    final origin = exercise.custom
        ? 0
        : exercise.namePl != null
        ? 2
        : 6;
    scored.add((exercise: exercise, name: name, rank: origin + (starts ? 0 : 1) + (inexact.isNotEmpty ? 10 : 0)));
  }
  return sortedBy(scored, (a, b) => a.rank != b.rank ? a.rank - b.rank : compareNames(a.name, b.name)).take(limit).map((entry) => entry.exercise).toList();
}

/// The sets of a session on one line: "80 kg × 8, 8, 7 · 85 kg × 5". Body-weight sets read
/// "8, 6" or "+10 kg × 6"; timed sets "45 s, 40 s". Warm-ups are left out.
String describeSets(Iterable<SetValues> sets, Tracking tracking) {
  final done = sets.where((set) => set.type != SetType.warmup);
  if (tracking == Tracking.duration) return done.where((set) => (set.durationSec ?? 0) > 0).map((set) => '${set.durationSec} s').join(', ');

  final groups = <({double weight, List<int> reps})>[];
  for (final set in done) {
    final reps = set.reps ?? 0;
    if (reps <= 0) continue;
    final weight = set.weightKg ?? 0;
    if (groups.isNotEmpty && groups.last.weight == weight) {
      groups.last.reps.add(reps);
    } else {
      groups.add((weight: weight, reps: [reps]));
    }
  }
  return groups
      .map((group) {
        final reps = group.reps.join(', ');
        return group.weight <= 0 ? reps : '${tracking == Tracking.bodyweightReps ? '+' : ''}${formatDecimal(group.weight)} kg × $reps';
      })
      .join(' · ');
}

/// What the card of an exercise shows above its sets.
typedef ExerciseGuide = ({
  /// The last session with sets to go by, if any.
  ({LocalDate date, String text})? last,

  /// What to aim for today; null when the plan says nothing or the exercise is timed.
  Suggestion? suggestion,

  /// The exercise has been standing still, and this is what a lighter session would be.
  ({LocalDate since, int sessions, double weightKg, int reps})? lighter,
});

/// [today] is the day of the workout.
ExerciseGuide exerciseGuide(Prescription? prescription, Tracking tracking, ExerciseHistory? history, LocalDate today) {
  final sessions = pastSessions(history);
  final latest = tracking == Tracking.duration ? sessions.firstOrNull : lastSession(sessions);
  final text = latest == null ? '' : describeSets(latest.sets, tracking);
  final suggestion = prescription != null && tracking != Tracking.duration ? suggestNext(prescription, sessions) : null;
  // When the next step is more load, that is the way out, and nothing else has to be said.
  final stall = suggestion?.reason == SuggestionReason.addReps || suggestion?.reason == SuggestionReason.repeat ? findStall(sessions, today) : null;
  final lighter = stall != null && prescription != null ? lighterSession(prescription, sessions) : null;
  return (
    last: latest != null && text.isNotEmpty ? (date: latest.date, text: text) : null,
    suggestion: suggestion,
    lighter: stall != null && lighter != null ? (since: stall.since, sessions: stall.sessions, weightKg: lighter.weightKg, reps: lighter.reps) : null,
  );
}

// ---- a set done against the clock ----

/// How long a set counted by time is to last: what was typed in, then as long as last time within
/// what the plan asks for, then the least the plan asks for. null when nothing says: the clock then
/// counts up until it is stopped. So it does for cardio without a plan, where last time is no limit.
int? timedTarget(int? typedSec, int? lastSec, Prescription? plan, ExerciseCategory category) {
  if (typedSec != null && typedSec > 0) return typedSec;
  final last = lastSec != null && lastSec > 0 ? lastSec : null;
  if (plan != null) return last == null ? plan.repMin : min(plan.repMax, max(plan.repMin, last));
  return category == ExerciseCategory.cardio ? null : last;
}

// ---- a workout ----

WorkoutSet newWorkoutSet(String id) => WorkoutSet(id: id, type: SetType.working, weightKg: null, reps: null, rir: null, durationSec: null, completedAt: null);

Prescription _prescriptionOf(ProgramExercise planned) => Prescription(
  sets: planned.sets,
  repMin: planned.repMin,
  repMax: planned.repMax,
  targetRir: planned.targetRir,
  restSec: planned.restSec,
  progression: planned.progression,
);

/// A workout that starts now: from a day of a plan, with its sets laid out, or empty. The plan is
/// copied into it: changing the plan later does not change what this workout was asked to do.
Workout newWorkout({
  required String id,
  required LocalDate date,
  required DateTime now,
  required String name,
  required String? programId,
  required ProgramDay? day,
  required double? bodyweightKg,
  required String Function() makeId,
}) {
  final instant = now.toUtc().toIso8601String();
  return Workout(
    id: id,
    rev: 1,
    date: date,
    name: name,
    startedAt: instant,
    finishedAt: null,
    programId: day == null ? null : programId,
    programDayId: day?.id,
    bodyweightKg: bodyweightKg,
    note: null,
    updatedAt: instant,
    exercises: [
      for (final planned in day?.exercises ?? const <ProgramExercise>[])
        WorkoutExercise(
          id: makeId(),
          exerciseId: planned.exerciseId,
          supersetGroup: planned.supersetGroup,
          note: planned.note,
          prescription: _prescriptionOf(planned),
          sets: [for (var set = 0; set < planned.sets; set++) newWorkoutSet(makeId())],
        ),
    ],
  );
}

/// What a set would be if it went as suggested, or as last time when the plan says nothing.
({double? weightKg, int? reps, int? durationSec}) expectedSet(int index, Suggestion? suggestion, ExerciseHistory? history) {
  if (suggestion != null && suggestion.reason != SuggestionReason.firstTime) return (weightKg: suggestion.weightKg, reps: suggestion.reps, durationSec: null);
  final last = [...?history?.sessions.firstOrNull?.sets.where((set) => set.type != SetType.warmup)];
  final before = last.isEmpty ? null : last[index < last.length ? index : last.length - 1];
  return (weightKg: before?.weightKg, reps: before?.reps ?? suggestion?.reps, durationSec: before?.durationSec);
}

/// Ticking a set off, or taking that back. Empty fields take the suggested numbers, so a set that
/// went to plan is one tap. [missing] names what has to be typed in first: a set with a hole in it
/// would quietly spoil "last time" and every number built on it.
({WorkoutExercise entry, String? missing}) toggleSet(
  WorkoutExercise entry,
  int index, {
  required Tracking tracking,
  required ExerciseHistory? history,
  required LocalDate date,
  required DateTime now,
}) {
  WorkoutExercise withSet(WorkoutSet set) => entry.copyWith(sets: [for (final (at, other) in entry.sets.indexed) at == index ? set : other]);
  final set = entry.sets[index];
  if (set.completedAt != null) return (entry: withSet(set.copyWith(completedAt: null)), missing: null);

  final timed = tracking == Tracking.duration;
  final guess = expectedSet(index, exerciseGuide(entry.prescription, tracking, history, date).suggestion, history);
  final filled = set.copyWith(
    weightKg: set.weightKg ?? (timed ? null : guess.weightKg),
    reps: timed ? null : set.reps ?? guess.reps,
    durationSec: timed ? set.durationSec ?? guess.durationSec : null,
  );
  final missing = timed
      ? ((filled.durationSec ?? 0) > 0 ? null : 'training.workout.needSeconds')
      : (filled.reps ?? 0) <= 0 || (tracking == Tracking.weightReps && filled.weightKg == null)
      ? (tracking == Tracking.weightReps ? 'training.workout.needWeightAndReps' : 'training.workout.needReps')
      : null;
  return missing != null ? (entry: entry, missing: missing) : (entry: withSet(filled.copyWith(completedAt: now.toUtc().toIso8601String())), missing: null);
}

/// How long to rest after a set of this exercise.
int restAfter(WorkoutExercise entry) => entry.prescription?.restSec ?? defaultRestSec;

/// Where the set with this id is; null when the workout has no such set.
({WorkoutExercise entry, int index})? placeOf(Workout workout, String setId) {
  for (final entry in workout.exercises) {
    final index = entry.sets.indexWhere((set) => set.id == setId);
    if (index >= 0) return (entry: entry, index: index);
  }
  return null;
}

/// The workout with one exercise in it replaced by its newer version.
Workout withEntry(Workout workout, WorkoutExercise entry) =>
    workout.copyWith(exercises: [for (final other in workout.exercises) other.id == entry.id ? entry : other]);

/// The workout with a set its clock has timed written down.
Workout withTimedSet(Workout workout, String setId, int seconds, DateTime endedAt) => workout.copyWith(
  exercises: [
    for (final entry in workout.exercises)
      entry.copyWith(
        sets: [for (final set in entry.sets) set.id == setId ? set.copyWith(durationSec: seconds, completedAt: endedAt.toUtc().toIso8601String()) : set],
      ),
  ],
);

/// The workout as the API takes it.
WorkoutInput workoutInput(Workout workout) => WorkoutInput(
  rev: workout.rev,
  date: workout.date,
  name: workout.name,
  startedAt: workout.startedAt,
  finishedAt: workout.finishedAt,
  programId: workout.programId,
  programDayId: workout.programDayId,
  bodyweightKg: workout.bodyweightKg,
  note: workout.note,
  exercises: workout.exercises,
);

/// The workout as it is kept once it is over: sets that were planned and not done are dropped, and
/// so are exercises left without a set.
Workout finishedWorkout(Workout workout, DateTime now) => workout.copyWith(
  finishedAt: now.toUtc().toIso8601String(),
  exercises: [
    for (final exercise in workout.exercises)
      if (exercise.sets.where((set) => asPerformed(set).isWorkDone).toList() case final done when done.isNotEmpty) exercise.copyWith(sets: done),
  ],
);

/// Sets done without warm-ups, what they add up to, and the time from start to end.
typedef WorkoutTotals = ({int sets, double volumeKg, int? minutes});

WorkoutTotals workoutTotals(Workout workout, Map<String, Exercise> exercises) {
  var sets = 0;
  var volume = 0.0;
  for (final entry in workout.exercises) {
    final tracking = exercises[entry.exerciseId]?.tracking ?? Tracking.weightReps;
    for (final set in entry.sets) {
      if (set.type == SetType.warmup || !asPerformed(set).isWorkDone) continue;
      sets++;
      volume += (effectiveLoad(tracking, set.weightKg, workout.bodyweightKg) ?? 0) * (set.reps ?? 0);
    }
  }
  final finishedAt = workout.finishedAt;
  final minutes = finishedAt == null
      ? null
      : max(0, jsRound(DateTime.parse(finishedAt).difference(DateTime.parse(workout.startedAt)).inMilliseconds / 60000).toInt());
  return (sets: sets, volumeKg: jsRound(volume * 10) / 10, minutes: minutes);
}

/// The sets of one exercise in a workout, wherever in the workout they are.
List<PerformedSet> _setsOf(Workout workout, String exerciseId) => [
  for (final entry in workout.exercises)
    if (entry.exerciseId == exerciseId) ...entry.sets.map(asPerformed),
];

Bests _bestsOf(Workout workout, String exerciseId, Map<String, Exercise> exercises) =>
    sessionBests(_setsOf(workout, exerciseId), exercises[exerciseId]?.tracking ?? Tracking.weightReps, workout.bodyweightKg);

/// Records set in a workout, told on the device from what it knows of earlier workouts.
List<WorkoutRecord> recordsOfWorkout(Workout workout, TrainingPack? pack, Map<String, Exercise> exercises) {
  final known = {for (final entry in pack?.history ?? const <ExerciseHistory>[]) entry.exerciseId: entry};
  return [
    for (final exerciseId in {for (final entry in workout.exercises) entry.exerciseId})
      // Looked at again after it was already counted, a workout would be compared with itself.
      if (!(known[exerciseId]?.sessions.any((session) => session.workoutId == workout.id) ?? false))
        ...newRecords(exerciseId, _bestsOf(workout, exerciseId, exercises), known[exerciseId]?.bests ?? noBests),
  ];
}

/// What the device knows after a workout was finished on it, before the server confirms: the
/// workout joins the latest ones, and its sets become "last time" for its exercises.
TrainingPack withFinishedWorkout(TrainingPack pack, Workout workout, Map<String, Exercise> exercises) {
  final totals = workoutTotals(workout, exercises);
  final summary = WorkoutSummary(
    id: workout.id,
    date: workout.date,
    name: workout.name,
    startedAt: workout.startedAt,
    finishedAt: workout.finishedAt,
    exercises: workout.exercises.length,
    sets: totals.sets,
    volumeKg: totals.volumeKg,
  );
  final history = [
    for (final entry in pack.history)
      entry.copyWith(
        sessions: [
          for (final session in entry.sessions)
            if (session.workoutId != workout.id) session,
        ],
      ),
  ];

  for (final exerciseId in {for (final entry in workout.exercises) entry.exerciseId}) {
    final done = _setsOf(workout, exerciseId).where((set) => set.isWorkDone).toList();
    if (done.isEmpty) continue;
    final bests = _bestsOf(workout, exerciseId, exercises);
    final session = PastSession(
      workoutId: workout.id,
      date: workout.date,
      sets: [for (final set in done) PastSet(type: set.type, weightKg: set.weightKg, reps: set.reps, rir: set.rir, durationSec: set.durationSec)],
      bests: bests,
    );
    final index = history.indexWhere((entry) => entry.exerciseId == exerciseId);
    if (index < 0) {
      history.add(ExerciseHistory(exerciseId: exerciseId, sessions: [session], bests: bests));
    } else {
      final existing = history[index];
      history[index] = existing.copyWith(
        sessions: sortedBy([session, ...existing.sessions], (a, b) => b.date.compareTo(a.date)).take(sessionsAtHand).toList(),
        bests: _mergeBests(existing.bests, bests),
      );
    }
  }

  return pack.copyWith(
    activeWorkout: pack.activeWorkout?.id == workout.id ? null : pack.activeWorkout,
    history: history,
    lastProgramDayId: workout.programDayId ?? pack.lastProgramDayId,
    recent: sortedBy([
      summary,
      for (final item in pack.recent)
        if (item.id != workout.id) item,
    ], (a, b) => a.date != b.date ? b.date.compareTo(a.date) : b.startedAt.compareTo(a.startedAt)),
  );
}

/// A muscle that only assists gets this much of a set. A convention, not a measurement.
const secondaryMuscleShare = 0.5;

/// The muscles of an exercise, the main ones first, each with how much of a set it gets.
List<({Muscle muscle, double share})> musclesAtWork(Exercise exercise) => [
  for (final muscle in exercise.primaryMuscles) (muscle: muscle, share: 1),
  for (final muscle in exercise.secondaryMuscles)
    if (!exercise.primaryMuscles.contains(muscle)) (muscle: muscle, share: secondaryMuscleShare),
];
