import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/habit_rule_form.dart';
import 'package:baseline/domain/habit_rules.dart';
import 'package:baseline/features/habits/habit_row.dart';
import 'package:baseline/features/habits/habits_data.dart';
import 'package:baseline/features/habits/rule_fields.dart';
import 'package:baseline/features/habits/rule_preview.dart';
import 'package:baseline/i18n/day_names.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:baseline/widgets/more.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'support/app.dart';
import 'support/day.dart';

const _steps = HabitRule(weekly: false, all: [HabitCondition(of: 'steps', least: 8000)]);
const _phone = HabitRule(weekly: false, all: [HabitCondition(of: 'screen_minutes', most: 120)]);

/// A rule as a later version of the app might write it: a source this one does not know, and a field it has no name for.
const Json _later = {
  'weekly': false,
  'all': [
    {'of': 'heart_minutes', 'least': 30, 'zone': 4},
  ],
};

const _noStats = HabitStats(consistency: null, kept: 0, expected: 0, streak: 0, streakUnit: StreakUnit.days, keptThisWeek: 0);

/// A habit as the server has it. Its name is its id.
Habit _habit(String id, {HabitRule? rule, HabitAuto? auto, HabitKind kind = HabitKind.boolean, double? target, String? unit, String? time}) =>
    habit(id, time: time).habit.copyWith(kind: kind, target: target, unit: unit, rule: rule, auto: auto);

/// The habit on the list of a day, with what its rule counted and what is logged.
TodayHabit _item(Habit habit, {List<double?>? counted, bool settled = false, HabitLogStatus? log, double? logged, bool auto = false}) => TodayHabit(
  habit: habit,
  log: log == null ? null : HabitLog(habitId: habit.id, date: '', status: log, value: logged, auto: auto, updatedAt: '2026-12-01T08:00:00.000Z'),
  due: true,
  counted: counted == null
      ? null
      : HabitCounted(
          value: counted.length == 1 ? counted.single : null,
          final_: settled,
          parts: [for (final value in counted) HabitCount(value: value, final_: settled)],
        ),
  stats: _noStats,
);

/// What the page of a habit is given. [rule] stands in for the rule as raw JSON, as only the server can send it.
Json _history(Habit habit, http.Request request, {Json? rule}) => {
  ...HabitHistory(habit: habit, from: request.url.queryParameters['from']!, to: request.url.queryParameters['to']!, logs: const [], stats: _noStats).toJson(),
  if (rule != null) 'habit': {...habit.toJson(), 'rule': rule},
};

/// What a rule of 8000 steps would have said of the last four weeks, with fewer steps each day:
/// the first eight days kept, and today still going. Or nothing to go by at all.
Json _tried(http.Request request, {bool nothing = false}) {
  final today = (jsonDecode(request.body) as Json)['date'] as String;
  return HabitTry(
    days: [
      for (var back = 27; back >= 0; back--)
        HabitTryDay(
          date: addDays(today, -back),
          value: nothing ? null : 4000.0 + back * 200,
          parts: [HabitCount(value: nothing ? null : 4000.0 + back * 200, final_: back > 0)],
          status: nothing ? null : (back >= 20 ? HabitLogStatus.done : HabitLogStatus.missed),
          known: !nothing,
        ),
    ],
    kept: nothing ? 0 : 8,
    known: nothing ? 0 : 28,
    usual: nothing ? null : const HabitTryRange(low: 4600, high: 8800),
  ).toJson();
}

/// The apps and projects of the last four weeks, as the page "Czas" gets them.
Json _time({List<TimeAppTotal> apps = const [], List<String> projects = const []}) => TimeReport(
  from: '',
  to: '',
  days: const [],
  usual: const TimeUsual(screenSec: null, unlocks: null, codingSec: null, focusSec: null),
  apps: apps,
  projects: [for (final name in projects) NamedSeconds(name: name, seconds: 3600)],
  languages: const [],
  screenByHour: null,
  codingByHour: null,
  screenByWeekday: const [],
  codingByWeekday: const [],
  training: const TimeTraining(screenSec: null, codingSec: null, focusSec: null, sleepHours: null),
).toJson();

/// A server that takes a habit, tries a rule and has an empty day.
Map<String, Object?> _server([Map<String, Object?> more = const {}]) => {
  'GET /api/v1/today': (http.Request request) => day(request.url.queryParameters['date']!, const []).toJson(),
  'POST /api/v1/habits/try': _tried,
  'PUT /api/v1/habits/*': const <String, Object?>{},
  ...more,
};

/// The app with the screen at [path] open, on a phone long enough to hold the form of a habit with
/// three conditions: a tap reaches only what is on the screen.
Future<Phone> _open(WidgetTester tester, String path, Map<String, Object?> answers) async {
  final phone = await openAt(tester, path, answers);
  tester.view.physicalSize = const Size(1080, 16000);
  await settle(tester);
  return phone;
}

Finder _field(String label, [int at = 0]) => find.ancestor(of: find.text(label), matching: find.byType(Field)).at(at);

/// Lets the form ask about the rule: it waits a moment after the last change.
Future<void> _wait(WidgetTester tester) async {
  await settle(tester);
  await tester.pump(const Duration(milliseconds: 700));
  await settle(tester);
}

/// Picks [value] in the list under [label], as a tap on it in the open list does.
Future<void> _choose<T>(WidgetTester tester, String label, T value, {int at = 0}) async {
  final list = tester.widget<DropdownButton<T>>(find.descendant(of: _field(label, at), matching: find.byType(DropdownButton<T>)));
  expect(list.items!.map((item) => item.value), contains(value), reason: '$label offers $value');
  list.onChanged!(value);
  await _wait(tester);
}

