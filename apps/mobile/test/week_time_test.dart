/// The part of the review of a week about the phone and coding.
library;

import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/assistant.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/features/assistant/week_page.dart';
import 'package:baseline/features/assistant/week_text.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';

const _state = AssistantState(
  available: true,
  enabled: true,
  allow: defaultAllow,
  model: 'claude-test',
  spentUsd: 0.12,
  budgetUsd: 5,
  weekly: AssistantWeekly(on: false, time: '08:00'),
);

const _headline = 'Tydzień z kilkoma zrobionymi rzeczami.';

/// The model wrote of nine hours a day. The page has the hours the app counted.
const _aboutTime = 'Telefon był w ręku 9 h dziennie, a kodowanie trzymało się zwykłych godzin.';

const _phone = WeekScreen(
  days: 6,
  perDayMin: 205,
  unlocksPerDay: 64,
  usual: WeekTimeRange(low: 150, high: 260),
  beforePerDayMin: 190,
  apps: [
    WeekTimeName(name: 'Signal', minutes: 320),
    WeekTimeName(name: 'Mapy', minutes: 45),
  ],
);

const _editor = WeekCoding(
  days: 5,
  minutes: 615,
  perDayMin: 123,
  usual: WeekTimeRange(low: 45, high: 85),
  beforePerDayMin: 96,
  projects: [WeekTimeName(name: 'baseline', minutes: 500)],
  focusMin: 240,
);

WeekTime _time(LocalDate monday, {WeekScreen? screen = _phone, WeekCoding? coding = _editor}) => WeekTime(
  days: [
    WeekTimeDay(date: monday, screenMin: 210, unlocks: 70, codingMin: 150, focusMin: 60),
    WeekTimeDay(date: addDays(monday, 1), screenMin: 195, unlocks: 58, codingMin: null, focusMin: null),
    WeekTimeDay(date: addDays(monday, 3), screenMin: null, unlocks: null, codingMin: 96, focusMin: null),
  ],
  screen: screen,
  coding: coding,
);

/// A week with tasks, and with the phone and coding when [time] is given. [words] is what the model
/// wrote about them.
WeekReview _review(LocalDate monday, {WeekTime? time, String? words}) => WeekReview(
  monday: monday,
  headline: _headline,
  overview: 'To był spokojny tydzień.',
  sections: const [WeekSection(area: WeekArea.plan, text: 'Zadania szły równo.')],
  good: const [],
  noticed: const [],
  suggestions: const [],
  time: words,
  facts: WeekFacts(
    from: monday,
    to: addDays(monday, 6),
    over: true,
    habits: null,
    tasks: const TaskFacts(done: 7, open: 2),
    training: null,
    weight: null,
    nutrition: null,
    sleep: null,
    steps: null,
    mood: null,
    journal: null,
    before: null,
    time: time,
  ),
  crisis: false,
  createdAt: '${addDays(monday, 7)}T07:02:00.000Z',
);

Map<String, Object?> _answers({Object? review}) => {
  'GET /api/v1/assistant': _state.toJson(),
  'GET /api/v1/assistant/conversations': const ConversationList(items: []).toJson(),
  'GET /api/v1/assistant/summaries': const AssistantSummaries(day: null, week: null).toJson(),
  'GET /api/v1/assistant/weeks': const WeekList(items: []).toJson(),
  'GET /api/v1/assistant/weeks/*': ?review,
};

LocalDate _lastMonday() => addDays(startOfIsoWeek(dateOf(DateTime.now())), -7);
String _tied(String text) => text.replaceAll(' ', '\u00A0');
Finder _onCard(Finder what) => find.descendant(of: find.byType(WeekTimeCard), matching: what);

