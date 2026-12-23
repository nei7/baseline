/// The scores of a day and the aims of a person on the screens: the rings of the first screen, the
/// aims there and next to the goals, and the page about recovery. Every number is the server's: the
/// phone only shows it, and with a server from before there were any it shows nothing of them.
library;

import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/reloading.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/theme.dart';
import 'package:baseline/domain/aims.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/nights.dart';
import 'package:baseline/domain/scores.dart';
import 'package:baseline/features/mind/mind_page.dart';
import 'package:baseline/features/nights/signals_page.dart';
import 'package:baseline/features/nights/sleep_page.dart';
import 'package:baseline/features/nutrition/targets_page.dart';
import 'package:baseline/features/progress/aims_card.dart';
import 'package:baseline/features/progress/goals_card.dart';
import 'package:baseline/features/progress/level_card.dart';
import 'package:baseline/features/progress/progress_page.dart';
import 'package:baseline/features/scores/recovery_page.dart';
import 'package:baseline/features/scores/scores_store.dart';
import 'package:baseline/features/scores/today_cards.dart';
import 'package:baseline/features/today/checkin_card.dart';
import 'package:baseline/i18n/day_names.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/night_bars.dart';
import 'package:baseline/widgets/parts_bar.dart';
import 'package:baseline/widgets/score_ring.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';
import 'support/fake_server.dart';
import 'support/night_server.dart';

/// A band whose app works its nights out, and what the person calls it.
const _band = 'com.example.band';

const _start = LevelProgress(level: 1, xp: 0, intoLevel: 0, levelSpan: 100, fraction: 0);
const _overview = ProgressOverview(
  progress: Progress(
    overall: _start,
    areas: AreaLevels(strength: _start, nutrition: _start, mind: _start, organisation: _start),
  ),
  days: [],
  achievements: [],
  challenges: [],
  goals: [],
);

SleepScore _sleep({int score = 82, LevelBand band = LevelBand.mid}) =>
    SleepScore(score: score, band: band, hours: 88, regular: 74, steady: 67, asleepMin: 420, needMin: 480, needFrom: SleepNeedFrom.default_, tracker: _band);

Recovery _recovery({int score = 64, LevelBand band = LevelBand.mid}) => Recovery(
  score: score,
  band: band,
  hrv: 61,
  resting: 70,
  sleep: 82,
  hrvMs: 64.2,
  restingHr: 52.4,
  usualHrv: const ScoreRange(low: 55.3, high: 71.6),
  usualResting: const ScoreRange(low: 50.2, high: 56.1),
  nights: 21,
);

const _stress = StressDay(average: 1.2, band: LevelBand.mid, lowMin: 120, midMin: 120, highMin: 60, measuredMin: 300);

/// What the server says of a day: only what is given is there.
ScoreDay _day(
  LocalDate date, {
  SleepScore? sleep,
  Recovery? recovery,
  List<RecoveryMissing> missing = const [],
  int nights = 0,
  Strain? strain,
  StressDay? stress,
}) => ScoreDay(date: date, sleep: sleep, recovery: recovery, recoveryMissing: missing, recoveryNights: nights, strain: strain, stress: stress);

/// An aim as the server says it, with the points it has for a day or for a week.
Aim _aim(AimKind kind, {bool active = true, double? amount, double? value, double? target, bool met = false}) {
  final rule = aimRules[kind]!;
  return Aim(
    kind: kind,
    period: rule.period,
    area: rule.area,
    active: active,
    amount: amount,
    value: value,
    target: target,
    met: met,
    xp: rule.period == SummaryKind.week ? 40 : 15,
  );
}

/// A night that ended on a day: from eleven to seven by the clock in Warsaw.
Json _night(LocalDate date) {
  final zone = zoneNamed('Europe/Warsaw');
  return {
    'date': date,
    'startedAt': momentOf(addDays(date, -1), '23:00', zone).toIso8601String(),
    'endedAt': momentOf(date, '07:00', zone).toIso8601String(),
    'asleepMin': 420,
    'deepMin': 80,
    'remMin': 97,
    'lightMin': 243,
    'restingHr': 52.4,
    'hrvMs': 64.2,
    'breathsPerMin': 14.06,
    'stages': null,
    'tracker': _band,
    'updatedAt': NightServer.at,
  };
}