/// What is chosen in the list under [label], and what it offers.
DropdownButton<T> _list<T>(WidgetTester tester, String label, {int at = 0}) =>
    tester.widget<DropdownButton<T>>(find.descendant(of: _field(label, at), matching: find.byType(DropdownButton<T>)));

Future<void> _type(WidgetTester tester, String label, String text, {int at = 0}) async {
  await tester.enterText(find.descendant(of: _field(label, at), matching: find.byType(TextField)), text);
  await _wait(tester);
}

String _typed(WidgetTester tester, String label, {int at = 0}) =>
    tester.widget<TextField>(find.descendant(of: _field(label, at), matching: find.byType(TextField))).controller!.text;

Finder _button(String label) => find.widgetWithText(Btn, label);

/// The last thing the server was sent to a path that begins so.
Json _sent(Phone phone, String method, String path) =>
    jsonDecode(phone.server.requests.lastWhere((request) => request.method == method && request.url.path.startsWith(path)).body) as Json;

/// The habit as it was last saved.
Json _saved(Phone phone) => _sent(phone, 'PUT', '/api/v1/habits/');

int _asked(Phone phone, String line) => phone.server.log.where((asked) => asked == line).length;

/// A new habit with a name, kept by a rule that begins with the first thing there is to count.
Future<Phone> _newRuled(WidgetTester tester, {Map<String, Object?> more = const {}}) async {
  final phone = await _open(tester, '/habits/new', _server(more));
  await _type(tester, t('habits.form.name'), 'Nawyk');
  await tap(tester, find.text(t('habits.rule.byRule')));
  return phone;
}

