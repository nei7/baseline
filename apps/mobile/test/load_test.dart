/// The load of a day on the screen: each state of its card, a server from before there was a load,
/// and the highest pulse in the profile. The load itself is worked out by the server, so every number
/// here is one the fake server answers.
library;

import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/load.dart';
import 'package:baseline/domain/signals.dart';
import 'package:baseline/features/nights/load_card.dart';
import 'package:baseline/features/nights/signals_page.dart';
import 'package:baseline/features/nights/sleep_page.dart';
import 'package:baseline/features/settings/profile_form.dart';
import 'package:baseline/features/settings/settings_page.dart';
import 'package:baseline/i18n/day_names.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:baseline/widgets/load_chart.dart';
import 'package:baseline/widgets/more.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';
import 'support/fake_server.dart';
import 'support/night_server.dart';

const _strap = 'baseline.strap.5AG0000001';

/// The loads of thirty days, the oldest first. One day had no pulse, and one was measured for six hours.
const _loads = <double?>[
  180,
  115,
  78,
  191,
  153,
  143,
  78,
  191,
  153,
  115,
  null,
  191,
  153,
  114,
  78,
  218,
  153,
  115,
  78,
  191,
  180,
  115,
  78,
  191,
  153,
  143,
  78,
  191,
  153,
  144.4,
];
const _partialAt = 13;

const _zones = ZoneMinutes(light: 60, moderate: 60, vigorous: 10, nearMax: 5);
const _own = LoadBasis(resting: 50.4, highest: 174, highestFrom: HighestPulseFrom.own, sex: null);

