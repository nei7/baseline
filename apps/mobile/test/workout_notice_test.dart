// Which set comes next, and what the notification of a workout says ahead of time.
import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/training.dart';
import 'package:baseline/domain/workout_notice.dart';
import 'package:flutter_test/flutter_test.dart';

final _now = DateTime.utc(2026, 12, 24, 17);

/// An exercise with a set for each letter: `x` is done, at the minute it stands at in [order], `.` waits.
WorkoutExercise _entry(String id, List<int?> done, {int? superset}) => WorkoutExercise(
  id: id,
  exerciseId: id,
  supersetGroup: superset,
  note: null,
  prescription: null,
  sets: [
    for (final (index, minute) in done.indexed)
      newWorkoutSet(
        '$id${index + 1}',
      ).copyWith(reps: 5, weightKg: 50, completedAt: minute == null ? null : DateTime.utc(2026, 12, 24, 16, minute).toIso8601String()),
  ],
);

Workout _workout(List<WorkoutExercise> exercises) => newWorkout(
  id: 'w',
  date: '2026-12-24',
  now: _now,
  name: 'Trening',
  programId: null,
  day: null,
  bodyweightKg: null,
  makeId: () => '',
).copyWith(exercises: exercises);

String? _next(List<WorkoutExercise> exercises) => switch (nextSet(_workout(exercises))) {
  (:final entry, :final index) => entry.sets[index].id,
  null => null,
};

void main() {
  test('the next set is in the same exercise, then in the one after it', () {
    expect(
      _next([
        _entry('a', [null, null]),
        _entry('b', [null]),
      ]),
      'a1',
    );
    expect(
      _next([
        _entry('a', [1, null]),
        _entry('b', [null]),
      ]),
      'a2',
    );
    expect(
      _next([
        _entry('a', [1, 2]),
        _entry('b', [null]),
      ]),
      'b1',
    );
    expect(
      _next([
        _entry('a', [1, 2]),
        _entry('b', [3]),
      ]),
      isNull,
    );
    expect(_next(const []), isNull);
  });

  test('somebody who began further on goes on from there, and what was passed over comes last', () {
    expect(
      _next([
        _entry('a', [null]),
        _entry('b', [1, null]),
        _entry('c', [null]),
      ]),
      'b2',
    );
    expect(
      _next([
        _entry('a', [null]),
        _entry('b', [1, 2]),
        _entry('c', [null]),
      ]),
      'c1',
    );
    expect(
      _next([
        _entry('a', [null]),
        _entry('b', [1]),
        _entry('c', [2]),
      ]),
      'a1',
    );
  });

  test('the exercises of a superset take turns', () {
    List<WorkoutExercise> pair(List<int?> a, List<int?> b) => [
      _entry('a', a, superset: 1),
      _entry('b', b, superset: 1),
      _entry('c', [null]),
    ];
    expect(_next(pair([1, null], [null, null])), 'b1');
    expect(_next(pair([1, null], [2, null])), 'a2');
    expect(_next(pair([1, 3], [2, null])), 'b2');
    expect(_next(pair([1, 3], [2, 4])), 'c1');
    expect(_next(pair([1, null], [2, 3])), 'a2');
  });

  group('the frames', () {
    const bench = Exercise(
      id: 'a',
      sourceKey: null,
      name: 'Plank',
      namePl: 'Deska',
      category: ExerciseCategory.strength,
      equipment: Equipment.bodyweight,
      mechanic: null,
      tracking: Tracking.duration,
      primaryMuscles: [Muscle.abdominals],
      secondaryMuscles: [],
      steps: [],
      filmUrl: null,
      pictureId: null,
      custom: false,
      archived: false,
    );
    List<(WorkoutMoment, int, bool, String?)> frames(List<WorkoutExercise> exercises, {int? restSec, SetClock? clock}) => [
      for (final frame in workoutFrames(
        _workout(exercises),
        now: _now,
        restEndsAt: restSec == null ? null : _now.add(Duration(seconds: restSec)),
        clock: clock,
        exercises: {'a': bench},
        historyOf: (_) => null,
      ))
        (frame.moment, frame.at.difference(_now).inSeconds, frame.loud, frame.set?.set.id),
    ];
    SetClock clock(int startsIn, int? target) => (setId: 'a1', startsAt: _now.add(Duration(seconds: startsIn)), targetSec: target);

    test('a rest, and then its end is heard', () {
      expect(
        frames([
          _entry('a', [1, null]),
        ], restSec: 60),
        [(WorkoutMoment.rest, 0, false, 'a2'), (WorkoutMoment.next, 60, true, 'a2')],
      );
      expect(
        frames([
          _entry('a', [1, null]),
        ], restSec: -5),
        [(WorkoutMoment.next, 0, false, 'a2')],
      );
      expect(
        frames([
          _entry('a', [1]),
        ], restSec: 60),
        [(WorkoutMoment.done, 0, false, null)],
      );
    });

    test('a timed set, the rest after it, and the set after that', () {
      expect(
        frames([
          _entry('a', [null, null]),
        ], clock: clock(5, 30)),
        [
          (WorkoutMoment.prepare, 0, false, 'a1'),
          (WorkoutMoment.hold, 5, true, 'a1'),
          (WorkoutMoment.rest, 35, true, 'a2'),
          (WorkoutMoment.next, 35 + defaultRestSec, true, 'a2'),
        ],
      );
      expect(
        frames([
          _entry('a', [null]),
        ], clock: clock(-10, 30)),
        [(WorkoutMoment.hold, 0, false, 'a1'), (WorkoutMoment.done, 20, true, null)],
      );
      expect(
        frames([
          _entry('a', [null, null]),
        ], clock: clock(-10, null)),
        [(WorkoutMoment.hold, 0, false, 'a1')],
        reason: 'nobody knows when it ends',
      );
      // Ended, and not written down yet: the notification is ahead of the app.
      expect(
        frames([
          _entry('a', [null, null]),
        ], clock: clock(-40, 30)),
        [(WorkoutMoment.rest, 0, false, 'a2'), (WorkoutMoment.next, defaultRestSec - 10, true, 'a2')],
      );
      expect(
        frames([
          _entry('a', [1, null]),
        ], clock: clock(-10, 30)).first,
        (WorkoutMoment.next, 0, false, 'a2'),
        reason: 'its set is done already',
      );
    });
  });
}
