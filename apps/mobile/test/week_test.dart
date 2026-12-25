import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/alarms.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/weeks.dart';
import 'package:baseline/features/assistant/week_page.dart';
import 'package:baseline/features/assistant/week_text.dart';
import 'package:baseline/features/reminders/week_ready.dart';
import 'package:baseline/i18n/day_names.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';
import 'support/fake_server.dart';

/// Today of the person of these tests, whose day begins at three: until then it is the day before the one in the calendar.
LocalDate _today() => localDateAt(DateTime.now(), 'Europe/Warsaw', 3);

const _allow = AssistantAllow(
  plan: true,
  habits: true,
  training: true,
  nutrition: true,
  shopping: true,
  mood: true,
  journal: false,
  body: true,
  screen: false,
  coding: false,
);

AssistantState _state({bool enabled = true, bool weekly = false, String time = '08:00'}) => AssistantState(
  available: true,
  enabled: enabled,
  allow: _allow,
  model: 'claude-test',
  spentUsd: 0.12,
  budgetUsd: 5,
  weekly: AssistantWeekly(on: weekly, time: time),
);

const _headline = 'Tydzień z kilkoma zrobionymi rzeczami.';
const _aboutSleep = 'Sen mieścił się w tym, co u Ciebie zwykłe.';
const _aboutSteps = 'Kroków było 9 999 dziennie.';

/// A week with numbers in every part but the steps. The model wrote about the steps all the same,
/// and its sentence about sleep is not where the hours come from.
WeekReview _review(LocalDate monday, {bool crisis = false, bool over = true, String? createdAt}) => WeekReview(
  monday: monday,
  headline: _headline,
  overview: 'To był spokojny tydzień.',
  sections: const [
    WeekSection(area: WeekArea.habits, text: 'Nawyki pojawiały się regularnie.'),
    WeekSection(area: WeekArea.sleep, text: _aboutSleep),
    WeekSection(area: WeekArea.movement, text: _aboutSteps),
  ],
  good: const ['Udało się odhaczyć zadania.'],
  noticed: const ['Najwięcej działo się po południu.'],
  suggestions: const ['W poniedziałek zacznij od jednej małej rzeczy.'],
  facts: WeekFacts(
    from: monday,
    to: over ? addDays(monday, 6) : addDays(monday, 2),
    over: over,
    habits: const WeekHabits(
      kept: 9,
      expected: 12,
      each: [
        WeekHabit(
          id: 'walk',
          name: 'Spacer',
          area: Area.strength,
          kept: 3,
          expected: 6,
          days: [WeekDayMark.done, WeekDayMark.minimal, WeekDayMark.partial, WeekDayMark.off, WeekDayMark.skipped, WeekDayMark.open, WeekDayMark.missed],
        ),
      ],
    ),
    tasks: const TaskFacts(done: 7, open: 2),
    training: WeekTraining(
      workouts: 2,
      sets: 24,
      volumeKg: 5120,
      muscles: const [MuscleSets(muscle: Muscle.quadriceps, sets: 6.5)],
      records: 1,
      sessions: [WeekSession(date: addDays(monday, 1), name: 'Dzień A', sets: 12, volumeKg: 2500)],
    ),
    weight: const WeightFacts(trendKg: 71.4, perWeekKg: -0.25),
    nutrition: WeekNutrition(
      days: [
        WeekFoodDay(date: monday, kcal: 2100, proteinG: 120),
        WeekFoodDay(date: addDays(monday, 3), kcal: 2200, proteinG: 116),
      ],
      kcal: 2150,
      proteinG: 118,
      targetKcal: 2200,
      targetProteinG: null,
    ),
    sleep: WeekSleep(
      nights: [
        WeekNight(date: monday, hours: 7.4),
        WeekNight(date: addDays(monday, 2), hours: 7),
      ],
      hours: 7.2,
      usual: const UsualHours(low: 6.5, high: 8),
    ),
    steps: null,
    mood: WeekMood(
      days: [
        WeekMoodDay(date: monday, mood: 3, energy: 3, stress: null),
        WeekMoodDay(date: addDays(monday, 1), mood: 4, energy: null, stress: null),
        WeekMoodDay(date: addDays(monday, 4), mood: 4, energy: null, stress: null),
      ],
      mood: 3.7,
      energy: 3,
      stress: null,
      sleepHours: null,
    ),
    journal: const JournalFacts(entries: 2),
    before: PeriodFacts(
      from: addDays(monday, -7),
      to: addDays(monday, -1),
      habits: const HabitFacts(kept: 7, expected: 12),
      tasks: const TaskFacts(done: 4, open: 5),
      training: null,
      weight: null,
      nutrition: const NutritionFacts(days: 5, kcal: 2050, proteinG: 110, targetKcal: null, targetProteinG: null),
      mood: null,
      journal: null,
      sleep: const SleepFacts(nights: 6, hours: 6.8, usual: null),
      steps: null,
    ),
  ),
  crisis: crisis,
  createdAt: createdAt ?? '${addDays(monday, 7)}T07:02:00.000Z',
);

