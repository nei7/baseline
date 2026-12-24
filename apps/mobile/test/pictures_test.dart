/// Photographs of the person's own: on their way to the server, on the phone, and where they are shown.
library;

import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:baseline/api/problem.dart';
import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/pictures.dart';
import 'package:baseline/domain/training.dart';
import 'package:baseline/features/kitchen/recipes_store.dart';
import 'package:baseline/features/pictures/pictures.dart';
import 'package:baseline/features/pictures/pictures_store.dart';
import 'package:baseline/features/settings/settings_page.dart';
import 'package:baseline/features/training/rest_timer.dart';
import 'package:baseline/features/training/training_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

import 'support/app.dart';
import 'support/fake_server.dart';

/// A photograph as the server sends it.
final _webp = File('assets/exercises/barbell-curl-1.webp').readAsBytesSync();

http.Response _asWebp(Object? _) => http.Response.bytes(_webp, 200, headers: {'content-type': 'image/webp'});

/// A picture of dots, which takes as much room as a picture can.
Future<Uint8List> _dots(int width, int height) async {
  final random = Random(1);
  final pixels = Uint8List.fromList([for (var at = 0; at < width * height * 4; at++) at % 4 == 3 ? 255 : random.nextInt(256)]);
  final raw = ui.ImageDescriptor.raw(await ui.ImmutableBuffer.fromUint8List(pixels), width: width, height: height, pixelFormat: ui.PixelFormat.rgba8888);
  final codec = await raw.instantiateCodec();
  return (await (await codec.getNextFrame()).image.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List();
}

const _machine = Exercise(
  id: 'machine',
  sourceKey: null,
  name: 'Moja maszyna',
  namePl: null,
  category: ExerciseCategory.strength,
  equipment: Equipment.machine,
  mechanic: null,
  tracking: Tracking.weightReps,
  primaryMuscles: [Muscle.chest],
  secondaryMuscles: [],
  steps: ['Ustaw siedzisko.', 'Złap uchwyty.'],
  filmUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  pictureId: 'photo-1',
  custom: true,
  archived: false,
);

const _pack = TrainingPack(programs: [], activeWorkout: null, history: [], bodyweightKg: 80, lastProgramDayId: null, recent: []);
const _noBests = Bests(weight: null, e1rm: null, volume: null, reps: null);

Json _progress(Exercise exercise) => ExerciseProgress(exercise: exercise, sessions: const [], bests: _noBests).toJson();

Map<String, Object?> _training(Exercise exercise) => {
  'GET /api/v1/training/pack': _pack.toJson(),
  'GET /api/v1/exercises': ExerciseList(items: [exercise]).toJson(),
  'GET /api/v1/exercises/${exercise.id}/progress': _progress(exercise),
  'GET /api/v1/pictures/*': _asWebp,
  'PUT /api/v1/pictures/*': (http.Request request) => {'id': request.url.pathSegments.last},
};

const _rice = Food(
  id: 'dish',
  source: FoodSource.recipe,
  name: 'Ryż z jabłkiem',
  namePl: null,
  brand: null,
  category: FoodCategory.grains,
  kcal: 130,
  proteinG: 2.7,
  fatG: 0.3,
  carbsG: 28,
  fiberG: 0.4,
  sugarsG: null,
  satFatG: null,
  saltG: null,
  nutrients: {},
  servingLabel: null,
  servingG: 400,
  barcode: null,
  custom: true,
  archived: false,
  lastGrams: null,
);

const _dish = Recipe(
  id: 'dish',
  name: 'Ryż z jabłkiem',
  ready: false,
  ingredients: [RecipeIngredient(foodId: 'rice', name: 'Ryż', grams: 200, measure: null, category: FoodCategory.grains)],
  steps: [
    RecipeStep(text: 'Ugotuj ryż.', timerMin: null, pictureId: 'photo-step'),
    RecipeStep(text: 'Dodaj jabłko.', timerMin: null),
  ],
  minutes: null,
  cookedG: null,
  servings: 2,
  pictureId: 'photo-dish',
  food: _rice,
  score: null,
);

Map<String, Object?> _kitchen() => {
  'GET /api/v1/recipes/dish': _dish.toJson(),
  'GET /api/v1/recipes': {
    'items': [_dish.toJson()],
  },
  'GET /api/v1/pictures/*': _asWebp,
  'PUT /api/v1/pictures/*': (http.Request request) => {'id': request.url.pathSegments.last},
};

/// By its name for somebody who hears the screen, which is all that tells apart buttons with the same word.
Finder _named(String label) => find.bySemanticsLabel(RegExp('^${RegExp.escape(label)}'));
Finder _add(String what) => _named(t('pictures.addTo', {'what': what}));
Finder _remove(String what) => _named(t('pictures.removeOf', {'what': what}));
Finder _field(String placeholder) => find.widgetWithText(TextField, placeholder);

/// A photograph is read, sent and drawn: more than one round of what the screen waits for.
Future<void> _choose(WidgetTester tester, Finder button) async {
  await tap(tester, button);
  await settle(tester);
}

/// Another screen, once the one before has slid away.
Future<void> _go(WidgetTester tester, Phone phone, String path) async {
  phone.container.read(routerProvider).go(path);
  await settle(tester);
  await tester.pump(const Duration(milliseconds: 400));
  await tester.pump(const Duration(milliseconds: 400));
}

Json _bodyOf(Phone phone, String start) => jsonDecode(phone.server.requests.lastWhere((it) => '${it.method} ${it.url.path}'.startsWith(start)).body) as Json;

void main() {
  late FakeFiles files;
  late Uint8List photo;
  setUpAll(() async {
    await prepare();
    photo = await _dots(40, 30);
  });
  setUp(() => FilePickerPlatform.instance = files = FakeFiles()..chosen = photo);

  group('on its way to the server', () {
    test('a file that fits goes as it is, and a larger one is drawn anew', () async {
      expect(await readyToSend(photo), same(photo));
      expect(await readyToSend(_webp), same(_webp));

      final large = await _dots(1000, 1500);
      expect(base64Encode(large).length, greaterThan(maxPictureLength));
      final ready = await readyToSend(large);
      expect(base64Encode(ready).length, lessThanOrEqualTo(maxPictureLength));
      final drawn = await ui.ImageDescriptor.encoded(await ui.ImmutableBuffer.fromUint8List(ready));
      expect(drawn.height, lessThanOrEqualTo(pictureEdge));
      expect(drawn.width / drawn.height, closeTo(2 / 3, 0.01));
    });

    test('a file that is no picture is refused', () async {
      await expectLater(readyToSend(utf8.encode('To nie jest zdjęcie, tylko tekst w pliku.')), throwsA(anything));
    });
  });

  group('on the phone', () {
    test('one that was seen is there without a connection, for this person only', () async {
      final phone = await Phone.start(_training(_machine));
      expect(await phone.container.read(picturesProvider).open('photo-1'), _webp);
      phone.server
        ..online = false
        ..requests.clear();
      await phone.restart();
      final store = phone.container.read(picturesProvider);
      expect(await store.open('photo-1'), _webp);
      await expectLater(store.open('photo-2'), throwsA(same(ApiProblem.network)));

      final other = LocalDb(LocalDb.nameFor('0191f5f0-0000-7000-8000-000000000002'));
      expect(await other.picture('photo-1'), isNull);
      await other.close();

      phone.container.dispose();
      await leaveNothing(ala.user.id, DeviceSettings(LocalDb.inMemory()));
      final after = LocalDb(LocalDb.nameFor(ala.user.id));
      expect(await after.picture('photo-1'), isNull, reason: 'logging out leaves nothing');
      await after.close();
    });

    test('an answer that is no photograph is not kept as one', () async {
      final phone = await Phone.start({'GET /api/v1/pictures/*': http.Response('<html>Log in to this network</html>', 200)});
      final store = phone.container.read(picturesProvider);
      await expectLater(store.open('photo-1'), throwsFormatException);
      phone.server.answers['GET /api/v1/pictures/*'] = _asWebp;
      expect(await store.open('photo-1'), _webp);
      phone.container.dispose();
    });

    test('only the latest ones stay', () async {
      final db = LocalDb.inMemory();
      for (var at = 0; at < LocalDb.mostPictures + 3; at++) {
        await db.keepPicture('photo-${'$at'.padLeft(4, '0')}', _webp);
      }
      expect(await db.picture('photo-0002'), isNull);
      expect(await db.picture('photo-0003'), _webp);
      await db.close();
    });

    test('what the version before kept is read, and its changes still go out', () async {
      final phone = await Phone.start({'PUT /api/v1/programs/old': <String, Object?>{}});
      Json without(Json json, List<String> keys) => {...json}..removeWhere((key, _) => keys.contains(key));
      final exercise = without(_machine.toJson(), ['steps', 'filmUrl', 'pictureId']);
      final recipe = {
        ...without(_dish.toJson(), ['pictureId']),
        'steps': [
          {'text': 'Ugotuj ryż.', 'timerMin': null},
        ],
      };
      final program = {
        'name': 'FBW 3 dni',
        'note': null,
        'active': true,
        'templateKey': 'fbw-3',
        'days': [
          {'id': 'day', 'name': 'Dzień A', 'weekdays': <int>[], 'exercises': <Object>[]},
        ],
      };
      final before = await databaseFactory.openDatabase(
        LocalDb.nameFor(ala.user.id),
        options: OpenDatabaseOptions(
          version: 3,
          onCreate: (db, _) async {
            await db.execute(
              'create table outbox (id text primary key, method text not null, path text not null, body text, key text not null, '
              'attempts integer not null, next_attempt_at integer not null, state text not null, last_error text)',
            );
            await db.execute('create table cache (key text primary key, value text not null, saved_at integer not null)');
            await db.execute('create table strap_seconds (first integer not null, last integer not null, packed blob not null, size integer not null)');
            Future<void> keep(String key, Object value) => db.insert('cache', {'key': key, 'value': jsonEncode(value), 'saved_at': 0});
            await keep('training:exercises', {
              'items': [exercise],
            });
            await keep('training:pack', {
              ..._pack.toJson(),
              'programs': [
                {...program, 'id': 'old', 'createdAt': '2026-12-01T08:00:00.000Z', 'updatedAt': '2026-12-01T08:00:00.000Z'},
              ],
            });
            await keep('recipe:dish', recipe);
            await db.insert('outbox', {
              'id': 'op-1',
              'method': 'PUT',
              'path': '/api/v1/programs/old',
              'body': jsonEncode(program),
              'key': 'program:old',
              'attempts': 0,
              'next_attempt_at': 0,
              'state': 'pending',
            });
          },
        ),
      );
      await before.close();

      phone.server.online = false;
      final training = phone.container.read(trainingProvider);
      await training.load();
      expect(exerciseName(training.exerciseById['machine']), 'Moja maszyna');
      expect(training.exerciseById['machine']!.steps, isEmpty);
      expect(training.activeProgram?.name, 'FBW 3 dni');
      expect((await phone.container.read(recipesProvider).open('dish')).steps.single.text, 'Ugotuj ryż.');

      phone.server.online = true;
      await phone.container.read(outboxProvider).retryNow();
      expect(await phone.container.read(outboxProvider).flush(), isTrue);
      expect(_bodyOf(phone, 'PUT /api/v1/programs/old'), program);
      phone.container.dispose();
    });
  });

  group('an exercise of my own', () {
    testWidgets('gets a photograph, steps and a film', (tester) async {
      final bare = _machine.copyWith(steps: const [], filmUrl: null, pictureId: null);
      final phone = await openAt(tester, '/training/exercises', _training(bare));
      await tap(tester, find.text(t('training.picker.own')));
      await tap(tester, find.text(t('training.picker.ownSave')));
      expect(find.text(t('training.exerciseForm.nameRequired')), findsOneWidget);

      await tester.enterText(find.descendant(of: find.byType(BottomSheet), matching: find.byType(TextField)).first, 'Wyciskanie na maszynie');
      final steps = _field(t('training.exerciseForm.stepsPlaceholder'));
      await tester.enterText(steps, List.filled(maxExerciseSteps + 1, 'Pchnij.').join('\n'));
      final film = find.descendant(of: find.byType(BottomSheet), matching: find.byType(TextField)).last;
      await tester.enterText(film, 'https://vimeo.com/76979871');
      await tap(tester, find.text(t('training.picker.ownSave')));
      expect(find.text(t('training.exerciseForm.stepsTooMany', {'n': maxExerciseSteps})), findsOneWidget);
      expect(find.text(t('training.exerciseForm.filmWrong')), findsOneWidget);
      await tester.enterText(steps, 'Ustaw siedzisko.\n${'a' * 1001}');
      await tap(tester, find.text(t('training.picker.ownSave')));
      expect(find.text(t('training.exerciseForm.stepTooLong', {'n': 2})), findsOneWidget);
      expect(phone.server.log.where((line) => line.startsWith('PUT')), isEmpty);

      await tester.enterText(steps, '1. Ustaw siedzisko.\n\n  Złap uchwyty.  \n');
      await tester.enterText(film, ' youtu.be/dQw4w9WgXcQ?si=abc&t=95 ');
      await _choose(tester, find.text(t('pictures.add')));
      final sent = phone.server.requests.singleWhere((request) => request.method == 'PUT');
      expect(base64Decode((jsonDecode(sent.body) as Json)['image'] as String), photo);
      expect(find.text(t('pictures.change')), findsOneWidget);

      phone.server.answers['PUT /api/v1/exercises/*'] = _machine.toJson();
      await tap(tester, find.text(t('training.picker.ownSave')));
      expect(_bodyOf(phone, 'PUT /api/v1/exercises/'), {
        'name': 'Wyciskanie na maszynie',
        'category': 'strength',
        'equipment': 'machine',
        'tracking': 'weight_reps',
        'primaryMuscles': ['chest'],
        'secondaryMuscles': <String>[],
        'muscleParts': <String>[],
        'steps': ['Ustaw siedzisko.', 'Złap uchwyty.'],
        'filmUrl': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=95s',
        'pictureId': sent.url.pathSegments.last,
      });
      await close(tester, phone);
    });

    testWidgets('shows them, and takes away only what was taken away', (tester) async {
      final phone = await openAt(tester, '/training/exercises/machine', _training(_machine));
      expect(find.text('Złap uchwyty.'), findsOneWidget);
      expect(find.text(t('training.guide.ownFilm')), findsOneWidget);
      expect(find.text(t('training.guide.film')), findsNothing, reason: 'there is no need to look for another');
      expect(_named(t('training.guide.photoOf', {'name': 'Moja maszyna'})), findsOneWidget);

      phone.server.answers['PUT /api/v1/exercises/machine'] = _machine.toJson();
      await tap(tester, find.byTooltip(t('common.more')));
      await tap(tester, find.text(t('training.exercise.edit')));
      await tap(tester, find.text(t('common.save')));
      var body = _bodyOf(phone, 'PUT /api/v1/exercises/machine');
      expect(body['steps'], _machine.steps);
      expect((body['filmUrl'], body['pictureId']), (_machine.filmUrl, 'photo-1'));

      await tap(tester, find.byTooltip(t('common.more')));
      await tap(tester, find.text(t('training.exercise.edit')));
      await tap(tester, _remove('Moja maszyna'));
      await tester.enterText(find.descendant(of: find.byType(BottomSheet), matching: find.byType(TextField)).last, '');
      await tap(tester, find.text(t('common.save')));
      body = _bodyOf(phone, 'PUT /api/v1/exercises/machine');
      expect(body, containsPair('pictureId', null));
      expect(body, containsPair('filmUrl', null));
      expect(body['steps'], _machine.steps);
      await close(tester, phone);
    });

    testWidgets('with nothing described it says so and leads to describing it', (tester) async {
      final phone = await openAt(tester, '/training/exercises/machine', _training(_machine.copyWith(steps: const [], filmUrl: null, pictureId: null)));
      expect(find.text(t('training.guide.ownNone')), findsOneWidget);
      await tap(tester, find.text(t('training.guide.addOwn')));
      expect(_field(t('training.exerciseForm.stepsPlaceholder')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('is not changed from an old copy while there is no connection', (tester) async {
      final phone = await openAt(tester, '/training/exercises', _training(_machine));
      phone.server.online = false;
      await _go(tester, phone, '/training/exercises/machine');
      expect(find.text('Złap uchwyty.'), findsOneWidget);
      await tap(tester, find.byTooltip(t('common.more')));
      await tap(tester, find.text(t('training.exercise.edit')));
      expect(find.byType(BottomSheet), findsNothing);
      expect(find.text(t('errors.network')), findsWidgets);
      await close(tester, phone);
    });

    testWidgets('a photograph that cannot be sent leaves the form as it was', (tester) async {
      final phone = await openAt(tester, '/training/exercises', _training(_machine));
      await tap(tester, find.text(t('training.picker.own')));
      final steps = _field(t('training.exerciseForm.stepsPlaceholder'));
      await tester.enterText(steps, 'Ustaw siedzisko.');
      phone.server.online = false;
      await _choose(tester, find.text(t('pictures.add')));
      expect(find.text(t('errors.network')), findsWidgets);
      expect(find.text('Ustaw siedzisko.'), findsOneWidget);

      phone.server.online = true;
      files.chosen = utf8.encode('To nie jest zdjęcie.');
      await _choose(tester, find.text(t('pictures.add')));
      expect(find.text(t('pictures.unreadable')), findsOneWidget);

      files.chosen = null;
      await _choose(tester, find.text(t('pictures.add')));
      expect(find.text(t('pictures.unreadable')), findsNothing, reason: 'the person closed the window: nothing went wrong');
      expect(phone.server.log.where((line) => line.startsWith('PUT')), isEmpty);
      await close(tester, phone);
    });
  });

  testWidgets('a workout shows how an exercise is done, and goes on', (tester) async {
    final phone = await openAt(tester, '/training/exercises/machine', _training(_machine));
    final store = phone.container.read(trainingProvider);
    late Workout workout;
    await begin(tester, () async {
      await store.load();
      phone.server.online = false;
      workout = await store.start(null, 'Trening');
      await store.commit(
        workout.copyWith(
          rev: workout.rev + 1,
          exercises: [
            WorkoutExercise(id: 'entry', exerciseId: 'machine', supersetGroup: null, note: null, prescription: null, sets: [newWorkoutSet('set')]),
          ],
        ),
      );
    });
    await _go(tester, phone, '/training/workout/${workout.id}');
    final rest = phone.container.read(restTimerProvider)..start(90);
    await tester.pump();
    final before = store.active;

    await tap(tester, _named(t('training.workout.previewOf', {'name': 'Moja maszyna'})));
    final sheet = find.byType(BottomSheet);
    expect(find.descendant(of: sheet, matching: find.text('Złap uchwyty.')), findsOneWidget);
    expect(find.descendant(of: sheet, matching: find.byType(OwnPicture)), findsOneWidget);
    expect(_named(t('training.guide.photoOf', {'name': 'Moja maszyna'})), findsOneWidget, reason: 'seen before, so it is on the phone');
    expect(find.descendant(of: sheet, matching: find.text(t('training.guide.ownFilm'))), findsOneWidget);
    expect(find.descendant(of: sheet, matching: find.text(t('muscles.chest'))), findsOneWidget);
    expect(rest.remainingSec, inInclusiveRange(80, 90));

    await tap(tester, find.byTooltip(t('common.close')));
    expect(sheet, findsNothing);
    expect(store.active, same(before));
    expect(rest.remainingSec, inInclusiveRange(80, 90));
    expect(find.text(t('training.rest.skip')), findsOneWidget);
    rest.stop();
    await close(tester, phone);
  });

  group('a recipe', () {
    testWidgets('shows the dish and its steps, also while cooking and without a connection', (tester) async {
      final phone = await openAt(tester, '/nutrition/recipes/dish', _kitchen());
      expect(_named(t('recipes.photoOf', {'name': 'Ryż z jabłkiem'})), findsOneWidget);
      expect(_named(t('recipes.stepPhotoOf', {'n': 1})), findsOneWidget);
      expect(find.byType(OwnPicture), findsNWidgets(2));

      phone.server.online = false;
      await _go(tester, phone, '/nutrition/recipes/dish/cook?portions=2&step=1');
      expect(find.text('Ugotuj ryż.'), findsOneWidget);
      expect(_named(t('recipes.stepPhotoOf', {'n': 1})), findsOneWidget);
      await tap(tester, find.text(t('recipes.cook.next')));
      expect(find.byType(Image), findsNothing);
      await close(tester, phone);
    });

    testWidgets('without its photographs says all the rest', (tester) async {
      final phone = await openAt(tester, '/nutrition/recipes/dish', _kitchen()..remove('GET /api/v1/pictures/*'));
      expect(find.text('Ugotuj ryż.'), findsOneWidget);
      expect(find.byType(Image), findsNothing);
      expect(tester.getSize(find.byType(OwnPicture).first).height, 0);
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });

    testWidgets('is saved with the photographs it had, the new ones, and without those taken away', (tester) async {
      final phone = await openAt(tester, '/nutrition/recipes/dish', _kitchen());
      phone.server.answers['PUT /api/v1/recipes/dish'] = _dish.toJson();
      Future<Json> saved() async {
        await tap(tester, find.text(t('recipes.save')));
        return _bodyOf(phone, 'PUT /api/v1/recipes/dish');
      }

      List<Object?> ofSteps(Json body) => [for (final step in body['steps'] as List) (step as Json)['pictureId']];

      await tap(tester, find.text(t('recipes.edit')));
      var body = await saved();
      expect(body['pictureId'], 'photo-dish');
      expect(ofSteps(body), ['photo-step', null]);

      await tap(tester, find.text(t('recipes.edit')));
      await tap(tester, _remove(t('recipes.dish')));
      await _choose(tester, _add(t('recipes.stepPhoto', {'n': 2})));
      final fresh = phone.server.requests.lastWhere((it) => it.url.path.startsWith('/api/v1/pictures/') && it.method == 'PUT').url.pathSegments.last;
      // The photograph goes with its step.
      await tap(tester, find.byTooltip(t('recipes.stepUp', {'n': 2})));
      body = await saved();
      expect(body, containsPair('pictureId', null));
      expect((body['steps'] as List).map((step) => (step as Json)['text']), ['Dodaj jabłko.', 'Ugotuj ryż.']);
      expect(ofSteps(body), [fresh, 'photo-step']);
      expect((body['steps'] as List).first, containsPair('pictureId', fresh));
      await close(tester, phone);
    });

    testWidgets('a step with a photograph has to say something', (tester) async {
      final phone = await openAt(tester, '/nutrition/recipes/dish/edit', _kitchen());
      await tester.enterText(find.widgetWithText(TextField, 'Ugotuj ryż.'), ' ');
      await tap(tester, find.text(t('recipes.save')));
      expect(find.text(t('recipes.stepTextRequired', {'n': 1})), findsOneWidget);
      expect(phone.server.log.where((line) => line.startsWith('PUT')), isEmpty);
      await close(tester, phone);
    });

    testWidgets('is not changed from a copy on the phone', (tester) async {
      final phone = await openAt(tester, '/nutrition/recipes/dish', _kitchen());
      phone.server.online = false;
      await tap(tester, find.text(t('recipes.edit')));
      expect(find.text(t('recipes.save')), findsNothing);
      expect(find.text(t('common.retry')), findsOneWidget);
      phone.server.online = true;
      await tap(tester, find.text(t('common.retry')));
      expect(find.text(t('recipes.save')), findsOneWidget);
      await close(tester, phone);
    });
  });
}
