/// The page about sleep: one night on the clock with its pulse, its numbers next to what is usual for
/// the person, the sleep score the server gave it, and the nights before it as charts. Nothing here
/// is a mark of the person.
library;

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/reloading.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/night_charts.dart';
import 'package:baseline/domain/night_detail.dart';
import 'package:baseline/domain/nights.dart';
import 'package:baseline/domain/scores.dart';
import 'package:baseline/features/nights/nights_store.dart';
import 'package:baseline/features/progress/level_card.dart';
import 'package:baseline/features/progress/progress_page.dart';
import 'package:baseline/features/scores/sleep_score_card.dart';
import 'package:baseline/i18n/day_names.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/chart_parts.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:baseline/widgets/line_chart.dart';
import 'package:baseline/widgets/night_bars.dart';
import 'package:baseline/widgets/night_chart.dart';
import 'package:baseline/widgets/night_stages.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:timezone/timezone.dart' as tz;

import 'support/app.dart';
import 'support/night_server.dart';

/// A strap this app reads by itself, whose nights it works out, and one whose app does that.
const _strap = 'baseline.strap.5AG0000001';
const _edge = 'wtf.openstrap.openstrap_edge';

/// A night that ended on a day: from eleven to seven by the clock in Warsaw.
Json _stored(LocalDate date, {int asleepMin = 420, String tracker = _strap, String? stages, bool told = true}) {
  final zone = zoneNamed('Europe/Warsaw');
  return {
    'date': date,
    'startedAt': momentOf(addDays(date, -1), '23:00', zone).toIso8601String(),
    'endedAt': momentOf(date, '07:00', zone).toIso8601String(),
    'asleepMin': asleepMin,
    'deepMin': told ? 80 : null,
    'remMin': told ? 97 : null,
    'lightMin': told ? asleepMin - 177 : null,
    'restingHr': 52.4,
    'hrvMs': 64.2,
    'breathsPerMin': 14.06,
    'stages': stages,
    'tracker': tracker,
    'updatedAt': NightServer.at,
  };
}

/// Words that would grade the person. No screen about sleep says them.
const _marks = ['dług snu', 'Dług snu', 'za mało', 'Za mało', 'źle', 'Źle'];

/// A timeline from its stretches, each a letter and its minutes.
String _timeline(List<(String, int)> stretches) => [for (final (stage, minutes) in stretches) stage * (minutes * 60 ~/ stageSec)].join();

/// Eight hours: ten minutes before sleep, light and a long deep sleep from midnight, six minutes awake
/// in the small hours and three more later on, and half an hour awake before getting up.
final _night = _timeline([('a', 10), ('l', 50), ('d', 200), ('a', 6), ('r', 100), ('l', 60), ('a', 3), ('l', 21), ('a', 30)]);

/// The pulse of that night in pieces of five minutes: 54 beats and 61 ms until three, and more beats after.
NightHeart _heart(Json night) => NightHeart(
  startedAt: night['startedAt'] as String,
  everyMin: 5,
  beats: [for (var piece = 0; piece < 96; piece++) piece < 48 ? 54 : 60 + piece % 5],
  hrv: [for (var piece = 0; piece < 96; piece++) piece < 48 ? 61 : (piece % 4 == 0 ? null : 60 + piece % 7)],
);

/// The page with what [fill] put on the server, on a screen tall enough for all of it.
Future<Phone> _open(WidgetTester tester, NightServer server, void Function(LocalDate today) fill) async {
  final phone = await openAt(tester, '/mind', server.answers);
  tester.view.physicalSize = const Size(1080, 14000);
  fill(phone.container.read(sessionProvider).today());
  phone.container.read(routerProvider).go('/mind/sleep');
  await settle(tester);
  await settle(tester);
  return phone;
}

/// The nights of [tracker] on the days counted back from today, from [from] to [to].
Map<LocalDate, Json> _nights(LocalDate today, int from, int to, {String tracker = _strap, int? lastAsleepMin}) => {
  for (var ago = from; ago >= to; ago--)
    addDays(today, -ago): _stored(addDays(today, -ago), tracker: tracker, asleepMin: ago == 0 ? lastAsleepMin ?? 420 : 420),
};

/// What somebody who hears the screen is told of one number: its name, the number, and what is usual.
String _figure(String name, String value, [String? usual]) => [
  t('nights.metrics.$name'),
  value,
  if (usual != null) t('nights.usual', {'range': usual}),
].join('\n');

/// What a chart says about the moment or the bar that was pointed at.
Finder _said(String words) => find.descendant(of: find.byType(ChartReadout), matching: find.text(words));
Finder _saidLike(Pattern words) => find.descendant(of: find.byType(ChartReadout), matching: find.textContaining(words));
Finder _inside(Finder chart, Finder what) => find.descendant(of: chart, matching: what);
Finder _tableOf(Finder chart) => _inside(chart, find.widgetWithText(Btn, t('chart.showTable')));

/// Draws a finger along a chart from its left side until the chart says [words], and lifts it there.
Future<Offset> _drawTo(WidgetTester tester, Finder chart, String words) async {
  final box = tester.getRect(chart);
  var at = box.topLeft + const Offset(1, 40);
  final finger = await tester.startGesture(at);
  while (at.dx < box.right - 3 && _said(words).evaluate().isEmpty) {
    at += const Offset(3, 0);
    await finger.moveTo(at);
    await tester.pump();
  }
  await finger.up();
  await tester.pump();
  return at;
}

