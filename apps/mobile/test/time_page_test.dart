/// Where a day went, on the screen: a day on one clock with its numbers, a day read only up to some
/// hour, a day that has only the phone or only coding, many days, forgetting what the phones sent,
/// the card on the first screen, and a server from before any of it.
library;

import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/theme.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/screen.dart';
import 'package:baseline/domain/time_view.dart';
import 'package:baseline/features/plan/plan_today_card.dart';
import 'package:baseline/features/settings/coding_store.dart';
import 'package:baseline/features/settings/settings_page.dart';
import 'package:baseline/features/time/time_bars.dart';
import 'package:baseline/features/time/time_page.dart';
import 'package:baseline/features/time/time_store.dart';
import 'package:baseline/i18n/day_names.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/chart_parts.dart';
import 'package:baseline/widgets/day_chart.dart';
import 'package:baseline/widgets/day_timeline.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:baseline/widgets/line_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';
import 'support/fake_server.dart';
import 'support/fake_usage.dart';
import 'support/night_server.dart';

/// Seconds since midnight of an hour written as `HH:MM`.
int _sec(String hour) => int.parse(hour.substring(0, 2)) * 3600 + int.parse(hour.substring(3, 5)) * 60;

/// The seconds stretches take up in each hour of a day, and how many of them begin in each.
List<int> _hoursOf(List<Stretch> stretches) => [
  for (var hour = 0; hour < 24; hour++)
    stretches.fold(
      0,
      (total, stretch) => total + (stretch.at + stretch.seconds).clamp(hour * 3600, (hour + 1) * 3600) - stretch.at.clamp(hour * 3600, (hour + 1) * 3600),
    ),
];
List<int> _startsOf(List<Stretch> stretches) => [for (var hour = 0; hour < 24; hour++) stretches.where((stretch) => stretch.at ~/ 3600 == hour).length];

/// Looks at the phone through a day: a quarter of an hour and a minute and a half after ten, twenty minutes at noon, half an hour in the evening.
final _looks = [
  Stretch(at: _sec('07:10'), seconds: 600),
  Stretch(at: _sec('10:05'), seconds: 900),
  Stretch(at: _sec('10:40'), seconds: 90),
  Stretch(at: _sec('12:00'), seconds: 1200),
  Stretch(at: _sec('20:00'), seconds: 1800),
];

TimeScreen _screen({int until = daySec, int phones = 1}) => TimeScreen(
  until: until,
  seconds: 9600,
  unlocks: 40,
  hours: _hoursOf(_looks),
  unlocksByHour: _startsOf(_looks),
  sessions: _looks,
  apps: [
    for (final (index, name) in ['Firefox', 'Czat', 'Mapy', 'Poczta', 'Aparat', 'Zegar', 'Notatki'].indexed)
      TimeApp(id: 'com.example.app$index', name: name, seconds: 4200 - index * 600, hours: List.filled(24, 0)),
  ],
  phones: phones,
);

TimeCoding _coding({int until = daySec, bool hours = true}) => TimeCoding(
  until: until,
  seconds: 15900,
  hours: hours ? List.filled(24, 0) : null,
  spans: hours
      ? [
          CodingSpan(at: _sec('09:10'), seconds: 5400, project: 'baseline'),
          CodingSpan(at: _sec('11:00'), seconds: 2700, project: 'notatki'),
          CodingSpan(at: _sec('13:00'), seconds: 7800, project: 'baseline'),
        ]
      : null,
  projects: const [
    NamedSeconds(name: 'baseline', seconds: 13200),
    NamedSeconds(name: 'notatki', seconds: 2700),
  ],
  languages: const [
    NamedSeconds(name: 'TypeScript', seconds: 11000),
    NamedSeconds(name: 'Vue', seconds: 4900),
  ],
  editors: const [NamedSeconds(name: 'VS Code', seconds: 15900)],
  categories: const [NamedSeconds(name: 'Coding', seconds: 15900)],
);

/// A day as the server tells it: a night, a meeting and an errand, coding in two projects, a
/// workout, and the phone and the steps of the whole day.
TimeDay _day(LocalDate date, {TimeScreen? screen, TimeCoding? coding, bool body = true}) => TimeDay(
  date: date,
  sleep: body ? TimeSleep(from: _sec('23:10') - daySec, to: _sec('07:05'), hours: 7.4) : null,
  workouts: [if (body) TimeWorkout(id: 'workout', name: 'Góra A', at: _sec('17:30'), seconds: 65 * 60)],
  plan: [
    if (body) ...[
      TimePlanItem(id: 'meeting', title: 'Spotkanie zespołu', event: true, at: _sec('10:00'), seconds: 30 * 60, done: false),
      TimePlanItem(id: 'parcel', title: 'Odebrać paczkę', event: false, at: _sec('16:15'), seconds: null, done: true),
    ],
  ],
  coding: coding,
  screen: screen,
  steps: body ? [for (var hour = 0; hour < 24; hour++) hour < 7 ? null : (hour == 17 ? 2400 : 200)] : null,
  focus: screen != null && coding?.spans != null
      ? TimeFocus(
          seconds: 8100,
          blocks: [
            Stretch(at: _sec('09:10'), seconds: 55 * 60),
            Stretch(at: _sec('13:00'), seconds: 80 * 60),
          ],
        )
      : null,
  aroundSleep: screen != null && body
      ? const AroundSleep(beforeSec: 1320, duringSec: 180, duringTimes: 2, afterSec: 720, putDownMin: 35, pickedUpMin: 5)
      : null,
);