Object _missing(http.Request _) => FakeServer.problem(404, 'not_found');

/// What the pages of the assistant ask for, with the review of [monday] when there is one.
Map<String, Object?> _answers({AssistantState? state, WeekReview? review, List<WeekListed> weeks = const [], AssistantSummary? week}) => {
  'GET /api/v1/assistant': (state ?? _state()).toJson(),
  'GET /api/v1/assistant/conversations': const ConversationList(items: []).toJson(),
  'GET /api/v1/assistant/summaries': AssistantSummaries(day: null, week: week).toJson(),
  'GET /api/v1/assistant/weeks': WeekList(items: weeks).toJson(),
  'GET /api/v1/assistant/weeks/*': review?.toJson() ?? _missing,
};

Iterable<String> _asked(Phone phone, String path) => phone.server.log.where((line) => line.endsWith(path));

void main() {
  setUpAll(prepare);

  group('which week', () {
    // 2026-12-14 is a Monday.
    test('any day stands for the Monday of its week, and a week to come for the one that goes on', () {
      expect(weekAt('2026-12-14', '2026-12-23'), '2026-12-14');
      expect(weekAt('2026-12-20', '2026-12-23'), '2026-12-14');
      expect(weekAt('2026-12-23', '2026-12-23'), '2026-12-21');
      expect(weekAt('2026-12-28', '2026-12-23'), '2026-12-21', reason: 'not begun yet');
      expect(weekAt('2027-03-01', '2026-12-23'), '2026-12-21');
      for (final address in [null, '', 'settings', '2026-13-40', '2026-02-30', '14.12.2026']) {
        expect(weekAt(address, '2026-12-23'), '2026-12-21', reason: '$address is not a day');
      }
    });

    test('a review counts up to today while the week goes on, and to its Sunday after', () {
      expect(countedTo('2026-12-21', '2026-12-23'), '2026-12-23');
      expect(countedTo('2026-12-21', '2026-12-27'), '2026-12-27');
      expect(countedTo('2026-12-14', '2026-12-23'), '2026-12-20');
    });

    test('a week is named by its days, with the year only when it is not this one', () {
      expect(weekText('2026-12-14', '2026-12-23'), '14–20 grudnia');
      expect(weekText('2026-11-30', '2026-12-23'), '30 listopada – 6 grudnia');
      expect(weekText('2025-12-15', '2026-12-23'), '15–21 grudnia 2025');
      expect(weekText('2025-11-24', '2026-12-23'), '24–30 listopada 2025');
      expect(weekText('2025-10-27', '2026-12-23'), '27 października – 2 listopada 2025');
      expect(weekText('2026-12-28', '2026-12-30'), '28 grudnia 2026 – 3 stycznia 2027');
    });

    test('only the parts with numbers are there, in the order of the page', () {
      final facts = _review('2026-12-14').facts;
      expect(areasOf(facts), [WeekArea.habits, WeekArea.plan, WeekArea.training, WeekArea.nutrition, WeekArea.sleep, WeekArea.mood]);
      const none = WeekFacts(
        from: '2026-12-14',
        to: '2026-12-20',
        over: true,
        habits: null,
        tasks: null,
        training: null,
        weight: WeightFacts(trendKg: 70, perWeekKg: null),
        nutrition: null,
        sleep: null,
        steps: WeekSteps(days: [], perDay: 6400),
        mood: null,
        journal: JournalFacts(entries: 1),
        before: null,
      );
      expect(areasOf(none), [WeekArea.nutrition, WeekArea.movement, WeekArea.mood], reason: 'the weight stands with food, the journal with mood');
      expect([for (final number in weekNumbers(none, WeekArea.nutrition)) '${number.key} ${number.value}'], ['weight 70\u00A0kg']);
    });

    test('a number stands next to the one of the week before, and to what it is set against', () {
      final facts = _review('2026-12-14').facts;
      String said(WeekNumber number) => [
        number.key,
        number.value,
        if (number.aside case (:final kind, :final value)) '${kind.name} $value',
        ?number.before,
      ].join(' | ').replaceAll('\u00A0', ' ');
      expect(
        [for (final area in WeekArea.values) ...weekNumbers(facts, area).map(said)],
        [
          'habits | 9 / 12 | 7 / 12',
          'tasksDone | 7 | 4',
          'tasksOpen | 2 | 5',
          'workouts | 2',
          'sets | 24',
          'volume | 5120 kg',
          'records | 1',
          'foodDays | 2 | 5',
          'kcal | 2150 kcal | target 2200 kcal | 2050 kcal',
          'protein | 118 g | 110 g',
          'weight | 71,4 kg | rate −0,25 kg',
          'sleepHours | 7,2 h | usual 6,5–8 h | 6,8 h',
          'nights | 2 | 6',
          'mood | 3,7 / 5',
          'energy | 3 / 5',
          'checkins | 3',
          'journal | 2',
        ],
      );
      expect(byDay('2026-12-14', facts.sleep!.nights, date: (night) => night.date, value: (night) => night.hours), [7.4, null, 7, null, null, null, null]);
    });
  });

  group('when the server writes by itself', () {
    // Warsaw is an hour ahead of UTC in December. The day of the person starts at three.
    DateTime at(String day, String clock) => momentOf(day, clock, zoneNamed('Europe/Warsaw'));
    LocalDate? due(String day, String clock, {String time = '08:00'}) => weekDue(at(day, clock), timeZone: 'Europe/Warsaw', dayStartHour: 3, time: time);

    test('on Monday from the hour on, and all of Tuesday', () {
      expect(due('2026-12-21', '07:59'), isNull);
      expect(due('2026-12-21', '08:00'), '2026-12-14');
      expect(due('2026-12-21', '23:30'), '2026-12-14');
      expect(due('2026-12-22', '02:59'), '2026-12-14', reason: 'still Monday for the person');
      expect(due('2026-12-22', '03:00'), '2026-12-14', reason: 'Tuesday makes up for a Monday the server was down');
      expect(due('2026-12-23', '02:59'), '2026-12-14');
      expect(due('2026-12-23', '03:00'), isNull);
      expect(due('2026-12-21', '02:00'), isNull, reason: 'still Sunday for the person');
      expect(due('2026-12-20', '12:00'), isNull);
    });

    test('an hour before the day starts belongs to the night after Monday', () {
      expect(due('2026-12-21', '01:30', time: '01:00'), isNull, reason: 'the night after Sunday');
      expect(due('2026-12-21', '12:00', time: '01:00'), isNull);
      expect(due('2026-12-22', '00:59', time: '01:00'), isNull);
      expect(due('2026-12-22', '01:00', time: '01:00'), '2026-12-14');
      expect(reviewHour('2026-12-21', timeZone: 'Europe/Warsaw', dayStartHour: 3, time: '01:00'), at('2026-12-22', '01:00'));
    });

    test('the phone looks three times after the hour, this Monday and the next', () {
      List<DateTime> checks(String day, String clock) => readyChecks(at(day, clock), timeZone: 'Europe/Warsaw', dayStartHour: 3, time: '08:00');
      expect(
        checks('2026-12-19', '10:00'),
        [
          at('2026-12-14', '08:05'),
          at('2026-12-14', '09:05'),
          at('2026-12-14', '10:05'),
          at('2026-12-21', '08:05'),
          at('2026-12-21', '09:05'),
          at('2026-12-21', '10:05'),
        ].where((moment) => moment.isAfter(at('2026-12-19', '10:00'))),
      );
      expect(checks('2026-12-21', '08:05'), [
        at('2026-12-21', '09:05'),
        at('2026-12-21', '10:05'),
        at('2026-12-28', '08:05'),
        at('2026-12-28', '09:05'),
        at('2026-12-28', '10:05'),
      ]);
      expect(checks('2026-12-21', '07:00').first, at('2026-12-21', '08:05'));
    });
  });

  group('telling that the review is written', () {
    late Phone phone;
    // Asked for when a test runs: the zones are read in before the first one.
    late final zone = zoneNamed('Europe/Warsaw');
    const monday = '2026-12-14';
    final review = _review(monday, createdAt: '2026-12-21T07:02:00.000Z');

    /// Ala's phone shows reminders, and the server writes the review on Monday from eight.
    Future<WeekReady> start(String day, String clock, {bool reminders = true, AssistantState? state, Object? found}) async {
      phone = await Phone.start({'GET /api/v1/assistant/weeks/*': found ?? _missing});
      await phone.container.read(deviceProvider).setReminders(on: reminders);
      final ready = phone.container.read(weekReadyProvider)..clock = () => momentOf(day, clock, zone);
      await ready.took(state ?? _state(weekly: true));
      return ready;
    }

    tearDown(() => phone.container.dispose());

    test('it asks at the moments it planned, and says so once', () async {
      final ready = await start('2026-12-21', '08:05');
      expect(phone.alarms.wakes[weekGroup], [
        for (final (day, clock) in [
          ('2026-12-21', '09:05'),
          ('2026-12-21', '10:05'),
          ('2026-12-28', '08:05'),
          ('2026-12-28', '09:05'),
          ('2026-12-28', '10:05'),
        ])
          momentOf(day, clock, zone),
      ]);

      await ready.refresh();
      expect(_asked(phone, '/assistant/weeks/$monday'), hasLength(1));
      expect(phone.alarms.shown, isEmpty, reason: 'not written yet');

      phone.server.answers['GET /api/v1/assistant/weeks/*'] = review.toJson();
      ready.clock = () => momentOf('2026-12-21', '09:05', zone);
      await ready.refresh();
      final told = phone.alarms.shown.single;
      final text = content.reminders['week']!;
      expect((told.id, told.title, told.body, told.path), (weekReadyId, text.title, text.body, '/assistant/week/$monday'));
      expect(told.buttons, isEmpty);
      expect((told.channel, told.locked, told.scale), (NoticeChannel.reminders, null, null));
      expect('$told', isNot(contains('zrobionymi')), reason: 'not a word of what is in it');
      expect(phone.alarms.wakes[weekGroup]!.first, momentOf('2026-12-21', '10:05', zone), reason: 'the moments are planned anew each time');

      // The alarm an hour later, the app opening on Tuesday, and the app started anew.
      ready.clock = () => momentOf('2026-12-21', '10:05', zone);
      await ready.refresh();
      ready.clock = () => momentOf('2026-12-22', '12:00', zone);
      await (ready.look(), ready.look()).wait;
      await phone.restart();
      final again = phone.container.read(weekReadyProvider)..clock = () => momentOf('2026-12-22', '18:00', zone);
      await again.refresh();
      expect(phone.alarms.shown, hasLength(1));
      expect(_asked(phone, '/assistant/weeks/$monday'), hasLength(2), reason: 'what was told is not asked about again');
      expect(phone.alarms.wakes[weekGroup], hasLength(3), reason: 'the switch is kept on the phone: next Monday is planned without asking');
    });

    test('nothing without a connection, and the next look asks again', () async {
      final ready = await start('2026-12-21', '08:05', found: review.toJson());
      phone.server.online = false;
      await ready.refresh();
      expect(phone.alarms.shown, isEmpty);
      phone.server.online = true;
      ready.clock = () => momentOf('2026-12-22', '07:00', zone);
      await ready.look();
      expect(phone.alarms.shown, hasLength(1));
    });

    test('nothing when the session has ended', () async {
      final ready = await start('2026-12-21', '08:05', found: (http.Request _) => FakeServer.problem(401, 'unauthorized'));
      await ready.refresh();
      expect(phone.alarms.shown, isEmpty);
    });

    test('nobody is asked before the hour, after Tuesday, or on a phone that was not asked to', () async {
      for (final (day, clock) in [('2026-12-21', '07:55'), ('2026-12-20', '12:00'), ('2026-12-23', '09:00')]) {
        final ready = await start(day, clock, found: review.toJson());
        await ready.refresh();
        expect(phone.server.log.where((line) => line.contains('/assistant/weeks')), isEmpty, reason: '$day $clock');
        expect(phone.alarms.shown, isEmpty);
        phone.container.dispose();
      }
      for (final state in [_state(), _state(weekly: true, enabled: false)]) {
        final ready = await start('2026-12-21', '08:05', state: state, found: review.toJson());
        await ready.refresh();
        expect(phone.server.log.where((line) => line.contains('/assistant/weeks')), isEmpty, reason: 'the server writes nothing by itself');
        expect(phone.alarms.wakes[weekGroup], isEmpty);
        phone.container.dispose();
      }
      final ready = await start('2026-12-21', '08:05', reminders: false, found: review.toJson());
      await ready.refresh();
      expect(phone.server.log.where((line) => line.contains('/assistant/weeks')), isEmpty, reason: 'this phone shows no reminders');
      expect(phone.alarms.shown, isEmpty);
      expect(phone.alarms.wakes[weekGroup], isEmpty);
    });

    test('a review of half a week is not the one, and one the person asked for before the hour is not news', () async {
      final half = _review(monday, over: false, createdAt: '2026-12-16T18:00:00.000Z');
      var ready = await start('2026-12-21', '08:05', found: half.toJson());
      await ready.refresh();
      expect(phone.alarms.shown, isEmpty);
      phone.server.answers['GET /api/v1/assistant/weeks/*'] = review.toJson();
      await ready.look();
      expect(phone.alarms.shown, hasLength(1), reason: 'the server wrote the whole one since');
      phone.container.dispose();

      // Asked for in a browser on Monday at half past six: the server leaves such a week alone.
      ready = await start('2026-12-21', '08:05', found: _review(monday, createdAt: '2026-12-21T05:30:00.000Z').toJson());
      await ready.refresh();
      ready.clock = () => momentOf('2026-12-21', '09:05', zone);
      await ready.refresh();
      expect(phone.alarms.shown, isEmpty);
      expect(_asked(phone, '/assistant/weeks/$monday'), hasLength(1));
    });

    test('the switch changed elsewhere moves the moments, and switched off there are none', () async {
      final ready = await start('2026-12-19', '10:00');
      expect(phone.alarms.wakes[weekGroup]!.first, momentOf('2026-12-21', '08:05', zone));
      await ready.took(_state(weekly: true, time: '06:30'));
      expect(phone.alarms.wakes[weekGroup], [
        for (final clock in ['06:35', '07:35', '08:35']) momentOf('2026-12-21', clock, zone),
      ]);
      await ready.took(_state());
      expect(phone.alarms.wakes[weekGroup], isEmpty);
    });
  });

  group('on the screen', () {
    testWidgets('the Monday review is switched on with its hour, and kept at once', (tester) async {
      final phone = await openAt(tester, '/assistant/settings', _answers());
      await tester.runAsync(() => phone.container.read(deviceProvider).setReminders(on: true));
      expect(find.text(t('assistant.week.auto.switch')), findsOneWidget);
      expect(find.text(t('assistant.week.auto.note')), findsOneWidget, reason: 'what is sent by itself is said before the yes');
      expect(find.byType(TimeBox), findsNothing);

      final sent = <Object?>[];
      phone.server.answers['PUT /api/v1/assistant/weekly'] = (http.Request request) {
        final weekly = AssistantWeekly.fromJson(jsonDecode(request.body) as Json);
        sent.add(jsonDecode(request.body));
        return _state(weekly: weekly.on, time: weekly.time).toJson();
      };
      await tap(tester, find.text(t('assistant.week.auto.switch')));
      expect(sent, [
        {'on': true, 'time': '08:00'},
      ]);
      expect(find.text('08:00'), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp('^${RegExp.escape(t('assistant.week.auto.hour'))}')), findsOneWidget);
      expect(phone.alarms.wakes[weekGroup], isNotEmpty, reason: 'the phone will look whether it is written');

      // Another hour, as the clock of the phone gives it back.
      tester.widget<TimeBox>(find.byType(TimeBox)).onChanged('06:30');
      await settle(tester);
      expect(sent.last, {'on': true, 'time': '06:30'});
      expect(find.text('06:30'), findsOneWidget);

      await tap(tester, find.text(t('assistant.week.auto.switch')));
      expect(sent.last, {'on': false, 'time': '06:30'});
      expect(find.text('06:30'), findsNothing);
      expect(phone.alarms.wakes[weekGroup], isEmpty);
      await close(tester, phone);
    });

    testWidgets('with the assistant off the Monday review left on is said, and can be switched off', (tester) async {
      final phone = await openAt(tester, '/assistant', _answers(state: _state(enabled: false, weekly: true, time: '07:15')));
      expect(find.text(t('assistant.consent.title')), findsOneWidget);
      expect(find.text(t('assistant.week.auto.stillOn', {'time': '07:15'})), findsOneWidget);
      await tap(tester, find.text(t('assistant.week.auto.change')));
      expect(find.text(t('assistant.week.auto.switch')), findsOneWidget, reason: 'the switch is there although the assistant is off');
      expect(find.text('07:15'), findsOneWidget);
      expect(find.text(t('assistant.week.auto.change')), findsNothing, reason: 'the switch is on this very screen');
      expect(find.text(t('assistant.settings.offButton')), findsNothing);

      phone.server.answers['PUT /api/v1/assistant/weekly'] = (http.Request request) {
        expect(jsonDecode(request.body), {'on': false, 'time': '07:15'});
        return _state(enabled: false).toJson();
      };
      await tap(tester, find.text(t('assistant.week.auto.switch')));
      expect(find.text(t('assistant.week.auto.switch')), findsNothing, reason: 'off, and with no assistant to write it there is nothing to switch on');
      expect(find.text(t('assistant.week.auto.stillOn', {'time': '07:15'})), findsNothing);
      await close(tester, phone);
    });

    testWidgets('the page of a week shows what the app counted, and the sentences next to it', (tester) async {
      final today = _today();
      final monday = addDays(startOfIsoWeek(today), -7);
      final review = _review(monday);
      final phone = await openAt(
        tester,
        // Any day of the week leads to its Monday.
        '/assistant/week/${addDays(monday, 3)}',
        _answers(
          review: review,
          weeks: [
            WeekListed(monday: monday, headline: _headline, createdAt: review.createdAt),
            WeekListed(monday: addDays(monday, -14), headline: 'Dwa tygodnie wcześniej.', createdAt: review.createdAt),
          ],
        ),
      );
      expect(_asked(phone, '/assistant/weeks/$monday'), hasLength(1));
      expect(find.text(weekText(monday, today)), findsNWidgets(2), reason: 'under the title, and in the list of weeks');
      expect(find.text(_headline), findsNWidgets(2));
      expect(find.text('To był spokojny tydzień.'), findsOneWidget);
      expect(
        find.text(t('assistant.week.written', {'when': dayMonth(addDays(monday, 7))})),
        findsOneWidget,
        reason: 'a whole week needs no word about its last day',
      );

      // Every number is the one of the facts.
      String tied(String text) => text.replaceAll(' ', '\u00A0');
      for (final number in ['9 / 12', '7', '24', '5120 kg', '2150 kcal', '118 g', '71,4 kg', '7,2 h', '3,7 / 5']) {
        expect(find.text(tied(number)), findsOneWidget, reason: number);
      }
      expect(find.text(t('assistant.week.before', {'value': tied('7 / 12')})), findsOneWidget);
      expect(find.text(t('assistant.week.before', {'value': tied('6,8 h')})), findsOneWidget);
      expect(
        find.text(t('assistant.week.aside.usual', {'value': tied('6,5–8 h')})),
        findsOneWidget,
        reason: 'sleep stands next to what is usual, without a grade',
      );
      expect(find.text(t('assistant.week.aside.target', {'value': tied('2200 kcal')})), findsOneWidget);
      expect(find.text(t('assistant.week.aside.rate', {'value': tied('−0,25 kg')})), findsOneWidget);

      // A part for each area that has numbers, with the paragraph of the model where it wrote one.
      for (final area in ['habits', 'plan', 'training', 'nutrition', 'sleep', 'mood']) {
        // The tabs at the bottom have some of the same words.
        expect(find.text(t('assistant.week.areas.$area')), findsWidgets, reason: area);
      }
      expect(find.text(_aboutSleep), findsOneWidget);
      expect(find.text(t('assistant.week.areas.movement')), findsNothing, reason: 'nothing counted the steps');
      expect(find.text(_aboutSteps), findsNothing, reason: 'a paragraph never stands without numbers above it');

      // The habit day by day, the workouts, the muscles, the charts.
      expect(find.text('Spacer'), findsOneWidget);
      expect(find.text('3 / 6'), findsOneWidget);
      expect(find.byTooltip(t('assistant.week.habits.day', {'day': 'poniedziałek', 'mark': t('habits.status.done')})), findsOneWidget);
      expect(find.byTooltip(t('assistant.week.habits.day', {'day': 'czwartek', 'mark': t('assistant.week.habits.off')})), findsOneWidget);
      expect(find.byTooltip(t('assistant.week.habits.day', {'day': 'sobota', 'mark': t('habits.status.none')})), findsOneWidget);
      expect(find.text('Dzień A'), findsOneWidget);
      expect(find.text(t('assistant.week.muscles')), findsOneWidget);
      expect(find.bySemanticsLabel(t('assistant.week.charts.kcal')), findsOneWidget);
      expect(find.bySemanticsLabel(t('assistant.week.charts.sleep')), findsOneWidget);
      expect(find.bySemanticsLabel(RegExp(RegExp.escape(t('assistant.week.charts.mood')))), findsOneWidget);
      expect(find.text(t('assistant.week.usualBand')), findsOneWidget);
      await tap(tester, find.text(t('assistant.summary.tiles.protein')));
      expect(find.bySemanticsLabel(t('assistant.week.charts.protein')), findsOneWidget);

      // The three lists, and whose words are whose.
      for (final line in [...review.good, ...review.noticed, ...review.suggestions]) {
        expect(find.text(line), findsOneWidget);
      }
      expect(find.text(t('assistant.summary.note')), findsOneWidget);
      expect(find.text(t('assistant.crisis.title')), findsNothing);

      // A week back and forth, never past the one that goes on.
      phone.server.answers['GET /api/v1/assistant/weeks/*'] = _missing;
      await tap(tester, find.byTooltip(t('assistant.week.next')));
      expect(_asked(phone, '/assistant/weeks/${addDays(monday, 7)}'), hasLength(1));
      expect(find.text(t('assistant.week.none.title')), findsOneWidget);
      expect(find.text(t('assistant.summary.lead.week')), findsOneWidget, reason: 'this week is still going on');
      await tap(tester, find.byTooltip(t('assistant.week.next')));
      expect(phone.server.log.where((line) => line.contains('/assistant/weeks/${addDays(monday, 14)}')), isEmpty);
      await tap(tester, find.text('Dwa tygodnie wcześniej.'));
      expect(_asked(phone, '/assistant/weeks/${addDays(monday, -14)}'), hasLength(1));
      expect(find.text(t('assistant.week.none.past')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('a week is written up to today, a past one up to its Sunday, and nothing of it stays on the phone', (tester) async {
      final today = _today();
      final current = startOfIsoWeek(today);
      final phone = await openAt(tester, '/assistant/week/2099-01-01', _answers());
      expect(_asked(phone, '/assistant/weeks/$current'), hasLength(1), reason: 'a week that has not begun is the one that goes on');

      final written = <String>[];
      phone.server.answers['PUT /api/v1/assistant/summaries/week/*'] = (http.Request request) {
        final to = request.url.pathSegments.last;
        written.add(to);
        final review = _review(startOfIsoWeek(to), over: to != today);
        phone.server.answers['GET /api/v1/assistant/weeks/*'] = review.toJson();
        return AssistantSummary(
          kind: SummaryKind.week,
          headline: _headline,
          good: const [],
          noticed: const [],
          suggestions: const [],
          facts: PeriodFacts(
            from: review.monday,
            to: to,
            habits: null,
            tasks: null,
            training: null,
            weight: null,
            nutrition: null,
            mood: null,
            journal: null,
            sleep: null,
            steps: null,
          ),
          createdAt: review.createdAt,
        ).toJson();
      };
      await tap(tester, find.text(t('assistant.summary.write')));
      expect(written, [today]);
      expect(find.text(_headline), findsOneWidget);
      expect(
        find.textContaining(t('assistant.week.partial', {'day': weekdayDayMonth(addDays(current, 2))})),
        findsOneWidget,
        reason: 'up to which day it counts',
      );

      await tap(tester, find.byTooltip(t('assistant.week.previous')));
      await tap(tester, find.text(t('assistant.summary.again')));
      expect(written, [today, addDays(current, -1)]);

      // Nothing recorded in a week is nobody's error.
      phone.server.answers['PUT /api/v1/assistant/summaries/week/*'] = (http.Request _) => FakeServer.problem(409, 'conflict');
      await tap(tester, find.text(t('assistant.summary.again')));
      expect(find.text(t('assistant.week.nothing')), findsOneWidget);

      // Without a connection the page says so, and has nothing of its own to show.
      phone.server.online = false;
      await tester.pumpWidget(const SizedBox());
      await tester.runAsync(() => phone.restart());
      await tester.pumpWidget(phone.app);
      await settle(tester);
      phone.container.read(routerProvider).go('/assistant/week/${addDays(current, -7)}');
      await settle(tester);
      // The whole app says it too: here only the page counts.
      Finder onPage(String text) => find.descendant(of: find.byType(WeekPage), matching: find.text(text));
      expect(onPage(t('errors.network')), findsOneWidget);
      expect(find.text(_headline), findsNothing);
      phone.server.online = true;
      await tap(tester, onPage(t('common.retry')));
      expect(find.text(_headline), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('without the consent a review is read, and writing waits for a yes', (tester) async {
      final monday = addDays(startOfIsoWeek(_today()), -7);
      final phone = await openAt(tester, '/assistant/week/$monday', _answers(state: _state(enabled: false), review: _review(monday, over: false)));
      expect(find.text(_headline), findsOneWidget);
      expect(find.text(t('assistant.week.consent.title')), findsOneWidget);
      expect(find.text(t('assistant.summary.again')), findsNothing);
      expect(find.textContaining(t('assistant.week.partialOver')), findsNothing, reason: 'no advice that cannot be followed');

      phone.server.answers['GET /api/v1/assistant/weeks/*'] = _missing;
      await tap(tester, find.byTooltip(t('assistant.week.previous')));
      expect(find.text(t('assistant.week.none.title')), findsOneWidget);
      expect(find.text(t('assistant.summary.write')), findsNothing);
      await tap(tester, find.text(t('assistant.settings.title')));
      expect(find.text(t('assistant.consent.choose')), findsOneWidget, reason: 'the way to the settings');
      await close(tester, phone);
    });

    testWidgets('words of danger in a week bring the numbers, from the app and not from the model', (tester) async {
      final monday = addDays(startOfIsoWeek(_today()), -7);
      final phone = await openAt(tester, '/assistant/week/$monday', _answers(review: _review(monday, crisis: true)));
      expect(find.text(t('assistant.crisis.title')), findsOneWidget);
      for (final line in content.crisis.lines) {
        expect(find.text(t('help.lines.${line.key}.name')), findsOneWidget);
        expect(find.text(t('help.call', {'number': line.phoneLabel})), findsOneWidget);
      }
      await close(tester, phone);
    });

    testWidgets('a tap on the word that a week is written opens the page of that week', (tester) async {
      final today = _today();
      final review = _review(addDays(startOfIsoWeek(today), -7));
      final phone = await openAt(tester, '/', _answers(review: review));
      // A page takes a moment to come in over the one before.
      Future<void> arrive() async {
        await settle(tester);
        await tester.pump(const Duration(milliseconds: 400));
        await tester.pump(const Duration(milliseconds: 400));
      }

      // As Android hands it over: the address of the notification, and nothing else.
      openPath('/assistant/week/${review.monday}');
      await arrive();
      expect(find.byType(WeekPage), findsOneWidget);
      expect(find.text(_headline), findsOneWidget);
      expect(_asked(phone, '/assistant/weeks/${review.monday}'), hasLength(1));
      // Any day of a week is the week, and a week to come is this one.
      phone.container.read(routerProvider).go('/assistant/week/${addDays(review.monday, 3)}');
      await arrive();
      expect(tester.widget<WeekPage>(find.byType(WeekPage)).monday, review.monday);
      phone.container.read(routerProvider).go('/assistant/week/${addDays(today, 30)}');
      await arrive();
      expect(tester.widget<WeekPage>(find.byType(WeekPage)).monday, startOfIsoWeek(today));
      await close(tester, phone);
    });

    testWidgets('the card of the week leads to its page, which is not told of a second time', (tester) async {
      final today = _today();
      final monday = startOfIsoWeek(today);
      final review = _review(addDays(monday, -7));
      final phone = await openAt(
        tester,
        '/assistant',
        _answers(
          review: review,
          weeks: [WeekListed(monday: review.monday, headline: _headline, createdAt: review.createdAt)],
        ),
      );
      expect(find.text(t('assistant.week.open')), findsNothing, reason: 'this week has no summary yet');
      await tap(tester, find.text(t('assistant.week.latest')));
      expect(find.text(weekText(review.monday, today)), findsNWidgets(2));
      expect(find.text(_aboutSleep), findsOneWidget);

      // Seen here, the review is no news: a look on Monday morning finds nothing to tell.
      await begin(tester, () async {
        await phone.container.read(deviceProvider).setReminders(on: true);
        final ready = phone.container.read(weekReadyProvider)..clock = () => momentOf(monday, '09:00', zoneNamed('Europe/Warsaw'));
        await ready.took(_state(weekly: true));
        await ready.refresh();
      });
      expect(phone.alarms.wakes[weekGroup], isNotEmpty, reason: 'it did look');
      expect(phone.alarms.shown, isEmpty);
      expect(_asked(phone, '/assistant/weeks/${review.monday}'), hasLength(1), reason: 'only the page asked');
      await close(tester, phone);
    });
  });
}
