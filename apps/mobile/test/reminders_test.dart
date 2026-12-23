import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/alarms.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/notices.dart';
import 'package:baseline/domain/reminders.dart';
import 'package:baseline/features/plan/planner_store.dart';
import 'package:baseline/features/progress/progress_page.dart';
import 'package:baseline/features/reminders/reminder_keeper.dart';
import 'package:baseline/features/today/today_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/widgets/inputs.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';
import 'support/day.dart';

const _stamp = '2026-12-01T08:00:00.000Z';

PlannerItem _item(String id, {required LocalDate date, PlannerKind kind = PlannerKind.task, Repeat? repeat, LocalDate? done}) => PlannerItem(
  id: id,
  kind: kind,
  title: 'Wizyta u lekarza',
  notes: '',
  date: date,
  time: null,
  durationMin: null,
  priority: Priority.normal,
  energy: null,
  repeat: repeat,
  doneDate: done,
  activity: null,
  seriesId: null,
  doneAt: null,
  createdAt: _stamp,
  updatedAt: _stamp,
);

Program _program(List<int> weekdays) => Program(
  id: 'program',
  name: 'Plan',
  note: null,
  active: true,
  days: [ProgramDay(id: 'a', name: 'Dzień A', weekdays: weekdays, exercises: const [])],
  createdAt: _stamp,
  updatedAt: _stamp,
);

const _off = ReminderSettings(plan: null, workout: null, checkin: null);
const _start = LevelProgress(level: 1, xp: 0, intoLevel: 0, levelSpan: 100, fraction: 0);
const _progress = Progress(
  overall: _start,
  areas: AreaLevels(strength: _start, nutrition: _start, mind: _start, organisation: _start),
);