void main() {
  setUpAll(prepare);

  late NightServer server;
  late LocalDate today;
  setUp(() {
    today = localDateAt(DateTime.now().subtract(const Duration(hours: 3)), 'Europe/Warsaw');
    server = NightServer()..names[_band] = 'Opaska';
  });

  /// How often an address was asked for.
  int asked(Phone phone, String line) => phone.server.log.where((said) => said == line).length;

  /// The person comes back to the app, and every screen that is open reads its data again.
  Future<void> comeBack(WidgetTester tester, Phone phone) async {
    phone.container.read(resumedProvider.notifier).state++;
    await settle(tester);
    await settle(tester);
  }

  group('a ring', () {
    Future<void> show(WidgetTester tester, Widget child, {double width = 360, double letters = 1, Brightness brightness = Brightness.light}) async {
      tester.view.physicalSize = Size(width, 700);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MaterialApp(
          theme: appTheme(brightness),
          home: MediaQuery.withClampedTextScaling(
            minScaleFactor: letters,
            maxScaleFactor: letters,
            child: Scaffold(
              body: Padding(padding: const EdgeInsets.all(16), child: child),
            ),
          ),
        ),
      );
    }

    testWidgets('has the number in the middle, with its name and the word for it, and says all of it in one sentence', (tester) async {
      final handle = tester.ensureSemantics();
      await show(
        tester,
        Center(
          child: ScoreRing(name: 'Sen', value: 82, most: 100, band: 'średnia', color: AppColors.light.levels[1]),
        ),
      );
      for (final text in ['82', 'Sen', 'średnia']) {
        expect(find.text(text), findsOneWidget, reason: text);
      }
      expect(find.bySemanticsLabel('Sen: 82 na 100, średnia'), findsOneWidget);
      // The number is in the colour of text: the colour of the band is only on the arc.
      final number = tester.widget<Text>(find.text('82'));
      expect(number.style!.color, AppColors.light.highlighted);
      expect(tester.getSize(find.byType(CustomPaint).last), const Size(84, 84));

      // The load has one decimal place and its own most.
      await show(
        tester,
        Center(
          child: ScoreRing(name: 'Obciążenie', value: 12.6, most: strainMost, digits: 1, band: 'umiarkowane'),
        ),
      );
      expect(find.text('12,6'), findsOneWidget);
      expect(find.bySemanticsLabel('Obciążenie: 12,6 na 21, umiarkowane'), findsOneWidget);
      handle.dispose();
    });

    testWidgets('without a number is an empty track that says why', (tester) async {
      final handle = tester.ensureSemantics();
      await show(
        tester,
        const Center(
          child: ScoreRing(name: 'Sen', value: null, most: 100, band: 'średnia', reason: 'brak nocy'),
        ),
      );
      expect(find.text('–'), findsOneWidget);
      expect(find.text('brak nocy'), findsOneWidget);
      // The word of a band belongs to a number.
      expect(find.text('średnia'), findsNothing);
      expect(find.bySemanticsLabel('Sen: brak nocy'), findsOneWidget);
      handle.dispose();
    });

    for (final (width, letters, brightness) in [(320.0, 1.0, Brightness.light), (320.0, 2.0, Brightness.dark)]) {
      testWidgets('three of them stand side by side on a narrow phone, with letters of $letters in the ${brightness.name}', (tester) async {
        await show(
          tester,
          width: width,
          letters: letters,
          brightness: brightness,
          const Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 8,
            children: [
              Expanded(
                child: ScoreRing(name: 'Sen', value: 100, most: 100, band: 'wysoka'),
              ),
              Expanded(
                child: ScoreRing(name: 'Regeneracja', value: null, most: 100, reason: 'za mało danych'),
              ),
              Expanded(
                child: ScoreRing(name: 'Obciążenie', value: 20.9, most: 21, digits: 1, band: 'bardzo wysokie'),
              ),
            ],
          ),
        );
        expect(tester.takeException(), isNull);
        final rings = find.byType(ScoreRing);
        expect(rings, findsNWidgets(3));
        for (var ring = 0; ring < 3; ring++) {
          final box = tester.getRect(rings.at(ring));
          expect(box.left, greaterThanOrEqualTo(16));
          expect(box.right, lessThanOrEqualTo(width - 16));
          if (ring > 0) expect(box.left, greaterThanOrEqualTo(tester.getRect(rings.at(ring - 1)).right));
        }
        // The longest number still fits inside its ring.
        final number = tester.getRect(find.text('20,9'));
        final ring = tester.getRect(find.descendant(of: rings.at(2), matching: find.byType(CustomPaint)));
        expect(ring.contains(number.topLeft) && ring.contains(number.bottomRight), isTrue);
      });
    }
  });

  group('the first screen', () {
    final card = find.byType(ScoresTodayCard);
    Finder inCard(Finder what) => find.descendant(of: card, matching: what);
    final aims = find.byType(AimsTodayCard);
    Finder inAims(Finder what) => find.descendant(of: aims, matching: what);

    testWidgets('has the scores of today as three rings and the stress of the body, each ring a way to its page', (tester) async {
      server
        ..nights[_band] = {today: _night(today)}
        ..scores = {
          today: _day(
            today,
            sleep: _sleep(),
            recovery: _recovery(),
            strain: const Strain(value: 12.6, band: StrainBand.moderate, whole: false),
            stress: _stress,
          ),
        };
      final phone = await openAt(tester, '/', server.answers);
      for (final text in [
        t('scores.today.title'),
        '82',
        t('scores.today.sleep'),
        t('scores.bands.sleep.mid'),
        '64',
        t('scores.today.recovery'),
        t('scores.bands.recovery.mid'),
        '12,6',
        t('scores.today.strain'),
        t('scores.bands.strain.moderate'),
        t('scores.today.stress'),
        'średnio 1,2 na 3, średni',
        // Today is not over: the load and the stress may still change.
        t('scores.today.soFar'),
      ]) {
        expect(inCard(find.text(text)), findsOneWidget, reason: text);
      }
      for (final said in [
        'Sen: 82 na 100, średnia',
        'Regeneracja: 64 na 100, zwykła',
        'Obciążenie: 12,6 na 21, umiarkowane',
        'Stres z ciała: średnio 1,2 na 3, średni',
      ]) {
        expect(find.bySemanticsLabel(said), findsOneWidget, reason: said);
      }
      // The bar of the stress has the three levels, in their order and in three steps of one hue.
      final bar = tester.widget<PartsBar>(inCard(find.byType(PartsBar)));
      expect(
        [for (final part in bar.parts) (part.color, part.amount)],
        [(AppColors.light.levels[0], 120.0), (AppColors.light.levels[1], 120.0), (AppColors.light.levels[2], 60.0)],
      );
      // It stands right under the check-in.
      final checkin = tester.getRect(find.byType(CheckinCard));
      expect(tester.getRect(card).top, greaterThanOrEqualTo(checkin.bottom));
      expect(tester.getRect(card).top - checkin.bottom, lessThan(40));
      // Asked for once, and only about today.
      expect(server.scoresAsked, [(today, today)]);

      for (final (way, page) in [
        (t('scores.today.openRecovery'), RecoveryPage),
        (t('scores.today.openSleep'), SleepPage),
        (t('scores.today.openStrain'), SignalsPage),
      ]) {
        await tap(tester, find.byTooltip(way));
        expect(find.byType(page), findsOneWidget, reason: way);
        phone.container.read(routerProvider).pop();
        await settle(tester);
      }
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });

    testWidgets('a ring without a number says why, and a day that is only beginning has no stress yet', (tester) async {
      server.scores = {today: _day(today, strain: const Strain(value: 0.4, band: StrainBand.light, whole: false))};
      final phone = await openAt(tester, '/', server.answers);
      for (final text in [t('scores.today.noSleep'), t('scores.today.noRecovery'), '0,4', t('scores.bands.strain.light'), t('scores.today.soFar')]) {
        expect(inCard(find.text(text)), findsOneWidget, reason: text);
      }
      expect(inCard(find.text('–')), findsNWidgets(2));
      expect(inCard(find.text(t('scores.today.stress'))), findsNothing);
      expect(inCard(find.byType(PartsBar)), findsNothing);
      await close(tester, phone);
    });

    testWidgets('a night that is over says nothing of a day so far', (tester) async {
      server.scores = {
        today: _day(
          today,
          sleep: _sleep(score: 91, band: LevelBand.high),
          missing: [RecoveryMissing.nights],
          nights: 4,
        ),
      };
      final phone = await openAt(tester, '/', server.answers);
      expect(inCard(find.text('91')), findsOneWidget);
      expect(inCard(find.text(t('scores.bands.sleep.high'))), findsOneWidget);
      expect(inCard(find.text(t('scores.today.noRecovery'))), findsOneWidget);
      expect(inCard(find.text(t('scores.today.noStrain'))), findsOneWidget);
      expect(inCard(find.text(t('scores.today.soFar'))), findsNothing);
      await close(tester, phone);
    });

    testWidgets('a day without any score has no card, and neither have aims that are all off', (tester) async {
      server
        ..scores = {addDays(today, -1): _day(addDays(today, -1), sleep: _sleep())}
        ..aims = [for (final kind in AimKind.values) _aim(kind, active: false)];
      final phone = await openAt(tester, '/', server.answers);
      expect(find.byType(CheckinCard), findsOneWidget);
      expect(find.text(t('scores.today.title')), findsNothing);
      expect(inCard(find.byType(AppCard)), findsNothing);
      expect(find.text(t('aims.today.title')), findsNothing);
      expect(inAims(find.byType(AppCard)), findsNothing);
      expect(server.scoresAsked, [(today, today)]);
      expect(server.aimsAsked, [today]);
      // No aim is met, so nothing has earned points and the day is not read again.
      expect(asked(phone, 'GET /api/v1/today'), 1);
      await close(tester, phone);
    });

    testWidgets('a server from before there were scores and aims has neither card, the rest is as it was, and it is not asked again', (tester) async {
      final phone = await openAt(tester, '/', server.answers);
      expect(find.byType(CheckinCard), findsOneWidget);
      expect(find.byType(LevelCard), findsOneWidget);
      expect(find.text(t('scores.today.title')), findsNothing);
      expect(find.text(t('aims.today.title')), findsNothing);
      expect((asked(phone, 'GET /api/v1/scores'), asked(phone, 'GET /api/v1/aims')), (1, 1));

      // The day is read again on coming back to the app: the two addresses are left alone.
      await comeBack(tester, phone);
      final store = phone.container.read(scoresProvider);
      expect((store.knowsScores, store.knowsAims), (false, false));
      expect((asked(phone, 'GET /api/v1/scores'), asked(phone, 'GET /api/v1/aims')), (1, 1));
      expect(asked(phone, 'GET /api/v1/today'), greaterThan(1));
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });

    testWidgets('a server that cannot be reached shows no card, and is asked again the next time', (tester) async {
      final phone = await openAt(tester, '/', {
        ...server.answers,
        'GET /api/v1/scores': FakeServer.problem(500, 'internal_error'),
        'GET /api/v1/aims': FakeServer.problem(500, 'internal_error'),
      });
      expect(find.text(t('scores.today.title')), findsNothing);
      expect(find.text(t('aims.today.title')), findsNothing);
      await comeBack(tester, phone);
      expect((asked(phone, 'GET /api/v1/scores'), asked(phone, 'GET /api/v1/aims')), (2, 2));
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });

    testWidgets('the aims that are on say how far they are, and one that is met says its points', (tester) async {
      server.aims = [
        _aim(AimKind.sleepHours, amount: 7.5, value: 7.75, target: 7.5, met: true),
        // Asleep at 23:20, counted from noon like the night, against an aim that keeps its own hour.
        _aim(AimKind.bedtime, amount: 23 * 60, value: 680, target: 690),
        _aim(AimKind.steps, amount: 8000, value: 5200, target: 8000),
        _aim(AimKind.workouts, amount: 3, value: 2, target: 3),
        _aim(AimKind.protein, value: 96.4, target: 120),
        _aim(AimKind.energy, value: 1500, target: 2200),
        _aim(AimKind.foodDays, active: false, amount: 5),
      ];
      final phone = await openAt(tester, '/', {...server.answers, 'GET /api/v1/progress/overview': _overview.toJson()});
      for (final text in [
        t('aims.today.title'),
        t('aims.today.edit'),
        t('aims.kinds.sleep_hours'),
        '7 h 45 min z 7 h 30 min',
        t('aims.today.met'),
        '+15 XP',
        t('aims.kinds.bedtime'),
        'Zaśnięcie o 23:20, cel: do 23:00',
        t('aims.kinds.steps'),
        '5200 z 8000',
        t('aims.kinds.workouts'),
        '2 z 3 w tym tygodniu',
        t('aims.kinds.protein'),
        '96 z 120 g',
        t('aims.kinds.energy'),
        '1500 z 2200 kcal',
        t('aims.today.energyLater'),
      ]) {
        expect(inAims(find.text(text)), findsOneWidget, reason: text);
      }
      // One that is off is not there, and one that is not met says nothing of it.
      expect(inAims(find.text(t('aims.kinds.food_days'))), findsNothing);
      for (final word in ['Niespełn', 'niespełn', 'Brakuje', 'brakuje', 'za mało', 'Za mało']) {
        expect(inAims(find.textContaining(word)), findsNothing, reason: word);
      }
      // A bar for each that has something to fill, in the colour of its area. An hour has none.
      final meters = tester.widgetList<Meter>(inAims(find.byType(Meter))).toList();
      expect(
        [for (final meter in meters) (meter.label, meter.color)],
        [
          (t('aims.kinds.sleep_hours'), AppColors.light.mind),
          (t('aims.kinds.steps'), AppColors.light.strength),
          (t('aims.kinds.workouts'), AppColors.light.strength),
          (t('aims.kinds.protein'), AppColors.light.nutrition),
          (t('aims.kinds.energy'), AppColors.light.nutrition),
        ],
      );
      expect([for (final meter in meters) meter.value], [1, 0.65, closeTo(2 / 3, 1e-9), closeTo(96.4 / 120, 1e-9), closeTo(1500 / 2200, 1e-9)]);
      expect(find.bySemanticsLabel(t('aims.kinds.sleep_hours')), findsWidgets);
      // Reading the aims is when the server settles their points. One that is met has just earned them,
      // so the day is read once more for the level, and that is the end of it.
      expect(asked(phone, 'GET /api/v1/today'), 2);
      expect(server.aimsAsked, everyElement(today));
      expect(server.aimsAsked.length, lessThanOrEqualTo(2));
      // The card stands under the scores, or under the check-in when there are none.
      expect(tester.getRect(aims).top, greaterThanOrEqualTo(tester.getRect(find.byType(CheckinCard)).bottom));

      await tap(tester, inAims(find.text(t('aims.today.edit'))));
      expect(find.byType(ProgressPage), findsOneWidget);
      expect(find.byType(AimsCard), findsOneWidget);
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });

    testWidgets('an aim that goes by the food diary says so when the diary has no target, and one with nothing yet says only what it is', (tester) async {
      server.aims = [
        _aim(AimKind.sleepHours, amount: 8, target: 8),
        _aim(AimKind.bedtime, amount: 22 * 60 + 30, target: 660),
        _aim(AimKind.protein),
        _aim(AimKind.energy),
        // Met when the day was over: only then energy has its points.
        _aim(AimKind.foodDays, amount: 5, value: 5, target: 5, met: true),
      ];
      final phone = await openAt(tester, '/', server.answers);
      expect(inAims(find.text('Cel: 8 h')), findsOneWidget);
      expect(inAims(find.text('Cel: do 22:30')), findsOneWidget);
      expect(inAims(find.text(t('aims.amount.noTarget'))), findsNWidgets(2));
      expect(inAims(find.text(t('aims.today.energyLater'))), findsNothing);
      expect(inAims(find.text('5 z 5 w tym tygodniu')), findsOneWidget);
      expect(inAims(find.text('+40 XP')), findsOneWidget);
      expect(inAims(find.byType(Meter)), findsOneWidget);
      await close(tester, phone);
    });
  });

  group('the aims next to the goals', () {
    final card = find.byType(AimsCard);
    Finder inCard(Finder what) => find.descendant(of: card, matching: what);

    Map<String, Object?> answers() => {...server.answers, 'GET /api/v1/progress/overview': _overview.toJson()};

    /// The switch of an aim, by the name the screen reader hears.
    Finder switchOf(AimKind kind) => find.bySemanticsLabel(t('aims.form.switch', {'name': t('aims.kinds.${kind.wire}')}));
    Finder step(AimKind kind, String way) => find.byTooltip('${t('aims.form.number.${kind.wire}')}: ${t('aims.form.$way')}');

    /// What was sent, each time: the kind in the address and the body, and the same for what is expected.
    List<String> sent() => [for (final (kind, input) in server.aimsSet) '$kind ${jsonEncode(input.toJson())}'];
    String body(String kind, {required bool active, required num? amount}) => '$kind ${jsonEncode({'date': today, 'active': active, 'amount': amount})}';

    /// Taps what may be below the edge of the screen.
    Future<void> press(WidgetTester tester, Finder what) async {
      await tester.ensureVisible(what);
      await settle(tester);
      await tap(tester, what);
    }

    setUp(() {
      server.aims = [
        _aim(AimKind.sleepHours, amount: 7.5, target: 7.5),
        _aim(AimKind.bedtime, amount: 23 * 60, target: 690),
        _aim(AimKind.steps, active: false),
        _aim(AimKind.workouts, amount: 3, value: 1, target: 3),
        _aim(AimKind.protein),
        _aim(AimKind.energy, active: false),
        _aim(AimKind.foodDays, active: false, amount: 6),
      ];
    });

    testWidgets('every kind has a switch and what it is about, and those with a number of their own show it', (tester) async {
      final handle = tester.ensureSemantics();
      final phone = await openAt(tester, '/progress', answers());
      for (final text in [
        t('aims.title'),
        // The points are those the server says.
        t('aims.lead', {'day': 15, 'week': 40}),
        t('aims.form.fromToday'),
        t('aims.form.notScores'),
        t('aims.form.number.sleep_hours'),
        '7 h 30 min',
        t('aims.form.number.bedtime'),
        '23:00',
        t('aims.form.number.workouts'),
        '3',
        t('aims.form.byTargets'),
        t('aims.form.setTargets'),
      ]) {
        expect(inCard(find.text(text)), findsOneWidget, reason: text);
      }
      expect(t('aims.lead', {'day': 15, 'week': 40}), contains('daje 15 XP, a tygodnia 40 XP'));
      for (final kind in AimKind.values) {
        expect(inCard(find.text(t('aims.kinds.${kind.wire}'))), findsOneWidget, reason: kind.wire);
        expect(inCard(find.text(t('aims.about.${kind.wire}'))), findsOneWidget, reason: kind.wire);
        expect(switchOf(kind), findsOneWidget, reason: kind.wire);
      }
      expect(inCard(find.text(t('aims.form.xpDay', {'xp': 15}))), findsNWidgets(5));
      expect(inCard(find.text(t('aims.form.xpWeek', {'xp': 40}))), findsNWidgets(2));
      expect([for (final toggle in tester.widgetList<Switch>(inCard(find.byType(Switch)))) toggle.value], [true, true, false, true, true, false, false]);
      // An aim that is off keeps its number to itself.
      expect(inCard(find.text(t('aims.form.number.steps'))), findsNothing);
      expect(inCard(find.text(t('aims.form.number.food_days'))), findsNothing);
      // The card stands before the goals.
      expect(tester.getRect(card).bottom, lessThanOrEqualTo(tester.getRect(find.byType(GoalsCard)).top));
      // Nothing was sent by looking.
      expect(server.aimsSet, isEmpty);

      await tester.ensureVisible(inCard(find.text(t('aims.form.setTargets'))));
      await tap(tester, inCard(find.text(t('aims.form.setTargets'))));
      expect(find.byType(TargetsPage), findsOneWidget);
      expect(tester.takeException(), isNull);
      handle.dispose();
      await close(tester, phone);
    });

    testWidgets('a step and a switch are sent at once, with today and the number of the aim', (tester) async {
      final handle = tester.ensureSemantics();
      final phone = await openAt(tester, '/progress', answers());
      final overviews = asked(phone, 'GET /api/v1/progress/overview');

      // A quarter of an hour more sleep.
      await press(tester, step(AimKind.sleepHours, 'more'));
      expect(sent().last, body('sleep_hours', active: true, amount: 7.75));
      expect(inCard(find.text('7 h 45 min')), findsOneWidget);
      // The points may have changed with it: the page reads the rest again.
      expect(asked(phone, 'GET /api/v1/progress/overview'), greaterThan(overviews));

      // Five minutes earlier to bed.
      await press(tester, step(AimKind.bedtime, 'less'));
      expect(sent().last, body('bedtime', active: true, amount: 1375));
      expect(inCard(find.text('22:55')), findsOneWidget);

      // Steps begin with the number the form proposes, and go by five hundred.
      await press(tester, switchOf(AimKind.steps));
      expect(sent().last, body('steps', active: true, amount: 8000));
      expect(inCard(find.text('8000')), findsOneWidget);
      await press(tester, step(AimKind.steps, 'more'));
      expect(sent().last, body('steps', active: true, amount: 8500));

      // Days with meals come back with the number they had, and seven is the most a week has.
      await press(tester, switchOf(AimKind.foodDays));
      expect(sent().last, body('food_days', active: true, amount: 6));
      await press(tester, step(AimKind.foodDays, 'more'));
      expect(sent().last, body('food_days', active: true, amount: 7));
      expect(tester.widget<IconBtn>(find.ancestor(of: step(AimKind.foodDays, 'more'), matching: find.byType(IconBtn))).onPressed, isNull);

      // Switched off, an aim is sent with its last number.
      await press(tester, switchOf(AimKind.sleepHours));
      expect(sent().last, body('sleep_hours', active: false, amount: 7.75));
      expect(inCard(find.text(t('aims.form.number.sleep_hours'))), findsNothing);

      // The two that go by the food diary have no number.
      await press(tester, switchOf(AimKind.protein));
      expect(sent().last, body('protein', active: false, amount: null));
      await press(tester, switchOf(AimKind.energy));
      expect(sent().last, body('energy', active: true, amount: null));

      expect(sent(), hasLength(9));
      expect(phone.server.log.where((line) => line.startsWith('PUT /api/v1/aims/')), hasLength(9));
      // None of it waits in the outbox: an aim goes straight to the server.
      expect([for (final toggle in tester.widgetList<Switch>(inCard(find.byType(Switch)))) toggle.value], [false, true, true, true, false, true, true]);
      expect(tester.takeException(), isNull);
      handle.dispose();
      await close(tester, phone);
    });

    testWidgets('the hour to be asleep by goes round midnight', (tester) async {
      server.aims = [
        for (final aim in server.aims!)
          if (aim.kind == AimKind.bedtime) aim.copyWith(amount: 23 * 60 + 55) else aim,
      ];
      final phone = await openAt(tester, '/progress', answers());
      expect(inCard(find.text('23:55')), findsOneWidget);
      await press(tester, step(AimKind.bedtime, 'more'));
      expect(sent().last, body('bedtime', active: true, amount: 0));
      expect(inCard(find.text('00:00')), findsOneWidget);
      await press(tester, step(AimKind.bedtime, 'less'));
      expect(sent().last, body('bedtime', active: true, amount: 1435));
      await close(tester, phone);
    });

    testWidgets('a change the server does not take is said, and the aim is as the server has it', (tester) async {
      final phone = await openAt(tester, '/progress', {...answers(), 'PUT /api/v1/aims/*': FakeServer.problem(500, 'internal_error')});
      await press(tester, step(AimKind.sleepHours, 'more'));
      expect(find.text(t('aims.form.failed')), findsOneWidget);
      expect(inCard(find.text('7 h 30 min')), findsOneWidget);
      expect(inCard(find.text('7 h 45 min')), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pump(const Duration(seconds: 10));
      await close(tester, phone);
    });

    testWidgets('with a server from before there were aims there is no card, and the goals are as they were', (tester) async {
      server.aims = null;
      final phone = await openAt(tester, '/progress', answers());
      expect(find.byType(ProgressPage), findsOneWidget);
      expect(find.text(t('aims.title')), findsNothing);
      expect(inCard(find.byType(AppCard)), findsNothing);
      expect(find.text(t('progress.goals.title')), findsOneWidget);
      expect(find.descendant(of: find.byType(ProgressPage), matching: find.byType(LevelCard)), findsOneWidget);
      // Reading the page again does not ask for what the server has said it does not know.
      final overviews = asked(phone, 'GET /api/v1/progress/overview');
      await comeBack(tester, phone);
      expect(asked(phone, 'GET /api/v1/progress/overview'), greaterThan(overviews));
      expect(asked(phone, 'GET /api/v1/aims'), 1);
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });
  });

  group('the page about recovery', () {
    final page = find.byType(RecoveryPage);
    Finder onPage(Finder what) => find.descendant(of: page, matching: what);
    Finder cardOf(String title) => find.ancestor(of: onPage(find.text(title)), matching: find.byType(AppCard)).first;
    String titleOf(LocalDate day) => capitalised(weekdayDayMonth(day, today: today));

    /// Nights of the band on the days counted back from today, from [from] to 0.
    void nights(int from) => server.nights[_band] = {for (var ago = from; ago >= 0; ago--) addDays(today, -ago): _night(addDays(today, -ago))};

    testWidgets('shows where the night lies among the nights of the person, the three parts of it and the days before', (tester) async {
      nights(3);
      server.scores = {
        today: _day(today, sleep: _sleep(), recovery: _recovery()),
        addDays(today, -1): _day(
          addDays(today, -1),
          sleep: _sleep(score: 55, band: LevelBand.low),
          recovery: _recovery(score: 28, band: LevelBand.low),
        ),
        addDays(today, -2): _day(
          addDays(today, -2),
          sleep: _sleep(),
          recovery: _recovery(score: 81, band: LevelBand.high),
        ),
        // A night that could not be told has a sleep score and no bar here.
        addDays(today, -3): _day(addDays(today, -3), sleep: _sleep(), missing: [RecoveryMissing.hrv]),
      };
      final handle = tester.ensureSemantics();
      final phone = await openAt(tester, '/mind/recovery', server.answers);
      expect(find.byType(RecoveryPage), findsOneWidget);
      // The page says that the formula is ours before anything else.
      expect(find.text(t('scores.recovery.lead')), findsOneWidget);
      expect(t('scores.recovery.lead'), contains('Wzór jest nasz'));

      final one = cardOf(titleOf(today));
      for (final text in [
        // Whose night it is.
        'Opaska',
        '64',
        t('scores.bands.recovery.mid'),
        t('scores.recovery.partsLead'),
        t('scores.recovery.parts.hrv'),
        '61',
        '64 ms. Zwykle u Ciebie 55–72 ms.',
        t('scores.recovery.parts.resting'),
        '70',
        '52/min. Zwykle u Ciebie 50–56/min.',
        t('scores.recovery.parts.sleep'),
        '82',
        '82 na 100',
        t('scores.recovery.nights', {'n': 21}),
      ]) {
        expect(
          find.descendant(of: one, matching: find.text(text)),
          findsOneWidget,
          reason: text,
        );
      }
      // The first screen is still under this page, with a ring of its own.
      expect(onPage(find.bySemanticsLabel('Regeneracja: 64 na 100, zwykła')), findsOneWidget);
      expect(server.scoresAsked.last, (scoresFrom(today), today));

      // The days before, a bar each on a scale that is always the whole of it, in three steps of one hue.
      final days = cardOf(t('scores.recovery.days.title'));
      final bars = tester.widget<NightBars>(find.descendant(of: days, matching: find.byType(NightBars)));
      expect((bars.axis.low, bars.axis.high), (0, 100));
      expect(
        [for (final bar in bars.bars) (bar.date, bar.cells.single, bar.parts.single.color)],
        [
          (addDays(today, -2), '81, wysoka', AppColors.light.levels[2]),
          (addDays(today, -1), '28, niska', AppColors.light.levels[0]),
          (today, '64, zwykła', AppColors.light.levels[1]),
        ],
      );
      for (final word in ['niska', 'zwykła', 'wysoka']) {
        expect(
          find.descendant(of: days, matching: find.text(word)),
          findsOneWidget,
          reason: word,
        );
      }
      expect(
        find.bySemanticsLabel(
          t('chart.summary', {
            'label': t('scores.recovery.days.label', {'n': scoreDays}),
            'from': dayMonthYear(scoresFrom(today)),
            'to': dayMonthYear(today),
          }),
        ),
        findsOneWidget,
      );

      // How far it can be trusted, with where that is from.
      await tester.ensureVisible(find.text(t('scores.recovery.evidence.title')));
      await tap(tester, find.text(t('scores.recovery.evidence.title')));
      for (final part in ['own', 'self', 'oneNight', 'training', 'validated']) {
        expect(find.text(t('scores.recovery.evidence.$part')), findsOneWidget, reason: part);
      }
      final sources = content.scoreSources['recovery']!;
      expect(sources, isNotEmpty);
      for (final source in sources) {
        expect(find.text(source.citation), findsOneWidget, reason: source.url);
      }

      // A day back: its own number, and a low one is a fact in the same hue, with no word of warning.
      await tester.ensureVisible(find.byTooltip(t('scores.recovery.previous')));
      await tap(tester, find.byTooltip(t('scores.recovery.previous')));
      expect(onPage(find.bySemanticsLabel('Regeneracja: 28 na 100, niska')), findsOneWidget);
      expect(tester.widget<IconBtn>(find.ancestor(of: find.byTooltip(t('scores.recovery.next')), matching: find.byType(IconBtn))).onPressed, isNotNull);
      expect(tester.takeException(), isNull);
      handle.dispose();
      await close(tester, phone);
    });

    testWidgets('a night that cannot be told this way says what is missing, each thing in its own words', (tester) async {
      nights(2);
      server.scores = {
        today: _day(today, sleep: _sleep(), missing: [RecoveryMissing.nights], nights: 4),
        addDays(today, -1): _day(
          addDays(today, -1),
          sleep: _sleep(),
          missing: [RecoveryMissing.hrv, RecoveryMissing.resting, RecoveryMissing.nights],
          nights: 0,
        ),
        addDays(today, -2): _day(addDays(today, -2), sleep: _sleep(), missing: [RecoveryMissing.resting]),
      };
      final phone = await openAt(tester, '/mind/recovery', server.answers);
      final (hrv, resting) = (t('scores.recovery.missing.hrv'), t('scores.recovery.missing.resting'));
      String tooFew(int n) => t('scores.recovery.missing.nights', {'needed': usualMinNights, 'n': n});
      expect(tooFew(4), contains('Potrzeba 10 nocy'));
      expect(tooFew(4), contains('Jest 4.'));

      // Today: only the nights before are too few.
      expect(find.text(t('scores.recovery.missing.title')), findsOneWidget);
      expect(find.text(tooFew(4)), findsOneWidget);
      expect((find.text(hrv).evaluate().length, find.text(resting).evaluate().length), (0, 0));
      expect(onPage(find.byType(ScoreRing)), findsNothing);
      // No bars either: none of the days has a number.
      expect(find.text(t('scores.recovery.days.title')), findsNothing);

      // Yesterday: all three.
      await tap(tester, find.byTooltip(t('scores.recovery.previous')));
      expect(find.text(titleOf(addDays(today, -1))), findsOneWidget);
      for (final text in [t('scores.recovery.missing.title'), hrv, resting, tooFew(0)]) {
        expect(find.text(text), findsOneWidget, reason: text);
      }

      // The day before: only the resting pulse.
      await tap(tester, find.byTooltip(t('scores.recovery.previous')));
      expect(find.text(resting), findsOneWidget);
      expect((find.text(hrv).evaluate().length, find.textContaining('Potrzeba').evaluate().length), (0, 0));

      // And a day without a night says just that.
      await tap(tester, find.byTooltip(t('scores.recovery.previous')));
      expect(find.text(t('scores.recovery.missing.noNight')), findsOneWidget);
      expect(find.text(t('scores.recovery.missing.title')), findsNothing);

      // Without the server the day says that it could not be read.
      phone.server.online = false;
      await tap(tester, find.byTooltip(t('scores.recovery.previous')));
      expect(find.text(t('scores.recovery.failed')), findsOneWidget);
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });

    testWidgets('without a night from any device says what it takes', (tester) async {
      server.scores = {};
      final phone = await openAt(tester, '/mind/recovery', server.answers);
      expect(find.text(t('scores.recovery.emptyTitle')), findsOneWidget);
      expect(find.text(t('scores.recovery.emptyBody')), findsOneWidget);
      expect(find.byTooltip(t('scores.recovery.previous')), findsNothing);
      await close(tester, phone);
    });

    testWidgets('the way to it is among the ways to sleep and the pulse, and says the number of today', (tester) async {
      nights(0);
      server.scores = {today: _day(today, sleep: _sleep(), recovery: _recovery())};
      final phone = await openAt(tester, '/mind', server.answers);
      expect(find.byType(MindPage), findsOneWidget);
      final entry = find.byType(RecoveryEntryCard);
      expect(find.descendant(of: entry, matching: find.text(t('scores.recovery.title'))), findsOneWidget);
      expect(find.descendant(of: entry, matching: find.text('64 na 100, zwykła')), findsOneWidget);
      expect(server.scoresAsked.last, (today, today));
      await tap(tester, find.descendant(of: entry, matching: find.text(t('scores.recovery.open'))));
      expect(find.byType(RecoveryPage), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('the way to it says what it is when today has no number, and is not there with a server from before', (tester) async {
      server.scores = {};
      var phone = await openAt(tester, '/mind', server.answers);
      final entry = find.byType(RecoveryEntryCard);
      expect(find.descendant(of: entry, matching: find.text(t('scores.recovery.about'))), findsOneWidget);
      expect(find.bySemanticsLabel(t('scores.recovery.openLabel')), findsOneWidget);
      await close(tester, phone);

      server.scores = null;
      phone = await openAt(tester, '/mind', server.answers);
      expect(find.byType(MindPage), findsOneWidget);
      expect(find.text(t('scores.recovery.title')), findsNothing);
      expect(find.descendant(of: entry, matching: find.byType(AppCard)), findsNothing);
      // The ways to sleep and to the pulse are where they were.
      expect(find.bySemanticsLabel(t('signals.openLabel')), findsOneWidget);
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });
  });
}
