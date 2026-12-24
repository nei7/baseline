import 'dart:async';

import '../../api/problem.dart';
import '../../api/schema.g.dart';
import '../../app/personal_store.dart';
import '../../domain/dates.dart';
import '../../domain/ids.dart';
import '../../domain/training.dart';

final trainingProvider = personalStore(TrainingStore.new);

const _packKey = 'training:pack';
const _exercisesKey = 'training:exercises';
const _activeKey = 'training:active';

/// Training on this phone: the exercises, the plans with what was done last time, and the workout
/// in progress.
///
/// A gym is where the connection is worst, so the workout in progress lives here first. Every
/// change is kept on the phone and sent through the outbox as the whole workout with a revision
/// number; the server keeps the highest revision it has seen. What the server says replaces what
/// is here only when everything was sent and nothing changed in the meantime.
class TrainingStore extends PersonalStore {
  TrainingStore(super.ref);

  List<Exercise> exercises = const [];
  TrainingPack? pack;

  /// The workout in progress on this phone.
  Workout? active;
  String? errorKey;

  bool _exercisesAreFresh = false;
  Future<void>? _restoring;

  Map<String, Exercise> _byId = const {};
  List<Exercise>? _indexed;
  Map<String, Exercise> get exerciseById {
    if (!identical(_indexed, exercises)) {
      _indexed = exercises;
      _byId = {for (final exercise in exercises) exercise.id: exercise};
    }
    return _byId;
  }

  ExerciseHistory? historyOf(String exerciseId) => pack?.history.where((entry) => entry.exerciseId == exerciseId).firstOrNull;

  Program? get activeProgram => pack?.programs.where((program) => program.active).firstOrNull;

  /// The day of the active plan to offer now.
  ProgramDay? get nextDay {
    final program = activeProgram;
    return program == null ? null : nextProgramDay(program, isoWeekday(currentDate), pack?.lastProgramDayId);
  }

  /// What this phone kept from last time, for a start without a connection.
  Future<void> restore() => _restoring ??= _restore();

  Future<void> _restore() async {
    active ??= await kept(_activeKey, Workout.fromJson);
    pack ??= await kept(_packKey, TrainingPack.fromJson);
    if (exercises.isEmpty) exercises = await kept(_exercisesKey, _keptExercises) ?? const [];
    changed();
  }

  /// A copy from before exercises had steps is still read: without it a gym with no connection
  /// would have a workout without names.
  static List<Exercise> _keptExercises(Json json) => [
    for (final item in json['items'] as List) Exercise.fromJson({'steps': const <String>[], ...item as Json}),
  ];

  Future<void> _keepActive() async {
    final workout = active;
    if (workout != null) return keep(_activeKey, workout.toJson());
    if (!isGone) await db.forget(_activeKey);
  }

  Future<void> _keepPack() async {
    if (pack case final pack?) await keep(_packKey, pack.toJson());
  }

  Future<void> _keepExercises() => keep(_exercisesKey, ExerciseList(items: exercises).toJson());

  /// Loads what the server has; without a connection the screen works from what the phone kept.
  /// The list of exercises is large and changes rarely: it is fetched once, and only for screens
  /// that name exercises.
  Future<void> load({bool withExercises = true}) async {
    await restore();
    errorKey = null;
    try {
      await sendFirst();
      final asked = changes;
      final fresh = await api.getTrainingPack(date: currentDate);
      if (withExercises && !_exercisesAreFresh) {
        exercises = (await api.listExercises()).items;
        _exercisesAreFresh = true;
        await _keepExercises();
      }
      if (isGone || outdated(asked)) return changed();
      pack = fresh;
      await _keepPack();
      // Everything was sent, so the server knows best which workout is in progress, unless this
      // phone is ahead of it.
      final (mine, theirs) = (active, fresh.activeWorkout);
      if (mine == null || theirs == null || theirs.id != mine.id || theirs.rev > mine.rev) {
        active = theirs;
        await _keepActive();
      }
    } on Object catch (error) {
      if (pack == null) errorKey = problemMessageKey(error);
    }
    changed();
  }

  /// Keeps a changed workout and sends it. Resolves to whether the server has it now. The caller
  /// hands over the workout with its revision already raised.
  Future<bool> commit(Workout workout) async {
    if (workout.finishedAt == null) {
      active = workout;
    } else {
      if (active?.id == workout.id) active = null;
      if (pack case final known?) pack = withFinishedWorkout(known, workout, exerciseById);
    }
    changed();
    // Into the outbox first: once it is there, closing the app cannot lose the change.
    final sent = queue('PUT', ApiPath.putWorkout(id: workout.id), 'workout:${workout.id}', workoutInput(workout).toJson());
    await (_keepActive(), _keepPack()).wait;
    return await sent ?? false;
  }