void main() {
  setUpAll(prepare);

  group('what is due', () {
    // Thursday, 21:00 in Warsaw.
    final now = DateTime.utc(2026, 12, 17, 20);
    List<Reminder> all(
      ReminderSettings settings,
      KnownDays known, {
      DateTime? at,
      int dayStartHour = 0,
      HabitReminders habits = const HabitReminders(on: true, names: false),
      ReminderAnswers answers = const ReminderAnswers(),
    }) => remindersAhead(settings, known, now: at ?? now, timeZone: 'Europe/Warsaw', dayStartHour: dayStartHour, habits: habits, answers: answers);

    /// Those still to come: what Android is asked to show.
    List<Reminder> due(ReminderSettings settings, KnownDays known, {DateTime? at, int dayStartHour = 0}) =>
        all(settings, known, at: at, dayStartHour: dayStartHour).where((reminder) => !reminder.shown).toList();

    test('a check-in is asked about each evening it is missing, for a week ahead', () {
      final found = due(_off.copyWith(checkin: '20:30'), const KnownDays(checkedIn: {'2026-12-19'}));
      expect(found.map((reminder) => reminder.date), ['2026-12-18', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']);
      expect(found.first.at, DateTime.utc(2026, 12, 18, 19, 30));
    });

    test('a workout is reminded of on the days of the plan without one', () {
      final found = due(_off.copyWith(workout: '22:00'), KnownDays(program: _program([4, 6]), trained: const {'2026-12-17'}));
      expect(found.map((reminder) => reminder.date), ['2026-12-19']);
      expect(due(_off.copyWith(workout: '22:00'), const KnownDays()), isEmpty);
    });

    test('a morning is worth a word only when the day holds something to do', () {
      final known = KnownDays(
        items: [
          _item('done', date: '2026-12-18', done: '2026-12-18'),
          _item('open', date: '2026-12-20'),
          _item(
            'weekly',
            date: '2026-12-14',
            kind: PlannerKind.event,
            repeat: const Repeat(every: RepeatUnit.week, interval: 1, weekdays: [], until: null),
          ),
        ],
      );
      expect(due(_off.copyWith(plan: '08:00'), known).map((reminder) => reminder.date), ['2026-12-20', '2026-12-21']);
    });

    test('the hour stays the same when the clocks change', () {
      final found = due(_off.copyWith(checkin: '20:30'), const KnownDays(), at: DateTime.utc(2026, 10, 23, 12));
      expect(found.take(3).map((reminder) => reminder.at.hour), [18, 18, 19]);
    });

    test('an hour after midnight belongs to the day that is still going on', () {
      final found = due(_off.copyWith(checkin: '00:30'), const KnownDays(checkedIn: {'2026-12-17'}), dayStartHour: 3);
      expect(found.first.date, '2026-12-18');
      expect(found.first.at, DateTime.utc(2026, 12, 18, 23, 30));
    });

    test('one whose hour has passed today may still be on the screen, for as long as it is worth it', () {
      final settings = _off.copyWith(checkin: '20:30');
      final found = all(settings, const KnownDays());
      expect(found.first.shown, isTrue);
      expect((found.first.date, found.first.at), ('2026-12-17', DateTime.utc(2026, 12, 17, 19, 30)));
      expect(found.skip(1).every((reminder) => !reminder.shown), isTrue);
      expect(all(settings, const KnownDays(checkedIn: {'2026-12-17'})).where((reminder) => reminder.shown), isEmpty, reason: 'the check-in is done');
      // Yesterday is over: nothing of it stays.
      expect(all(settings, const KnownDays(), at: DateTime.utc(2026, 12, 17, 12)).where((reminder) => reminder.shown), isEmpty);
    });

    group('answered', () {
      final settings = _off.copyWith(checkin: '20:30');
      ReminderAnswers later(ReminderAnswers answers, DateTime at, {String row = 'checkin', LocalDate date = '2026-12-17', int dayStartHour = 0}) =>
          answers.later(row, date, now: at, timeZone: 'Europe/Warsaw', dayStartHour: dayStartHour);

      test('"in an hour" brings it back once more, sixty minutes after the tap', () {
        final answers = later(const ReminderAnswers(), now);
        expect(answers.againAt('checkin', '2026-12-17'), DateTime.utc(2026, 12, 17, 21));
        final found = all(settings, const KnownDays(), answers: answers);
        expect((found.first.date, found.first.at, found.first.shown), ('2026-12-17', DateTime.utc(2026, 12, 17, 21), false));
        expect(found[1].at, DateTime.utc(2026, 12, 18, 19, 30), reason: 'tomorrow has its own hour');
        // Once it is back it may stand there like any other.
        final back = all(settings, const KnownDays(), answers: answers, at: DateTime.utc(2026, 12, 17, 21, 5));
        expect((back.first.at, back.first.shown), (DateTime.utc(2026, 12, 17, 21), true));
      });

      test('not when the check-in was done meanwhile', () {
        final answers = later(const ReminderAnswers(), now);
        expect(all(settings, const KnownDays(checkedIn: {'2026-12-17'}), answers: answers).first.date, '2026-12-18');
      });

      test('said twice it keeps the first hour, and said again after it came back it gets another', () {
        final once = later(const ReminderAnswers(), now);
        expect(later(once, now.add(const Duration(minutes: 20))), once);
        final again = later(once, DateTime.utc(2026, 12, 17, 21, 10));
        expect(again.againAt('checkin', '2026-12-17'), DateTime.utc(2026, 12, 17, 22, 10));
      });

      test('not past the end of the day of the person, which may be after midnight', () {
        // 23:10: an hour later is tomorrow for somebody whose day starts at midnight.
        final late = DateTime.utc(2026, 12, 17, 22, 10);
        expect(later(const ReminderAnswers(), late), const ReminderAnswers());
        // With a day that starts at 4 it is still today, also at half past two in the night.
        expect(later(const ReminderAnswers(), late, dayStartHour: 4).againAt('checkin', '2026-12-17'), DateTime.utc(2026, 12, 17, 23, 10));
        final night = DateTime.utc(2026, 12, 18, 1, 30);
        expect(later(const ReminderAnswers(), night, dayStartHour: 4).againAt('checkin', '2026-12-17'), DateTime.utc(2026, 12, 18, 2, 30));
        expect(
          later(const ReminderAnswers(), DateTime.utc(2026, 12, 18, 2, 0), dayStartHour: 4),
          const ReminderAnswers(),
          reason: '03:00 and an hour is 04:00',
        );
        // And a day that is over does not come back at all.
        expect(later(const ReminderAnswers(), DateTime.utc(2026, 12, 18, 9)), const ReminderAnswers());
      });

      test('"not today" ends it for the day, whatever was said before, and tomorrow is as ever', () {
        final answers = later(const ReminderAnswers(), now).quiet('checkin', '2026-12-17');
        expect(answers.isQuiet('checkin', '2026-12-17'), isTrue);
        expect(later(answers, now), answers, reason: 'no way back from it');
        final found = all(settings, const KnownDays(), answers: answers);
        expect(found.first.date, '2026-12-18');
        expect(found.where((reminder) => reminder.shown), isEmpty, reason: 'what is on the screen goes');
        expect(
          all(
            _off.copyWith(plan: '20:30'),
            KnownDays(items: [_item('open', date: '2026-12-17')]),
            answers: answers,
          ).first.shown,
          isTrue,
          reason: 'another kind',
        );
      });

      test('they are kept as they are, and the days that are over are forgotten', () {
        final answers = later(const ReminderAnswers(), now).quiet('plan', '2026-12-16').quiet(habitRow('h'), '2026-12-17');
        expect(ReminderAnswers.fromJson(answers.toJson()), answers);
        final kept = answers.from('2026-12-17');
        expect((kept.isQuiet('plan', '2026-12-16'), kept.isQuiet(habitRow('h'), '2026-12-17')), (false, true));
        expect(kept.againAt('checkin', '2026-12-17'), isNotNull);
      });
    });

    group('habits at their hour', () {
      // Thursday, the 17th.
      final known = KnownDays(
        today: day('2026-12-17', [
          habit('walk', time: '21:30'),
          habit('read', time: '07:00', log: HabitLogStatus.done),
          habit('water'),
          habit(
            'gym',
            time: '18:00',
            schedule: const HabitScheduleWeekdays(days: [1, 5]),
            due: false,
          ),
          habit('run', time: '06:00', schedule: const HabitScheduleTimesPerWeek(times: 2), keptThisWeek: 2),
        ]),
      );
      List<String> seen(List<Reminder> found) => [
        for (final reminder in found) '${reminder.habit!.id} ${reminder.date} ${reminder.shown ? 'shown' : clockIn(zoneNamed('Europe/Warsaw'), reminder.at)}',
      ];

      test('only when the account asks for them', () {
        expect(all(_off, known, habits: const HabitReminders(on: false, names: true)), isEmpty);
      });

      test('each habit with an hour, on the days it waits', () {
        final found = all(_off, known);
        expect(found.every((reminder) => reminder.kind == NoticeKind.habit && reminder.row == habitRow(reminder.habit!.id)), isTrue);
        expect(seen(found.where((reminder) => reminder.habit!.id == 'walk').take(2).toList()), ['walk 2026-12-17 21:30', 'walk 2026-12-18 21:30']);
        // Done today, it is back tomorrow. One without an hour has nothing to come at.
        expect(seen(found.where((reminder) => reminder.habit!.id == 'read').take(1).toList()), ['read 2026-12-18 07:00']);
        expect(found.where((reminder) => reminder.habit!.id == 'water'), isEmpty);
        // Mondays and Fridays only; the hour of this Thursday is nobody's.
        expect(seen(found.where((reminder) => reminder.habit!.id == 'gym').toList()), ['gym 2026-12-18 18:00', 'gym 2026-12-21 18:00']);
        // Twice a week, and this week has had its two: the next one starts on Monday.
        expect(seen(found.where((reminder) => reminder.habit!.id == 'run').take(1).toList()), ['run 2026-12-21 06:00']);
      });

      test('they are answered like the others, each on its own', () {
        final answers = const ReminderAnswers().later(
          habitRow('walk'),
          '2026-12-17',
          now: DateTime.utc(2026, 12, 17, 20, 45),
          timeZone: 'Europe/Warsaw',
          dayStartHour: 0,
        );
        final found = all(_off, known, answers: answers, at: DateTime.utc(2026, 12, 17, 20, 45));
        expect(seen(found.where((reminder) => reminder.habit!.id == 'walk').take(2).toList()), ['walk 2026-12-17 22:45', 'walk 2026-12-18 21:30']);
      });
    });
  });

  group('on the phone', () {
    late Phone phone;
    late LocalDate today;

    Today day({Checkin? checkin}) => Today(date: today, mode: DayMode.normal, checkin: checkin, habits: const [], progress: _progress);

    Future<void> start() async {
      phone = await Phone.start({});
      today = phone.container.read(sessionProvider).today();
      phone.server.answers.addAll({
        'GET /api/v1/reminders': Reminders(
          publicKey: null,
          settings: _off.copyWith(plan: '08:00', checkin: '20:30'),
          habits: const HabitReminders(on: false, names: false),
          devices: 0,
          mail: null,
        ).toJson(),
        'GET /api/v1/planner/items': PlannerList(items: [_item('visit', date: addDays(today, 2))]).toJson(),
        'GET /api/v1/training/pack': const TrainingPack(
          programs: [],
          activeWorkout: null,
          history: [],
          bodyweightKg: null,
          lastProgramDayId: null,
          recent: [],
        ).toJson(),
        'GET /api/v1/today': day().toJson(),
      });
    }

    test('nothing is planned until this phone is asked to, and all of it goes when it is told to stop', () async {
      await start();
      final keeper = phone.container.read(reminderKeeperProvider);
      await keeper.refresh();
      expect(phone.alarms.reminders, isEmpty);

      expect(await keeper.switchOn(), isTrue);
      expect(keeper.here, isTrue);
      final planned = phone.alarms.reminders;
      expect(planned.where((notice) => notice.path == '/plan'), hasLength(1));
      expect(planned.where((notice) => notice.path == '/?checkin=1').length, greaterThanOrEqualTo(6));
      expect(planned.every((notice) => notice.channel == NoticeChannel.reminders && !notice.exact && !notice.quiet), isTrue);
      // A locked screen is read by others too.
      expect(planned.join(), isNot(contains('lekarz')));

      await keeper.switchOff();
      expect(phone.alarms.reminders, isEmpty);
      phone.container.dispose();
    });

    test('a change takes its reminder away, without a connection', () async {
      await start();
      final keeper = phone.container.read(reminderKeeperProvider);
      await keeper.switchOn();
      phone.server.online = false;
      final planner = phone.container.read(plannerProvider);
      await planner.setDone(planner.items.single, done: true);
      await keeper.plan();
      expect(phone.alarms.reminders.where((notice) => notice.path == '/plan'), isEmpty);

      final before = phone.alarms.reminders.length;
      final todays = remindersAhead(
        _off.copyWith(checkin: '20:30'),
        const KnownDays(),
        now: DateTime.now(),
        timeZone: 'Europe/Warsaw',
        dayStartHour: 3,
      ).where((reminder) => reminder.date == today && !reminder.shown).length;
      await phone.container
          .read(todayProvider)
          .saveCheckin(const CheckinInput(mood: 4, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null));
      await keeper.plan();
      expect(phone.alarms.reminders, hasLength(before - todays));
      phone.container.dispose();
    });

    testWidgets('habits at their hour are asked for on the card, and their names apart, each time anew', (tester) async {
      Reminders account(HabitReminders habits) => Reminders(publicKey: null, settings: _off, habits: habits, devices: 0, mail: null);
      final phone = await openAt(tester, '/settings', {'GET /api/v1/reminders': account(const HabitReminders(on: false, names: false)).toJson()});
      final sent = <Object?>[];
      phone.server.answers['PUT /api/v1/reminders/habits'] = (http.Request request) {
        sent.add(jsonDecode(request.body));
        return account(HabitReminders.fromJson(jsonDecode(request.body) as Json)).toJson();
      };
      bool isOn(String name) => tester.widget<SwitchRow>(find.widgetWithText(SwitchRow, t(name))).value;
      Future<void> flip(String name) async {
        await tester.ensureVisible(find.text(t(name)));
        await tap(tester, find.text(t(name)));
      }

      expect(isOn('reminders.habits.name'), isFalse);
      expect(find.text(t('reminders.habits.when')), findsOneWidget);
      expect(find.text(t('reminders.habits.names')), findsNothing, reason: 'nothing to name while habits are quiet');
      expect(find.text(t('reminders.habits.namesWarning')), findsNothing);
      expect(find.text(t('reminders.buttons')), findsNothing, reason: 'this phone shows no reminders yet');

      await flip('reminders.habits.name');
      expect(sent, [
        {'on': true, 'names': false},
      ]);
      expect(isOn('reminders.habits.name'), isTrue);
      expect(isOn('reminders.habits.names'), isFalse);
      expect(find.text(t('reminders.habits.namesWarning')), findsOneWidget, reason: 'who else reads a locked screen is said before the yes');

      await flip('reminders.habits.names');
      expect(sent.last, {'on': true, 'names': true});
      expect(isOn('reminders.habits.names'), isTrue);
      expect(phone.container.read(reminderKeeperProvider).habits?.toJson(), {'on': true, 'names': true});

      // Off and on again: the names are not taken along.
      await flip('reminders.habits.name');
      expect(sent.last, {'on': false, 'names': false});
      expect(find.text(t('reminders.habits.names')), findsNothing);
      await flip('reminders.habits.name');
      expect(sent.last, {'on': true, 'names': false});
      expect(isOn('reminders.habits.names'), isFalse);
      await flip('reminders.habits.names');
      expect(sent, hasLength(5));

      // What the account said stays on the phone: the notifications are planned from it without a connection.
      phone.server.online = false;
      await tester.pumpWidget(const SizedBox());
      await tester.runAsync(() => phone.restart());
      final keeper = phone.container.read(reminderKeeperProvider);
      expect(keeper.habits, isNull);
      await begin(tester, keeper.load);
      expect(keeper.habits?.toJson(), {'on': true, 'names': true});
      await close(tester, phone);
    });

    testWidgets('a phone that shows reminders says where their buttons are, and sends one to try them out', (tester) async {
      const account = Reminders(publicKey: null, settings: _off, habits: HabitReminders(on: false, names: false), devices: 0, mail: null);
      final phone = await openAt(tester, '/settings', {'GET /api/v1/reminders': account.toJson()});
      expect(find.text(t('reminders.buttons')), findsNothing);

      await tester.ensureVisible(find.text(t('reminders.switchOn')));
      await tap(tester, find.text(t('reminders.switchOn')));
      expect(find.text(t('reminders.here')), findsOneWidget);
      expect(find.text(t('reminders.buttons')), findsOneWidget, reason: 'in the list of notifications Android shows them only in an open one');

      await tester.ensureVisible(find.text(t('reminders.test')));
      await tap(tester, find.text(t('reminders.test')));
      final sample = phone.alarms.shown.single;
      expect(sample.buttons.map((button) => button.label), [content.noticeButtons[NoticeAction.later], content.noticeButtons[NoticeAction.quiet]]);
      expect(sample.body, t('reminders.sample'));
      await close(tester, phone);
    });

    testWidgets('a refusal of the server leaves the switches as they were', (tester) async {
      final phone = await openAt(tester, '/settings', {
        'GET /api/v1/reminders': const Reminders(
          publicKey: null,
          settings: _off,
          habits: HabitReminders(on: true, names: false),
          devices: 0,
          mail: null,
        ).toJson(),
      });
      phone.server.online = false;
      await tester.ensureVisible(find.text(t('reminders.habits.names')));
      await tap(tester, find.text(t('reminders.habits.names')));
      expect(tester.widget<SwitchRow>(find.widgetWithText(SwitchRow, t('reminders.habits.names'))).value, isFalse);
      expect(phone.container.read(reminderKeeperProvider).habits?.toJson(), {'on': true, 'names': false});
      await close(tester, phone);
    });

    testWidgets('the progress screen shows the year, the goals and what comes next', (tester) async {
      final today = dateOf(DateTime.now());
      final overview = ProgressOverview(
        progress: _progress,
        days: [
          DayXp(date: today, xp: 45),
          DayXp(date: addDays(today, -40), xp: 10),
        ],
        achievements: const [
          Achievement(
            key: AchievementKey.workouts,
            area: Area.strength,
            value: 3,
            tiers: [
              AchievementTier(count: 1, reachedOn: '2026-12-01'),
              AchievementTier(count: 10, reachedOn: null),
            ],
          ),
        ],
        challenges: const [Challenge(key: ChallengeKey.workouts, area: Area.strength, target: 2, done: 3)],
        goals: const [
          Goal(
            id: 'goal',
            kind: GoalKind.weight,
            exerciseId: null,
            exerciseName: null,
            startKg: 82,
            startDate: '2026-11-01',
            targetKg: 78,
            currentKg: 80.5,
            fraction: 0.375,
            reached: false,
            perWeekKg: -0.3,
            forecast: '2027-02-10',
          ),
        ],
      );
      final phone = await openAt(tester, '/progress', {'GET /api/v1/progress/overview': overview.toJson()});
      expect(find.byType(ProgressPage), findsOneWidget);
      expect(find.text('2 treningi'), findsOneWidget);
      expect(find.textContaining('10 lutego 2027'), findsOneWidget);
      expect(find.textContaining('1 trening · 1 grudnia 2026'), findsOneWidget);
      expect(find.bySemanticsLabel(t('progress.year.summary', {}, 2)), findsOneWidget);

      await tap(tester, find.text(t('progress.year.table')));
      expect(find.text('45'), findsOneWidget);
      await close(tester, phone);
    });
  });
}