void main() {
  setUpAll(prepare);

  group('one night', () {
    testWidgets('is drawn on the clock with its pulse, and says what was measured at a moment', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) {
        server.nights[_strap] = _nights(today, 12, 0, lastAsleepMin: 431);
        server.nights[_strap]![today]!['stages'] = _night;
        server.nightHearts[today] = _heart(server.nights[_strap]![today]!);
      });
      final today = phone.container.read(sessionProvider).today();
      expect(server.looked, [today]);

      final night = find.byType(NightChart);
      final chart = tester.widget<NightChart>(night);
      expect((chart.stages, chart.heart!.beats.length, chart.timeZone), (_night, 96, 'Europe/Warsaw'));
      expect(find.bySemanticsLabel('${t('nights.chart.title')}, ${weekdayDayMonth(today, today: today)}'), findsOneWidget);
      // What the rows and the colours stand for. Nothing is missing in this night.
      final keys = _inside(night, find.byType(ChartKey));
      expect([for (final key in tester.widgetList<ChartKey>(keys)) key.label], [for (final stage in stageKeys) t('nights.stages.${stage.name}')]);
      expect(find.textContaining('nic nie zapisano'), findsNothing);
      expect(find.text(t('nights.chart.noStages')), findsNothing);
      // Worked out by this app: the chart shows the likeliest stage, and the minutes add up how likely each was.
      expect(find.text(t('nights.chart.own')), findsOneWidget);

      // A finger drawn along the night: first awake, then light sleep, and deep sleep from midnight.
      expect(find.byType(ChartReadout), findsNothing);
      final at = await _drawTo(tester, night, t('nights.stages.deep'));
      expect(_said(t('nights.stages.deep')), findsOneWidget);
      expect(_said('${t('nights.short.restingHr')}: 54/min'), findsOneWidget);
      expect(_said('${t('nights.short.hrv')}: 61 ms'), findsOneWidget);
      expect(_saidLike(RegExp(r'^00:0\d$')), findsOneWidget);
      // On to the dreams of the small hours: by then the pulse is another.
      await _drawTo(tester, night, t('nights.stages.rem'));
      expect(_saidLike(RegExp(r'^03:[23]\d$')), findsOneWidget);
      expect(_said('${t('nights.short.restingHr')}: 54/min'), findsNothing);
      expect(_saidLike('${t('nights.short.restingHr')}: 6'), findsOneWidget);
      // A tap elsewhere moves the numbers there, and a second tap on the same moment puts them away.
      await tester.tapAt(at);
      await tester.pump();
      expect(_said(t('nights.stages.deep')), findsOneWidget);
      await tester.tapAt(at);
      await tester.pump();
      expect(find.byType(ChartReadout), findsNothing);

      // The same as tables: the stretches of the night, and the pulse by the half hour.
      await tap(tester, _tableOf(night));
      for (final cell in ['23:00–23:10', '10 min', '00:00–03:20', '3 h 20 min', '03:20–03:26', '6 min', '23:00–23:30', '54', '61']) {
        expect(_inside(night, find.text(cell)), findsWidgets, reason: cell);
      }
      expect(_inside(night, find.text(t('nights.chart.stage'))), findsOneWidget);
      expect(_inside(night, find.widgetWithText(Btn, t('chart.hideTable'))), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('says its ten numbers in words, each next to what is usual for the person', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) {
        server.nights[_edge] = _nights(today, 12, 0, tracker: _edge, lastAsleepMin: 431);
        server.nights[_edge]![today]!['stages'] = _night;
        server.nightHearts[today] = _heart(server.nights[_edge]![today]!);
      });
      // Waking up is counted on the timeline and the mean pulse from the pulse: neither is in the list of nights, so nothing is usual for them.
      final figures = [
        _figure('fellAsleep', '23:00', '23:00'),
        _figure('wokeUp', '07:00', '07:00'),
        _figure('asleep', '7 h 11 min', '7\u00A0h'),
        _figure('awake', '49 min', '1\u00A0h'),
        _figure('share', '90%', '88%'),
        _figure('awakenings', '1'),
        _figure('restingHr', '52/min', '52/min'),
        _figure('meanHr', '58/min'),
        _figure('hrv', '64 ms', '64\u00A0ms'),
        _figure('breaths', '14,1/min', '14,1/min'),
      ];
      for (final figure in figures) {
        expect(find.bySemanticsLabel(figure), findsOneWidget, reason: figure);
      }
      // Two in a row, in this order.
      final places = [for (final figure in figures) tester.getTopLeft(find.bySemanticsLabel(figure))];
      for (final (index, place) in places.indexed.skip(1)) {
        final before = places[index - 1];
        expect(index.isOdd ? (place.dy == before.dy && place.dx > before.dx) : place.dy > before.dy, isTrue, reason: figures[index]);
      }
      expect(find.text('${t('nights.usualNote')} ${t('nights.shareNote')}'), findsOneWidget);

      // The stages as parts of the night, with their minutes, their share and what is usual.
      final parts = tester.widget<NightStages>(find.byType(NightStages)).parts;
      expect(
        [for (final part in parts) (part.stage, part.minutes, part.usual)],
        [
          (Stage.awake, 49, '1\u00A0h'),
          (Stage.rem, 97, '1\u00A0h\u00A037\u00A0min'),
          (Stage.light, 254, '4\u00A0h\u00A03\u00A0min'),
          (Stage.deep, 80, '1\u00A0h\u00A020\u00A0min'),
        ],
      );
      for (final words in ['4 h 14 min', '53%', '20%', '17%', '10%']) {
        expect(_inside(find.byType(NightStages), find.text(words)), findsWidgets, reason: words);
      }
      expect(find.text(t('nights.stageShares')), findsOneWidget);
      // The app of this strap worked the stages out, not this one.
      expect(find.text(t('nights.chart.own')), findsNothing);
      // Nothing on the page is a mark of the person: no debt of sleep, and no word for too little or for badly.
      for (final word in _marks) {
        expect(_inside(find.byType(PageBody), find.textContaining(word)), findsNothing, reason: word);
      }
      await close(tester, phone);
    });

    testWidgets('with too few nights before it says when there will be something usual', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) => server.nights[_edge] = _nights(today, 3, 0, tracker: _edge, lastAsleepMin: 431));
      expect(find.bySemanticsLabel(_figure('asleep', '7 h 11 min')), findsOneWidget);
      expect(find.text('${t('nights.usualLater', {'n': usualMinNights})} ${t('nights.shareNote')}'), findsOneWidget);
      expect(find.textContaining('Zwykle '), findsNothing);
      await close(tester, phone);
    });

    testWidgets('without a timeline is shown without a chart, and says why', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) => server.nights[_edge] = _nights(today, 12, 0, tracker: _edge, lastAsleepMin: 431));
      final today = phone.container.read(sessionProvider).today();
      expect(server.looked, [today]);
      expect(find.byType(NightChart), findsNothing);
      expect(find.text(t('nights.chart.noStages')), findsOneWidget);
      // Eight numbers: nothing says how often the person woke up, or what the pulse was through the night.
      expect(find.bySemanticsLabel(_figure('asleep', '7 h 11 min', '7\u00A0h')), findsOneWidget);
      expect(find.text(t('nights.metrics.awakenings')), findsNothing);
      expect(find.text(t('nights.metrics.meanHr')), findsNothing);
      expect(find.byType(NightStages), findsOneWidget);

      // With the pulse of the night and no stages, the pulse is drawn alone.
      server.nightHearts[today] = _heart(server.nights[_edge]![today]!);
      phone.container.read(resumedProvider.notifier).state++;
      await settle(tester);
      final chart = tester.widget<NightChart>(find.byType(NightChart));
      expect((chart.stages, chart.heart!.beats.length), (null, 96));
      expect(_inside(find.byType(NightChart), find.byType(ChartKey)), findsNothing);
      expect(find.text(t('nights.chart.noStages')), findsOneWidget);
      expect(find.bySemanticsLabel(_figure('meanHr', '58/min')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('of a tracker that told only some stages shows those, without parts of the night', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) {
        server.nights[_edge] = _nights(today, 3, 0, tracker: _edge);
        server.nights[_edge]![today]!['remMin'] = null;
      });
      expect(find.byType(NightStages), findsNothing);
      expect(find.text(t('nights.stagesTitle')), findsOneWidget);
      expect(find.text('1 h 20 min'), findsOneWidget);
      expect(find.text('4 h 3 min'), findsOneWidget);
      expect(find.text(t('nights.stageShares')), findsNothing);
      await close(tester, phone);
    });

    testWidgets('with a stretch nobody wrote down says how long it was', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) {
        server.nights[_strap] = _nights(today, 12, 0);
        server.nights[_strap]![today]!['stages'] = _timeline([('l', 150), ('-', 47), ('d', 100), ('l', 183)]);
      });
      final night = find.byType(NightChart);
      expect(find.text(t('nights.chart.gap', {'time': '47 min'})), findsOneWidget);
      final keys = _inside(night, find.byType(ChartKey));
      expect(tester.widgetList<ChartKey>(keys).last.label, t('nights.stages.missing'));
      // Pointed at, it says so, and names no stage.
      await _drawTo(tester, night, t('nights.stages.missing'));
      expect(_said(t('nights.stages.missing')), findsOneWidget);
      expect(_saidLike(RegExp(r'^01:3\d$')), findsOneWidget);
      await tap(tester, _tableOf(night));
      expect(_inside(night, find.text('47 min')), findsOneWidget);
      expect(_inside(night, find.text('01:30–02:17')), findsOneWidget);

      // A timeline that stops before the night does is missing from there to the end.
      final today = phone.container.read(sessionProvider).today();
      server.nights[_strap]![today] = {
        ...server.nights[_strap]![today]!,
        'stages': _timeline([('l', 400)]),
        'updatedAt': '2026-12-18T09:00:00.000Z',
      };
      await begin(tester, phone.container.read(nightsProvider).load);
      await settle(tester);
      expect(tester.widgetList<ChartKey>(keys).last.label, t('nights.stages.missing'));
      // It is another night than before, so its table is to be opened anew.
      await tap(tester, _tableOf(night));
      expect(_inside(night, find.text('05:40–07:00')), findsOneWidget);
      expect(_inside(night, find.text('1 h 20 min')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('an older server that knows no night by its day leaves the page as it was', (tester) async {
      final server = NightServer()..older = true;
      final phone = await _open(tester, server, (today) => server.nights[_edge] = _nights(today, 12, 0, tracker: _edge, lastAsleepMin: 431));
      final today = phone.container.read(sessionProvider).today();
      expect(server.looked, [today]);
      expect(find.byType(NightChart), findsNothing);
      expect(find.text(t('nights.chart.noStages')), findsNothing);
      expect(find.text(t('errors.network')), findsNothing);
      expect(find.bySemanticsLabel(_figure('asleep', '7 h 11 min', '7\u00A0h')), findsOneWidget);
      expect(find.byType(NightStages), findsOneWidget);
      expect(find.byType(LineChart), findsOneWidget);
      expect(find.byType(NightBars), findsNWidgets(2));
      // It is not asked about every night that is looked at.
      await tap(tester, find.byTooltip(t('nights.previous')));
      await tap(tester, find.byTooltip(t('nights.previous')));
      expect(server.looked, [today]);
      expect(find.text(capitalised(weekdayDayMonth(addDays(today, -2), today: today))), findsOneWidget);

      // Without a connection the same: the night as the phone had it, and no chart.
      server.older = false;
      phone.server.online = false;
      phone.container.read(resumedProvider.notifier).state++;
      await settle(tester);
      expect(find.byType(NightChart), findsNothing);
      expect(find.text(capitalised(weekdayDayMonth(addDays(today, -2), today: today))), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('is asked for when it comes on the screen, kept while the app is open, and asked for again on coming back', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) {
        server.nights[_strap] = _nights(today, 12, 0);
        for (final ago in [0, 1]) {
          server.nights[_strap]![addDays(today, -ago)]!['stages'] = _night;
        }
      });
      final today = phone.container.read(sessionProvider).today();
      final store = phone.container.read(nightsProvider);
      expect(server.looked, [today]);
      await tap(tester, find.byTooltip(t('nights.previous')));
      expect(server.looked, [today, addDays(today, -1)]);
      expect(find.byType(NightChart), findsOneWidget);
      // What was looked at is there at once, while the server is asked whether it knows more by now.
      await tester.tap(find.byTooltip(t('nights.next')));
      await tester.pump();
      expect(find.byType(NightChart), findsOneWidget);
      expect(store.detailOf(today)?.stages, _night);
      await settle(tester);
      expect(server.looked, [today, addDays(today, -1), today]);

      // The pulse of a night may reach the server after the night: coming back to the app asks again.
      server.nightHearts[today] = _heart(server.nights[_strap]![today]!);
      phone.container.read(resumedProvider.notifier).state++;
      await settle(tester);
      expect(server.looked, [today, addDays(today, -1), today, today]);
      expect(tester.widget<NightChart>(find.byType(NightChart)).heart, isNotNull);

      // Measured anew, the night is another: its timeline is asked for again.
      server.nights[_strap]![today] = {
        ..._stored(today, asleepMin: 400),
        'stages': _timeline([('l', 480)]),
        'updatedAt': '2026-12-18T09:00:00.000Z',
      };
      await begin(tester, store.load);
      await settle(tester);
      expect(server.looked, [today, addDays(today, -1), today, today, today]);
      expect(tester.widget<NightChart>(find.byType(NightChart)).stages, _timeline([('l', 480)]));
      expect(find.bySemanticsLabel(_figure('asleep', '6 h 40 min', '7\u00A0h')), findsOneWidget);

      // Nothing of it is kept on the phone: a new start of the app knows no timeline.
      await tester.pumpWidget(const SizedBox());
      final again = await tester.runAsync(() async {
        await phone.restart();
        final again = phone.container.read(nightsProvider);
        await again.load();
        return again;
      });
      expect(again!.nightOf(today)?.asleepMin, 400);
      expect(again.detailOf(today), isNull);
      await close(tester, phone);
    });

    testWidgets('read by this phone keeps its timeline while the server is asked for the nights again', (tester) async {
      final server = NightServer();
      final phone = await openAt(tester, '/mind', server.answers);
      final today = phone.container.read(sessionProvider).today();
      final store = phone.container.read(nightsProvider);
      final zone = zoneNamed('Europe/Warsaw');
      final (start, end) = (momentOf(addDays(today, -1), '23:00', zone), momentOf(today, '07:00', zone));
      phone.health
        ..allows = true
        ..records = HealthRecords(
          sleep: [
            SleepSession(
              source: _edge,
              start: start,
              end: end,
              offset: tz.TZDateTime.from(end, zone).timeZoneOffset,
              modified: end,
              stages: [
                (stage: SleepStage.light, start: start, end: start.add(const Duration(hours: 5))),
                (stage: SleepStage.deep, start: start.add(const Duration(hours: 5)), end: end),
              ],
            ),
          ],
          apps: const {_edge: 'Edge'},
        );
      await tester.runAsync(() => phone.container.read(deviceProvider).setHealth(on: true));
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      await settle(tester);
      // The phone sent the night with its timeline, and the server gave it back when asked about the day.
      final timeline = _timeline([('l', 300), ('d', 180)]);
      expect(server.nights[_edge]![today]!['stages'], timeline);
      expect(server.looked, [today]);
      expect(tester.widget<NightChart>(find.byType(NightChart)).stages, timeline);

      // Asked again, the phone shows what it read itself until the server answers: the same night all along, and its timeline stays.
      await begin(tester, store.load);
      await settle(tester);
      expect(tester.widget<NightChart>(find.byType(NightChart)).stages, timeline);
      expect(server.looked, [today]);
      // Without a connection the night is the one the phone read, and its timeline is the one that was looked at.
      phone.server.online = false;
      await begin(tester, store.load);
      await settle(tester);
      expect(store.saidByServer(store.nightOf(today)!), isFalse);
      expect(tester.widget<NightChart>(find.byType(NightChart)).stages, timeline);
      // Such a night is not asked about, even with a connection: a server that does not have it yet
      // would say what a server from before says about every night.
      phone.server.online = true;
      await begin(tester, () async => expect(await store.loadDetail(today), isTrue));
      await settle(tester);
      expect(server.looked, [today]);
      await close(tester, phone);
    });
  });

  group('many nights', () {
    testWidgets('the week that ends on the night stands next to the four before it, and seven numbers can be drawn', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) => server.nights[_strap] = _nights(today, 44, 0, lastAsleepMin: 431));
      expect(find.text(t('nights.lately', {'lately': '7\u00A0h\u00A02\u00A0min', 'n': 7, 'before': '7\u00A0h', 'm': 28})), findsOneWidget);
      // All seven are in sight: what is said of the whole night in one row, and the parts of the night in another.
      List<Segments<NightNumber>> rows() => tester.widgetList<Segments<NightNumber>>(find.byType(Segments<NightNumber>)).toList();
      expect([for (final row in rows()) row.options.keys.toList()], [nightMetrics, chartMetrics.sublist(nightMetrics.length)]);
      expect([for (final row in rows()) ...row.options.values], [for (final metric in chartMetrics) t('nights.short.${metric.name}')]);
      LineChart chart() => tester.widget<LineChart>(find.byType(LineChart));
      expect((chart().unit, chart().series.single.points.last.value), ('h', 7.2));

      for (final (metric, unit, value) in [
        (NightNumber.awake, 'min', 49),
        (NightNumber.deep, 'min', 80),
        (NightNumber.rem, 'min', 97),
        (NightNumber.restingHr, '/min', 52.4),
      ]) {
        await tap(tester, _inside(find.byType(Segments<NightNumber>), find.text(t('nights.short.${metric.name}'))));
        expect((chart().label, chart().unit, chart().series.single.points.last.value), (t('nights.metrics.${metric.name}'), unit, value), reason: metric.name);
        expect([for (final row in rows()) row.value], [metric, metric]);
      }
      // One tracker has one line: nothing has to be said about whose nights the bars are.
      expect(find.textContaining('Słupki pokazują tylko'), findsNothing);
      await close(tester, phone);
    });

    testWidgets('a tracker that measures no stages is asked for none', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) {
        server.nights[_edge] = {for (var ago = 12; ago >= 0; ago--) addDays(today, -ago): _stored(addDays(today, -ago), tracker: _edge, told: false)};
      });
      final rows = tester.widgetList<Segments<NightNumber>>(find.byType(Segments<NightNumber>)).toList();
      expect(
        [for (final row in rows) row.options.keys.toList()],
        [
          nightMetrics,
          [NightNumber.awake],
        ],
      );
      // No bars of stages, and the hours of sleep all the same.
      final bars = tester.widget<NightBars>(find.byType(NightBars));
      expect((bars.kind, bars.bars.length), (BarsKind.hanging, 13));
      expect(find.text(t('nights.stagesTitle')), findsNothing);
      await close(tester, phone);
    });

    testWidgets('the bars are those of one line: of the night on the screen', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) {
        server.names[_strap] = 'WHOOP 5.0';
        server.names[_edge] = 'Edge';
        server.nights[_strap] = _nights(today, 40, 2);
        server.nights[_edge] = _nights(today, 1, 0, tracker: _edge);
      });
      final today = phone.container.read(sessionProvider).today();
      List<NightBars> bars() => tester.widgetList<NightBars>(find.byType(NightBars)).toList();

      // The last night is of the other strap, which has two nights: two bars, and no week to speak of.
      expect([for (final chart in bars()) (chart.kind, chart.bars.length)], [(BarsKind.stacked, 2), (BarsKind.hanging, 2)]);
      expect(find.text(t('nights.oneLine', {'name': 'Edge'})), findsOneWidget);
      expect(find.textContaining('Tydzień do tej nocy'), findsNothing);
      // The lines show both, each as its own.
      expect([for (final line in tester.widget<LineChart>(find.byType(LineChart)).series) (line.label, line.dashed)], [('WHOOP 5.0', false), ('Edge', true)]);
      expect(find.text(t('nights.severalLines')), findsOneWidget);

      // Two nights back the strap measured: its thirty days up to that night, and none of the other's.
      await tap(tester, find.byTooltip(t('nights.previous')));
      await tap(tester, find.byTooltip(t('nights.previous')));
      final (from, to) = (addDays(today, -31), addDays(today, -2));
      final (stages, hours) = (bars().first, bars().last);
      expect((stages.bars.length, stages.bars.first.date, stages.bars.last.date, stages.from, stages.to, stages.weekly), (30, from, to, from, to, false));
      expect((hours.bars.length, hours.bars.first.date, hours.bars.last.date, hours.from, hours.to), (30, from, to, from, to));
      expect(find.text(t('nights.oneLine', {'name': 'WHOOP 5.0'})), findsOneWidget);
      expect(find.text(t('nights.lately', {'lately': '7\u00A0h', 'n': 7, 'before': '7\u00A0h', 'm': 28})), findsOneWidget);

      // The stages stand on one another from deep sleep up, in hours, on an axis from nothing.
      expect([for (final part in stages.bars.last.parts) (part.low, part.high)], [(0, 80 / 60), (80 / 60, 323 / 60), (323 / 60, 7), (7, 8)]);
      expect((stages.axis.low, stages.axis.high), (0, 8));
      expect([for (final column in stages.columns) column.label], [for (final stage in stageKeys) t('nights.stages.${stage.name}')]);
      expect(find.text(t('nights.stageBars')), findsOneWidget);
      // The hours hang from falling asleep down to waking up, with what is usual for both behind them.
      expect((hours.bars.last.parts.single.low, hours.bars.last.parts.single.high), (660, 1140));
      expect(hours.bars.last.cells, ['23:00', '07:00']);
      expect([...hours.axis.ticks.map(hours.tickText)], ['22:00', '00:00', '02:00', '04:00', '06:00', '08:00']);
      expect(hours.bands, [(low: 660, high: 660), (low: 1140, high: 1140)]);
      expect(hours.bandsLabel, t('nights.hours.usual'));
      expect(find.text('${t('nights.hours.what')} ${t('nights.window')}'), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('a bar says what it stands for, and the same is there as a table', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) => server.nights[_strap] = _nights(today, 44, 0));
      final today = phone.container.read(sessionProvider).today();
      final (stages, hours) = (find.byType(NightBars).first, find.byType(NightBars).last);
      // A date under a chart has its year only when the chart spans two.
      final short = addDays(today, -29).substring(0, 4) == today.substring(0, 4) ? dayMonthShort : dayMonthYearShort;

      // The last bar, at the right end of the chart.
      Offset lastOf(Finder chart) => tester.getTopRight(chart) + const Offset(-15, 80);
      await tester.tapAt(lastOf(stages));
      await tester.pump();
      expect(_said(dayMonthYear(today)), findsOneWidget);
      for (final (stage, length) in [(Stage.awake, '1 h'), (Stage.rem, '1 h 37 min'), (Stage.light, '4 h 3 min'), (Stage.deep, '1 h 20 min')]) {
        expect(_said('${t('nights.stages.${stage.name}')}: $length'), findsOneWidget, reason: stage.name);
      }
      expect(tester.widget<NightBars>(stages).label, t('nights.stageBars'));
      // A finger drawn to the left comes to older nights, and a second tap on a bar puts the numbers away.
      await tester.dragFrom(lastOf(stages), const Offset(-120, 0));
      await tester.pump();
      expect(_said(dayMonthYear(today)), findsNothing);
      expect(_inside(stages, find.byType(ChartReadout)), findsOneWidget);
      await tester.tapAt(lastOf(stages));
      await tester.pump();
      expect(_said(dayMonthYear(today)), findsOneWidget);
      await tester.tapAt(lastOf(stages));
      await tester.pump();
      expect(find.byType(ChartReadout), findsNothing);

      await tester.tapAt(lastOf(hours));
      await tester.pump();
      expect(_said('${t('nights.metrics.fellAsleep')}: 23:00'), findsOneWidget);
      expect(_said('${t('nights.metrics.wokeUp')}: 07:00'), findsOneWidget);

      // As tables, the newest night first.
      List<String> cells(Finder chart, int count) => [
        for (final cell in tester.widgetList<ChartCell>(_inside(chart, find.byType(ChartCell))).take(count)) cell.text,
      ];
      await tap(tester, _tableOf(stages));
      expect(cells(stages, 10), [
        t('chart.date'),
        for (final stage in stageKeys) t('nights.stages.${stage.name}'),
        short(today),
        '1 h',
        '1 h 37 min',
        '4 h 3 min',
        '1 h 20 min',
      ]);
      await tap(tester, _tableOf(hours));
      expect(cells(hours, 6), [t('chart.date'), t('nights.metrics.fellAsleep'), t('nights.metrics.wokeUp'), short(today), '23:00', '07:00']);
      await close(tester, phone);
    });

    testWidgets('a long time is shown by the week, and the hours still night by night', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) => server.nights[_strap] = _nights(today, 200, 0));
      List<NightBars> bars() => tester.widgetList<NightBars>(find.byType(NightBars)).toList();
      expect((bars().first.weekly, bars().first.bars.length), (false, 30));
      expect(find.text(t('nights.window')), findsOneWidget);

      await tap(tester, _inside(find.byType(Segments<NightPeriod>), find.text(t('nights.periods.year'))));
      final (stages, hours) = (bars().first, bars().last);
      expect((stages.weekly, stages.from, stages.to), (true, null, null));
      expect(stages.bars.length, greaterThan(25));
      expect(find.text(t('nights.stageWeeks')), findsOneWidget);
      expect(find.text(t('nights.weeklyBars')), findsOneWidget);
      expect(stages.bars.every((bar) => DateTime.parse(bar.date).weekday == DateTime.monday), isTrue);
      expect((hours.weekly, hours.bars.length), (false, 30));
      expect(tester.widget<LineChart>(find.byType(LineChart)).weekly, isTrue);

      // Pointed at, a week says from which day it is.
      await tester.tapAt(tester.getTopRight(find.byType(NightBars).first) + const Offset(-15, 80));
      await tester.pump();
      expect(_said(t('chart.week', {'date': dayMonthYear(stages.bars.last.date)})), findsOneWidget);
      await close(tester, phone);
    });
  });

  group('the sleep score', () {
    final card = find.byType(SleepScoreCard);
    Finder inCard(Finder what) => find.descendant(of: card, matching: what);

    SleepScore score({
      int value = 82,
      LevelBand band = LevelBand.mid,
      int? regular = 74,
      SleepNeedFrom from = SleepNeedFrom.default_,
      int needMin = 480,
      String tracker = _edge,
    }) => SleepScore(score: value, band: band, hours: 88, regular: regular, steady: 67, asleepMin: 420, needMin: needMin, needFrom: from, tracker: tracker);
    ScoreDay day(LocalDate date, SleepScore sleep) =>
        ScoreDay(date: date, sleep: sleep, recovery: null, recoveryMissing: const [RecoveryMissing.nights], recoveryNights: 0, strain: null, stress: null);

    testWidgets('of the night has its three parts, what the hours go by, the nights before, and says that the formula is ours', (tester) async {
      final handle = tester.ensureSemantics();
      // The server has scores and aims from the start: the screens before this one ask too.
      final server = NightServer()
        ..scores = {}
        ..aims = [];
      late LocalDate today;
      final phone = await _open(tester, server, (day0) {
        today = day0;
        server.nights[_edge] = _nights(today, 12, 0, tracker: _edge);
        server.scores = {
          today: day(today, score()),
          addDays(today, -1): day(addDays(today, -1), score(value: 64, band: LevelBand.low)),
          addDays(today, -2): day(addDays(today, -2), score(value: 90, band: LevelBand.high)),
        };
      });
      expect(server.scoresAsked.last, (scoresFrom(today), today));
      for (final text in [
        t('scores.sleep.title'),
        t('scores.sleep.lead'),
        '82',
        t('scores.sleep.parts.hours'),
        '88',
        '7 h z 8 h',
        t('scores.sleep.parts.regular'),
        '74',
        t('scores.sleep.regularNote'),
        t('scores.sleep.parts.steady'),
        '67',
        // Seven hours asleep of the eight between falling asleep and getting up.
        t('scores.sleep.steadyNote', {'share': '88%'}),
        t('scores.sleep.needDefault'),
        t('scores.sleep.setAim'),
        t('scores.sleep.days.title'),
      ]) {
        expect(inCard(find.text(text)), findsOneWidget, reason: text);
      }
      expect(t('scores.sleep.lead'), contains('Wzór jest nasz'));
      // The word for the number stands under it, and once more under the bars of the nights.
      expect(inCard(find.text(t('scores.bands.sleep.mid'))), findsNWidgets(2));
      expect(find.bySemanticsLabel('Ocena snu: 82 na 100, średnia'), findsOneWidget);
      expect(inCard(find.byType(Meter)), findsNWidgets(3));
      // The card stands between the night and the nights before it.
      expect(tester.getRect(card).top, greaterThan(tester.getRect(find.byType(NightStages)).bottom));
      expect(tester.getRect(card).bottom, lessThan(tester.getRect(find.byType(LineChart)).top));

      // Night by night, a bar each on the whole scale, in three steps of one hue.
      final bars = tester.widget<NightBars>(inCard(find.byType(NightBars)));
      expect((bars.axis.low, bars.axis.high), (0, 100));
      expect(
        [for (final bar in bars.bars) (bar.date, bar.cells.single)],
        [(addDays(today, -2), '90, wysoka'), (addDays(today, -1), '64, niska'), (today, '82, średnia')],
      );
      expect(
        find.bySemanticsLabel(
          t('chart.summary', {
            'label': t('scores.sleep.days.label', {'n': scoreDays}),
            'from': dayMonthYear(scoresFrom(today)),
            'to': dayMonthYear(today),
          }),
        ),
        findsOneWidget,
      );

      await tap(tester, inCard(find.text(t('scores.sleep.evidence.title'))));
      for (final part in ['own', 'hours', 'regular', 'steady', 'stages', 'words']) {
        expect(inCard(find.text(t('scores.sleep.evidence.$part'))), findsOneWidget, reason: part);
      }
      final sources = content.scoreSources['sleep']!;
      expect(sources, isNotEmpty);
      for (final source in sources) {
        expect(inCard(find.text(source.citation)), findsOneWidget, reason: source.url);
      }
      // With all of it open the page still grades nobody.
      for (final word in _marks) {
        expect(_inside(find.byType(PageBody), find.textContaining(word)), findsNothing, reason: word);
      }

      // The aim of sleep is set next to the goals.
      await tap(tester, inCard(find.text(t('scores.sleep.setAim'))));
      expect(find.byType(ProgressPage), findsOneWidget);
      expect(tester.takeException(), isNull);
      handle.dispose();
      await close(tester, phone);
    });

    testWidgets('says when the regularity will be there, and that the hours go by the aim of the person', (tester) async {
      final server = NightServer()..scores = {};
      final phone = await _open(tester, server, (today) {
        server.nights[_edge] = _nights(today, 2, 0, tracker: _edge);
        server.scores = {today: day(today, score(regular: null, from: SleepNeedFrom.aim, needMin: 450))};
      });
      expect(inCard(find.text(t('scores.sleep.regularLater', {'n': regularMinNights}))), findsOneWidget);
      expect(t('scores.sleep.regularLater', {'n': regularMinNights}), contains('co najmniej 3 noce'));
      expect(inCard(find.text('7 h z 7 h 30 min')), findsOneWidget);
      expect(inCard(find.text(t('scores.sleep.needAim', {'hours': '7 h 30 min'}))), findsOneWidget);
      expect(inCard(find.text(t('scores.sleep.needDefault'))), findsNothing);
      expect(inCard(find.text(t('scores.sleep.setAim'))), findsNothing);
      // A part that cannot be told has no number and no bar.
      expect(inCard(find.byType(Meter)), findsNWidgets(2));
      await close(tester, phone);
    });

    testWidgets('is of the night that counts on its day: another night has no card', (tester) async {
      final server = NightServer()..scores = {};
      final phone = await _open(tester, server, (today) {
        server.nights[_edge] = _nights(today, 2, 0, tracker: _edge);
        server.scores = {today: day(today, score(tracker: _strap))};
      });
      expect(find.bySemanticsLabel(_figure('asleep', '7 h')), findsOneWidget);
      expect(inCard(find.byType(AppCard)), findsNothing);
      expect(find.text(t('scores.sleep.title')), findsNothing);
      await close(tester, phone);
    });

    testWidgets('with a server from before there were scores the page is as it was, and that server is asked once', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) => server.nights[_edge] = _nights(today, 12, 0, tracker: _edge));
      expect(find.bySemanticsLabel(_figure('asleep', '7 h', '7\u00A0h')), findsOneWidget);
      expect(find.text(t('scores.sleep.title')), findsNothing);
      expect(inCard(find.byType(AppCard)), findsNothing);
      expect(find.byType(NightBars), findsNWidgets(2));
      expect(server.scoresAsked, hasLength(1));
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });
  });

  group('the whole page', () {
    testWidgets('says how far the numbers can be trusted, with where that is from', (tester) async {
      final server = NightServer();
      final phone = await _open(tester, server, (today) => server.nights[_edge] = _nights(today, 12, 0, tracker: _edge));
      await tap(tester, find.text(t('nights.evidence.title')));
      expect(find.text('${t('nights.evidence.sleep')} ${t('nights.evidence.awake')}'), findsOneWidget);
      for (final part in ['stages', 'hrv', 'quality', 'regular', 'means', 'limits']) {
        expect(find.text(t('nights.evidence.$part')), findsOneWidget, reason: part);
      }
      for (final key in ['miller2022', 'chinoy2021', 'nunan2010', 'ohayon2017', 'sletten2023', 'leota2026']) {
        expect(find.text(content.source(key).citation), findsOneWidget, reason: key);
      }
      // No night here was worked out by this app.
      expect(find.text(t('nights.evidence.own')), findsNothing);
      await close(tester, phone);
    });

    testWidgets('is drawn in the dark as in the light, and with large letters on a narrow phone', (tester) async {
      final server = NightServer();
      final phone = await openAt(tester, '/mind', server.answers);
      tester.view.physicalSize = const Size(945, 24000);
      await tester.runAsync(() => phone.container.read(deviceProvider).setTheme(ThemeMode.dark));
      final today = phone.container.read(sessionProvider).today();
      server.names[_strap] = 'WHOOP 5.0';
      server.nights[_strap] = _nights(today, 44, 0);
      server.nights[_edge] = _nights(today, 60, 45, tracker: _edge);
      server.nights[_strap]![today]!['stages'] = _timeline([('a', 10), ('l', 140), ('-', 47), ('d', 100), ('r', 183)]);
      server.nightHearts[today] = _heart(server.nights[_strap]![today]!);
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      await settle(tester);
      // The letters grow on this page only: the one under it is not drawn.
      tester.platformDispatcher.textScaleFactorTestValue = 1.5;
      addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
      await tester.pump();

      expect(Theme.of(tester.element(find.byType(NightChart))).brightness, Brightness.dark);
      for (final chart in [NightChart, NightStages, LineChart]) {
        expect(find.byType(chart), findsOneWidget);
      }
      expect(find.byType(NightBars), findsNWidgets(2));
      // Everything that can be opened, open, and something pointed at in each chart.
      final charts = [find.byType(NightChart), find.byType(LineChart), find.byType(NightBars).first, find.byType(NightBars).last];
      for (final chart in charts) {
        await tester.tap(_tableOf(chart));
        await tester.pump();
        await tester.tapAt(tester.getTopLeft(chart) + Offset(tester.getSize(chart).width * 0.6, 40));
        await tester.pump();
      }
      expect(find.widgetWithText(Btn, t('chart.hideTable')), findsNWidgets(4));
      expect(find.byType(ChartReadout), findsNWidgets(3));
      await tap(tester, find.text(t('nights.evidence.title')));
      expect(find.text(t('nights.evidence.own')), findsOneWidget);
      expect(tester.takeException(), isNull);
      await close(tester, phone);
    });
  });
}