const _usual = TimeUsual(screenSec: TimeRange(low: 7200, high: 12600), unlocks: TimeRange(low: 31.4, high: 58.6), codingSec: null, focusSec: null);
const _noUsual = TimeUsual(screenSec: null, unlocks: null, codingSec: null, focusSec: null);

/// A server that knows where the days went.
class _Server {
  _Server(this.today);
  final LocalDate today;
  final nights = NightServer();

  /// The days it says something of. Of any other it says, like the real one, that the day has nothing.
  final Map<LocalDate, TimeDay> days = {};

  /// Whether the days of a look back have anything of the phone and of coding, and what is usual.
  bool screen = true;
  bool coding = true;
  TimeUsual usual = _usual;
  CodingLink link = const CodingLink(linked: true, hours: true, problem: null, lastAt: null, days: 40, firstDay: '2026-09-01', lastDay: '2026-12-01');

  /// One from before there was any of this, which knows none of the addresses.
  bool older = false;

  /// How many days it removes when asked to forget what the phones sent.
  int removes = 3;

  /// The days asked about, the looks back, and how many times forgetting was asked for.
  final List<LocalDate> asked = [];
  final List<(LocalDate, LocalDate)> looks = [];
  int forgotten = 0;

  /// What a phone sent of its own use, each time.
  final List<ScreenInput> got = [];

  TimeDay _empty(LocalDate date) =>
      TimeDay(date: date, sleep: null, workouts: const [], plan: const [], coding: null, screen: null, steps: null, focus: null, aroundSleep: null);

  /// Every day of a look back as a whole one, with an hour more of the phone on each seventh, and today read only in part.
  TimeReport _report(LocalDate from, LocalDate to) => TimeReport(
    from: from,
    to: to,
    days: [
      for (var date = from; date <= to; date = addDays(date, 1))
        TimeTotals(
          date: date,
          screenSec: screen ? (diffDays(from, date) % 7 == 0 ? 14400 : 10800) : null,
          unlocks: screen ? 40 : null,
          screenWhole: date < today,
          codingSec: coding ? 14400 : null,
          focusSec: screen && coding ? 5400 : null,
          workouts: 0,
          workoutSec: 0,
          sleepHours: 7.4,
          steps: 6000,
        ),
    ],
    usual: usual,
    apps: [if (screen) const TimeAppTotal(id: 'org.mozilla.firefox', name: 'Firefox', seconds: 90000, days: 20)],
    projects: [if (coding) const NamedSeconds(name: 'baseline', seconds: 200000)],
    languages: [if (coding) const NamedSeconds(name: 'TypeScript', seconds: 150000)],
    screenByHour: screen ? [for (var hour = 0; hour < 24; hour++) hour * 30.0] : null,
    codingByHour: coding ? [for (var hour = 0; hour < 24; hour++) hour == 10 ? 2400.0 : 0.0] : null,
    screenByWeekday: [for (var weekday = 0; weekday < 7; weekday++) screen ? 7200.0 + weekday * 600 : null],
    codingByWeekday: [for (var weekday = 0; weekday < 7; weekday++) coding && weekday < 5 ? 14400.0 : null],
    training: TimeTraining(
      screenSec: screen ? const TimeSides(trained: TimeSide(days: 9, mean: 8100), rest: TimeSide(days: 17, mean: 10260)) : null,
      codingSec: null,
      focusSec: null,
      sleepHours: const TimeSides(trained: TimeSide(days: 8, mean: 7.6), rest: TimeSide(days: 15, mean: 7.25)),
    ),
  );

  Map<String, Object?> get answers => {
    ...nights.answers,
    'GET /api/v1/time/*': (http.Request request) {
      if (older) return FakeServer.problem(404, 'not_found');
      final date = request.url.pathSegments.last;
      asked.add(date);
      return (days[date] ?? _empty(date)).toJson();
    },
    'GET /api/v1/time': (http.Request request) {
      if (older) return FakeServer.problem(404, 'not_found');
      final {'from': from, 'to': to} = request.url.queryParameters;
      looks.add((from, to));
      return _report(from, to).toJson();
    },
    'GET /api/v1/coding/link': (http.Request _) => older ? FakeServer.problem(404, 'not_found') : link.toJson(),
    'POST /api/v1/coding/refresh': (http.Request _) => link.toJson(),
    'PUT /api/v1/screen': (http.Request request) {
      if (older) return FakeServer.problem(404, 'not_found');
      got.add(ScreenInput.fromJson(jsonDecode(request.body) as Json));
      return {'saved': got.last.days.length};
    },
    'DELETE /api/v1/screen': (http.Request _) {
      forgotten++;
      // What the phones sent is gone from every day, and with it what was counted from it.
      if (removes > 0) {
        screen = false;
        days.updateAll((_, day) => day.copyWith(screen: null, focus: null, aroundSleep: null));
      }
      return {'days': removes};
    },
  };
}

