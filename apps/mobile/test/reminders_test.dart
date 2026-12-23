import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/reminders.dart';
import 'package:baseline/features/plan/planner_store.dart';
import 'package:baseline/features/progress/progress_page.dart';
import 'package:baseline/features/reminders/reminder_keeper.dart';
import 'package:baseline/features/today/today_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';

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
    List<DueReminder> due(ReminderSettings settings, KnownDays known, {DateTime? at, int dayStartHour = 0}) =>
        dueReminders(settings, known, now: at ?? now, timeZone: 'Europe/Warsaw', dayStartHour: dayStartHour);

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
      final planned = phone.alarms.reminders.values;
      expect(planned.where((ring) => ring.path == '/plan'), hasLength(1));
      expect(planned.where((ring) => ring.path == '/?checkin=1').length, greaterThanOrEqualTo(6));
      // A locked screen is read by others too.
      expect(planned.map((ring) => '${ring.title} ${ring.body}').join(), isNot(contains('lekarz')));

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
      expect(phone.alarms.reminders.values.where((ring) => ring.path == '/plan'), isEmpty);

      final before = phone.alarms.reminders.length;
      final todays = dueReminders(
        _off.copyWith(checkin: '20:30'),
        const KnownDays(),
        now: DateTime.now(),
        timeZone: 'Europe/Warsaw',
        dayStartHour: 3,
      ).where((reminder) => reminder.date == today).length;
      await phone.container
          .read(todayProvider)
          .saveCheckin(const CheckinInput(mood: 4, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null));
      await keeper.plan();
      expect(phone.alarms.reminders, hasLength(before - todays));
      phone.container.dispose();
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
