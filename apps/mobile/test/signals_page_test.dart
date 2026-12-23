/// Steps and the pulse on the screen: a day of them, the stress the server reads from the body, which
/// tracker counts, and the pulse of a workout while it lasts and after it.
library;

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/health.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/scores.dart';
import 'package:baseline/domain/signals.dart';
import 'package:baseline/features/nights/nights_card.dart';
import 'package:baseline/features/nights/signals_page.dart';
import 'package:baseline/features/nights/strap_store.dart';
import 'package:baseline/features/nights/stress_card.dart';
import 'package:baseline/features/training/workout_heart.dart';
import 'package:baseline/i18n/day_names.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/day_chart.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:baseline/widgets/night_bars.dart';
import 'package:baseline/widgets/parts_bar.dart';
import 'package:baseline/widgets/zone_bar.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';
import 'support/fake_server.dart';
import 'support/night_server.dart';

const _strap = 'baseline.strap.5AG0000001';
const _phone = 'baseline.phone.1a2b';

/// The levels of stress of a day as the server would say them: two calm hours from 8:00, an hour stirred
/// up from 10:00, two hours as usual after it, and nothing known of the rest.
List<double?> _levels() => [
  for (var piece = 0; piece < piecesInDay; piece++)
    piece >= 96 && piece < 120
        ? 0.4
        : piece >= 120 && piece < 132
        ? 2.4
        : piece >= 132 && piece < 156
        ? 1.3
        : null,
];
const _stress = StressDay(average: 1.2, band: LevelBand.mid, lowMin: 120, midMin: 120, highMin: 60, measuredMin: 300);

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
        levels: _levels(),
        stress: _stress,
      );
    server.checkins.add({
      'mood': 3, 'energy': null, 'stress': 4, 'sleepHours': null, 'sleepQuality': null, 'tags': <String>[], 'note': null, //
    });
  });

  Finder cardOf(String title) => find.ancestor(of: find.text(title), matching: find.byType(AppCard)).first;

  final stress = find.byType(StressCard);
  Finder inStress(Finder what) => find.descendant(of: stress, matching: what);

  /// A check-in of today with the stress the person gave it, as the list of check-ins has it.
  Map<String, Object?> withCheckin() => {
    ...server.answers,
    'GET /api/v1/checkins': {
      'items': [
        {...server.checkins.single, 'date': today, 'updatedAt': NightServer.at},
      ],
    },
  };

  testWidgets('a day says what measured it, and the stress of the body stands next to what the person said', (tester) async {
    // The server has a mean level for some of the days before, too.
    server.scores = {
      for (final (back, level, band) in [(0, 1.2, LevelBand.mid), (1, 0.6, LevelBand.low), (3, 2.1, LevelBand.high)])
        addDays(today, -back): ScoreDay(
          date: addDays(today, -back),
          sleep: null,
          recovery: null,
          recoveryMissing: const [],
          recoveryNights: 0,
          strain: null,
          stress: _stress.copyWith(average: level, band: band),
        ),
    };
    final phone = await openAt(tester, '/', withCheckin());
    expect(find.text('Kroki: 2140'), findsOneWidget);
    await tap(tester, find.bySemanticsLabel(t('signals.openLabel')));
    expect(find.byType(SignalsPage), findsOneWidget);

    final heart = cardOf(t('signals.heart.title'));
    for (final text in ['72/min', '92/min', '58–74/min']) {
      expect(
        find.descendant(of: heart, matching: find.text(text)),
        findsOneWidget,
        reason: text,
      );
    }
    // The stress of the body has a card of its own, under the pulse it is read from.
    expect(tester.getTopLeft(stress).dy, greaterThan(tester.getTopLeft(heart).dy));
    for (final text in [
      t('signals.arousal.title'),
      t('signals.arousal.what'),
      'Średnio 1,2 na 3',
      t('signals.arousal.gap'),
      t('signals.arousal.legend.low'),
      t('signals.arousal.legend.mid'),
      t('signals.arousal.legend.high'),
      '1 h',
      t('signals.arousal.measured', {'time': '5 h'}),
      // What the person said of the day themselves, and that neither corrects the other.
      t('signals.arousal.stress', {'n': 4}),
      t('signals.arousal.both'),
      t('signals.arousal.days.title'),
    ]) {
      expect(inStress(find.text(text)), findsOneWidget, reason: text);
    }
    expect(inStress(find.text('2 h')), findsNWidgets(2));
    // The word of the day's level stands by its number, and once more under the bars of the days.
    expect(inStress(find.text(t('scores.bands.stress.mid'))), findsNWidgets(2));
    // The check-in is as the person left it: nothing was sent to change it.
    expect(phone.server.log.where((line) => line.startsWith('PUT /api/v1/checkins')), isEmpty);
    // Somebody who hears the screen gets the day in one sentence, and the bar of the bands in another.
    expect(find.bySemanticsLabel('${t('signals.arousal.chart')}, ${dayMonthYear(today)}'), findsOneWidget);
    expect(find.bySemanticsLabel('Niski, poniżej 1: 2 h, Średni, od 1 do 2: 2 h, Wysoki, od 2: 1 h'), findsOneWidget);
    expect(inStress(find.byType(PartsBar)), findsOneWidget);

    // A touch on the chart of the day reads out the five minutes and their level.
    final day = inStress(find.byType(DayChart));
    await tester.ensureVisible(day);
    await settle(tester);
    final box = tester.getRect(find.descendant(of: day, matching: find.byType(CustomPaint)).first);
    Offset pieceAt(int piece) => Offset(box.left + 44 + (box.width - 44 - 14) * (piece + 0.5) / piecesInDay, box.top + 100);
    await tester.tapAt(pieceAt(124));
    await settle(tester);
    expect(inStress(find.text('2,4 na 3')), findsOneWidget);
    // Where nothing has a level the nearest piece that has one answers: a gap is no zero.
    await tester.tapAt(pieceAt(30));
    await settle(tester);
    expect(inStress(find.text('0,4 na 3')), findsOneWidget);
    expect(inStress(find.text('08:00–08:05')), findsOneWidget);
    // The first of the two tables of the card is that of the day.
    await tester.ensureVisible(inStress(find.text(t('chart.showTable'))).first);
    await tap(tester, inStress(find.text(t('chart.showTable'))).first);
    expect(inStress(find.text('10:00–11:00')), findsOneWidget);
    expect(inStress(find.text('2,4')), findsOneWidget);
    // An hour nothing was measured in has no row.
    expect(inStress(find.text('07:00–08:00')), findsNothing);
    await tap(tester, inStress(find.text(t('chart.hideTable'))));

    // The mean level of the days before, a bar each, on a scale that is always the same.
    expect(server.scoresAsked, contains((scoresFrom(today), today)));
    expect(
      find.bySemanticsLabel(
        t('chart.summary', {
          'label': t('signals.arousal.days.label', {'n': 30}),
          'from': dayMonthYear(scoresFrom(today)),
          'to': dayMonthYear(today),
        }),
      ),
      findsOneWidget,
    );
    final days = tester.widget<NightBars>(inStress(find.byType(NightBars)));
    expect((days.bars.length, days.axis.low, days.axis.high), (3, 0, 3));
    expect([for (final bar in days.bars) bar.cells.single], ['2,1, wysoki', '0,6, niski', '1,2, średni']);

    final steps = cardOf(t('signals.steps.title'));
    expect(find.descendant(of: steps, matching: find.text('WHOOP 5.0, Telefon')), findsOneWidget);
    await tester.ensureVisible(find.descendant(of: steps, matching: find.text(t('chart.showTable'))));
    await tap(tester, find.descendant(of: steps, matching: find.text(t('chart.showTable'))));
    expect(find.descendant(of: steps, matching: find.text('12:00–13:00')), findsOneWidget);
    expect(find.descendant(of: steps, matching: find.text('1500')), findsOneWidget);
    // A tap on the chart says the value of that moment.
    await tester.ensureVisible(find.descendant(of: heart, matching: find.byType(DayChart)));
    await settle(tester);
    await tester.tapAt(tester.getCenter(find.descendant(of: heart, matching: find.byType(DayChart))) - const Offset(0, 60));
    await settle(tester);
    expect(find.descendant(of: heart, matching: find.textContaining(t('signals.heart.unit'))), findsOneWidget);
    expect(find.textContaining(t('signals.steps.whole')), findsOneWidget);
    expect(find.textContaining(t('signals.steps.severalLines')), findsOneWidget);

    // The day before had steps and no pulse: nothing is said of a stress nothing was read from.
    await tester.ensureVisible(find.byTooltip(t('signals.previous')));
    await settle(tester);
    await tap(tester, find.byTooltip(t('signals.previous')));
    expect(find.descendant(of: heart, matching: find.text(t('signals.heart.empty'))), findsOneWidget);
    expect(stress, findsNothing);
    expect(find.text('5600'), findsOneWidget);
    phone.server.online = false;
    await tap(tester, find.byTooltip(t('signals.previous')));
    expect(find.text(t('signals.heart.failed')), findsOneWidget);
    expect(tester.takeException(), isNull);
    await close(tester, phone);
  });

  group('a day without a level of stress says why', () {
    HeartDay pulse({PulseRange? usual, int usualDays = 0, String tracker = _strap, List<double?>? levels}) => server.pulse[today]!.copyWith(
      usual: usual,
      usualDays: usualDays,
      trackers: List.filled(piecesInDay, tracker),
      levels: levels ?? List.filled(piecesInDay, null),
      stress: null,
    );

    testWidgets('too little of it was spent still', (tester) async {
      // Half an hour with a level: the pieces are on the chart, and the day has no mean.
      server.pulse[today] = pulse(
        usual: const PulseRange(low: 58, high: 74),
        usualDays: 14,
        levels: [for (var piece = 0; piece < piecesInDay; piece++) piece >= 120 && piece < 126 ? 1.5 : null],
      );
      final phone = await openAt(tester, '/mind/signals', withCheckin());
      expect(inStress(find.text(t('signals.arousal.none'))), findsOneWidget);
      expect(inStress(find.byType(DayChart)), findsOneWidget);
      expect(inStress(find.textContaining('Średnio')), findsNothing);
      expect(inStress(find.byType(PartsBar)), findsNothing);
      // What the person said is still there, with nothing to set it against.
      expect(inStress(find.text(t('signals.arousal.stress', {'n': 4}))), findsOneWidget);
      expect(inStress(find.text(t('signals.arousal.both'))), findsNothing);
      await close(tester, phone);
    });

    testWidgets('nothing is usual yet', (tester) async {
      server.pulse[today] = pulse();
      final phone = await openAt(tester, '/mind/signals', server.answers);
      expect(inStress(find.text(t('signals.arousal.later', {'n': 10}))), findsOneWidget);
      expect(inStress(find.byType(DayChart)), findsNothing);
      expect(inStress(find.text(t('signals.arousal.gap'))), findsNothing);
      await close(tester, phone);
    });

    testWidgets('the device does not say when the body was still', (tester) async {
      server
        ..others = [
          _tracker('com.example.watch', 'Zegarek', measures: [Signal.steps, Signal.heart], mainFor: [Signal.steps, Signal.heart]),
        ]
        ..pulse[today] = pulse(tracker: 'com.example.watch');
      final phone = await openAt(tester, '/mind/signals', server.answers);
      expect(inStress(find.text(t('signals.arousal.cannot'))), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('and with a server from before there were levels the card is not there', (tester) async {
      final phone = await openAt(tester, '/mind/signals', {
        ...server.answers,
        'GET /api/v1/heart/*': {...server.pulse[today]!.toJson()}
          ..remove('levels')
          ..remove('stress'),
        'GET /api/v1/scores': FakeServer.problem(404, 'not_found'),
      });
      expect(find.text('72/min'), findsOneWidget);
      expect(stress, findsNothing);
      expect(find.text(t('signals.arousal.title')), findsNothing);
      // Another day does not ask for scores again: the server has said it knows none.
      await tap(tester, find.byTooltip(t('signals.previous')));
      expect(phone.server.log.where((line) => line == 'GET /api/v1/scores'), hasLength(1));
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });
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
        (heart ??
                const WorkoutHeart(
                  beats: [],
                  everySec: 5,
                  average: null,
                  highest: null,
                  trackers: [],
                  load: null,
                  strain: null,
                  strainBand: null,
                  zoneMin: null,
                ))
            .toJson(),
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

    WorkoutHeart measured({double? load, double? strain, StrainBand? band, ZoneMinutes? zoneMin}) => WorkoutHeart(
      beats: [for (var piece = 0; piece < 120; piece++) piece == 60 ? null : 110 + piece % 30],
      everySec: workoutPieceSec,
      average: 124,
      highest: 139,
      trackers: const [_strap],
      load: load,
      strain: strain,
      strainBand: band,
      zoneMin: zoneMin,
    );
    final card = find.byType(WorkoutHeartCard);
    Finder inCard(Finder what) => find.descendant(of: card, matching: what);

    const zones = ZoneMinutes(light: 0, moderate: 5.25, vigorous: 14, nearMax: 0);

    testWidgets('has a chart of it when it is over, and its load on the scale with the minutes in the zones', (tester) async {
      final phone = await openAt(
        tester,
        '/training/workout/one',
        answers(
          over: true,
          heart: measured(load: 66.6, strain: 8.42, band: StrainBand.light, zoneMin: zones),
        ),
      );
      for (final text in [
        'WHOOP 5.0',
        '124/min',
        '139/min',
        t('signals.workout.note'),
        t('signals.load.workout.title'),
        // On the scale with the word for it, and the sum it is made from in small letters.
        '8,4 na 21',
        t('scores.bands.strain.light'),
        t('signals.load.raw', {'load': '67'}),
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

    testWidgets('shows the sum as it is with a server from before the scale', (tester) async {
      final phone = await openAt(
        tester,
        '/training/workout/one',
        answers(
          over: true,
          heart: measured(load: 66.6, zoneMin: zones),
          said: (answer) => {...answer}
            ..remove('strain')
            ..remove('strainBand'),
        ),
      );
      expect(inCard(find.text('67')), findsOneWidget);
      expect(inCard(find.textContaining('na 21')), findsNothing);
      expect(inCard(find.textContaining('Suma z tętna')), findsNothing);
      expect(inCard(find.byType(ZoneBar)), findsOneWidget);
      expect(tester.takeException(), isNull);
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
            ..remove('strain')
            ..remove('strainBand')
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