  Future<bool> _commitChanged(Workout changed) => commit(changed.copyWith(rev: changed.rev + 1, updatedAt: DateTime.now().toUtc().toIso8601String()));

  /// Ticks off a set of the workout in progress from outside its screen, with the numbers it was
  /// shown with. null when there is nothing to tick off: no such set, one that is done, or one that
  /// needs a number first. [sent] resolves when the server has it, or cannot be reached.
  ({WorkoutExercise entry, Future<bool> sent})? tickSet(String setId) {
    final workout = active;
    final place = workout == null ? null : placeOf(workout, setId);
    if (workout == null || place == null || place.entry.sets[place.index].completedAt != null) return null;
    final (:entry, :missing) = toggleSet(
      place.entry,
      place.index,
      tracking: exerciseById[place.entry.exerciseId]?.tracking ?? Tracking.weightReps,
      history: historyOf(place.entry.exerciseId),
      date: workout.date,
      now: DateTime.now(),
    );
    if (missing != null) return null;
    return (entry: entry, sent: _commitChanged(withEntry(workout, entry)));
  }

  /// Writes down a set its clock has timed. The person may be on another screen by then, or none.
  /// null when the set is gone, or ticked off already.
  WorkoutExercise? finishTimedSet(String workoutId, String setId, int seconds, DateTime endedAt) {
    final workout = active;
    if (workout == null || workout.id != workoutId) return null;
    final place = placeOf(workout, setId);
    if (place == null || place.entry.sets[place.index].completedAt != null) return null;
    unawaited(_commitChanged(withTimedSet(workout, setId, seconds, endedAt)));
    return place.entry;
  }

  /// Starts a workout from a day of the active plan, or an empty one.
  Future<Workout> start(ProgramDay? day, String name) async {
    final workout = newWorkout(
      id: newId(),
      date: currentDate,
      now: DateTime.now(),
      name: name,
      programId: activeProgram?.id,
      day: day,
      bodyweightKg: pack?.bodyweightKg,
      makeId: newId,
    );
    unawaited(commit(workout));
    return workout;
  }

  Future<void> remove(String id) async {
    if (active?.id == id) active = null;
    if (pack case final known?) {
      pack = known.copyWith(
        recent: [...known.recent.where((item) => item.id != id)],
        history: [
          for (final entry in known.history) entry.copyWith(sessions: [...entry.sessions.where((session) => session.workoutId != id)]),
        ],
      );
    }
    changed();
    final sent = queue('DELETE', ApiPath.deleteWorkout(id: id), 'workout:$id');
    await (_keepActive(), _keepPack()).wait;
    if (await sent ?? true) await load();
  }

  /// A workout by id: the one in progress from here, any other from the server.
  Future<Workout> fetchWorkout(String id) async {
    await restore();
    final mine = active;
    return mine != null && mine.id == id ? mine : api.getWorkout(id: id);
  }

  // Plans and the person's own exercises are changed rarely and need a connection, like habits: a
  // plan that exists on one phone only would be a puzzle later.

  Future<void> saveProgram(String id, ProgramInput program) async {
    await api.putProgram(id: id, body: program);
    await load();
  }

  Future<void> removeProgram(String id) async {
    await api.deleteProgram(id: id);
    await load();
  }

  /// Loads again, the list of exercises too: one was added elsewhere.
  Future<void> reload() {
    _exercisesAreFresh = false;
    return load();
  }

  Future<void> _keepExercise(Exercise exercise) async {
    exercises = [...exercises.where((other) => other.id != exercise.id), exercise];
    changed();
    await _keepExercises();
  }

  Future<Exercise> saveExercise(String id, ExerciseInput input) async {
    // Whoever took the photograph or the film away means it: what is only left out stays as it was.
    final saved = Exercise.fromJson(await api.send('PUT', ApiPath.putExercise(id: id), {'filmUrl': null, 'pictureId': null, ...input.toJson()}) as Json);
    await _keepExercise(saved);
    return saved;
  }

  Future<void> removeExercise(String id) async {
    await api.deleteExercise(id: id);
    if (exerciseById[id] case final removed?) await _keepExercise(removed.copyWith(archived: true));
  }
}
