// The notification "now" as the phone keeps it: what it is given, and what becomes of a tick.
import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/features/plan/planner_store.dart';
import 'package:baseline/features/reminders/reminder_keeper.dart';
import 'package:baseline/features/today/today_store.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/app.dart';
import 'support/day.dart';

void main() {
  setUpAll(prepare);

  late Phone phone;
  late LocalDate today;

  ReminderKeeper keeper() => phone.container.read(reminderKeeperProvider);
  TodayStore todays() => phone.container.read(todayProvider);

  /// What the notification says at this moment.
  String shown() {
    final frame = phone.alarms.now.lastWhere((frame) => !frame.at.isAfter(DateTime.now()));
    return [frame.title, ...frame.lines].join('\n');
  }

  /// The changes the server was sent.
  List<String> sent() => [...phone.server.log.where((line) => line.startsWith('PUT '))];

  Future<void> start() async {
    phone = await Phone.start({});
    today = phone.container.read(sessionProvider).today();
    phone.server.answers.addAll({
      'GET /api/v1/reminders': const Reminders(
        publicKey: null,
        settings: ReminderSettings(plan: null, workout: null, checkin: null),
        habits: HabitReminders(on: false, names: false),
        devices: 0,
        mail: null,
      ).toJson(),
      'GET /api/v1/planner/items': PlannerList(items: [task('faktura', date: today)]).toJson(),
      'GET /api/v1/training/pack': const TrainingPack(
        programs: [],
        activeWorkout: null,
        history: [],
        bodyweightKg: null,
        lastProgramDayId: null,
        recent: [],
      ).toJson(),
      'GET /api/v1/today': day(today, [habit('spacer'), habit('witamina', time: '23:59')]).toJson(),
    });
  }

  tearDown(() => phone.container.dispose());

  test('it says nothing until it is switched on, and nothing once it is switched off', () async {
    await start();
    await keeper().refresh();
    expect(phone.alarms.now, isEmpty);

    expect(await keeper().switchNowOn(), isTrue);
    expect(keeper().nowHere, isTrue);
    expect(keeper().here, isFalse, reason: 'the reminders are a switch of their own');
    expect(shown(), allOf(contains('faktura'), contains('spacer'), contains('witamina')));
    expect(phone.alarms.reminders, isEmpty);

    await keeper().switchNowOff();
    expect(phone.alarms.now, isEmpty);
    await keeper().plan();
    expect(phone.alarms.now, isEmpty);
  });

  test('a tick without a connection is shown at once and sent once there is one, even after the app is killed', () async {
    await start();
    await keeper().switchNowOn();
    phone.server.online = false;
    await phone.restart();

    phone.alarms.ticked.addAll(['habit:spacer:$today', 'task:faktura:$today']);
    await keeper().takeTicks();
    expect(phone.alarms.ticked, isEmpty);
    expect(shown(), allOf(isNot(contains('faktura')), isNot(contains('spacer')), contains('witamina')));
    expect(sent(), isEmpty);

    await phone.restart();
    phone.server.online = true;
    // As when the app comes back to the screen.
    await phone.container.read(outboxProvider).retryNow();
    expect(sent(), unorderedEquals(['PUT /api/v1/habits/spacer/logs/$today', 'PUT /api/v1/planner/items/faktura']));
  });

  test('the same tick twice changes nothing the second time', () async {
    await start();
    await keeper().switchNowOn();
    phone.server.online = false;
    for (var round = 0; round < 2; round++) {
      phone.alarms.ticked.addAll(['habit:spacer:$today', 'task:faktura:$today']);
      await keeper().takeTicks();
    }
    expect(phone.alarms.ticked, isEmpty);
    expect(todays().day!.habits.first.log?.status, HabitLogStatus.done);
    expect(phone.container.read(plannerProvider).items.single.doneDate, today);
  });

  test('a late tick belongs to the day it was asked about, as the phone knows that day, and a day it does not know gets none', () async {
    await start();
    await keeper().switchNowOn();
    final (yesterday, before) = (addDays(today, -1), addDays(today, -2));
    await todays().keep('today:$yesterday', day(yesterday, [habit('spacer'), habit('witamina', log: HabitLogStatus.skipped)]).toJson());
    // Twice: the second time the day on the phone has it.
    for (var round = 0; round < 2; round++) {
      phone.alarms.ticked.addAll(['habit:spacer:$yesterday', 'habit:witamina:$yesterday', 'habit:spacer:$before']);
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
    }
    await todays().sendFirst();
    expect(sent(), ['PUT /api/v1/habits/spacer/logs/$yesterday']);
    expect(todays().day!.habits.first.log, isNull, reason: 'today is another day');

    // After the app was killed the phone still knows what it wrote into yesterday.
    await phone.restart();
    phone.alarms.ticked.add('habit:spacer:$yesterday:skipped');
    await keeper().takeTicks();
    await todays().sendFirst();
    expect(sent(), hasLength(1));
  });

  test('a day that begins without a connection has the habits of the last one, not yet ticked', () async {
    await start();
    final yesterday = addDays(today, -1);
    phone.server.online = false;
    await todays().keep('today:$yesterday', day(yesterday, [habit('spacer', log: HabitLogStatus.done), habit('witamina', time: '08:00')]).toJson());
    await todays().load();
    final guessed = todays().day!;
    expect(guessed.date, today);
    expect(guessed.habits.map((item) => (item.habit.id, item.log)), [('spacer', null), ('witamina', null)]);

    await todays().tickOff('spacer', today);
    expect(todays().day!.habits.first.log?.status, HabitLogStatus.done);
    await phone.restart();
    await todays().load();
    expect(todays().day!.habits.first.log?.status, HabitLogStatus.done, reason: 'it is written down');
  });

  testWidgets('nobody logged in: nothing of the person stays in the notification', (tester) async {
    phone = await openAt(tester, '/', {'POST /api/auth/sign-out': const <String, Object?>{}});
    phone.alarms.now = [(at: DateTime.now(), title: 'Teraz: faktura', lines: const [], buttons: const [], path: '/plan')];
    await begin(tester, phone.container.read(sessionProvider).signOut);
    expect(phone.alarms.now, isEmpty);
    await close(tester, phone);
  });
}
