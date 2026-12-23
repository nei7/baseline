import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/alarms.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/theme.dart';
import 'package:baseline/domain/training.dart';
import 'package:baseline/features/reminders/reminder_keeper.dart';
import 'package:baseline/features/training/exercise_pages.dart';
import 'package:baseline/features/training/rest_timer.dart';
import 'package:baseline/features/training/training_store.dart';
import 'package:baseline/features/training/workout_card.dart';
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
  'GET /api/v1/exercises': const ExerciseList(items: [_bench]).toJson(),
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

  test('a rest that counts when the app goes to the back is shown by Android: a quiet countdown, then a ring', () async {
    final phone = await Phone.start(_answers());
    final timer = phone.container.read(restTimerProvider)..start(90, workoutId: 'w');
    final book = phone.container.read(timerBookProvider);
    expect(timer.remainingSec, 90);
    await book.leave();
    final [countdown, ring] = phone.alarms.rest;
    expect((countdown.title, countdown.quiet, countdown.ongoing, countdown.channel), (t('training.rest.label'), true, true, NoticeChannel.timers));
    expect(countdown.countsTo!.difference(DateTime.now()).inSeconds, closeTo(90, 1));
    expect(countdown.until, countdown.countsTo, reason: 'the countdown does not outlive the rest');
    expect(countdown.buttons.map((button) => button.label), [t('training.rest.longer'), t('training.rest.skip')]);
    expect((ring.id, ring.title, ring.exact, ring.quiet, ring.path), (countdown.id, t('training.rest.over'), true, false, '/training/workout/w'));
    expect(ring.at, countdown.countsTo, reason: 'the ring takes the place of the countdown when the rest ends');
    await book.comeBack();
    expect(phone.alarms.rest, isEmpty, reason: 'on the screen the app shows the rest itself');

    timer.stop();
    await book.leave();
    expect(phone.alarms.rest, isEmpty, reason: 'a rest that was skipped does not ring');
    phone.container.dispose();
  });

  test('the buttons under the rest make it longer or end it, also after the app was killed, and a tap taken in twice counts once', () async {
    final phone = await Phone.start(_answers());
    RestTimer timer() => phone.container.read(restTimerProvider);
    Future<void> takeTicks() => phone.container.read(reminderKeeperProvider).takeTicks();
    timer().start(90, workoutId: 'w');
    await phone.container.read(timerBookProvider).leave();

    phone.alarms.press(t('training.rest.longer'));
    final line = phone.alarms.ticked.single;
    await takeTicks();
    expect(phone.alarms.ticked, isEmpty);
    expect(timer().remainingSec, closeTo(120, 1));
    expect(phone.alarms.rest.last.at.difference(DateTime.now()).inSeconds, closeTo(120, 1), reason: 'Android rings at the new end');

    phone.alarms.ticked.add(line);
    await takeTicks();
    expect(phone.alarms.ticked, isEmpty);
    expect(timer().remainingSec, closeTo(120, 1), reason: 'the rest it named has another end by now');

    // Android closes the app. What it shows of the rest goes on, and a tap finds the rest on the phone.
    await phone.restart();
    phone.container.read(timerBookProvider).away = true;
    phone.alarms.press(t('training.rest.skip'));
    await takeTicks();
    expect(phone.alarms.ticked, isEmpty);
    expect(timer().running, isFalse);
    expect(phone.alarms.rest, isEmpty, reason: 'neither the countdown nor the ring stays');

    await phone.restart();
    expect(timer().running, isFalse, reason: 'a rest that is over does not come back with the app');
    phone.container.dispose();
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

    // A stretch is not counted in sets.
    await show(_bench.copyWith(category: ExerciseCategory.stretching));
    expect(find.text(t('training.muscleMap.stretchTitle')), findsOneWidget);
    expect(find.text(t('training.muscleMap.also')), findsOneWidget);
    expect(find.text(t('training.muscleMap.note')), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() async => phone.container.dispose());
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