void main() {
  setUpAll(prepare);

  late _Server server;
  late LocalDate today;
  late LocalDate yesterday;
  setUp(() {
    today = localDateAt(DateTime.now().subtract(const Duration(hours: 3)), 'Europe/Warsaw');
    yesterday = addDays(today, -1);
    server = _Server(today)
      // Yesterday is whole. Today the phone was read up to 14:02 and the editor up to 13:00.
      ..days[yesterday] = _day(yesterday, screen: _screen(), coding: _coding())
      ..days[today] = _day(
        today,
        screen: _screen(until: _sec('14:02')),
        coding: _coding(until: _sec('13:00')),
      );
  });

  final timeline = find.byType(DayTimeline);
  Finder onClock(String words) => find.descendant(of: timeline, matching: find.text(words));
  Finder cardOf(String title) => find.ancestor(of: find.widgetWithText(Heading, title), matching: find.byType(AppCard));
  Finder inCard(String title, Finder what) => find.descendant(of: cardOf(title), matching: what);
  Finder saying(String words) => find.textContaining(words, findRichText: true);
  final readout = find.byType(ChartReadout);

  /// Where a moment of a row lies on the clock: [down] is how far under the top of the chart.
  Offset momentAt(WidgetTester tester, String hour, double down) {
    final box = tester.getRect(find.descendant(of: timeline, matching: find.byType(CustomPaint)).first);
    return Offset(box.left + box.width * _sec(hour) / daySec, box.top + down);
  }

  Future<void> goBackADay(WidgetTester tester) async {
    await tester.ensureVisible(find.byTooltip(t('time.previous')));
    await tap(tester, find.byTooltip(t('time.previous')));
  }

  group('a day', () {
    testWidgets('lies on one clock, a row for each thing it has, with its numbers next to what is usual', (tester) async {
      final phone = await openAt(tester, '/mind/time', server.answers);
      await goBackADay(tester);
      // The day, the one after it, whose night began on this evening, and what is usual before it.
      expect(server.asked, containsAll([yesterday, today]));
      expect(server.looks, contains((yesterday, yesterday)));

      // A row is named above its marks, so its colour is never the only sign of what it is.
      for (final name in ['Sen', 'Trening', 'Kroki', 'Plan', 'Telefon', 'Kodowanie: baseline', 'Kodowanie: notatki', 'Skupienie']) {
        expect(onClock(name), findsOneWidget, reason: name);
      }
      for (final total in ['7 h 24 min', '1 h 5 min', '5600', '2 h 40 min', '3 h 40 min', '45 min', '2 h 15 min']) {
        expect(onClock(total), findsOneWidget, reason: total);
      }
      // Somebody who cannot see the chart hears what it has.
      expect(
        find.bySemanticsLabel(
          RegExp('^${t('time.clock.title')}, ${weekdayDayMonth(yesterday, today: today)}\\. Sen, 7 h 24 min\\. Trening, 1 h 5 min\\..*Skupienie, 2 h 15 min\$'),
        ),
        findsOneWidget,
      );
      expect(inCard(t('time.clock.title'), find.text(t('time.clock.night'))), findsOneWidget);
      // The whole day was read: nothing of it is without a reading.
      expect(find.text(t('time.chart.unread')), findsNothing);
      expect(saying('stan na'), findsNothing);
      expect(saying('Odczyt sięga'), findsNothing);

      // The phone: two numbers, each next to what is usual, and what the word means.
      final phoneCard = t('time.screen.title');
      expect(inCard(phoneCard, find.text('2 h 40 min')), findsOneWidget);
      expect(inCard(phoneCard, find.text('40')), findsOneWidget);
      expect(inCard(phoneCard, find.text('Zwykle 2\u00A0h – 3\u00A0h\u00A030\u00A0min')), findsOneWidget);
      expect(inCard(phoneCard, find.text('Zwykle 31–59')), findsOneWidget);
      expect(inCard(phoneCard, saying(t('time.usualNote'))), findsOneWidget);
      expect(inCard(phoneCard, saying(t('time.screen.what'))), findsOneWidget);
      // The five most used apps, and the rest when asked for.
      expect(inCard(phoneCard, find.text('Firefox')), findsOneWidget);
      expect(inCard(phoneCard, find.text('Zegar')), findsNothing);
      await tap(tester, inCard(phoneCard, find.text(t('common.showAll', {'n': 7}))));
      expect(inCard(phoneCard, find.text('Zegar')), findsOneWidget);
      // The phone around the night, as facts.
      for (final line in [
        'W ciągu 1 h przed zaśnięciem: 22 min',
        'Odłożony 35 min przed zaśnięciem',
        'Od zaśnięcia do pobudki: 3 min, 2 odblokowania',
        'Pierwsze odblokowanie 5 min po pobudce',
        'W ciągu 30 min po pobudce: 12 min',
      ]) {
        expect(inCard(phoneCard, find.text(line)), findsOneWidget, reason: line);
      }

      // Coding: what the editor says, and focus, which is our own definition, and the screen says so.
      final codingCard = t('time.coding.title');
      expect(inCard(codingCard, find.text('4 h 25 min')), findsOneWidget);
      expect(inCard(codingCard, find.text('2 h 15 min')), findsOneWidget);
      expect(inCard(codingCard, saying(t('time.coding.focusWhat', {'minutes': 25, 'seconds': 30}))), findsOneWidget);
      // Nothing is usual of coding yet, and the screen says when it will be.
      expect(inCard(codingCard, saying(t('time.usualLater', {'n': 10}))), findsOneWidget);
      expect(inCard(codingCard, find.text('TypeScript')), findsOneWidget);
      expect(inCard(codingCard, find.byType(TimeBars)), findsNWidgets(2));
      expect(inCard(codingCard, find.text(t('time.toSettings'))), findsNothing);

      // Facts only: nothing is too much, over a limit or short of a goal.
      for (final words in ['za dużo', 'przekrocz', 'limit', 'Cel']) {
        expect(saying(words), findsNothing, reason: words);
      }
      await close(tester, phone);
    });

    testWidgets('says what it had at a moment that is touched, and the same as tables', (tester) async {
      final phone = await openAt(tester, '/mind/time', server.answers);
      await goBackADay(tester);
      await tester.ensureVisible(timeline);
      await tester.pump();
      expect(readout, findsNothing);

      // A finger on the row of the plan, at ten past ten.
      final box = tester.getRect(find.descendant(of: timeline, matching: find.byType(CustomPaint)).first);
      final plan = tester.getRect(onClock('Plan'));
      await tester.tapAt(momentAt(tester, '10:10', plan.bottom - box.top + 5));
      await settle(tester);
      Finder said(String words) => find.descendant(of: readout, matching: saying(words));
      expect(said('10:10'), findsOneWidget);
      expect(said('Plan: Spotkanie zespołu, 10:00–10:30'), findsOneWidget);
      // The phone and the steps are told by the hour: a look at the phone is too short to point at.
      expect(said('Telefon: 17 min, 2 odblokowania (10:00–11:00)'), findsOneWidget);
      expect(said('Kroki: 200 (10:00–11:00)'), findsOneWidget);
      expect(said('Kodowanie: baseline: 09:10–10:40'), findsOneWidget);
      expect(said('Sen'), findsNothing);
      // The box never leaves the chart sideways.
      expect(tester.getRect(readout).left, greaterThanOrEqualTo(box.left));
      expect(tester.getRect(readout).right, lessThanOrEqualTo(box.right));

      // A finger drawn along the row moves the moment.
      await tester.dragFrom(momentAt(tester, '10:10', plan.bottom - box.top + 5), Offset(box.width * 6 / 24, 0));
      await settle(tester);
      expect(said('10:10'), findsNothing);
      expect(said('Plan: Odebrać paczkę, 16:15, zrobione'), findsOneWidget);

      // A second touch at the same moment puts the box away.
      await tester.tapAt(momentAt(tester, '03:00', 25));
      await settle(tester);
      expect(said('Sen: 00:00–07:05'), findsOneWidget);
      // Near the top there is no room above the row, so the box stands under it.
      expect(tester.getRect(readout).top, greaterThan(tester.getRect(onClock('Sen')).bottom));
      await tester.tapAt(momentAt(tester, '03:00', 25));
      await settle(tester);
      expect(readout, findsNothing);
      // Lower down it stands over the name of the row, as over a finger.
      final focus = tester.getRect(onClock('Skupienie'));
      await tester.tapAt(momentAt(tester, '13:30', focus.bottom - box.top + 5));
      await settle(tester);
      expect(said('Skupienie: 13:00–14:20'), findsOneWidget);
      expect(tester.getRect(readout).bottom, lessThanOrEqualTo(focus.top));
      expect(tester.getRect(readout).left, greaterThanOrEqualTo(box.left));
      expect(tester.getRect(readout).right, lessThanOrEqualTo(box.right));

      // The same as tables: every stretch in the order of the clock, and what was counted by the hour.
      await tester.ensureVisible(inCard(t('time.clock.title'), find.text(t('chart.showTable'))));
      await tap(tester, inCard(t('time.clock.title'), find.text(t('chart.showTable'))));
      for (final cell in [
        '00:00–07:05',
        'Sen',
        '7 h 5 min',
        'Plan: Spotkanie zespołu',
        'Plan: Odebrać paczkę, zrobione',
        '16:15',
        'Trening: Góra A',
        '23:10–24:00',
      ]) {
        expect(inCard(t('time.clock.title'), find.widgetWithText(ChartCell, cell)), findsWidgets, reason: cell);
      }
      for (final cell in [t('time.chart.unlocks'), '10:00–11:00', '17 min', '2400']) {
        expect(inCard(t('time.clock.title'), find.widgetWithText(ChartCell, cell)), findsWidgets, reason: cell);
      }
      await close(tester, phone);
    });

    testWidgets('read only up to some hour says how far, and is not a quiet day', (tester) async {
      // The day before yesterday, a phone was read till two in the afternoon and never again.
      final before = addDays(today, -2);
      server.days[before] = _day(
        before,
        screen: _screen(until: _sec('14:00')),
        coding: _coding(),
      );
      final phone = await openAt(tester, '/mind/time', server.answers);

      // Today is still going on: each reading says up to when it goes.
      expect(inCard(t('time.screen.title'), saying('Do tej pory, stan na 14:02.')), findsOneWidget);
      expect(inCard(t('time.coding.title'), saying('Do tej pory, stan na 13:00.')), findsOneWidget);
      expect(find.text(t('time.chart.unread')), findsOneWidget);
      // Today has no day after it to ask about.
      expect(server.asked, isNot(contains(addDays(today, 1))));
      expect(tester.widget<IconBtn>(find.byWidgetPredicate((widget) => widget is IconBtn && widget.label == t('time.next'))).onPressed, isNull);

      await goBackADay(tester);
      await goBackADay(tester);
      expect(inCard(t('time.screen.title'), saying('Odczyt sięga tylko do 14:00.')), findsOneWidget);
      expect(inCard(t('time.coding.title'), saying('Odczyt sięga')), findsNothing);
      expect(find.text(t('time.chart.unread')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('with the phone only says where WakaTime is linked, and has no focus', (tester) async {
      server
        ..days[today] = _day(today, screen: _screen(until: _sec('14:02')))
        ..coding = false
        ..link = const CodingLink(linked: false, hours: true, problem: null, lastAt: null, days: 0, firstDay: null, lastDay: null);
      final phone = await openAt(tester, '/mind/time', server.answers);
      expect(onClock('Telefon'), findsOneWidget);
      expect(onClock('Skupienie'), findsNothing);
      final codingCard = t('time.coding.title');
      expect(inCard(codingCard, find.text(t('time.hints.coding'))), findsOneWidget);
      expect(inCard(codingCard, saying('Skupienie')), findsNothing);
      // Many days have the phone only too: there is nothing to choose between.
      expect(find.byType(Segments<TrendKind>), findsNothing);
      // The way to where it is linked.
      await tester.ensureVisible(inCard(codingCard, find.text(t('time.toSettings'))));
      await tap(tester, inCard(codingCard, find.text(t('time.toSettings'))));
      expect(find.byType(SettingsPage), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('with coding only says how the phone starts, unless this phone reads its use already', (tester) async {
      server
        ..days[today] = _day(today, coding: _coding(until: _sec('13:00')))
        ..screen = false
        ..usual = _noUsual;
      final phone = await openAt(tester, '/mind/time', server.answers);
      expect(onClock('Kodowanie: baseline'), findsOneWidget);
      expect(onClock('Telefon'), findsNothing);
      final phoneCard = t('time.screen.title');
      expect(inCard(phoneCard, find.text('Ten telefon może wysyłać czas przed ekranem. Włączysz to w Ustawieniach.')), findsOneWidget);
      expect(inCard(phoneCard, find.text(t('time.toSettings'))), findsOneWidget);
      // Focus needs both, and the screen says why there is none.
      final codingCard = t('time.coding.title');
      expect(inCard(codingCard, find.text(t('time.figures.focus'))), findsNothing);
      expect(inCard(codingCard, saying(t('time.coding.focusNeeds'))), findsOneWidget);
      // Nothing is usual yet, and nobody knows when it will be: nothing is said of it.
      expect(saying('Zwykle'), findsNothing);

      // Switched on here, with Android letting the app: its days are still to come, and there is nothing to switch on.
      phone.usage.allows = true;
      await tester.runAsync(() => phone.container.read(deviceProvider).setScreen(on: true));
      await begin(tester, phone.container.read(timeProvider).sendOwn);
      expect(inCard(phoneCard, find.text(t('time.screen.empty'))), findsOneWidget);
      expect(inCard(phoneCard, find.text(t('time.toSettings'))), findsNothing);
      await close(tester, phone);
    });

    testWidgets('of which only the total of coding is known says why it is not on the clock', (tester) async {
      server.days[today] = _day(today, coding: _coding(hours: false), body: false);
      final phone = await openAt(tester, '/mind/time', server.answers);
      expect(timeline, findsNothing);
      expect(inCard(t('time.clock.title'), find.text(t('time.clock.empty'))), findsOneWidget);
      expect(inCard(t('time.clock.title'), find.text(t('time.clock.noHours'))), findsOneWidget);
      expect(inCard(t('time.coding.title'), find.text('4 h 25 min')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('with nothing yet says so, and not that it was a day of nothing', (tester) async {
      server
        ..days.clear()
        ..screen = false
        ..coding = false
        ..usual = _noUsual
        ..link = const CodingLink(linked: true, hours: true, problem: 'token', lastAt: null, days: 0, firstDay: null, lastDay: null);
      final phone = await openAt(tester, '/mind/time', server.answers);
      expect(timeline, findsNothing);
      expect(find.text(t('time.clock.empty')), findsOneWidget);
      expect(find.text('Ten telefon może wysyłać czas przed ekranem. Włączysz to w Ustawieniach.'), findsOneWidget);
      // Linked, and no day yet: the days are still to come. Why the last reading failed is said as well.
      expect(find.text(t('time.hints.codingLater')), findsOneWidget);
      expect(find.text(t('coding.problems.token')), findsOneWidget);
      // No number is made up: not a nought of the phone, and no chart of many days. What the days do
      // have, the nights with a workout and without, is still said.
      expect(find.text('0 min'), findsNothing);
      expect(find.byType(LineChart), findsNothing);
      expect(find.byType(DayChart), findsNothing);
      expect(find.byType(Segments<TrendKind>), findsNothing);
      expect(inCard(t('time.trends.title'), find.text('7 h 36 min')), findsOneWidget);
      expect(inCard(t('time.trends.title'), find.text(t('time.training.kinds.screen'))), findsNothing);
      await close(tester, phone);
    });

    testWidgets('cannot be shown without a connection, and comes when it is back', (tester) async {
      final phone = await openAt(tester, '/', server.answers);
      server.asked.clear();
      phone.server.online = false;
      phone.container.read(timeProvider).forget();
      phone.container.read(routerProvider).go('/mind/time');
      await settle(tester);
      expect(find.text(t('time.failedTitle')), findsOneWidget);
      expect(find.text(t('time.failedBody')), findsOneWidget);
      expect(timeline, findsNothing);
      expect(find.text(t('time.screen.title')), findsNothing);

      phone.server.online = true;
      await tap(tester, find.text(t('common.retry')));
      expect(find.text(t('time.failedTitle')), findsNothing);
      expect(onClock('Telefon'), findsOneWidget);

      // What is there stays on the screen when the connection goes again.
      phone.server.online = false;
      await begin(tester, () => phone.container.read(timeProvider).loadDay(today));
      expect(find.text(t('time.failedTitle')), findsNothing);
      expect(onClock('Telefon'), findsOneWidget);
      await close(tester, phone);
    });
  });

  group('many days', () {
    testWidgets('are a line next to what is usual, means by the hour and by the weekday, and days with a workout next to those without', (tester) async {
      final phone = await openAt(tester, '/mind/time', server.answers);
      expect(server.looks, contains((addDays(today, -29), today)));
      final trends = t('time.trends.title');
      LineChart line() => tester.widget<LineChart>(inCard(trends, find.byType(LineChart)));
      expect(inCard(trends, find.text('Czas przed ekranem telefonu, w godzinach')), findsOneWidget);
      // Without today, which is still going on.
      expect(line().series.single.points.map((point) => point.date), isNot(contains(today)));
      expect(line().series.single.points, hasLength(29));
      // Next to what is usual for the person, and nothing else: no goal and no limit.
      expect((line().weekly, line().band, line().unit), (false, (low: 2.0, high: 3.5), 'h'));
      expect(inCard(trends, find.text(t('time.trends.usual'))), findsOneWidget);
      expect(inCard(trends, saying(t('time.trends.whole'))), findsOneWidget);
      // The phone belongs to no area: its marks have a tone of the text. Coding has the colour of its area.
      final colors = tester.element(find.byType(TimePage)).colors;
      expect(line().series.single.color, colors.muted);
      expect(inCard(trends, find.byType(DayChart)), findsNWidgets(2));
      expect(inCard(trends, find.text(t('time.trends.byHour'))), findsOneWidget);
      expect(inCard(trends, find.text(t('time.trends.byWeekday'))), findsOneWidget);
      expect(inCard(trends, find.text('Firefox')), findsOneWidget);

      // Days with a workout and without, side by side, and only as what went together.
      expect(inCard(trends, find.text(t('time.training.title'))), findsOneWidget);
      for (final cell in ['2 h 15 min', 'z 9 dni', '2 h 51 min', 'z 17 dni', '7 h 36 min', 'z 8 dni', '7 h 15 min', 'z 15 dni']) {
        expect(inCard(trends, find.text(cell)), findsOneWidget, reason: cell);
      }
      expect(inCard(trends, find.text(t('time.training.note'))), findsOneWidget);

      // Coding.
      await tester.ensureVisible(inCard(trends, find.text(t('time.kinds.coding'))));
      await tap(tester, inCard(trends, find.text(t('time.kinds.coding'))));
      expect(inCard(trends, find.text('Czas kodowania, w godzinach')), findsOneWidget);
      expect((line().series.single.color, line().band), (colors.organisation, null));
      expect(inCard(trends, saying(t('time.trends.wholeCoding'))), findsOneWidget);
      expect(inCard(trends, find.text('baseline')), findsOneWidget);
      expect(inCard(trends, find.text('TypeScript')), findsOneWidget);
      // Focus is not told by the hour.
      await tap(tester, inCard(trends, find.text(t('time.kinds.focus'))));
      expect(inCard(trends, find.byType(LineChart)), findsOneWidget);
      expect(inCard(trends, find.byType(DayChart)), findsNothing);

      // Twelve weeks are a point for each week.
      await tap(tester, inCard(trends, find.text(t('time.periods.quarter'))));
      expect(server.looks, contains((addDays(today, -83), today)));
      expect(line().weekly, isTrue);
      expect(inCard(trends, saying(t('time.trends.weekly'))), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('that do not come leave those that are there, with a word', (tester) async {
      final phone = await openAt(tester, '/mind/time', server.answers);
      final trends = t('time.trends.title');
      TimePeriod? chosen() => tester.widget<Segments<TimePeriod>>(find.byType(Segments<TimePeriod>)).value;
      expect(chosen(), TimePeriod.month);
      phone.server.online = false;
      await tester.ensureVisible(inCard(trends, find.text(t('time.periods.quarter'))));
      await tap(tester, inCard(trends, find.text(t('time.periods.quarter'))));
      expect(find.text(t('time.trends.failed')), findsOneWidget);
      expect(chosen(), TimePeriod.month);
      expect(inCard(trends, find.byType(LineChart)), findsOneWidget);
      await close(tester, phone);
    });
  });

  group('forgetting what the phones sent', () {
    final dialog = find.byType(AlertDialog);
    Future<void> ask(WidgetTester tester) async {
      await tester.ensureVisible(find.text(t('time.forget.open')));
      await tap(tester, find.text(t('time.forget.open')));
    }

    Future<void> confirmIt(WidgetTester tester) => tap(tester, find.descendant(of: dialog, matching: find.text(t('time.forget.confirm'))));

    testWidgets('asks first, removes it on the server and shows the day without it', (tester) async {
      final phone = await openAt(tester, '/mind/time', server.answers);
      expect(onClock('Telefon'), findsOneWidget);
      await ask(tester);
      expect(find.descendant(of: dialog, matching: find.text(t('time.forget.title'))), findsOneWidget);
      // This phone does not read its use, so nothing is said of it.
      expect(find.descendant(of: dialog, matching: find.text(t('time.forget.body'))), findsOneWidget);
      // Somebody who changes their mind removes nothing.
      await tap(tester, find.descendant(of: dialog, matching: find.text(t('common.cancel'))));
      expect(server.forgotten, 0);
      expect(dialog, findsNothing);

      await ask(tester);
      server.asked.clear();
      await confirmIt(tester);
      expect(server.forgotten, 1);
      expect(find.text('Usunięto czas z telefonu z 3 dni'), findsOneWidget);
      // What was known is asked for again, and the phone is gone from the day and from the days.
      expect(server.asked, contains(today));
      expect(onClock('Telefon'), findsNothing);
      expect(onClock('Kodowanie: baseline'), findsOneWidget);
      expect(inCard(t('time.screen.title'), find.text('Ten telefon może wysyłać czas przed ekranem. Włączysz to w Ustawieniach.')), findsOneWidget);
      expect(find.byType(Segments<TrendKind>), findsNothing);
      await close(tester, phone);
    });

    testWidgets('says so when there was nothing to remove', (tester) async {
      server.removes = 0;
      final phone = await openAt(tester, '/mind/time', server.answers);
      await ask(tester);
      await confirmIt(tester);
      expect(find.text(t('time.forget.none')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('on a phone that still reads its use says that its days come back, and does not send them again at once', (tester) async {
      final phone = await openAt(tester, '/', server.answers);
      final warsaw = zoneNamed('Europe/Warsaw');
      final (began, ended) = (momentOf(yesterday, '08:00', warsaw), momentOf(yesterday, '08:30', warsaw));
      phone.usage
        ..events = [
          (began, UsageKind.screenOn, ofPhone),
          (began, UsageKind.lockHidden, ofPhone),
          (began, UsageKind.resumed, 'com.example.reader/.Pages'),
          (ended, UsageKind.paused, 'com.example.reader/.Pages'),
          (ended, UsageKind.lockShown, ofPhone),
          (ended, UsageKind.screenOff, ofPhone),
        ]
        ..allows = true;
      await tester.runAsync(() => phone.container.read(deviceProvider).setScreen(on: true));
      phone.container.read(routerProvider).go('/mind/time');
      await settle(tester);
      // Opening the page sent what this phone knows, so that the day on the screen has it.
      expect(server.got, hasLength(1));

      await ask(tester);
      expect(find.descendant(of: dialog, matching: find.text('${t('time.forget.body')} W tym telefonie wysyłanie jest teraz włączone.')), findsOneWidget);
      await confirmIt(tester);
      expect((server.forgotten, server.got.length), (1, 1));
      expect(find.text('Usunięto czas z telefonu z 3 dni'), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('that fails is said, and the day stays as it was', (tester) async {
      final phone = await openAt(tester, '/mind/time', {
        ...server.answers,
        'DELETE /api/v1/screen': (http.Request _) => FakeServer.problem(500, 'internal_error'),
      });
      await ask(tester);
      await confirmIt(tester);
      expect(find.text(t('errors.internal_error')), findsOneWidget);
      expect(onClock('Telefon'), findsOneWidget);
      await close(tester, phone);
    });
  });

  group('the first screen and the way here', () {
    final card = find.byType(TimeTodayCard);
    Finder inToday(Finder what) => find.descendant(of: card, matching: what);

    testWidgets('the first screen says the time on the phone and coding so far, after the steps, and leads to the page', (tester) async {
      const strap = 'baseline.strap.5AG0000001';
      server.nights
        ..others = [
          const Tracker(
            id: strap,
            name: 'WHOOP 5.0',
            hasKey: false,
            nights: 0,
            lastNight: null,
            syncedAt: NightServer.at,
            main: true,
            measures: [Signal.steps],
            mainFor: [Signal.steps],
            joinedTo: null,
          ),
        ]
        ..counted = [
          StepDay(
            date: today,
            total: 640,
            steps: [for (var hour = 0; hour < 24; hour++) hour == 9 ? 640 : null],
            trackers: [for (var hour = 0; hour < 24; hour++) hour == 9 ? strap : null],
            sources: const [StepSource(tracker: strap, total: 640)],
          ),
        ];
      final phone = await openAt(tester, '/', server.answers);
      expect(inToday(find.text(t('time.title'))), findsOneWidget);
      // Today is not over, so each says up to when it was read. Nothing is said about how much it is.
      expect(inToday(find.text('Telefon: 2 h 40 min · stan na 14:02\nKodowanie: 4 h 25 min · stan na 13:00')), findsOneWidget);
      final steps = find.ancestor(of: find.text('${t('signals.steps.title')}: 640'), matching: find.byType(AppCard));
      expect(tester.getRect(card).top, greaterThanOrEqualTo(tester.getRect(steps).bottom));
      expect(tester.getRect(card).bottom, lessThanOrEqualTo(tester.getRect(find.byType(PlanTodayCard)).top));

      await tester.ensureVisible(inToday(find.text(t('time.open'))));
      expect(find.bySemanticsLabel(t('time.openLabel')), findsOneWidget);
      await tap(tester, inToday(find.text(t('time.open'))));
      expect(find.byType(TimePage), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('the first screen has no card for somebody with neither the phone nor coding', (tester) async {
      server.days.clear();
      final phone = await openAt(tester, '/', server.answers);
      expect(server.asked, contains(today));
      expect(card, findsOneWidget);
      expect(inToday(find.byType(AppCard)), findsNothing);
      await close(tester, phone);
    });

    testWidgets('the first screen follows days that the settings had read from WakaTime anew, without being opened again', (tester) async {
      final phone = await openAt(tester, '/', server.answers);
      expect(inToday(find.textContaining('stan na 13:00')), findsOneWidget);
      // Meanwhile the editor went on for an hour, and the card in the settings has today read again.
      server.days[today] = _day(
        today,
        screen: _screen(until: _sec('14:02')),
        coding: _coding(until: _sec('14:00')),
      );
      final asked = server.asked.where((date) => date == today).length;
      await tester.runAsync(() => phone.container.read(codingProvider).refresh());
      await settle(tester);
      expect(server.asked.where((date) => date == today), hasLength(asked + 1));
      expect(inToday(find.textContaining('stan na 14:00')), findsOneWidget);
      expect(inToday(find.textContaining('stan na 13:00')), findsNothing);
      await close(tester, phone);
    });

    testWidgets('what this phone knows of today goes to the server before it is asked about today, and once', (tester) async {
      tester.view.physicalSize = const Size(1080, 6000);
      tester.view.devicePixelRatio = 2.625;
      addTearDown(tester.view.reset);
      final phone = (await tester.runAsync(() => Phone.start(server.answers)))!;
      final warsaw = zoneNamed('Europe/Warsaw');
      final (began, ended) = (momentOf(yesterday, '08:00', warsaw), momentOf(yesterday, '08:30', warsaw));
      phone.usage
        ..events = [
          (began, UsageKind.screenOn, ofPhone),
          (began, UsageKind.lockHidden, ofPhone),
          (ended, UsageKind.lockShown, ofPhone),
          (ended, UsageKind.screenOff, ofPhone),
        ]
        ..allows = true;
      await tester.runAsync(() => phone.container.read(deviceProvider).setScreen(on: true));
      await tester.pumpWidget(phone.app);
      await settle(tester);
      final log = phone.server.log.toList();
      expect(log, contains('GET /api/v1/time/$today'));
      expect(log.indexOf('PUT /api/v1/screen'), inInclusiveRange(0, log.indexOf('GET /api/v1/time/$today') - 1));
      // The app sends it when it opens anyway: the two are one sending.
      expect(server.got, hasLength(1));
      await close(tester, phone);
    });

    testWidgets('the page about the head leads here', (tester) async {
      final phone = await openAt(tester, '/mind', server.answers);
      final entry = find.byType(TimeEntryCard);
      expect(find.descendant(of: entry, matching: find.text(t('time.about'))), findsOneWidget);
      await tester.ensureVisible(find.descendant(of: entry, matching: find.text(t('time.open'))));
      await tap(tester, find.descendant(of: entry, matching: find.text(t('time.open'))));
      expect(find.byType(TimePage), findsOneWidget);
      expect(find.text(t('time.lead')), findsOneWidget);
      await close(tester, phone);
    });
  });

  group('a server from before there was any of this', () {
    /// Away to another screen of the phone, and back to the app.
    Future<void> comeBack(WidgetTester tester) async {
      for (final state in [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]) {
        tester.binding.handleAppLifecycleStateChanged(state);
      }
      await settle(tester);
    }

    testWidgets('has no card, no way to the page and no error, and is asked once', (tester) async {
      server.older = true;
      final phone = await openAt(tester, '/', server.answers);
      Iterable<String> asked() => phone.server.log.where((line) => line.startsWith('GET /api/v1/time') || line.startsWith('GET /api/v1/coding'));
      expect(asked(), ['GET /api/v1/time/$today']);
      expect(find.descendant(of: find.byType(TimeTodayCard), matching: find.byType(AppCard)), findsNothing);
      expect(find.text(t('time.title')), findsNothing);

      // Not again when the person comes back, nor on the page that would lead there.
      await comeBack(tester);
      phone.container.read(routerProvider).go('/mind');
      await settle(tester);
      expect(find.text(t('mind.title')), findsWidgets);
      expect(find.descendant(of: find.byType(TimeEntryCard), matching: find.byType(AppCard)), findsNothing);
      expect(find.text(t('time.about')), findsNothing);
      expect(asked(), hasLength(1));
      for (final words in [t('time.failedTitle'), t('errors.not_found'), t('errors.unknown')]) {
        expect(find.text(words), findsNothing, reason: words);
      }

      // Nothing leads to the page. Opened by its address, it says that there is nothing there, and asks for nothing.
      phone.container.read(routerProvider).go('/mind/time');
      await settle(tester);
      expect(find.text(t('errors.not_found')), findsOneWidget);
      expect(find.text(t('time.forget.open')), findsNothing);
      expect(timeline, findsNothing);
      expect(asked(), hasLength(1));
      await close(tester, phone);
    });
  });
}