void main() {
  setUpAll(prepare);

  group('the numbers', () {
    String said(WeekNumber number) => [
      number.key,
      number.value,
      if (number.aside case (:final kind, :final value)) '${kind.name} $value',
      ?number.before,
    ].join(' | ').replaceAll('\u00A0', ' ');

    test('minutes a day stand next to what is usual and to the week before, and the rest stands alone', () {
      final facts = _review('2026-12-14', time: _time('2026-12-14')).facts;
      expect(halvesOf(facts), [WeekHalf.screen, WeekHalf.coding]);
      expect(weekTimeNumbers(facts).map(said), [
        'screenPerDay | 3 h 25 min | usual 2 h 30 min – 4 h 20 min | 3 h 10 min',
        'unlocksPerDay | 64',
        'screenDays | 6',
        'codingPerDay | 2 h 3 min | usual 45 min – 1 h 25 min | 1 h 36 min',
        'codingTotal | 10 h 15 min',
        'focus | 4 h',
        'codingDays | 5',
      ]);
      // Only the dash of a range lets a line break: a number never ends a line with its unit on the next.
      expect(minutesRange(const WeekTimeRange(low: 45, high: 85)), '45\u00A0min – 1\u00A0h\u00A025\u00A0min');
      expect(minutesRange(const WeekTimeRange(low: 60, high: 60)), '1\u00A0h', reason: 'both ends read the same');
    });

    test('a half that is not there has no numbers, and neither has a week from before the app knew of them', () {
      const bare = WeekCoding(days: 2, minutes: 90, perDayMin: 45, usual: null, beforePerDayMin: null, projects: [], focusMin: null);
      final coding = _review('2026-12-14', time: _time('2026-12-14', screen: null, coding: bare)).facts;
      expect(halvesOf(coding), [WeekHalf.coding]);
      expect(weekTimeNumbers(coding).map(said), [
        'codingPerDay | 45 min',
        'codingTotal | 1 h 30 min',
        'codingDays | 2',
      ], reason: 'focus is not known without the phone');

      final before = _review('2026-12-14').facts;
      expect(halvesOf(before), isEmpty);
      expect(weekTimeNumbers(before), isEmpty);
      final neither = _review('2026-12-14', time: _time('2026-12-14', screen: null, coding: null)).facts;
      expect(halvesOf(neither), isEmpty);
      expect(weekTimeNumbers(neither), isEmpty);
    });

    test('a review of an older server, without a word of the phone or of coding, is read as it is', () {
      final json = _review('2026-12-14').toJson();
      expect(json.containsKey('time'), isFalse);
      expect((json['facts']! as Json).containsKey('time'), isFalse);
      final read = WeekReview.fromJson(jsonDecode(jsonEncode(json)) as Json);
      expect(read.time, isNull);
      expect(read.facts.time, isNull);
      // And one that has them comes back whole.
      final whole = WeekReview.fromJson(jsonDecode(jsonEncode(_review('2026-12-14', time: _time('2026-12-14'), words: _aboutTime).toJson())) as Json);
      expect(whole.time, _aboutTime);
      expect(whole.facts.time!.coding!.focusMin, 240);
      expect(whole.facts.time!.days, hasLength(3));
    });
  });

  group('on the page of a week', () {
    testWidgets('the phone and coding are one more part: the numbers of the app, and the sentences next to them', (tester) async {
      final monday = _lastMonday();
      final phone = await openAt(
        tester,
        '/assistant/week/$monday',
        _answers(
          review: _review(monday, time: _time(monday), words: _aboutTime).toJson(),
        ),
      );
      expect(_onCard(find.text(t('assistant.week.areas.time'))), findsOneWidget, reason: 'the two go by one name');

      // Every number is the one of the facts, with its name, never the one of the sentence.
      for (final (key, value) in [
        ('screenPerDay', '3 h 25 min'),
        ('unlocksPerDay', '64'),
        ('screenDays', '6'),
        ('codingPerDay', '2 h 3 min'),
        ('codingTotal', '10 h 15 min'),
        ('focus', '4 h'),
        ('codingDays', '5'),
      ]) {
        expect(_onCard(find.text(t('assistant.week.numbers.$key'))), findsOneWidget, reason: key);
        expect(_onCard(find.text(_tied(value))), findsOneWidget, reason: key);
      }
      expect(_onCard(find.text(t('assistant.week.aside.usual', {'value': '${_tied('2 h 30 min')} – ${_tied('4 h 20 min')}'}))), findsOneWidget);
      expect(_onCard(find.text(t('assistant.week.aside.usual', {'value': '${_tied('45 min')} – ${_tied('1 h 25 min')}'}))), findsOneWidget);
      expect(_onCard(find.text(t('assistant.week.before', {'value': _tied('3 h 10 min')}))), findsOneWidget);
      expect(_onCard(find.text(t('assistant.week.before', {'value': _tied('1 h 36 min')}))), findsOneWidget);
      expect(find.text(_aboutTime), findsOneWidget, reason: 'the paragraph of the model, under the numbers');
      expect(_onCard(find.textContaining('Cel')), findsNothing, reason: 'a measurement, with no aim to stand next to');

      // What took the most time, by the names the person knows it under.
      expect(_onCard(find.text(t('assistant.week.named.apps'))), findsOneWidget);
      expect(_onCard(find.text('Signal')), findsOneWidget);
      expect(_onCard(find.text('5 h 20 min')), findsOneWidget);
      expect(_onCard(find.text('Mapy')), findsOneWidget);
      expect(_onCard(find.text(t('assistant.week.named.projects'))), findsOneWidget);
      expect(_onCard(find.text('baseline')), findsOneWidget);
      expect(_onCard(find.text('8 h 20 min')), findsOneWidget);

      // The days as bars, one of the two at a time, each with its own usual range.
      expect(find.bySemanticsLabel(t('assistant.week.charts.screen')), findsOneWidget);
      expect(find.bySemanticsLabel(t('assistant.week.charts.coding')), findsNothing);
      expect(_onCard(find.text(t('assistant.week.usualBand'))), findsOneWidget);
      await tap(tester, _onCard(find.text(t('assistant.week.halves.coding'))));
      expect(find.bySemanticsLabel(t('assistant.week.charts.coding')), findsOneWidget);
      expect(find.bySemanticsLabel(t('assistant.week.charts.screen')), findsNothing);

      // What the numbers mean is said under them.
      expect(
        _onCard(
          find.text(
            [
              t('assistant.week.notes.time'),
              t('assistant.week.notes.screen'),
              t('assistant.week.notes.focus', {'minutes': 25, 'seconds': 30}),
              t('assistant.week.notes.usualDays'),
            ].join(' '),
          ),
        ),
        findsOneWidget,
      );
      // The other parts of the week are where they were.
      expect(find.text('Zadania szły równo.'), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('a week with one of the two goes by its name, and says only what it knows', (tester) async {
      final monday = _lastMonday();
      const bare = WeekCoding(days: 2, minutes: 90, perDayMin: 45, usual: null, beforePerDayMin: null, projects: [], focusMin: null);
      final phone = await openAt(
        tester,
        '/assistant/week/$monday',
        _answers(
          review: _review(monday, time: _time(monday, screen: null, coding: bare)).toJson(),
        ),
      );
      expect(_onCard(find.text(t('assistant.week.halves.coding'))), findsOneWidget, reason: 'the name of the part, and no choice between two');
      expect(find.text(t('assistant.week.areas.time')), findsNothing);
      expect(_onCard(find.byType(Segments<WeekHalf>)), findsNothing);
      expect(find.bySemanticsLabel(t('assistant.week.charts.coding')), findsOneWidget);
      expect(_onCard(find.text(_tied('45 min'))), findsOneWidget);
      for (final key in ['screenPerDay', 'unlocksPerDay', 'screenDays', 'focus']) {
        expect(find.text(t('assistant.week.numbers.$key')), findsNothing, reason: key);
      }
      expect(find.text(t('assistant.week.named.apps')), findsNothing);
      expect(find.text(t('assistant.week.named.projects')), findsNothing, reason: 'no project came to a minute');
      expect(find.text(t('assistant.week.usualBand')), findsNothing, reason: 'too few days before for a usual range');
      expect(_onCard(find.text(t('assistant.week.notes.time'))), findsOneWidget, reason: 'nothing of the phone, of focus or of a usual range to explain');
      expect(_onCard(find.byType(Divider)), findsNothing, reason: 'the model wrote nothing about it');
      await close(tester, phone);
    });

    testWidgets('a review without such numbers has no such part, whatever words came with it', (tester) async {
      final monday = _lastMonday();
      // Written before the app knew of them, or by a server from before: nothing of the kind in it.
      final phone = await openAt(tester, '/assistant/week/$monday', _answers(review: _review(monday).toJson()));
      expect(find.text(_headline), findsOneWidget);
      expect(find.text('Zadania szły równo.'), findsOneWidget);
      expect(find.byType(WeekTimeCard), findsNothing);
      for (final key in ['assistant.week.areas.time', 'assistant.week.halves.screen', 'assistant.week.halves.coding', 'assistant.week.notes.time']) {
        expect(find.text(t(key)), findsNothing, reason: key);
      }

      // A paragraph never stands without numbers above it: neither with no numbers at all, nor with two empty halves.
      for (final review in [_review(monday, words: _aboutTime), _review(monday, time: _time(monday, screen: null, coding: null), words: _aboutTime)]) {
        phone.server.answers['GET /api/v1/assistant/weeks/*'] = review.toJson();
        await tester.drag(find.text(_headline), const Offset(0, 400));
        await settle(tester);
        await tester.pump(const Duration(seconds: 1));
        await settle(tester);
        expect(find.text(_headline), findsOneWidget);
        expect(find.byType(WeekTimeCard), findsNothing);
        expect(find.text(_aboutTime), findsNothing);
      }
      await close(tester, phone);
    });
  });
}
