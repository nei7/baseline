/// Steps and the pulse on the screen: a day of them, which tracker counts, and the pulse of a workout
/// while it lasts and after it.
library;

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/health.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/signals.dart';
import 'package:baseline/features/nights/nights_card.dart';
import 'package:baseline/features/nights/signals_page.dart';
import 'package:baseline/features/nights/strap_store.dart';
import 'package:baseline/features/training/workout_heart.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/day_chart.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:baseline/widgets/zone_bar.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';
import 'support/night_server.dart';

const _strap = 'baseline.strap.5AG0000001';
const _phone = 'baseline.phone.1a2b';

Tracker _tracker(String id, String name, {required List<Signal> measures, List<Signal> mainFor = const []}) => Tracker(
  id: id,
  name: name,
  hasKey: false,
  nights: 0,
  lastNight: null,
  syncedAt: NightServer.at,
  main: mainFor.isNotEmpty,
  measures: measures,
  mainFor: mainFor,
  joinedTo: null,
);

void main() {
  setUpAll(prepare);

  late NightServer server;
  late LocalDate today;
  setUp(() {
    today = localDateAt(DateTime.now().subtract(const Duration(hours: 3)), 'Europe/Warsaw');
    StepDay day(LocalDate date, int strap, int phone) => StepDay(
      date: date,
      total: strap + 1500,
      steps: [for (var hour = 0; hour < hoursInDay; hour++) hour == 12 ? 1500 : (hour == 9 ? strap : null)],
      trackers: [for (var hour = 0; hour < hoursInDay; hour++) hour == 12 ? _phone : (hour == 9 ? _strap : null)],
      sources: [
        StepSource(tracker: _strap, total: strap),
        StepSource(tracker: _phone, total: phone),
      ],
    );
    server = NightServer()
      ..others = [
        _tracker(_strap, 'WHOOP 5.0', measures: [Signal.steps, Signal.heart], mainFor: [Signal.steps, Signal.heart]),
        _tracker(_phone, 'Telefon', measures: [Signal.steps]),
      ]
      ..counted = [day(addDays(today, -2), 4000, 5000), day(addDays(today, -1), 4100, 5100), day(today, 640, 700)]
      ..pulse[today] = HeartDay(
        date: today,
        beats: [for (var piece = 0; piece < piecesInDay; piece++) piece < 84 || piece > 200 ? null : (piece >= 120 && piece < 132 ? 92 : 70)],
        trackers: List.filled(piecesInDay, _strap),
        average: 72,
        highest: 92,
        usual: const PulseRange(low: 58, high: 74),
        usualDays: 14,
        aroused: const [ArousedStretch(fromMin: 600, toMin: 660)],
      );
    server.checkins.add({
      'mood': 3, 'energy': null, 'stress': 4, 'sleepHours': null, 'sleepQuality': null, 'tags': <String>[], 'note': null, //
    });
  });

  Finder cardOf(String title) => find.ancestor(of: find.text(title), matching: find.byType(AppCard)).first;

  testWidgets('a day says what measured it, and when the body was stirred up', (tester) async {
    final phone = await openAt(tester, '/', {
      ...server.answers,
      'GET /api/v1/checkins': {
        'items': [
          {...server.checkins.single, 'date': today, 'updatedAt': NightServer.at},
        ],
      },
    });
    expect(find.text('Kroki: 2140'), findsOneWidget);
    await tap(tester, find.bySemanticsLabel(t('signals.openLabel')));
    expect(find.byType(SignalsPage), findsOneWidget);

    final heart = cardOf(t('signals.heart.title'));
    for (final text in [
      '72/min',
      '92/min',
      '58–74/min',
      '10:00–11:00',
      t('signals.arousal.stress', {'n': 4}),
      t('signals.arousal.what'),
    ]) {
      expect(
        find.descendant(of: heart, matching: find.text(text)),
        findsOneWidget,
        reason: text,
      );
    }
    final steps = cardOf(t('signals.steps.title'));
    expect(find.descendant(of: steps, matching: find.text('WHOOP 5.0, Telefon')), findsOneWidget);
    await tap(tester, find.descendant(of: steps, matching: find.text(t('chart.showTable'))));
    expect(find.descendant(of: steps, matching: find.text('12:00–13:00')), findsOneWidget);
    expect(find.descendant(of: steps, matching: find.text('1500')), findsOneWidget);
    // A tap on the chart says the value of that moment.
    await tester.tapAt(tester.getCenter(find.descendant(of: heart, matching: find.byType(DayChart))) - const Offset(0, 60));
    await settle(tester);
    expect(find.descendant(of: heart, matching: find.textContaining(t('signals.heart.unit'))), findsOneWidget);
    expect(find.textContaining(t('signals.steps.whole')), findsOneWidget);
    expect(find.textContaining(t('signals.steps.severalLines')), findsOneWidget);

    // The day before had steps and no pulse.
    await tap(tester, find.byTooltip(t('signals.previous')));
    expect(find.descendant(of: heart, matching: find.text(t('signals.heart.empty'))), findsOneWidget);
    expect(find.text('5600'), findsOneWidget);
    phone.server.online = false;
    await tap(tester, find.byTooltip(t('signals.previous')));
    expect(find.text(t('signals.heart.failed')), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('without anything measured the page says where it would come from', (tester) async {
    server
      ..others = const []
      ..counted = const [];
    final phone = await openAt(tester, '/mind/signals', server.answers);
    expect(find.text(t('signals.emptyTitle')), findsOneWidget);
    expect(find.text(t('signals.emptyBody')), findsOneWidget);
    await close(tester, phone);
  });

  testWidgets('the main device is chosen for steps apart, and each kind has a switch of its own', (tester) async {
    final phone = await openAt(tester, '/settings', server.answers);
    final card = find.byType(NightsCard);
    Finder inCard(Finder what) => find.descendant(of: card, matching: what);
    await tester.ensureVisible(card);
    await settle(tester);
    expect(inCard(find.textContaining('kroki · tętno · ')), findsOneWidget);
    // Only steps are measured by both. A phone is not joined to a strap.
    expect(inCard(find.byType(Choice<String>)), findsOneWidget);
    expect(inCard(find.textContaining('Połącz z')), findsNothing);
    await tap(tester, inCard(find.byType(Choice<String>)));
    await tap(tester, find.text('Telefon').last);
    expect(server.chosen, [(_phone, 'steps')]);

    phone.health.agrees = false;
    await tap(tester, find.text(t('signals.readSteps')));
    expect(find.text(t('signals.denied.steps')), findsOneWidget);
    phone.health.agrees = true;
    await tap(tester, find.text(t('signals.readSteps')));
    final device = phone.container.read(deviceProvider);
    expect((device.healthSteps, device.healthHeart, device.health), (true, false, false));
    expect(await phone.health.allowed(HealthKind.steps), isTrue);
    await close(tester, phone);
  });

  group('a workout', () {
    final begun = DateTime.now().toUtc().subtract(const Duration(minutes: 20));
    Workout workout({required bool over}) => Workout(
      id: 'one',
      rev: 1,
      date: today,
      name: 'Trening A',
      startedAt: begun.toIso8601String(),
      finishedAt: over ? begun.add(const Duration(minutes: 10)).toIso8601String() : null,
      programId: null,
      programDayId: null,
      bodyweightKg: null,
      note: null,
      exercises: const [],
      updatedAt: begun.toIso8601String(),
    );
    Map<String, Object?> answers({required bool over, WorkoutHeart? heart, Json Function(Json answer)? said}) => {
      ...server.answers,
      'GET /api/v1/training/pack': const TrainingPack(
        programs: [],
        activeWorkout: null,
        history: [],
        bodyweightKg: null,
        lastProgramDayId: null,
        recent: [],
      ).toJson(),
      'GET /api/v1/exercises': const ExerciseList(items: []).toJson(),
      'GET /api/v1/workouts/one': workout(over: over).toJson(),
      'GET /api/v1/workouts/one/heart': (said ?? (answer) => answer)(
        (heart ?? const WorkoutHeart(beats: [], everySec: 5, average: null, highest: null, trackers: [], load: null, zoneMin: null)).toJson(),
      ),
    };

    testWidgets('shows the pulse now, and a dash when it is not heard', (tester) async {
      final phone = await openAt(tester, '/mind', answers(over: false));
      final strap = phone.container.read(strapProvider);
      await begin(tester, () async {
        await strap.look();
        await strap.pair((address: phone.strap.address, name: 'WHOOP'));
      });
      for (var round = 0; round < 100 && (strap.visiting || strap.strap == null); round++) {
        await settle(tester);
      }
      phone.container.read(routerProvider).go('/training/workout/one');
      await settle(tester);
      await settle(tester);
      final now = find.byType(PulseNow);
      expect(find.descendant(of: now, matching: find.text('–')), findsOneWidget);
      phone.strap.link!.beat(131);
      await settle(tester);
      expect(find.descendant(of: now, matching: find.text('131/min')), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp(t('signals.workout.now'))), findsOneWidget);
      // Nothing more comes, and an old number does not pass for the one now.
      await tester.pump(const Duration(seconds: 6));
      expect(find.descendant(of: now, matching: find.text('–')), findsOneWidget);

      phone.container.read(routerProvider).go('/mind');
      await settle(tester);
      await settle(tester);
      expect(phone.strap.link!.isOpen, isFalse, reason: 'nobody looks any more');
      await close(tester, phone);
    });

    testWidgets('without a strap says nothing of a pulse', (tester) async {
      final phone = await openAt(tester, '/training/workout/one', answers(over: false));
      expect(find.descendant(of: find.byType(PulseNow), matching: find.byType(Icon)), findsNothing);
      expect(phone.strap.connections, 0);
      await close(tester, phone);
    });

    WorkoutHeart measured({double? load, ZoneMinutes? zoneMin}) => WorkoutHeart(
      beats: [for (var piece = 0; piece < 120; piece++) piece == 60 ? null : 110 + piece % 30],
      everySec: workoutPieceSec,
      average: 124,
      highest: 139,
      trackers: const [_strap],
      load: load,
      zoneMin: zoneMin,
    );
    final card = find.byType(WorkoutHeartCard);
    Finder inCard(Finder what) => find.descendant(of: card, matching: what);

    testWidgets('has a chart of it when it is over, and its load with the minutes in the zones', (tester) async {
      final phone = await openAt(
        tester,
        '/training/workout/one',
        answers(over: true, heart: measured(load: 66.6, zoneMin: const ZoneMinutes(light: 0, moderate: 5.25, vigorous: 14, nearMax: 0))),
      );
      for (final text in [
        'WHOOP 5.0',
        '124/min',
        '139/min',
        t('signals.workout.note'),
        t('signals.load.workout.title'),
        '67',
        '5,3 min',
        '14 min',
        t('signals.load.workout.note'),
      ]) {
        expect(inCard(find.text(text)), findsOneWidget, reason: text);
      }
      expect(inCard(find.byType(DayChart)), findsOneWidget);
      // The load stands under the chart of the pulse it is worked out from.
      expect(tester.getTopLeft(inCard(find.byType(ZoneBar))).dy, greaterThan(tester.getBottomLeft(inCard(find.byType(DayChart))).dy));
      expect(inCard(find.text(t('signals.load.workout.missing'))), findsNothing);
      // Where the seven beats a minute are from.
      await tester.ensureVisible(inCard(find.text(t('signals.load.workout.source'))));
      await tap(tester, inCard(find.text(t('signals.load.workout.source'))));
      expect(inCard(find.text(content.source('zhang2020').citation)), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('says so when its load is not known, with a way to what is missing', (tester) async {
      final phone = await openAt(tester, '/training/workout/one', answers(over: true, heart: measured()));
      expect(inCard(find.text('124/min')), findsOneWidget);
      expect(inCard(find.text(t('signals.load.workout.title'))), findsOneWidget);
      expect(inCard(find.text(t('signals.load.workout.missing'))), findsOneWidget);
      expect(inCard(find.byType(ZoneBar)), findsNothing);
      expect(inCard(find.text(t('signals.load.workout.note'))), findsNothing);
      await tester.ensureVisible(inCard(find.text(t('signals.load.workout.more'))));
      await tap(tester, inCard(find.text(t('signals.load.workout.more'))));
      expect(find.byType(SignalsPage), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('says nothing of a load with a server from before there was one', (tester) async {
      final phone = await openAt(
        tester,
        '/training/workout/one',
        answers(
          over: true,
          heart: measured(),
          said: (answer) => {...answer}
            ..remove('load')
            ..remove('zoneMin'),
        ),
      );
      expect(inCard(find.text('124/min')), findsOneWidget);
      expect(inCard(find.byType(DayChart)), findsOneWidget);
      expect(inCard(find.text(t('signals.load.workout.title'))), findsNothing);
      expect(inCard(find.text(t('signals.load.workout.missing'))), findsNothing);
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });
  });
}
