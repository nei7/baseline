import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/alarms.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/theme.dart';
import 'package:baseline/domain/muscles.dart';
import 'package:baseline/domain/training.dart';
import 'package:baseline/features/reminders/reminder_keeper.dart';
import 'package:baseline/features/training/exercise_pages.dart';
import 'package:baseline/features/training/rest_timer.dart';
import 'package:baseline/features/training/set_timer.dart';
import 'package:baseline/features/training/training_page.dart';
import 'package:baseline/features/training/training_store.dart';
import 'package:baseline/features/training/workout_notice.dart';
import 'package:baseline/features/training/workout_page.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';

const _bench = Exercise(
  id: 'bench',
  sourceKey: 'Barbell_Bench_Press',
  name: 'Bench Press',
  namePl: 'Wyciskanie sztangi leżąc',
  category: ExerciseCategory.strength,
  equipment: Equipment.barbell,
  mechanic: null,
  tracking: Tracking.weightReps,
  primaryMuscles: [Muscle.chest],
  secondaryMuscles: [Muscle.triceps],
  steps: [],
  filmUrl: null,
  pictureId: null,
  custom: false,
  archived: false,
);

final _hold = _bench.copyWith(
  id: 'plank',
  sourceKey: 'Plank',
  name: 'Plank',
  namePl: 'Deska',
  equipment: Equipment.bodyweight,
  tracking: Tracking.duration,
  primaryMuscles: [Muscle.abdominals],
  secondaryMuscles: [],
);
final _stretch = _hold.copyWith(id: 'cat', sourceKey: 'Cat_Stretch', name: 'Cat Stretch', namePl: 'Koci grzbiet', category: ExerciseCategory.stretching);

final _plank = WorkoutExercise(
  id: 'plank-entry',
  exerciseId: 'plank',
  supersetGroup: null,
  note: null,
  prescription: _prescription.copyWith(repMin: 30, repMax: 60, restSec: 60),
  sets: [newWorkoutSet('plank-0'), newWorkoutSet('plank-1')],
);

const _prescription = Prescription(
  sets: 2,
  repMin: 8,
  repMax: 12,
  targetRir: 2,
  restSec: 90,
  progression: Progression(type: ProgressionType.double_, incrementKg: 2.5),
);

const _program = Program(
  id: 'program',
  name: 'Plan',
  note: null,
  active: true,
  days: [
    ProgramDay(
      id: 'day-a',
      name: 'Dzień A',
      weekdays: [],
      exercises: [
        ProgramExercise(
          id: 'planned',
          exerciseId: 'bench',
          supersetGroup: null,
          note: null,
          sets: 2,
          repMin: 8,
          repMax: 12,
          targetRir: 2,
          restSec: 90,
          progression: Progression(type: ProgressionType.double_, incrementKg: 2.5),
        ),
      ],
    ),
  ],
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-01T08:00:00.000Z',
);

const _history = ExerciseHistory(
  exerciseId: 'bench',
  sessions: [
    PastSession(
      workoutId: 'before',
      date: '2026-12-10',
      sets: [
        PastSet(type: SetType.working, weightKg: 60, reps: 10, rir: 2, durationSec: null),
        PastSet(type: SetType.working, weightKg: 60, reps: 9, rir: 1, durationSec: null),
      ],
      bests: Bests(weight: 60, e1rm: 80, volume: 1140, reps: 10),
    ),
  ],
  bests: Bests(weight: 60, e1rm: 80, volume: 1140, reps: 10),
);

const _pack = TrainingPack(programs: [_program], activeWorkout: null, history: [_history], bodyweightKg: 80, lastProgramDayId: null, recent: []);

Map<String, Object?> _answers() => {
  'GET /api/v1/training/pack': _pack.toJson(),
  'GET /api/v1/exercises': ExerciseList(items: [_bench, _hold, _stretch]).toJson(),
};

WorkoutExercise _entry({Prescription? prescription = _prescription, int sets = 2}) => WorkoutExercise(
  id: 'entry',
  exerciseId: 'bench',
  supersetGroup: null,
  note: null,
  prescription: prescription,
  sets: [for (var n = 0; n < sets; n++) newWorkoutSet('set-$n')],
);