void main() {
  setUpAll(prepare);

  late NightServer server;
  late LocalDate today;

  LoadDay day(LocalDate date, double? load, {double measuredMin = 840, ZoneMinutes zoneMin = _zones}) =>
      LoadDay(date: date, load: load, zoneMin: load == null ? null : zoneMin, measuredMin: measuredMin, whole: measuredMin >= wholeDayMin);

  /// Thirty days that end today, as the server would answer about them.
  LoadReport report({
    LoadDay? last,
    bool withLast = true,
    LoadBasis? basis = _own,
    List<LoadMissing> missing = const [],
    LoadRange? usual = const LoadRange(low: 78, high: 191.6),
    int usualDays = 26,
    LoadMean? recent = const LoadMean(load: 151.3, days: 7),
    LoadMean? before = const LoadMean(load: 141, days: 19),
  }) => LoadReport(
    items: [
      for (final (index, load) in _loads.indexed)
        if (index == _loads.length - 1)
          ?(withLast ? last ?? day(today, load) : null)
        else if (load != null)
          day(addDays(today, index - _loads.length + 1), load, measuredMin: index == _partialAt ? 360 : 840),
    ],
    basis: basis,
    missing: missing,
    usual: usual,
    usualDays: usualDays,
    recent: recent,
    before: before,
  );

  setUp(() {
    today = localDateAt(DateTime.now().subtract(const Duration(hours: 3)), 'Europe/Warsaw');
    server = NightServer()
      ..others = [
        const Tracker(
          id: _strap,
          name: 'WHOOP 5.0',
          hasKey: false,
          nights: 0,
          lastNight: null,
          syncedAt: NightServer.at,
          main: true,
          measures: [Signal.steps, Signal.heart],
          mainFor: [Signal.steps, Signal.heart],
          joinedTo: null,
        ),
      ]
      ..counted = [
        StepDay(
          date: today,
          total: 640,
          steps: [for (var hour = 0; hour < hoursInDay; hour++) hour == 9 ? 640 : null],
          trackers: [for (var hour = 0; hour < hoursInDay; hour++) hour == 9 ? _strap : null],
          sources: const [StepSource(tracker: _strap, total: 640)],
        ),
      ]
      ..pulse[today] = HeartDay(
        date: today,
        beats: [for (var piece = 0; piece < piecesInDay; piece++) piece < 84 || piece > 252 ? null : (piece >= 120 && piece < 132 ? 92 : 70)],
        trackers: List.filled(piecesInDay, _strap),
        average: 72,
        highest: 92,
        usual: null,
        usualDays: 0,
        aroused: const [],
      );
  });

  final card = find.byType(LoadCard);
  Finder inCard(Finder what) => find.descendant(of: card, matching: what);

  /// Taps words of the card, which may be below the end of the screen.
  Future<void> tapInCard(WidgetTester tester, String words) async {
    await tester.ensureVisible(inCard(find.text(words)));
    await tap(tester, inCard(find.text(words)));
  }

  Finder cardOf(String title) => find.ancestor(of: find.text(title), matching: find.byType(AppCard)).first;

  /// Where the bar of a day is, which of the thirty it is counted from the oldest.
  Offset barAt(WidgetTester tester, int index) {
    final box = tester.getRect(find.descendant(of: find.byType(LoadChart), matching: find.byType(CustomPaint)).first);
    return Offset(box.left + 44 + (box.width - 44 - 14) * (index + 0.5) / loadDays, box.top + 150);
  }

  group('the load of a day', () {
    testWidgets('stands next to what is usual, with the minutes in the zones and the days before', (tester) async {
      server.loads[today] = report();
      final phone = await openAt(tester, '/mind/signals', server.answers);
      expect(find.byType(SignalsPage), findsOneWidget);
      // Asked for together with the pulse: the thirty days that end on the chosen one.
      expect(server.loadsAsked, contains((addDays(today, -29), today)));
      // Between the pulse and the steps.
      final tops = [
        for (final at in [cardOf(t('signals.heart.title')), card, cardOf(t('signals.steps.title'))]) tester.getTopLeft(at).dy,
      ];
      expect(tops, [...tops]..sort());

      for (final text in [
        t('signals.load.lead'),
        t('signals.load.day'),
        '144',
        '78–192',
        t('signals.load.zones.title'),
        t('signals.load.zones.light'),
        t('signals.load.zones.nearMax'),
        '10 min',
        '5 min',
        t('signals.load.days.title', {'n': 30}),
        t('signals.load.days.partial', {'hours': 10}),
        'Ostatnie 7 dni: średnio 151 na dzień, z 7 pełnych dni. Trzy tygodnie przed nimi: średnio 141 na dzień, z 19 pełnych dni.',
        t('signals.load.basis.own', {'resting': '50,4', 'highest': 174}),
        t('signals.load.basis.sexUnknown'),
      ]) {
        expect(inCard(find.text(text)), findsOneWidget, reason: text);
      }
      // Above its number, and in the legend of the chart.
      expect(inCard(find.text(t('signals.load.usual'))), findsNWidgets(2));
      expect(inCard(find.text('60 min')), findsNWidgets(2));
      // Its own highest pulse is in the profile already, and a whole day needs no word about itself.
      expect(inCard(find.text(t('signals.load.profile'))), findsNothing);
      expect(inCard(find.textContaining('Niepełny dzień: tętno')), findsNothing);

      // Somebody who hears the screen gets the zones in one sentence and the days as a table.
      expect(find.bySemanticsLabel('Minuty w strefach wysiłku: Lekki 60 min, Umiarkowany 60 min, Intensywny 10 min, Blisko maksimum 5 min'), findsOneWidget);
      expect(
        find.bySemanticsLabel(
          t('chart.summary', {'label': t('signals.load.days.label'), 'from': dayMonthYear(addDays(today, -29)), 'to': dayMonthYear(today)}),
        ),
        findsOneWidget,
      );

      // A touch on a bar reads out the day, its load and how long it was measured.
      final partial = addDays(today, _partialAt - 29);
      await tester.tapAt(barAt(tester, _partialAt));
      await settle(tester);
      for (final text in [dayMonthYear(partial), 'Obciążenie: 114', 'Zmierzono poza nocą: 6 h', t('signals.load.days.partialShort')]) {
        expect(inCard(find.text(text)), findsOneWidget, reason: text);
      }
      await tester.tapAt(barAt(tester, 29));
      await settle(tester);
      expect(inCard(find.text('Obciążenie: 144')), findsOneWidget);
      expect(inCard(find.text('Zmierzono poza nocą: 14 h')), findsOneWidget);
      expect(inCard(find.text(t('signals.load.days.partialShort'))), findsNothing);
      // The day without a pulse has no bar: the nearest one answers for a touch there. Another touch puts the numbers away.
      await tester.tapAt(barAt(tester, 29));
      await settle(tester);
      expect(inCard(find.textContaining('Obciążenie: ')), findsNothing);

      await tapInCard(tester, t('chart.showTable'));
      final table = inCard(find.byType(Table));
      Finder inTable(String text) => find.descendant(of: table, matching: find.text(text));
      expect(inTable(t('signals.load.days.measured')), findsOneWidget);
      expect(inTable('144'), findsOneWidget);
      expect(inTable(t('signals.load.days.partialTime', {'time': '6 h'})), findsOneWidget);
      expect(tester.widget<Table>(table).children, hasLength(30), reason: 'the heading and the 29 days with a pulse');

      await tapInCard(tester, t('nights.evidence.title'));
      for (final part in ['what', 'strength', 'movement', 'heat', 'burst', 'weight', 'zones', 'whole', 'usual', 'age']) {
        expect(inCard(find.text(t('signals.load.evidence.$part'))), findsOneWidget, reason: part);
      }
      expect(content.loadSources, hasLength(7));
      for (final source in content.loadSources) {
        expect(inCard(find.text(source.citation)), findsOneWidget, reason: source.url);
      }
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });

    testWidgets('says how many whole days are still needed before anything is usual', (tester) async {
      server.loads[today] = report(
        last: day(today, 7.46, zoneMin: const ZoneMinutes(light: 0, moderate: 9.5, vigorous: 0, nearMax: 0)),
        basis: const LoadBasis(resting: 52, highest: 188, highestFrom: HighestPulseFrom.age, sex: Sex.female),
        usual: null,
        usualDays: 6,
        recent: const LoadMean(load: 135.2, days: 5),
        before: null,
      );
      final phone = await openAt(tester, '/mind/signals', server.answers);
      for (final text in [
        '7,5',
        'Co jest u Ciebie zwykłe, pokażemy, gdy zbierze się 10 pełnych dni z 4 tygodni. Potrzeba jeszcze 4.',
        '9,5 min',
        'Ostatnie 7 dni: średnio 135 na dzień, z 5 pełnych dni. Trzy tygodnie przed nimi pokażemy obok, gdy będzie w nich co najmniej 10 pełnych dni.',
        t('signals.load.basis.age', {'resting': '52', 'highest': 188}),
      ]) {
        expect(inCard(find.text(text)), findsOneWidget, reason: text);
      }
      expect(inCard(find.text('0 min')), findsNWidgets(3));
      expect(inCard(find.text(t('signals.load.usual'))), findsNothing);
      expect(inCard(find.text(t('signals.load.basis.sexUnknown'))), findsNothing);
      // The highest pulse is worked out from the age, and the profile is where a measured one goes.
      await tapInCard(tester, t('signals.load.profile'));
      expect(find.byType(SettingsPage), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('keeps its number on a day that is not a whole one, and says for how long it was measured', (tester) async {
      server.loads[today] = report(last: day(today, 114, measuredMin: 372.4), recent: null, before: null);
      final phone = await openAt(tester, '/mind/signals', server.answers);
      expect(inCard(find.text('114')), findsOneWidget);
      expect(
        inCard(find.text('Niepełny dzień: tętno było mierzone przez 6 h 12 min poza nocą, a pełny dzień liczymy od 10 godzin. Niczego nie doliczamy.')),
        findsOneWidget,
      );
      expect(inCard(find.text(t('signals.load.recent.later', {'needed': 5}))), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('is not there on a day without a pulse, and the days before it are', (tester) async {
      server
        ..pulse.clear()
        ..loads[today] = report(withLast: false);
      final phone = await openAt(tester, '/mind/signals', server.answers);
      expect(inCard(find.text(t('signals.heart.empty'))), findsOneWidget);
      expect(inCard(find.byType(LoadChart)), findsOneWidget);
      expect(inCard(find.byType(Figure)), findsNothing);
      expect(inCard(find.text(t('signals.load.zones.title'))), findsNothing);
      // Nothing about what a number is worked out from, where there is no number.
      expect(inCard(find.textContaining('Ostatnie 7 dni')), findsNothing);
      expect(inCard(find.textContaining('Wysiłek liczymy')), findsNothing);
      expect(inCard(find.text(t('nights.evidence.title'))), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('says what is missing and where to give it, and shows no number', (tester) async {
      // The fake server knows of the pulse of today, and neither a resting nor a highest one.
      final phone = await openAt(tester, '/mind/signals', server.answers);
      for (final text in [
        t('signals.load.missing.title'),
        t('signals.load.missing.resting', {'n': 3}),
        t('signals.load.missing.highest'),
      ]) {
        expect(inCard(find.text(text)), findsOneWidget, reason: text);
      }
      expect(inCard(find.byType(Figure)), findsNothing);
      expect(inCard(find.byType(LoadChart)), findsNothing);
      expect(inCard(find.text(t('signals.load.zones.title'))), findsNothing);

      await tapInCard(tester, t('signals.load.missing.nights'));
      expect(find.byType(SleepPage), findsOneWidget);
      phone.container.read(routerProvider).pop();
      await settle(tester);
      await tapInCard(tester, t('signals.load.profile'));
      expect(find.byType(SettingsPage), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('names only what is missing', (tester) async {
      server.loads[today] = LoadReport(
        items: [day(today, null)],
        basis: null,
        missing: const [LoadMissing.highest],
        usual: null,
        usualDays: 0,
        recent: null,
        before: null,
      );
      final phone = await openAt(tester, '/mind/signals', server.answers);
      expect(inCard(find.text(t('signals.load.missing.highest'))), findsOneWidget);
      expect(inCard(find.textContaining('tętna spoczynkowego')), findsNothing);
      expect(inCard(find.text(t('signals.load.missing.nights'))), findsNothing);
      await close(tester, phone);
    });

    testWidgets('says so when it could not be read, and the pulse is still there', (tester) async {
      final phone = await openAt(tester, '/mind/signals', {...server.answers, 'GET /api/v1/load': FakeServer.problem(500, 'internal_error')});
      expect(inCard(find.text(t('signals.load.failed'))), findsOneWidget);
      expect(inCard(find.text(t('signals.load.lead'))), findsNothing);
      expect(find.text('72/min'), findsOneWidget);
      expect(find.text('640'), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('has no card with a server from before there was one, and nothing else breaks', (tester) async {
      final phone = await openAt(tester, '/mind/signals', {...server.answers}..remove('GET /api/v1/load'));
      expect(phone.server.log, contains('GET /api/v1/load'));
      expect(card, findsNothing);
      expect(find.text(t('signals.load.title')), findsNothing);
      expect(find.text('72/min'), findsOneWidget);
      expect(find.text('640'), findsOneWidget);
      // Another day asks again, and still nothing is said.
      await tap(tester, find.byTooltip(t('signals.previous')));
      expect(card, findsNothing);
      expect(find.text(t('signals.heart.empty')), findsOneWidget);
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });

    testWidgets('is drawn on a dark screen too', (tester) async {
      server.loads[today] = report();
      final phone = await openAt(tester, '/mind', server.answers);
      await tester.runAsync(() => phone.container.read(deviceProvider).setTheme(ThemeMode.dark));
      phone.container.read(routerProvider).go('/mind/signals');
      await settle(tester);
      // The colours change over a moment.
      await tester.pump(const Duration(milliseconds: 400));
      expect(Theme.of(tester.element(card)).brightness, Brightness.dark);
      expect(inCard(find.text('144')), findsOneWidget);
      await tester.tapAt(barAt(tester, _partialAt));
      await settle(tester);
      expect(inCard(find.text('Obciążenie: 114')), findsOneWidget);
      await tapInCard(tester, t('chart.showTable'));
      await tapInCard(tester, t('nights.evidence.title'));
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });
  });

  group('the highest pulse in the profile', () {
    final form = find.byType(ProfileForm);
    // The texts are read before the first test, and not before this is.
    Finder field() => find.descendant(of: find.widgetWithText(Field, t('profile.maxHeartRate')), matching: find.byType(TextField));
    String typedIn(WidgetTester tester) => tester.widget<TextField>(field()).controller!.text;
    Finder wrong() => find.descendant(of: form, matching: find.text(t('profile.maxHeartRateWrong', {'min': 100, 'max': 230})));

    /// What the server was sent as the profile, each time, as it came.
    List<Json> sent(Phone phone) => [
      for (final request in phone.server.requests)
        if (request.method == 'PUT' && request.url.path == '/api/v1/me/profile') jsonDecode(request.body) as Json,
    ];

    Future<Phone> open(WidgetTester tester, {int? highest}) => openAt(tester, '/settings', {
      ...server.answers,
      'GET /api/v1/me': Me(
        user: ala.user,
        profile: ala.profile!.copyWith(maxHeartRate: highest),
      ).toJson(),
      'PUT /api/v1/me/profile': (http.Request request) => Me(user: ala.user, profile: Profile.fromJson(jsonDecode(request.body) as Json)).toJson(),
    });

    Future<void> save(WidgetTester tester, String typed) async {
      await tester.enterText(field(), typed);
      await tap(tester, find.descendant(of: form, matching: find.widgetWithText(Btn, t('common.save'))));
    }

    testWidgets('is asked for with its reason and where the equation is from', (tester) async {
      final phone = await open(tester);
      expect(find.descendant(of: form, matching: find.text(t('profile.maxHeartRateHint'))), findsOneWidget);
      expect(typedIn(tester), isEmpty);
      await tap(tester, find.descendant(of: form, matching: find.text(t('profile.maxHeartRateSource'))));
      expect(find.descendant(of: form, matching: find.text(content.source('nes2013').citation)), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('is a whole number from 100 to 230 and nothing else', (tester) async {
      final phone = await open(tester);
      for (final typed in ['99', '231', '174,5', 'sto', '-150']) {
        await save(tester, typed);
        expect(wrong(), findsOneWidget, reason: typed);
        expect(typedIn(tester), typed, reason: 'what was typed stays to be corrected');
      }
      expect(sent(phone), isEmpty);

      await save(tester, '174');
      expect(wrong(), findsNothing);
      expect(sent(phone).single['maxHeartRate'], 174);
      expect(phone.container.read(sessionProvider).profile!.maxHeartRate, 174);
      await close(tester, phone);
    });

    testWidgets('is cleared by an empty field, which sends that there is none', (tester) async {
      final phone = await open(tester, highest: 181);
      expect(typedIn(tester), '181');
      // Saved as it is, it goes as it is.
      await tap(tester, find.descendant(of: form, matching: find.widgetWithText(Btn, t('common.save'))));
      expect(sent(phone).single['maxHeartRate'], 181);

      await save(tester, ' ');
      final body = sent(phone).last;
      expect(body.containsKey('maxHeartRate'), isTrue, reason: 'left out, the server would keep the one it has');
      expect(body['maxHeartRate'], isNull);
      expect(phone.container.read(sessionProvider).profile!.maxHeartRate, isNull);
      await close(tester, phone);
    });
  });
}