void main() {
  setUpAll(prepare);

  group('what is sent', () {
    HabitInput input(HabitRule? rule, {HabitAuto? auto}) => HabitInput(
      name: 'Kroki',
      kind: HabitKind.boolean,
      area: Area.strength,
      unit: null,
      target: null,
      minimalTarget: null,
      cue: null,
      minimalLabel: null,
      schedule: const HabitScheduleDaily(),
      templateId: null,
      auto: auto,
      rule: rule,
      effectiveFrom: '2026-12-24',
    );

    test('always says the rule, also when there is none: left out, the server would keep the one it has', () {
      final table = content.ruleTable;
      // The generated code leaves out what is null, which here would mean "as it was".
      expect(input(null).toJson().containsKey('rule'), isFalse);
      expect(habitBody(table, input(null)), allOf(containsPair('rule', null), containsPair('auto', null)));
      expect(habitBody(table, input(_steps))['rule'], {
        'weekly': false,
        'all': [
          {'of': 'steps', 'least': 8000},
        ],
      });
      // An app from before rules reads the same thing its own way.
      const sleep = HabitRule(weekly: false, all: [HabitCondition(of: 'sleep_hours', least: 7)]);
      expect(habitBody(table, input(sleep, auto: const HabitAutoSleep(hours: 7))), containsPair('auto', {'type': 'sleep', 'hours': 7}));
    });

    test('a rule of a later version of the app is not sent at all, so that the server keeps it as it is', () {
      final later = HabitRule.fromJson(_later);
      // This version would write it down without what it has no name for.
      expect(later.toJson().toString(), isNot(contains('zone')));
      final body = habitBody(content.ruleTable, input(later));
      expect(body.containsKey('rule'), isFalse);
      expect(body, containsPair('auto', null));
      expect(body, containsPair('name', 'Kroki'));
    });
  });

  group('the form', () {
    testWidgets('a habit ticked by hand asks nothing about a rule and is saved with none', (tester) async {
      final phone = await _open(tester, '/habits/new', _server());
      expect(find.text(t('habits.rule.title')), findsOneWidget);
      expect(find.text(t('habits.rule.byHandHelp')), findsOneWidget);
      expect(find.text(t('habits.rule.byRuleHelp')), findsOneWidget);
      expect(find.text(t('habits.rule.source')), findsNothing);
      expect(find.byType(RulePreview), findsOneWidget);
      expect(find.text(t('habits.rule.preview.title', {'n': 28})), findsNothing);

      await _type(tester, t('habits.form.name'), 'Spacer');
      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone), allOf(containsPair('name', 'Spacer'), containsPair('rule', null), containsPair('auto', null)));
      expect(_saved(phone)['schedule'], {'type': 'daily'});
      // Nothing was tried: there was no rule to try.
      expect(_asked(phone, 'POST /api/v1/habits/try'), 0);
      await close(tester, phone);
    });

    testWidgets('one condition: the fields are those of its source, the rule is said in words, and the last four weeks are tried', (tester) async {
      final phone = await _newRuled(tester);
      // The first thing there is to count, with the number it starts at.
      expect(_list<String>(tester, t('habits.rule.source')).value, 'workouts');
      expect(_typed(tester, t('habits.rule.amount')), '1');
      expect(find.text('1 trening dziennie'), findsOneWidget);
      // Workouts are never asked for "at most".
      expect(find.byType(Segments<RuleLimit>), findsNothing);

      await _choose(tester, t('habits.rule.source'), 'steps');
      expect(_typed(tester, t('habits.rule.amount')), '8000');
      expect(find.text('kroków'), findsOneWidget);
      expect(find.text(t('habits.rule.about.steps')), findsOneWidget);
      expect(find.text('Kroki: co najmniej 8000 dziennie'), findsOneWidget);
      expect(find.text(t('habits.rule.notes.byHand')), findsOneWidget);
      // Steps are not narrowed to anything, and are not counted next to sleep.
      expect(_list<RuleWhen>(tester, t('habits.rule.time')).items!.map((item) => item.value), [RuleWhen.day, RuleWhen.hours]);
      expect(find.text(t('habits.rule.only.apps')), findsNothing);

      // The server was asked about the habit as it would be saved, and nothing was saved by asking.
      final asked = _sent(phone, 'POST', '/api/v1/habits/try');
      expect(asked['kind'], 'boolean');
      expect(asked['rule'], {
        'weekly': false,
        'all': [
          {'of': 'steps', 'least': 8000},
        ],
      });
      expect(asked['schedule'], {'type': 'daily'});
      expect(phone.server.log.where((line) => line.startsWith('PUT /api/v1/habits/')), isEmpty);
      expect(find.text(t('habits.rule.preview.title', {'n': 28})), findsOneWidget);
      expect(find.text('Nawyk zaliczyłby się 8 razy.'), findsOneWidget);
      expect(find.text('Zwykle wychodziło od 4600 do 8800.'), findsOneWidget);
      expect(find.text('co najmniej 8000'), findsOneWidget);
      expect(find.text(t('habits.rule.preview.known', {'known': 28, 'n': 28})), findsNothing);

      // A number that is no number is said at its field, and nothing is saved.
      await _type(tester, t('habits.rule.amount'), 'dużo');
      expect(find.text('Kroki: co najmniej 8000 dziennie'), findsNothing);
      expect(find.text(t('habits.rule.preview.title', {'n': 28})), findsNothing);
      await tap(tester, _button(t('habits.create')));
      expect(find.text(t('habits.rule.problems.number')), findsOneWidget);
      expect(phone.server.log.where((line) => line.startsWith('PUT /api/v1/habits/')), isEmpty);

      // So is one the source does not allow.
      await _type(tester, t('habits.rule.amount'), '0');
      await tap(tester, _button(t('habits.create')));
      expect(find.textContaining('Podaj liczbę większą od zera'), findsOneWidget);
      expect(phone.server.log.where((line) => line.startsWith('PUT /api/v1/habits/')), isEmpty);

      final before = _asked(phone, 'POST /api/v1/habits/try');
      await _type(tester, t('habits.rule.amount'), '10000');
      expect(_asked(phone, 'POST /api/v1/habits/try'), before + 1);
      expect(find.text('Kroki: co najmniej 10000 dziennie'), findsOneWidget);
      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone)['rule'], {
        'weekly': false,
        'all': [
          {'of': 'steps', 'least': 10000},
        ],
      });
      // An app from before rules has no way to read steps: to it the habit is ticked by hand.
      expect(_saved(phone), containsPair('auto', null));
      await close(tester, phone);
    });

    testWidgets('the last four weeks: a day says what the rule counted when it is pointed at, and all of them are there as a table', (tester) async {
      final handle = tester.ensureSemantics();
      final phone = await _newRuled(tester);
      await _choose(tester, t('habits.rule.source'), 'steps');
      final today = _sent(phone, 'POST', '/api/v1/habits/try')['date'] as String;
      // Somebody who hears the screen is told what the chart is of, and of which days.
      expect(
        find.bySemanticsLabel(
          t('chart.summary', {
            'label': t('habits.rule.preview.title', {'n': 28}),
            'from': dayMonthYear(addDays(today, -27)),
            'to': dayMonthYear(today),
          }),
        ),
        findsOneWidget,
      );
      expect(find.text(t('habits.rule.preview.other')), findsOneWidget);
      // Every day had something to go by, so no mark stands for one that had not.
      expect(find.text(t('habits.rule.preview.unknown')), findsNothing);

      // The first of the days, at the left edge: kept, with its number.
      final chart = find.descendant(of: find.byType(RulePreview), matching: find.byType(GestureDetector)).first;
      expect(find.text('9400 z 8000 kroków'), findsNothing);
      await tester.tapAt(tester.getTopLeft(chart) + const Offset(8, 50));
      await settle(tester);
      expect(find.text(capitalised(weekdayDayMonth(addDays(today, -27)))), findsOneWidget);
      expect(find.text('9400 z 8000 kroków'), findsOneWidget);
      // A second tap on the same day puts its words away.
      await tester.tapAt(tester.getTopLeft(chart) + const Offset(8, 50));
      await settle(tester);
      expect(find.text('9400 z 8000 kroków'), findsNothing);

      await tap(tester, _button(t('chart.showTable')));
      expect(find.text('9400 z 8000 kroków · ${t('habits.status.done')}'), findsOneWidget);
      expect(find.text('7800 z 8000 kroków'), findsOneWidget);
      expect(find.text('4000 z 8000 kroków'), findsOneWidget);
      expect(find.text(capitalised(weekdayDayMonthShort(today))), findsOneWidget);
      await tap(tester, _button(t('chart.hideTable')));
      expect(find.text('4000 z 8000 kroków'), findsNothing);
      handle.dispose();
      await close(tester, phone);
    });

    testWidgets('three conditions: each has its own fields, all of them have to hold, and there is no fourth', (tester) async {
      final phone = await _newRuled(tester);
      // One condition has no number of its own and cannot be taken away.
      expect(find.text(t('habits.rule.condition', {'n': 1})), findsNothing);
      await tap(tester, _button(t('habits.rule.add')));
      await tap(tester, _button(t('habits.rule.add')));
      for (final n in [1, 2, 3]) {
        expect(find.text(t('habits.rule.condition', {'n': n})), findsOneWidget);
      }
      expect(_button(t('habits.rule.add')), findsNothing);
      // A new condition counts something the rule does not count yet.
      expect(
        [
          for (final at in [0, 1, 2]) _list<String>(tester, t('habits.rule.source'), at: at).value,
        ],
        ['workouts', 'workout_minutes', 'sleep_hours'],
      );
      expect(find.text('1 trening dziennie'), findsOneWidget);
      expect(find.text('Czas treningu: co najmniej 45 min dziennie'), findsOneWidget);
      expect(find.text('Sen: co najmniej 7 h'), findsOneWidget);
      expect(find.text(t('habits.rule.allMust')), findsOneWidget);
      // A night is counted a day, so with sleep among them the week is not on offer.
      expect(tester.widget<SwitchRow>(find.byType(SwitchRow)).onChanged, isNull);
      expect(find.text(t('habits.rule.weeklyOff')), findsOneWidget);

      await _choose(tester, t('habits.rule.source'), 'journal', at: 1);
      await _type(tester, t('habits.rule.amount'), '2', at: 1);
      expect(find.text('Dziennik: co najmniej 2 wpisy dziennie'), findsOneWidget);

      // Without the third the rule can go by the week again.
      await tap(tester, find.byTooltip(t('habits.rule.remove', {'n': 3})));
      expect(find.text(t('habits.rule.condition', {'n': 3})), findsNothing);
      expect(tester.widget<SwitchRow>(find.byType(SwitchRow)).onChanged, isNotNull);
      await tap(tester, _button(t('habits.rule.add')));
      await _choose(tester, t('habits.rule.source'), 'food_logged', at: 2);
      // What is so or is not on a day has no number to ask for.
      expect(find.descendant(of: find.byType(RuleFields), matching: find.byType(TextField)), findsNWidgets(2));

      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone)['rule'], {
        'weekly': false,
        'all': [
          {'of': 'workouts', 'least': 1},
          {'of': 'journal', 'least': 2},
          {'of': 'food_logged', 'least': 1},
        ],
      });
      expect(_saved(phone), containsPair('auto', null));
      await close(tester, phone);
    });

    testWidgets('over a week: the habit is kept once a week, so how often and a smaller version are not asked for', (tester) async {
      final phone = await _newRuled(tester);
      expect(find.text(t('habits.form.schedule')), findsOneWidget);
      await tap(tester, _button('3 treningi w tygodniu'));
      expect(tester.widget<SwitchRow>(find.byType(SwitchRow)).value, isTrue);
      expect(_typed(tester, t('habits.rule.amount')), '3');
      expect(find.text('3 treningi w tygodniu'), findsNWidgets(2));
      expect(find.text(t('habits.rule.notes.weekly')), findsOneWidget);
      expect(find.text(t('habits.rule.onceAWeek')), findsOneWidget);
      expect(find.text(t('habits.form.schedule')), findsNothing);
      expect(find.text(t('habits.rule.preview.weekly')), findsOneWidget);
      // What cannot add up over a week is not on offer.
      expect(_list<String>(tester, t('habits.rule.source')).items!.map((item) => item.value), isNot(contains('sleep_hours')));
      expect(_sent(phone, 'POST', '/api/v1/habits/try')['schedule'], {'type': 'timesPerWeek', 'times': 1});

      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone)['rule'], {
        'weekly': true,
        'all': [
          {'of': 'workouts', 'least': 3},
        ],
      });
      expect(_saved(phone)['schedule'], {'type': 'timesPerWeek', 'times': 1});
      await close(tester, phone);
    });

    testWidgets('an amount over a week has its target for the week, in the unit of what the rule counts', (tester) async {
      final phone = await _open(tester, '/habits/new', _server());
      await _type(tester, t('habits.form.name'), 'Kodowanie');
      await _choose(tester, t('habits.form.kind'), HabitKind.duration);
      await tap(tester, find.text(t('habits.rule.byRule')));
      // The threshold of an amount is its target: the condition asks for no number, and there is one condition.
      expect(find.text(t('habits.rule.byTarget')), findsOneWidget);
      expect(find.text(t('habits.rule.amount')), findsNothing);
      expect(_button(t('habits.rule.add')), findsNothing);
      expect(find.text(t('habits.form.minimalTarget')), findsOneWidget);

      await _choose(tester, t('habits.rule.source'), 'coding_minutes');
      expect(find.text(t('habits.rule.unitFromRule')), findsOneWidget);
      expect(find.text('Kodowanie: co najmniej tyle, ile wynosi cel'), findsOneWidget);
      await tap(tester, find.text(t('habits.rule.weekly')));
      expect(find.text(t('habits.rule.targetWeek')), findsOneWidget);
      expect(find.text(t('habits.form.minimalTarget')), findsNothing);
      await _type(tester, t('habits.rule.targetWeek'), '600');
      expect(find.text('Kodowanie: co najmniej 10 h w tygodniu'), findsOneWidget);

      await tap(tester, _button(t('habits.create')));
      expect(
        _saved(phone),
        allOf(containsPair('kind', 'duration'), containsPair('target', 600), containsPair('unit', 'min'), containsPair('minimalTarget', null)),
      );
      expect(_saved(phone)['rule'], {
        'weekly': true,
        'all': [
          {'of': 'coding_minutes'},
        ],
      });
      await close(tester, phone);
    });

    testWidgets('at most: there is no hour to be reminded at, and the rule says when it gets settled', (tester) async {
      final phone = await _newRuled(tester);
      expect(find.text(t('habits.form.time')), findsOneWidget);
      await tap(tester, _button('Telefon do 2 godzin dziennie'));
      expect(_list<String>(tester, t('habits.rule.source')).value, 'screen_minutes');
      expect(tester.widget<Segments<RuleLimit>>(find.byType(Segments<RuleLimit>)).value, RuleLimit.most);
      expect(find.text('Telefon: najwyżej 2 h dziennie'), findsOneWidget);
      expect(find.text(t('habits.rule.notes.atMost')), findsOneWidget);
      expect(find.text(t('habits.rule.noReminder')), findsOneWidget);
      expect(find.text(t('habits.form.time')), findsNothing);
      expect(find.text('najwyżej 2 h'), findsOneWidget);

      // Back to "at least", and the hour can be asked for again.
      await tap(tester, find.descendant(of: find.byType(Segments<RuleLimit>), matching: find.text(t('habits.rule.limits.least'))));
      expect(find.text(t('habits.rule.noReminder')), findsNothing);
      expect(find.text(t('habits.form.time')), findsOneWidget);
      await tap(tester, find.descendant(of: find.byType(Segments<RuleLimit>), matching: find.text(t('habits.rule.limits.most'))));

      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone)['rule'], {
        'weekly': false,
        'all': [
          {'of': 'screen_minutes', 'most': 120},
        ],
      });
      expect(_saved(phone).containsKey('time'), isFalse);
      await close(tester, phone);
    });

    testWidgets('next to sleep: the phone is counted as a whole, for as long as is chosen, and only a day at a time', (tester) async {
      final phone = await _newRuled(
        tester,
        more: {
          'GET /api/v1/time': _time(
            apps: const [TimeAppTotal(id: 'com.instagram.android', name: 'Instagram', seconds: 7200, days: 20)],
          ),
        },
      );
      await tap(tester, _button('Telefon odłożony przed snem'));
      expect(_list<RuleWhen>(tester, t('habits.rule.time')).value, RuleWhen.bedtime);
      expect(_list<int>(tester, t('habits.rule.within')).value, 60);
      expect(find.text('Telefon: najwyżej 10 min w godzinie przed snem'), findsOneWidget);
      expect(find.text(t('habits.rule.notes.bedtime')), findsOneWidget);
      // Not app by app, and not over a week.
      expect(find.text(t('habits.rule.only.apps')), findsNothing);
      expect(tester.widget<SwitchRow>(find.byType(SwitchRow)).onChanged, isNull);

      await _choose(tester, t('habits.rule.within'), 30);
      expect(find.text('Telefon: najwyżej 10 min w ostatnich 30 min przed snem'), findsOneWidget);
      await _choose(tester, t('habits.rule.time'), RuleWhen.waking);
      expect(find.text('Telefon: najwyżej 10 min w pierwszych 30 min po przebudzeniu'), findsOneWidget);
      expect(find.text(t('habits.rule.notes.bedtime')), findsNothing);

      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone)['rule'], {
        'weekly': false,
        'all': [
          {'of': 'screen_minutes', 'near': 'waking', 'within': 30, 'most': 10},
        ],
      });
      await close(tester, phone);
    });

    testWidgets('between hours, also over midnight: the rule says to which day such hours belong', (tester) async {
      final phone = await _newRuled(tester);
      await tap(tester, _button('Kodowanie przed południem'));
      expect(_list<RuleWhen>(tester, t('habits.rule.time')).value, RuleWhen.hours);
      expect(_list<int>(tester, t('habits.rule.from')).value, 6);
      expect(_list<int>(tester, t('habits.rule.to')).value, 12);
      expect(find.text('Kodowanie: co najmniej 1 h między 6:00 a 12:00'), findsOneWidget);
      expect(find.text(t('habits.rule.notes.overMidnight')), findsNothing);

      await _choose(tester, t('habits.rule.from'), 22);
      await _choose(tester, t('habits.rule.to'), 2);
      expect(find.text('Kodowanie: co najmniej 1 h między 22:00 a 2:00'), findsOneWidget);
      expect(find.text(t('habits.rule.notes.overMidnight')), findsOneWidget);
      // A window does not end at the hour it begins at.
      expect(_list<int>(tester, t('habits.rule.to')).items!.map((item) => item.value), isNot(contains(22)));
      await _choose(tester, t('habits.rule.from'), 2);
      expect(_list<int>(tester, t('habits.rule.to')).value, 3);
      await _choose(tester, t('habits.rule.from'), 22);
      await _choose(tester, t('habits.rule.to'), 2);

      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone)['rule'], {
        'weekly': false,
        'all': [
          {'of': 'coding_minutes', 'from': 22, 'to': 2, 'least': 60},
        ],
      });
      await close(tester, phone);
    });

    testWidgets('only some apps and projects: those of the last four weeks are on offer, by their names', (tester) async {
      final phone = await _open(
        tester,
        '/habits/new',
        _server({
          'GET /api/v1/time': _time(
            apps: const [
              TimeAppTotal(id: 'com.instagram.android', name: 'Instagram', seconds: 7200, days: 20),
              TimeAppTotal(id: 'org.wikipedia', name: 'Wikipedia', seconds: 600, days: 3),
            ],
            projects: ['baseline', 'blog'],
          ),
        }),
      );
      final before = _asked(phone, 'GET /api/v1/time');
      await _type(tester, t('habits.form.name'), 'Nawyk');
      await tap(tester, find.text(t('habits.rule.byRule')));
      // The form asks nobody about apps before a condition can be narrowed to them.
      expect(_asked(phone, 'GET /api/v1/time'), before);
      await tap(tester, _button('Telefon do 2 godzin dziennie'));
      expect(_asked(phone, 'GET /api/v1/time'), before + 1);
      final asked = phone.server.requests.lastWhere((request) => request.url.path == '/api/v1/time').url.queryParameters;
      expect(diffDays(asked['from']!, asked['to']!), 27);
      expect(find.text(t('habits.rule.only.apps')), findsOneWidget);
      expect(find.text(t('habits.rule.onlyAll.apps')), findsOneWidget);

      await tap(tester, find.widgetWithText(Chip2, 'Instagram'));
      expect(find.text(t('habits.rule.onlyAll.apps')), findsNothing);
      expect(find.text('Telefon (Instagram): najwyżej 2 h dziennie'), findsOneWidget);
      expect((_sent(phone, 'POST', '/api/v1/habits/try')['rule'] as Json)['all'], [
        {
          'of': 'screen_minutes',
          'only': ['com.instagram.android'],
          'most': 120,
        },
      ]);

      await tap(tester, _button(t('habits.rule.add')));
      await _choose(tester, t('habits.rule.source'), 'coding_minutes', at: 1);
      await tap(tester, find.widgetWithText(Chip2, 'blog'));
      await tap(tester, _button(t('habits.rule.add')));
      await _choose(tester, t('habits.rule.source'), 'journal', at: 2);
      // The kinds of entries are those of the app, with no server asked.
      await tap(tester, find.widgetWithText(Chip2, 'Poranna intencja'));
      expect(find.text('Dziennik (Poranna intencja): co najmniej 1 wpis dziennie'), findsOneWidget);

      await tap(tester, _button(t('habits.create')));
      expect(((_saved(phone)['rule'] as Json)['all'] as List).map((condition) => (condition as Json)['only']), [
        ['com.instagram.android'],
        ['blog'],
        ['morning'],
      ]);
      await close(tester, phone);
    });

    testWidgets('a server from before it counted time offers no apps, and the rule is made all the same', (tester) async {
      final phone = await _newRuled(tester);
      final before = _asked(phone, 'GET /api/v1/time');
      await tap(tester, _button('Telefon do 2 godzin dziennie'));
      expect(_asked(phone, 'GET /api/v1/time'), before + 1);
      expect(find.byType(Chip2), findsNothing);
      expect(find.text(t('habits.rule.onlyNone.apps')), findsOneWidget);
      expect(find.text(t('habits.rule.onlyAll.apps')), findsOneWidget);
      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone)['rule'], {
        'weekly': false,
        'all': [
          {'of': 'screen_minutes', 'most': 120},
        ],
      });
      await close(tester, phone);
    });

    testWidgets('without an answer about the last weeks the form says so, and the habit is saved all the same', (tester) async {
      // A server from before rules does not know the question.
      final phone = await _newRuled(tester, more: {'POST /api/v1/habits/try': http.Response('{}', 404)});
      await _choose(tester, t('habits.rule.source'), 'steps');
      expect(_asked(phone, 'POST /api/v1/habits/try'), greaterThan(0));
      expect(find.text(t('habits.rule.preview.title', {'n': 28})), findsOneWidget);
      expect(find.text(t('habits.rule.preview.failed')), findsOneWidget);
      expect(find.text('Kroki: co najmniej 8000 dziennie'), findsOneWidget);
      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone)['rule'], {
        'weekly': false,
        'all': [
          {'of': 'steps', 'least': 8000},
        ],
      });
      await close(tester, phone);
    });

    testWidgets('without a connection the form says that the last weeks cannot be shown, and stays ready to save', (tester) async {
      final phone = await _newRuled(tester);
      phone.server.online = false;
      await _choose(tester, t('habits.rule.source'), 'steps');
      expect(find.text(t('habits.rule.preview.failed')), findsOneWidget);
      expect(find.text('Kroki: co najmniej 8000 dziennie'), findsOneWidget);
      expect(tester.widget<Btn>(_button(t('habits.create'))).onPressed, isNotNull);
      // The connection is back before the habit is saved: nothing more has to be done to the form.
      phone.server.online = true;
      await tap(tester, _button(t('habits.create')));
      expect(_saved(phone)['rule'], {
        'weekly': false,
        'all': [
          {'of': 'steps', 'least': 8000},
        ],
      });
      await close(tester, phone);
    });

    testWidgets('days with nothing to go by: the form says what has to be recorded first', (tester) async {
      final phone = await _newRuled(tester, more: {'POST /api/v1/habits/try': (http.Request request) => _tried(request, nothing: true)});
      await tap(tester, _button('Telefon odłożony przed snem'));
      expect(find.text(t('habits.rule.preview.needsTitle')), findsOneWidget);
      expect(find.text(t('habits.rule.preview.needs.near')), findsOneWidget);
      expect(find.text(t('habits.rule.preview.keptNone')), findsNothing);
      await close(tester, phone);
    });
  });

  group('a habit that has a rule', () {
    testWidgets('moved back to ticking by hand, it loses the rule; left as it is, it keeps it', (tester) async {
      final kroki = _habit('kroki', rule: _steps);
      final phone = await _open(tester, '/habits/kroki', _server({'GET /api/v1/habits/kroki/history': (http.Request request) => _history(kroki, request)}));
      await tap(tester, _button(t('habits.edit')));
      expect(_list<String>(tester, t('habits.rule.source')).value, 'steps');
      expect(_typed(tester, t('habits.rule.amount')), '8000');
      await tap(tester, _button(t('common.save')));
      expect(_saved(phone)['rule'], _steps.toJson());

      await tap(tester, _button(t('habits.edit')));
      await tap(tester, find.text(t('habits.rule.byHand')));
      expect(find.text(t('habits.rule.source')), findsNothing);
      await tap(tester, _button(t('common.save')));
      expect(_saved(phone), allOf(containsPair('rule', null), containsPair('auto', null)));
      await close(tester, phone);
    });

    testWidgets('a habit saved before rules opens with the rule its automatic keeping means', (tester) async {
      final sen = _habit('sen', auto: const HabitAutoSleep(hours: 7.5));
      final phone = await _open(tester, '/habits/sen', _server({'GET /api/v1/habits/sen/history': (http.Request request) => _history(sen, request)}));
      await tap(tester, _button(t('habits.edit')));
      expect(_list<String>(tester, t('habits.rule.source')).value, 'sleep_hours');
      expect(_typed(tester, t('habits.rule.amount')), '7,5');
      expect(find.text('Sen: co najmniej 7 h 30 min'), findsOneWidget);
      await tap(tester, _button(t('common.save')));
      expect(_saved(phone)['rule'], {
        'weekly': false,
        'all': [
          {'of': 'sleep_hours', 'least': 7.5},
        ],
      });
      expect(_saved(phone)['auto'], {'type': 'sleep', 'hours': 7.5});
      await close(tester, phone);
    });

    testWidgets('a rule of a later version of the app is said to be one, cannot be changed here, and stays as it is', (tester) async {
      final tetno = _habit('tetno', time: '18:00');
      final phone = await _open(
        tester,
        '/habits/tetno',
        _server({'GET /api/v1/habits/tetno/history': (http.Request request) => _history(tetno, request, rule: _later)}),
      );
      // The page says what it can of the rule.
      expect(find.text(t('habits.rule.title')), findsOneWidget);
      expect(find.text(t('habits.rule.words.unknown')), findsOneWidget);

      await tap(tester, _button(t('habits.edit')));
      expect(find.text(t('habits.rule.foreign')), findsOneWidget);
      expect(find.text(t('habits.rule.words.unknown')), findsNWidgets(2));
      expect(find.text(t('habits.rule.byHand')), findsNothing);
      expect(find.text(t('habits.rule.source')), findsNothing);
      // This version cannot say what the server would make of it.
      expect(_asked(phone, 'POST /api/v1/habits/try'), 0);

      await _type(tester, t('habits.form.name'), 'Tętno w strefie');
      await tap(tester, _button(t('common.save')));
      expect(_saved(phone), containsPair('name', 'Tętno w strefie'));
      expect(_saved(phone).containsKey('rule'), isFalse);
      expect(_saved(phone), containsPair('auto', null));
      expect(_saved(phone), containsPair('time', '18:00'));

      // The archive takes it as it is too.
      await tap(tester, _button(t('habits.archive')));
      expect(_saved(phone), containsPair('archived', true));
      expect(_saved(phone).containsKey('rule'), isFalse);
      await close(tester, phone);
    });

    testWidgets('its page says the rule in words, with the names of apps, and what the rule counted today', (tester) async {
      final telefon = _habit(
        'telefon',
        rule: const HabitRule(
          weekly: false,
          all: [
            HabitCondition(of: 'screen_minutes', only: ['com.instagram.android'], most: 30),
            HabitCondition(of: 'steps', least: 8000),
          ],
        ),
      );
      final phone = await _open(tester, '/habits/telefon', {
        'GET /api/v1/habits/telefon/history': (http.Request request) => _history(telefon, request),
        'GET /api/v1/today': (http.Request request) => day(request.url.queryParameters['date']!, [
          _item(telefon, counted: [12, 5400]),
        ]).toJson(),
        'GET /api/v1/time': _time(
          apps: const [TimeAppTotal(id: 'com.instagram.android', name: 'Instagram', seconds: 7200, days: 20)],
        ),
      });
      expect(find.text(t('habits.rule.title')), findsOneWidget);
      expect(find.text('Telefon (Instagram): najwyżej 30 min dziennie'), findsOneWidget);
      expect(find.text('Kroki: co najmniej 8000 dziennie'), findsOneWidget);
      expect(find.text(t('habits.rule.allMust')), findsOneWidget);
      expect(find.text(t('habits.rule.notes.atMost')), findsOneWidget);
      expect(find.text(t('habits.rule.notes.byHand')), findsOneWidget);
      // Today so far, a line for each condition.
      expect(find.text('${t('today.title')} · ${t('habits.rule.running')}'), findsOneWidget);
      expect(find.text('Telefon: 12 min z najwyżej 30 min'), findsOneWidget);
      expect(find.text('Kroki: 5400 z 8000 kroków'), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('its page says the rule also when nobody answers about apps or about today', (tester) async {
      final telefon = _habit(
        'telefon',
        rule: const HabitRule(
          weekly: false,
          all: [
            HabitCondition(of: 'screen_minutes', only: ['com.instagram.android'], most: 30),
          ],
        ),
      );
      final phone = await _open(tester, '/habits/telefon', {'GET /api/v1/habits/telefon/history': (http.Request request) => _history(telefon, request)});
      // An app nobody has named here is said by its id.
      expect(find.text('Telefon (com.instagram.android): najwyżej 30 min dziennie'), findsOneWidget);
      expect(find.textContaining(t('habits.rule.running')), findsNothing);
      expect(find.text(t('habits.rule.notes.byHand')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('a habit without a rule has no word about one on its page', (tester) async {
      final spacer = _habit('spacer');
      final phone = await _open(tester, '/habits/spacer', {'GET /api/v1/habits/spacer/history': (http.Request request) => _history(spacer, request)});
      expect(find.text('spacer'), findsWidgets);
      expect(find.text(t('habits.rule.title')), findsNothing);
      await close(tester, phone);
    });
  });

  group('the row of a day', () {
    Finder row(String id) => find.byKey(ValueKey(id));
    Finder inRow(String id, Finder what) => find.descendant(of: row(id), matching: what);
    RoundTick tick(WidgetTester tester, String id) => tester.widget<RoundTick>(inRow(id, find.byType(RoundTick)));

    Future<Phone> open(WidgetTester tester, List<TodayHabit> habits) => _open(tester, '/', {
      'GET /api/v1/today': (http.Request request) => day(request.url.queryParameters['date']!, habits).toJson(),
      'PUT /api/v1/habits/*': const <String, Object?>{},
    });

    testWidgets('says what the rule counted so far next to what it asks for, and whether the count goes on', (tester) async {
      final phone = await open(tester, [
        _item(_habit('kroki', rule: _steps), counted: [5400]),
        _item(
          _habit('wczoraj', rule: _steps),
          counted: [9100],
          settled: true,
          log: HabitLogStatus.done,
          auto: true,
        ),
        _item(
          _habit(
            'oba',
            rule: const HabitRule(
              weekly: false,
              all: [
                HabitCondition(of: 'steps', least: 8000),
                HabitCondition(of: 'food_logged', least: 1),
              ],
            ),
          ),
          counted: [5400, 0],
        ),
        // The server keeps no count of a day with nothing to go by.
        _item(_habit('nic', rule: _steps)),
        _item(
          _habit(
            'treningi',
            rule: const HabitRule(weekly: true, all: [HabitCondition(of: 'workouts', least: 3)]),
          ),
          counted: [2],
        ),
      ]);
      expect(find.byType(HabitRow), findsNWidgets(5));
      expect(inRow('kroki', find.text('5400 z 8000 kroków · ${t('habits.rule.running')}')), findsOneWidget);
      // Kept by the rule: there is no tap to take back, and nothing goes on.
      expect(inRow('wczoraj', find.text('9100 z 8000 kroków · ${t('habits.row.autoKept')}')), findsOneWidget);
      expect(tick(tester, 'wczoraj').enabled, isFalse);
      expect(tick(tester, 'wczoraj').on, isTrue);
      expect(inRow('oba', find.text('Kroki: 5400 z 8000 kroków · Posiłki zapisane w dzienniku: jeszcze nie · ${t('habits.rule.running')}')), findsOneWidget);
      // Nothing recorded is said as that, never as a zero.
      expect(inRow('nic', find.text(t('habits.rule.nothing.steps'))), findsOneWidget);
      expect(inRow('treningi', find.text('2 z 3 w tym tygodniu · ${t('habits.rule.running')}')), findsOneWidget);
      await close(tester, phone);
    });

    testWidgets('a habit with "at most" is being counted, not waiting to be done, and a day over it is an ordinary missed day', (tester) async {
      final phone = await open(tester, [
        _item(_habit('telefon', rule: _phone), counted: [45]),
        _item(
          _habit('ponad', rule: _phone),
          counted: [150],
          settled: true,
          log: HabitLogStatus.missed,
          auto: true,
        ),
        _item(_habit('spacer')),
      ]);
      expect(inRow('telefon', find.text('45 min z najwyżej 2 h · ${t('habits.rule.running')}')), findsOneWidget);
      expect(tick(tester, 'telefon').counting, isTrue);
      expect(inRow('telefon', find.byIcon(LucideIcons.gauge)), findsOneWidget);
      expect(inRow('spacer', find.byIcon(LucideIcons.gauge)), findsNothing);
      expect(tick(tester, 'spacer').counting, isFalse);

      // Over the limit: the number, and no word and no colour of its own.
      expect(inRow('ponad', find.text('2 h 30 min z najwyżej 2 h')), findsOneWidget);
      expect(tick(tester, 'ponad').on, isFalse);
      final colors = Theme.of(tester.element(row('ponad'))).colorScheme;
      for (final text in tester.widgetList<Text>(inRow('ponad', find.byType(Text)))) {
        expect(text.style?.color, isNot(colors.error), reason: text.data);
      }
      await close(tester, phone);
    });

    testWidgets('an amount a rule counts is not typed in, until it is logged by hand, which has the last word', (tester) async {
      final steps = _habit(
        'kroki',
        kind: HabitKind.quantity,
        target: 8000,
        unit: 'kroków',
        rule: const HabitRule(weekly: false, all: [HabitCondition(of: 'steps')]),
      );
      final phone = await open(tester, [
        _item(steps, counted: [5400]),
        _item(
          steps.copyWith(id: 'ręcznie', name: 'ręcznie'),
          counted: [5400],
          log: HabitLogStatus.partial,
          logged: 6000,
        ),
        _item(_habit('woda', kind: HabitKind.quantity, target: 8, unit: 'szklanek')),
      ]);
      expect(inRow('kroki', find.text('5400 z 8000 kroków · ${t('habits.rule.running')}')), findsOneWidget);
      expect(inRow('kroki', find.byTooltip(t('habits.row.more', {'name': 'kroki'}))), findsNothing);
      // What was logged by hand is what the row says, and it can be changed by hand.
      expect(inRow('ręcznie', find.text('6000 / 8000 kroków')), findsOneWidget);
      expect(inRow('ręcznie', find.byTooltip(t('habits.row.more', {'name': 'ręcznie'}))), findsOneWidget);
      // A habit without a rule is as it was.
      expect(inRow('woda', find.text('0 / 8 szklanek')), findsOneWidget);
      expect(inRow('woda', find.byTooltip(t('habits.row.more', {'name': 'woda'}))), findsOneWidget);

      // A tap on the round button still keeps a ruled habit by hand.
      final today = phone.server.requests.lastWhere((request) => request.url.path == '/api/v1/today').url.queryParameters['date']!;
      await tap(tester, inRow('kroki', find.byType(RoundTick)));
      expect(_sent(phone, 'PUT', '/api/v1/habits/kroki/logs/$today'), containsPair('status', 'done'));
      await close(tester, phone);
    });

    testWidgets('a rule of a later version of the app has no line here, and its amount has no number yet', (tester) async {
      final later = HabitRule.fromJson(_later);
      final phone = await open(tester, [
        _item(
          _habit('tętno', kind: HabitKind.duration, target: 30, unit: 'min', rule: later),
          counted: [12],
        ),
      ]);
      expect(inRow('tętno', find.text('– / 30 min')), findsOneWidget);
      expect(inRow('tętno', find.byTooltip(t('habits.row.more', {'name': 'tętno'}))), findsNothing);
      await close(tester, phone);
    });
  });
}