void main() {
  setUpAll(prepare);

  group('ticking a set off', () {
    final now = DateTime.utc(2026, 12, 17, 17);

    test('empty fields take the suggested numbers, and a second tap takes the tick back', () {
      final (:entry, :missing) = toggleSet(_entry(), 0, tracking: Tracking.weightReps, history: _history, date: '2026-12-17', now: now);
      expect(missing, isNull);
      expect(entry.sets.first.weightKg, 60);
      expect(entry.sets.first.reps, greaterThanOrEqualTo(10));
      expect(entry.sets.first.completedAt, '2026-12-17T17:00:00.000Z');
      expect(entry.sets.last.completedAt, isNull);

      final back = toggleSet(entry, 0, tracking: Tracking.weightReps, history: _history, date: '2026-12-17', now: now).entry;
      expect(back.sets.first.completedAt, isNull);
      expect(back.sets.first.weightKg, 60, reason: 'what was written stays');
    });

    test('without anything to go by the numbers have to be written first', () {
      final done = toggleSet(_entry(), 0, tracking: Tracking.weightReps, history: null, date: '2026-12-17', now: now);
      expect(done.missing, 'training.workout.needWeightAndReps');
      expect(done.entry.sets.first.completedAt, isNull);
      expect(
        toggleSet(_entry(prescription: null), 0, tracking: Tracking.duration, history: null, date: '2026-12-17', now: now).missing,
        'training.workout.needSeconds',
      );
      expect(
        toggleSet(_entry(prescription: null), 0, tracking: Tracking.bodyweightReps, history: null, date: '2026-12-17', now: now).missing,
        'training.workout.needReps',
      );
    });
  });

  test('a workout without a connection outlives the app and reaches the server later, whole and once', () async {
    final phone = await Phone.start(_answers());
    var store = phone.container.read(trainingProvider);
    await store.load();
    expect(store.nextDay?.name, 'Dzień A');

    phone.server
      ..online = false
      ..requests.clear();
    final workout = await store.start(store.nextDay, 'Dzień A');
    final entry = toggleSet(workout.exercises.first, 0, tracking: Tracking.weightReps, history: _history, date: workout.date, now: DateTime.now()).entry;
    await store.commit(workout.copyWith(rev: 2, exercises: [entry]));

    // The phone ran out of battery in the middle of the second set.
    await phone.restart();
    store = phone.container.read(trainingProvider);
    await store.load();
    expect(store.active?.id, workout.id);
    expect(store.active?.exercises.first.sets.first.completedAt, isNotNull);
    expect(store.exerciseById['bench']?.namePl, 'Wyciskanie sztangi leżąc');
    expect(store.errorKey, isNull, reason: 'what the phone keeps is enough to train');

    await store.commit(finishedWorkout(store.active!.copyWith(rev: 3), DateTime.now()));
    expect(store.active, isNull);
    expect(store.pack?.recent.single.id, workout.id);
    expect(phone.server.requests, isEmpty);

    phone.server
      ..online = true
      ..answers['PUT /api/v1/workouts/${workout.id}'] = {'ok': true};
    await phone.container.read(outboxProvider).retryNow();
    await phone.container.read(outboxProvider).flush();
    final sent = phone.server.requests.where((request) => request.method == 'PUT').toList();
    expect(sent, hasLength(1), reason: 'the workout is one document; only its latest state is worth sending');
    final body = jsonDecode(sent.single.body) as Map;
    expect(body['rev'], 3);
    expect(body['finishedAt'], isNotNull);
    phone.container.dispose();
  });

  test('the answer of the server does not take back a set ticked off while it was on its way', () async {
    final phone = await Phone.start(_answers());
    final store = phone.container.read(trainingProvider);
    await store.load();
    late Workout workout;
    phone.server.answers['GET /api/v1/training/pack'] = (http.Request _) async {
      workout = await store.start(store.nextDay, 'Dzień A');
      return _pack.toJson();
    };
    await store.load();
    expect(store.active?.id, workout.id);
    phone.container.dispose();
  });

  group('the notification of a workout', () {
    final set = RegExp('^set:');
    String ofSet(int n, int of) => t('training.notice.set', {'n': n, 'of': of});
    Future<void> takeTicks(Phone phone) => phone.container.read(reminderKeeperProvider).takeTicks();

    /// A workout of the plan in progress, with nothing sent anywhere, and the app gone off the screen.
    Future<(Phone, TrainingStore)> away({List<WorkoutExercise>? exercises}) async {
      final phone = await Phone.start(_answers());
      final store = phone.container.read(trainingProvider);
      await store.load();
      phone.server.online = false;
      final workout = await store.start(store.nextDay, 'Dzień A');
      if (exercises != null) await store.commit(workout.copyWith(rev: 2, exercises: exercises));
      phone.container.read(workoutNoticeProvider);
      await phone.container.read(timerBookProvider).leave();
      return (phone, store);
    }

    test('it says which set comes next, and a tap ticks it off with its numbers and starts the rest', () async {
      final (phone, store) = await away();
      final next = phone.alarms.workout.single;
      expect((next.title, next.body), ('Wyciskanie sztangi leżąc', '${ofSet(1, 2)} · 60 kg × 10'));
      expect((next.channel, next.quiet, next.ongoing, next.path), (NoticeChannel.workout, true, true, '/training/workout/${store.active!.id}'));
      expect(next.locked, (title: t('alarms.workout'), body: null), reason: 'what is lifted is nobody else\'s business');
      expect(next.buttons.single.tick, matches(set));

      phone.alarms.press(t('training.notice.done'));
      final line = phone.alarms.ticked.single;
      await takeTicks(phone);
      expect(phone.alarms.ticked, isEmpty);
      final first = store.active!.exercises.first.sets.first;
      expect((first.weightKg, first.reps, first.completedAt != null), (60, 10, true));
      expect(phone.container.read(restTimerProvider).remainingSec, closeTo(90, 4));

      final [countdown, ring] = phone.alarms.workout;
      expect((countdown.title, countdown.quiet), (t('training.rest.label'), true));
      expect(countdown.body, '${t('training.notice.next', {'name': 'Wyciskanie sztangi leżąc'})}\n${ofSet(2, 2)} · 60 kg × 10');
      expect(countdown.countsTo!.difference(DateTime.now()).inSeconds, closeTo(90, 4));
      expect(countdown.buttons.map((button) => button.label), [t('training.rest.longer'), t('training.rest.skip')]);
      expect((ring.id, ring.title, ring.exact, ring.quiet), (countdown.id, 'Wyciskanie sztangi leżąc', true, false));
      expect(ring.at, countdown.countsTo, reason: 'the ring takes the place of the countdown when the rest ends');

      // The same tap delivered once more: a set that is done is not undone.
      phone.alarms.ticked.add(line);
      await takeTicks(phone);
      expect(phone.alarms.ticked, isEmpty);
      expect(store.active!.exercises.first.sets.map((set) => set.completedAt != null), [true, false]);

      phone.alarms.press(t('training.rest.skip'));
      await takeTicks(phone);
      phone.alarms.press(t('training.notice.done'));
      await takeTicks(phone);
      expect(phone.alarms.workout.single.title, t('training.notice.allDone'), reason: 'no rest is counted before nothing');
      expect(phone.alarms.workout.single.buttons, isEmpty);

      await phone.container.read(timerBookProvider).comeBack();
      expect(phone.alarms.workout, isEmpty, reason: 'on the screen the workout shows itself');
      phone.container.dispose();
    });

    test('its buttons work also after the app was killed, and a tap taken in twice counts once', () async {
      final (phone, _) = await away();
      TrainingStore store() => phone.container.read(trainingProvider);
      RestTimer rest() => phone.container.read(restTimerProvider);
      Future<void> kill() async {
        await pumpEventQueue();
        await phone.restart();
        phone.container.read(timerBookProvider).away = true;
      }

      phone.alarms.press(t('training.notice.done'));
      await kill();
      await takeTicks(phone);
      expect(store().active!.exercises.first.sets.first.completedAt, isNotNull);
      expect(rest().remainingSec, closeTo(90, 4));

      phone.alarms.press(t('training.rest.longer'));
      final line = phone.alarms.ticked.single;
      await kill();
      await takeTicks(phone);
      expect(rest().remainingSec, closeTo(120, 4));
      expect(phone.alarms.workout.last.at.difference(DateTime.now()).inSeconds, closeTo(120, 4), reason: 'Android rings at the new end');
      phone.alarms.ticked.add(line);
      await takeTicks(phone);
      expect(rest().remainingSec, closeTo(120, 4), reason: 'the rest it named has another end by now');

      phone.alarms.press(t('training.rest.skip'));
      await kill();
      await takeTicks(phone);
      expect(rest().running, isFalse);
      expect(phone.alarms.workout.single.countsTo, isNull, reason: 'neither the countdown nor the ring stays');
      await kill();
      await rest().settled;
      expect(rest().running, isFalse, reason: 'a rest that is over does not come back with the app');
      await pumpEventQueue();
      phone.container.dispose();
    });

    test('without a number that is needed there is nothing to tick off, only the way back', () async {
      final (phone, _) = await away(exercises: [_entry(prescription: null).copyWith(exerciseId: 'unknown')]);
      final next = phone.alarms.workout.single;
      expect((next.title, next.body), (t('training.workout.unknownExercise'), ofSet(1, 2)));
      expect(next.buttons, isEmpty);
      phone.container.dispose();
    });

    test('what Android already shows it goes on showing: it is not told the same again', () async {
      final (phone, store) = await away();
      phone.container.read(restTimerProvider).start(1);
      await pumpEventQueue();
      final ring = phone.alarms.workout.last;
      expect(ring.quiet, isFalse);
      final said = (ring.at.millisecondsSinceEpoch, ring.title, ring.body, false);
      (int, String, String?, bool) told() => switch (phone.alarms.workout.single) {
        final notice => (notice.at.millisecondsSinceEpoch, notice.title, notice.body, notice.quiet),
      };
      // The rest runs out while the app is awake off the screen, and then something else changes.
      await Future<void>.delayed(const Duration(milliseconds: 1500));
      expect(told(), said, reason: 'taken away now, it would never have been heard');
      await phone.container.read(workoutNoticeProvider).plan();
      expect(told(), said);
      await store.commit(store.active!.copyWith(rev: store.active!.rev + 1, exercises: const []));
      await pumpEventQueue();
      expect(phone.alarms.workout.single.quiet, isTrue);
      phone.container.dispose();
    });

    test('a workout that is over, gone or forgotten is not shown', () async {
      final (phone, store) = await away();
      await store.commit(finishedWorkout(store.active!.copyWith(rev: 5), DateTime.now()));
      await pumpEventQueue();
      expect(phone.alarms.workout, isEmpty);

      final other = await store.start(store.nextDay, 'Dzień A');
      await pumpEventQueue();
      expect(phone.alarms.workout, hasLength(1));
      await store.commit(other.copyWith(rev: 2, updatedAt: DateTime.now().subtract(const Duration(hours: 3)).toUtc().toIso8601String()));
      await pumpEventQueue();
      expect(phone.alarms.workout, isEmpty, reason: 'nobody has touched it for three hours');
      phone.container.dispose();
    });

    test('a timed set starts and stops there, and Android knows ahead what comes after it', () async {
      final (phone, store) = await away(exercises: [_plank]);
      expect(phone.alarms.workout.single.body, '${ofSet(1, 2)} · 0:30');
      phone.alarms.press(t('training.setClock.start'));
      await takeTicks(phone);
      final [prepare, hold, rest, next] = phone.alarms.workout;
      expect((prepare.title, prepare.countsTo, prepare.buttons.single.label), (t('training.setClock.prepare'), hold.at, t('common.cancel')));
      expect((hold.title, hold.countsTo, hold.quiet), ('Deska', rest.at, false));
      expect(rest.at.difference(hold.at).inSeconds, 30);
      expect((rest.countsTo, rest.countsTo!.difference(rest.at).inSeconds), (next.at, 60));
      expect(next.body, '${ofSet(2, 2)} · 0:30');
      expect(phone.alarms.wakes[setGroup], [rest.at], reason: 'the app is woken to write the set down');

      // Too soon: nobody has begun yet.
      phone.alarms.press(t('common.cancel'));
      await takeTicks(phone);
      expect(store.active!.exercises.first.sets.first.completedAt, isNull);
      expect(phone.container.read(setTimerProvider).running, isFalse);
      expect(phone.alarms.wakes[setGroup], isEmpty);
      phone.container.dispose();
    });

    test('a timed set that ended while the app was closed is written down with the moment it ended at', () async {
      final (phone, _) = await away(exercises: [_plank]);
      final started = DateTime.fromMillisecondsSinceEpoch(DateTime.now().millisecondsSinceEpoch - 40000);
      final workout = phone.container.read(trainingProvider).active!;
      await phone.container.read(trainingProvider).db.write('set:timer', {
        'set': 'plank-0',
        'startsAt': started.millisecondsSinceEpoch,
        'target': 30,
        'workout': workout.id,
        'name': 'Deska',
      });
      await phone.restart();
      phone.container.read(timerBookProvider).away = true;
      await phone.container.read(workoutNoticeProvider).catchUp();
      final done = phone.container.read(trainingProvider).active!.exercises.first.sets.first;
      expect(done.durationSec, 30);
      expect(DateTime.parse(done.completedAt!).difference(started).inSeconds, 30);
      expect(phone.container.read(restTimerProvider).remainingSec, closeTo(50, 4), reason: 'the rest began when the set ended');
      expect(phone.alarms.workout.first.title, t('training.rest.label'));
      phone.container.dispose();
    });
  });

  testWidgets('a timed set has a clock: a few seconds to get ready, then its goal, then the rest', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    final phone = (await tester.runAsync(() => Phone.start({..._answers()})))!;
    late final TrainingStore store;
    late final Workout workout;
    await tester.runAsync(() async {
      store = phone.container.read(trainingProvider);
      await store.load();
      phone.server.online = false;
      workout = await store.start(null, 'Trening');
      // One second is enough to see it end by itself.
      final short = _plank.copyWith(sets: [_plank.sets.first.copyWith(durationSec: 1), _plank.sets.last]);
      await store.commit(workout.copyWith(rev: 2, exercises: [short]));
    });
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: phone.container,
        child: MaterialApp(
          theme: appTheme(Brightness.light),
          home: Scaffold(body: WorkoutPage(workout.id)),
        ),
      ),
    );
    await settle(tester);
    expect(find.text('0:30'), findsOneWidget, reason: 'the second set aims for the least the plan asks for');

    await tester.tap(find.bySemanticsLabel(t('training.setClock.startOf', {'n': 1, 'name': 'Deska'})));
    await settle(tester);
    expect(find.text(t('training.setClock.prepare')), findsOneWidget);
    expect(find.bySemanticsLabel(t('training.setClock.stopOf', {'n': 1, 'name': 'Deska'})), findsOneWidget);

    await tester.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 6200)));
    await tester.pump(const Duration(milliseconds: 200));
    await settle(tester);
    final done = store.active!.exercises.first.sets.first;
    expect((done.durationSec, done.completedAt != null), (1, true));
    expect(phone.container.read(setTimerProvider).running, isFalse);
    expect(phone.container.read(restTimerProvider).remainingSec, closeTo(59, 2));
    expect(find.text(t('training.rest.skip')), findsOneWidget);
    expect(
      find.bySemanticsLabel(RegExp('^${RegExp.escape(t('training.workout.undoSet', {'n': 1, 'name': 'Deska'}))}')),
      findsOneWidget,
      reason: 'the open workout took the newer version in',
    );

    // A change made on the screen afterwards builds on it, and does not take the set back.
    await tester.tap(find.text(t('training.workout.addSet')));
    await settle(tester);
    expect(store.active!.exercises.first.sets.map((set) => set.completedAt != null), [true, false, false]);

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() async => phone.container.dispose());
  });

  testWidgets('exercises are found by their kind', (tester) async {
    await tester.runAsync(() async {});
    final phone = await openAt(tester, '/training/exercises', _answers());
    expect(find.text('Wyciskanie sztangi leżąc'), findsOneWidget);
    expect(find.text('Koci grzbiet'), findsOneWidget);
    await tap(tester, find.widgetWithText(Chip2, t('training.kind.stretching')));
    expect(find.text('Wyciskanie sztangi leżąc'), findsNothing);
    expect(find.text('Koci grzbiet'), findsOneWidget);
    await tap(tester, find.widgetWithText(Chip2, t('training.kind.stretching')));
    expect(find.text('Wyciskanie sztangi leżąc'), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('exercises are found by a group of muscles and by a part of one', (tester) async {
    await tester.runAsync(() async {});
    final phone = await openAt(tester, '/training/exercises', _answers());
    Future<void> choose(String place) async {
      await tap(tester, find.byType(Choice<MusclePlace?>));
      await tap(tester, find.text(place).last);
    }

    // Nobody said which part of the chest this bench press is for.
    await choose(t('muscles.chest'));
    expect(find.text('Wyciskanie sztangi leżąc'), findsOneWidget);
    await choose(t('muscleParts.upper_chest'));
    expect(find.text('Wyciskanie sztangi leżąc'), findsNothing);
    expect(find.text(t('muscleParts.upper_chest')), findsOneWidget, reason: 'what was chosen stays in sight');
    await choose(t('muscleGroups.back'));
    expect(find.text('Wyciskanie sztangi leżąc'), findsNothing);
    await choose(t('training.picker.allMuscles'));
    expect(find.text('Wyciskanie sztangi leżąc'), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('a set that goes to plan is one tap, and the rest starts by itself', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    final phone = (await tester.runAsync(() => Phone.start({..._answers()})))!;
    late final TrainingStore store;
    final workout = (await tester.runAsync(() async {
      store = phone.container.read(trainingProvider);
      await store.load();
      phone.server.online = false;
      return store.start(store.nextDay, 'Dzień A');
    }))!;
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: phone.container,
        child: MaterialApp(
          theme: appTheme(Brightness.light),
          home: Scaffold(body: WorkoutPage(workout.id)),
        ),
      ),
    );
    await settle(tester);
    expect(find.text('Wyciskanie sztangi leżąc'), findsOneWidget);

    await tester.tap(find.bySemanticsLabel(RegExp('^${RegExp.escape(t('training.workout.doSet', {'n': 1, 'name': 'Wyciskanie sztangi leżąc'}))}')));
    await settle(tester);
    expect(store.active?.exercises.first.sets.first.weightKg, 60);
    expect(phone.container.read(restTimerProvider).remainingSec, 90);
    expect(find.text(t('training.rest.skip')), findsOneWidget);

    // A number typed in and left there is taken when the set is ticked off.
    await tester.enterText(find.byType(NumberBox).at(3), '62,5');
    await tester.tap(find.bySemanticsLabel(RegExp('^${RegExp.escape(t('training.workout.doSet', {'n': 2, 'name': 'Wyciskanie sztangi leżąc'}))}')));
    await settle(tester);
    final second = store.active!.exercises.first.sets.last;
    expect((second.weightKg, second.completedAt != null), (62.5, true));

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() async => phone.container.dispose());
  });

  testWidgets('without a plan there is one to make, or a workout without any', (tester) async {
    final phone = await openAt(tester, '/training', {..._answers(), 'GET /api/v1/training/pack': _pack.copyWith(programs: [], history: []).toJson()});
    expect(find.text(t('training.freeWorkout')), findsOneWidget);
    await tap(tester, find.text(t('training.makePlan')));
    expect(find.text(t('training.programs.newLead')), findsOneWidget);
    expect(find.text(t('training.programForm.dayName', {'n': 1})), findsWidgets);

    phone.container.read(routerProvider).go('/training/programs');
    await settle(tester);
    expect(find.text(t('training.programs.none')), findsOneWidget);
    await close(tester, phone);
  });

  test('every drawing a guide names is in the app', () async {
    for (final MapEntry(:key, value: guide) in content.exerciseGuides.entries) {
      expect(guide.steps, isNotEmpty, reason: key);
      for (final picture in guide.pictures) {
        expect((await rootBundle.load(picture)).lengthInBytes, greaterThan(0), reason: key);
      }
    }
  });

  test('every muscle is on the drawing of the body', () async {
    for (final side in const ['front', 'back']) {
      await rootBundle.load('assets/muscles/body-$side.webp');
    }
    for (final muscle in Muscle.values) {
      expect(content.muscleSides[muscle], isNotEmpty, reason: muscle.wire);
      for (final side in content.muscleSides[muscle]!) {
        await rootBundle.load('assets/muscles/${muscle.wire}-$side.webp');
      }
    }
    for (final part in MusclePart.values) {
      expect(content.partSides[part], isNotEmpty, reason: part.wire);
      for (final side in content.partSides[part]!) {
        await rootBundle.load('assets/muscles/${part.wire}-$side.webp');
      }
    }
  });

  testWidgets('an exercise shows which muscles do the work and which help', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    final phone = (await tester.runAsync(() => Phone.start(_answers())))!;
    Future<void> show(Exercise exercise) async {
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: phone.container,
          child: MaterialApp(
            theme: appTheme(Brightness.light),
            home: Scaffold(body: SingleChildScrollView(child: MuscleCard(exercise))),
          ),
        ),
      );
      await settle(tester);
    }

    await show(_bench);
    expect(tester.takeException(), isNull);
    expect(find.text(t('muscles.chest')), findsOneWidget);
    expect(find.text(t('training.muscleMap.main')), findsOneWidget);
    expect(find.text(t('muscles.triceps')), findsOneWidget);
    expect(find.text(t('training.muscleMap.helps')), findsOneWidget);
    // The body from both sides, the chest from the front, the triceps from both.
    expect(find.byType(Image), findsNWidgets(5));
    await tester.tap(find.text(t('training.muscleMap.evidence')));
    await settle(tester);
    expect(find.textContaining('Vigotsky'), findsOneWidget);
    expect(find.text(t('training.muscleMap.parts')), findsNothing);

    // Where in the muscle the work goes: one drawing more, over the paler muscle.
    await show(_bench.copyWith(muscleParts: [MusclePart.upperChest]));
    expect(find.text(t('muscles.chest')), findsOneWidget);
    expect(find.text(t('muscleParts.upper_chest')), findsOneWidget);
    expect(find.text(t('training.muscleMap.parts')), findsOneWidget);
    expect(find.byType(Image), findsNWidgets(6));

    // A stretch is not counted in sets.
    await show(_bench.copyWith(category: ExerciseCategory.stretching));
    expect(find.text(t('training.muscleMap.stretchTitle')), findsOneWidget);
    expect(find.text(t('training.muscleMap.also')), findsOneWidget);
    expect(find.text(t('training.muscleMap.note')), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() async => phone.container.dispose());
  });

  testWidgets('a week says under a muscle where in it the sets went', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: appTheme(Brightness.light),
        home: const Scaffold(
          body: MuscleBars([
            MuscleSets(
              muscle: Muscle.shoulders,
              sets: 12,
              parts: [
                PartSets(part: MusclePart.frontDelts, sets: 8),
                PartSets(part: MusclePart.rearDelts, sets: 2.5),
              ],
            ),
            MuscleSets(muscle: Muscle.quadriceps, sets: 6, parts: []),
            // An older server names no parts.
            MuscleSets(muscle: Muscle.lats, sets: 4),
          ]),
        ),
      ),
    );
    expect(tester.takeException(), isNull);
    expect(find.text('${t('muscleParts.front_delts')}: 8 · ${t('muscleParts.rear_delts')}: 2,5'), findsOneWidget);
    expect(find.textContaining('·'), findsOneWidget);
  });

  testWidgets('an exercise shows how it is done, also without a connection', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 2.625;
    addTearDown(tester.view.reset);
    final phone = (await tester.runAsync(() => Phone.start(_answers())))!;
    Future<void> show(Exercise exercise) async {
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: phone.container,
          child: MaterialApp(
            theme: appTheme(Brightness.dark),
            home: Scaffold(body: SingleChildScrollView(child: GuideCard(exercise))),
          ),
        ),
      );
      await settle(tester);
    }

    phone.server.online = false;
    await show(_bench.copyWith(sourceKey: 'Barbell_Bench_Press_-_Medium_Grip'));
    expect(tester.takeException(), isNull);
    expect(find.bySemanticsLabel('Wyciskanie sztangi leżąc: ${t('training.guide.start')}'), findsOneWidget);
    expect(find.bySemanticsLabel('Wyciskanie sztangi leżąc: ${t('training.guide.end')}'), findsOneWidget);
    expect(find.textContaining('Połóż się na ławce'), findsOneWidget);
    expect(find.text('CC BY-SA 4.0'), findsOneWidget);

    // Nobody has described this one: it says so, and a film can still be looked for.
    await show(_bench);
    expect(find.byType(Image), findsNothing);
    expect(find.text(t('training.guide.none')), findsOneWidget);
    expect(find.text(t('training.guide.film')), findsOneWidget);

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() async => phone.container.dispose());
  });
}
