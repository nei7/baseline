// The notifications that come at a moment, as the phone plans them: what stands under each, and
// what becomes of a tap on it, also without a connection, after the app was killed, and twice.
import 'dart:convert';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/alarms.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/habits.dart';
import 'package:baseline/domain/notices.dart';
import 'package:baseline/domain/reminders.dart';
import 'package:baseline/domain/ticks.dart';
import 'package:baseline/features/kitchen/kitchen_timers.dart';
import 'package:baseline/features/reminders/reminder_keeper.dart';
import 'package:baseline/features/today/today_page.dart';
import 'package:baseline/features/today/today_store.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support/app.dart';
import 'support/day.dart';

const _stamp = '2026-12-01T08:00:00.000Z';
const _noPack = TrainingPack(programs: [], activeWorkout: null, history: [], bodyweightKg: null, lastProgramDayId: null, recent: []);
const _asked = HabitReminders(on: true, names: false);
const _byName = HabitReminders(on: true, names: true);

/// The day of Ala starts at three. An hour that has always passed on her day, one that is still to
/// come (but for its own minute), and one in the middle of every day.
const _passed = '03:00';
const _ahead = '02:59';
const _noon = '12:00';

TodayHabit _called(TodayHabit item, String name) => item.copyWith(habit: item.habit.copyWith(name: name));

/// A habit of twenty minutes, fifteen in its smaller version, with this many [logged] in the app.
TodayHabit _minutes(String id, {double? logged}) {
  final open = habit(id, time: _passed);
  final item = open.copyWith(
    habit: open.habit.copyWith(kind: HabitKind.duration, unit: 'min', target: 20.0, minimalTarget: 15.0),
  );
  return logged == null ? item : withLocalLog(item, '', HabitLogInput(value: logged));
}

void main() {
  setUpAll(prepare);

  late Phone phone;
  late LocalDate today;
  // Read when first asked for: the zones are loaded by then.
  late final zone = zoneNamed('Europe/Warsaw');

  ReminderKeeper keeper() => phone.container.read(reminderKeeperProvider);
  TodayStore todays() => phone.container.read(todayProvider);
  String word(NoticeAction action) => content.noticeButtons[action]!;
  Iterable<String> labels(PhoneNotice notice) => notice.buttons.map((button) => button.label);

  /// The changes the server was sent, and what was in the last one to a path.
  List<String> sent() => [...phone.server.log.where((line) => !line.startsWith('GET ') && !line.startsWith('POST /api/auth/'))];
  Json body(String path) => jsonDecode(phone.server.requests.lastWhere((request) => request.method == 'PUT' && request.url.path == path).body) as Json;

  /// The reminders of one screen, soonest first.
  List<PhoneNotice> to(String path) => [...phone.alarms.reminders.where((notice) => notice.path == path)]..sort((a, b) => a.at.compareTo(b.at));

  /// Whether "in an hour" still fits into the day of the person at this moment.
  bool hourLeft() => laterAt(clockIn(zone, DateTime.now()), 3) != null;

  Future<void> start({
    String? plan,
    String? checkin,
    HabitReminders habits = const HabitReminders(on: false, names: false),
    List<TodayHabit> has = const [],
  }) async {
    phone = await Phone.start({});
    today = phone.container.read(sessionProvider).today();
    Today onServer() => Today.fromJson(phone.server.answers['GET /api/v1/today']! as Json);
    phone.server.answers.addAll({
      'GET /api/v1/reminders': Reminders(
        publicKey: null,
        settings: ReminderSettings(plan: plan, workout: null, checkin: checkin),
        habits: habits,
        devices: 0,
        mail: null,
      ).toJson(),
      'GET /api/v1/planner/items': PlannerList(
        items: [
          task('faktura', date: today),
          task('przegląd', date: addDays(today, 1)),
        ],
      ).toJson(),
      'GET /api/v1/training/pack': _noPack.toJson(),
      'GET /api/v1/today': day(today, has).toJson(),
      'GET /api/v1/checkins': const CheckinList(items: []).toJson(),
      // A server that remembers what it is sent about the day, like the real one.
      'PUT /api/v1/checkins/$today': (http.Request request) {
        final input = CheckinInput.fromJson(jsonDecode(request.body) as Json);
        final checkin = Checkin(
          date: today,
          mood: input.mood,
          energy: input.energy,
          stress: input.stress,
          sleepHours: input.sleepHours,
          sleepQuality: input.sleepQuality,
          tags: input.tags,
          note: input.note,
          updatedAt: _stamp,
        );
        phone.server.answers['GET /api/v1/today'] = onServer().copyWith(checkin: checkin).toJson();
        phone.server.answers['GET /api/v1/checkins'] = CheckinList(items: [checkin]).toJson();
        return const <String, Object?>{};
      },
      'PUT /api/v1/habits/*': (http.Request request) {
        final [..., id, _, date] = request.url.pathSegments;
        final input = HabitLogInput.fromJson(jsonDecode(request.body) as Json);
        final before = onServer();
        if (date == before.date) {
          phone.server.answers['GET /api/v1/today'] = before
              .copyWith(habits: [for (final item in before.habits) item.habit.id == id ? withLocalLog(item, date, input) : item])
              .toJson();
        }
        return const <String, Object?>{};
      },
    });
  }

  tearDown(() => phone.container.dispose());

  group('a reminder', () {
    test('has its two answers, the check-in also a scale of moods, and all of it ends with the day', () async {
      await start(plan: _noon, checkin: _noon);
      await keeper().switchOn();
      // Those of days to come: whatever the hour of the test, they are still ahead.
      final (plan, checkin) = (to('/plan').last, to('/?checkin=1').last);
      expect(to('/plan').length, lessThanOrEqualTo(2), reason: 'a day with nothing in its plan has no reminder of it');
      for (final notice in [plan, checkin]) {
        expect(labels(notice), [word(NoticeAction.later), word(NoticeAction.quiet)]);
        expect((notice.channel, notice.exact, notice.quiet, notice.ongoing, notice.locked), (NoticeChannel.reminders, false, false, false, null));
      }
      final date = localDateAt(checkin.at, 'Europe/Warsaw', 3);
      expect(checkin.buttons.map((button) => button.tick), ['reminder:checkin:$date:later', 'reminder:checkin:$date:quiet']);
      expect(checkin.until, dayEnd(date, zone, 3), reason: 'tomorrow has its own');
      expect(plan.scale, isNull);
      final scale = checkin.scale!;
      expect(scale.steps.map((step) => (step.label, step.name, step.tick)), [
        for (var mood = 1; mood <= 5; mood++) ('$mood', t('checkin.moods.$mood'), 'checkin:mood:$date:$mood'),
      ]);
      expect((scale.low, scale.high), (t('checkin.moods.1'), t('checkin.moods.5')));
    });

    test('in the last hour of the day is not offered an hour more', () async {
      await start(checkin: _ahead);
      await keeper().switchOn();
      expect(labels(to('/?checkin=1').last), [word(NoticeAction.quiet)]);
    });

    test('"not today" takes it off the screen for the day, on this phone alone, and stays said after the app is killed', () async {
      await start(checkin: _passed);
      await keeper().switchOn();
      final ahead = to('/?checkin=1').length;
      expect(phone.alarms.staying, hasLength(1), reason: 'the one of today may be on the screen');

      for (var round = 0; round < 2; round++) {
        phone.alarms.ticked.add('reminder:checkin:$today:quiet');
        await keeper().takeTicks();
        expect(phone.alarms.ticked, isEmpty);
        expect(phone.alarms.staying, isEmpty);
        expect(to('/?checkin=1'), hasLength(ahead), reason: 'the days to come are as they were');
      }
      await phone.restart();
      await keeper().plan();
      expect(phone.alarms.staying, isEmpty);
      await keeper().refresh();
      expect(phone.alarms.staying, isEmpty);
      expect(to('/?checkin=1'), hasLength(ahead));
      expect(sent(), isEmpty, reason: 'nothing of it goes to the server');
    });

    test('"in an hour" brings it back once, an hour after the tap, without a connection and after the app is killed', () async {
      await start(checkin: _passed);
      await keeper().switchOn();
      final ahead = to('/?checkin=1').length;
      phone.server.online = false;
      final fits = hourLeft();
      final tapped = DateTime.now();
      phone.alarms.ticked.add('reminder:checkin:$today:later');
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      if (!fits) {
        // The test runs in the last hour of the day: tomorrow has its own reminder.
        expect(phone.alarms.staying, hasLength(1));
        expect(to('/?checkin=1'), hasLength(ahead));
        return;
      }
      expect(phone.alarms.staying, isEmpty, reason: 'it is to come again, not to stay');
      final back = to('/?checkin=1').first;
      expect(to('/?checkin=1'), hasLength(ahead + 1));
      expect(back.at.difference(tapped).inSeconds, closeTo(3600, 5));
      expect(back.scale, isNotNull, reason: 'it comes back as it was');

      // The same tap once more, and the app killed in between: the hour stays the one it was.
      phone.alarms.ticked.add('reminder:checkin:$today:later');
      await keeper().takeTicks();
      await phone.restart();
      await keeper().plan();
      expect(to('/?checkin=1').first.at.millisecondsSinceEpoch, back.at.millisecondsSinceEpoch);
      expect(to('/?checkin=1'), hasLength(ahead + 1));

      // Done in the app meanwhile, it does not come back.
      await todays().saveCheckin(const CheckinInput(mood: 3, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null));
      await keeper().plan();
      expect(to('/?checkin=1'), hasLength(ahead));
    });
  });

  group('the mood under the check-in', () {
    const moodOnly = {'mood': 4, 'energy': null, 'stress': null, 'sleepHours': null, 'sleepQuality': null, 'tags': <Object?>[], 'note': null};

    test('is saved as a check-in with nothing else in it, says so for a moment, and ends the reminder', () async {
      await start(checkin: _passed);
      await keeper().switchOn();
      expect(phone.alarms.staying, hasLength(1));
      phone.alarms.ticked.add('checkin:mood:$today:4');
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(sent(), ['PUT /api/v1/checkins/$today']);
      expect(body('/api/v1/checkins/$today'), moodOnly);
      expect(todays().day!.checkin!.mood, 4);
      final said = phone.alarms.shown.single;
      expect((said.title, said.body, said.quiet), (t('reminders.saved'), null, true));
      expect(said.buttons, isEmpty);
      expect(said.until!.difference(said.at).inSeconds, lessThan(10), reason: 'it goes by itself');
      expect(phone.alarms.staying, isEmpty, reason: 'the day has its check-in');
    });

    test('never takes the place of a check-in the day already has, here or on the server', () async {
      await start(checkin: _passed);
      await keeper().switchOn();
      // The same tap twice.
      for (final mood in [4, 2]) {
        phone.alarms.ticked.add('checkin:mood:$today:$mood');
        await keeper().takeTicks();
      }
      expect(sent(), ['PUT /api/v1/checkins/$today']);
      expect(todays().day!.checkin!.mood, 4);
      expect(phone.alarms.shown, hasLength(1));

      // One made in a browser, which this phone has not heard of yet.
      phone.container.dispose();
      await start(checkin: _passed);
      await keeper().switchOn();
      final elsewhere = Checkin(
        date: today,
        mood: 2,
        energy: 5,
        stress: null,
        sleepHours: 7.5,
        sleepQuality: null,
        tags: const [],
        note: 'Długi dzień',
        updatedAt: _stamp,
      );
      phone.server.answers['GET /api/v1/checkins'] = CheckinList(items: [elsewhere]).toJson();
      phone.server.answers['GET /api/v1/today'] = day(today, const []).copyWith(checkin: elsewhere).toJson();
      phone.alarms.ticked.add('checkin:mood:$today:5');
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(sent(), isEmpty);
      expect(phone.alarms.shown, isEmpty, reason: 'nothing was saved, so nothing says so');
      expect((todays().day!.checkin!.mood, todays().day!.checkin!.note), (2, 'Długi dzień'));
      expect(phone.alarms.staying, isEmpty);
    });

    test('without a connection it waits on the phone, and is sent after the app was killed', () async {
      await start(checkin: _passed);
      await keeper().switchOn();
      phone.server.online = false;
      await phone.restart();
      phone.alarms.ticked.add('checkin:mood:$today:4');
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(todays().day!.checkin!.mood, 4);
      expect(phone.alarms.shown.single.title, t('reminders.saved'), reason: 'it is written down, which is what the word says');
      expect(sent(), isEmpty);

      await phone.restart();
      phone.server.online = true;
      await phone.container.read(outboxProvider).retryNow();
      expect(sent(), ['PUT /api/v1/checkins/$today']);
      expect(body('/api/v1/checkins/$today'), moodOnly);
    });

    test('of a day the phone knows nothing of is let go', () async {
      await start(checkin: _passed);
      await keeper().switchOn();
      phone.server.online = false;
      phone.alarms.ticked.add('checkin:mood:${addDays(today, -1)}:4');
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      phone.server.online = true;
      await phone.container.read(outboxProvider).retryNow();
      expect(sent(), isEmpty);
    });
  });

  group('the notification sent to try them out', () {
    test('has the buttons of a reminder, and says where they are', () async {
      await start(checkin: _noon);
      await keeper().switchOn();
      await keeper().tryOut();
      final sample = phone.alarms.shown.single;
      expect(sample.title, content.reminders['test']!.title);
      expect(labels(sample), [word(NoticeAction.later), word(NoticeAction.quiet)]);
      expect(sample.body, t('reminders.sample'), reason: 'Android shows buttons only in an open notification');
      expect(sample.scale, isNull);
      expect(sample.quiet, isFalse, reason: 'it sounds like a reminder does');
      expect([for (final button in sample.buttons) Tick.parse(button.tick)], [SampleTick(NoticeAction.later, today), SampleTick(NoticeAction.quiet, today)]);
    });

    test('answers a tap with a word, and changes nothing', () async {
      await start(checkin: _noon);
      await keeper().switchOn();
      final before = [for (final notice in phone.alarms.reminders) notice.toString()];
      await keeper().tryOut();
      for (final button in phone.alarms.shown.single.buttons) {
        phone.alarms.shown.clear();
        phone.alarms.ticked.add(button.tick);
        await keeper().takeTicks();
        expect(phone.alarms.ticked, isEmpty);
        final said = phone.alarms.shown.single;
        expect((said.title, said.body, said.quiet), (t('reminders.tried'), null, true));
        expect(said.buttons, isEmpty);
        expect(said.until!.difference(said.at).inSeconds, lessThan(10), reason: 'it goes by itself');
      }
      expect(sent(), isEmpty);
      expect([for (final notice in phone.alarms.reminders) notice.toString()], before, reason: 'no reminder was put off or silenced');

      // The answers are kept on the phone: after a restart there is still none.
      await phone.restart();
      await keeper().plan();
      expect([for (final notice in phone.alarms.reminders) notice.toString()], before);
    });
  });

  group('a habit at its hour', () {
    final habits = [
      _called(habit('spacer', time: _noon), 'Spacer po obiedzie'),
      _called(habit('joga', time: _noon, minimalLabel: 'Trzy oddechy'), 'Joga'),
      _called(habit('woda'), 'Woda'),
    ];

    test('reminds only when the account asks for it', () async {
      await start(has: habits);
      await keeper().switchOn();
      expect(phone.alarms.reminders, isEmpty);
    });

    test('says nothing of the person unless names were asked for, and never on a locked screen', () async {
      await start(habits: _asked, has: habits);
      await keeper().switchOn();
      final text = content.reminders['habit']!;
      expect(to('/?habit=woda'), isEmpty, reason: 'it has no hour');
      final (walk, yoga) = (to('/?habit=spacer').last, to('/?habit=joga').last);
      expect((walk.title, walk.body, walk.locked), (text.title, text.body, null));
      expect('${phone.alarms.reminders}', allOf(isNot(contains('Spacer')), isNot(contains('Joga')), isNot(contains('Trzy oddechy'))));
      expect(labels(walk), [word(NoticeAction.done), word(NoticeAction.later), word(NoticeAction.skip)]);
      expect(labels(yoga), [word(NoticeAction.done), word(NoticeAction.minimal), word(NoticeAction.later)], reason: 'Android shows three');
      final date = localDateAt(yoga.at, 'Europe/Warsaw', 3);
      expect(yoga.buttons.map((button) => button.tick), ['habit:joga:$date', 'habit:joga:$date:minimal', 'habit:joga:$date:later']);
      expect(walk.buttons.last.tick, 'habit:spacer:$date:skipped');
      expect(walk.until, dayEnd(date, zone, 3));
      expect({for (final notice in phone.alarms.reminders) notice.id}, hasLength(phone.alarms.reminders.length), reason: 'each has a place of its own');

      phone.container.dispose();
      await start(habits: _byName, has: habits);
      await keeper().switchOn();
      final named = to('/?habit=spacer').last;
      expect((named.title, named.body), ('Spacer po obiedzie', content.habitNamedBody));
      expect(named.locked, (title: text.title, body: text.body));
      expect(named.id, walk.id, reason: 'the same habit on the same day keeps its place');
    });

    test('comes only while the habit waits', () async {
      await start(
        habits: _asked,
        has: [
          habit('spacer', time: _ahead),
          habit('joga', time: _ahead, log: HabitLogStatus.done),
        ],
      );
      await keeper().switchOn();
      expect(to('/?habit=spacer').first.at.difference(DateTime.now()).inHours, lessThan(24));
      expect(to('/?habit=joga').first.at.difference(DateTime.now()).inHours, greaterThanOrEqualTo(24), reason: 'kept today, it is back tomorrow');
    });

    test('is kept, kept in its smallest version or given a day off from its buttons, and none of it twice', () async {
      await start(
        habits: _asked,
        has: [
          habit('spacer', time: _passed),
          habit('joga', time: _passed, minimalLabel: 'Trzy oddechy'),
          habit('sen', time: _passed),
          habit('woda', time: _passed),
        ],
      );
      await keeper().switchOn();
      expect(phone.alarms.staying, hasLength(4));
      HabitLogStatus? status(String id) => todays().day!.habits.firstWhere((item) => item.habit.id == id).log?.status;

      final lines = ['habit:spacer:$today', 'habit:joga:$today:minimal', 'habit:sen:$today:skipped', 'habit:woda:$today:minimal'];
      for (var round = 0; round < 2; round++) {
        phone.alarms.ticked.addAll(lines);
        await keeper().takeTicks();
        expect(phone.alarms.ticked, isEmpty);
      }
      expect(
        [
          for (final id in ['spacer', 'joga', 'sen', 'woda']) status(id),
        ],
        [HabitLogStatus.done, HabitLogStatus.minimal, HabitLogStatus.skipped, null],
      );
      expect(sent(), unorderedEquals(['PUT /api/v1/habits/spacer/logs/$today', 'PUT /api/v1/habits/joga/logs/$today', 'PUT /api/v1/habits/sen/logs/$today']));
      expect(body('/api/v1/habits/joga/logs/$today'), {'status': 'minimal'});
      expect(body('/api/v1/habits/sen/logs/$today'), {'status': 'skipped'});
      expect(phone.alarms.staying, hasLength(1), reason: 'only the one without a smaller version still waits');

      // A day off never takes the place of what was done.
      phone.alarms.ticked.addAll(['habit:spacer:$today:skipped', 'habit:joga:$today:skipped']);
      await keeper().takeTicks();
      expect((status('spacer'), status('joga')), (HabitLogStatus.done, HabitLogStatus.minimal));
      expect(sent(), hasLength(3));
    });

    test('ticked without a connection is on the phone at once, and reaches the server after the app was killed', () async {
      await start(
        habits: _asked,
        has: [habit('joga', time: _passed, minimalLabel: 'Trzy oddechy')],
      );
      await keeper().switchOn();
      phone.server.online = false;
      await phone.restart();
      phone.alarms.ticked.add('habit:joga:$today:minimal');
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(todays().day!.habits.single.log?.status, HabitLogStatus.minimal);
      expect(phone.alarms.staying, isEmpty, reason: 'what is on the screen goes at once');

      await phone.restart();
      phone.server.online = true;
      await phone.container.read(outboxProvider).retryNow();
      expect(sent(), ['PUT /api/v1/habits/joga/logs/$today']);
      expect(body('/api/v1/habits/joga/logs/$today'), {'status': 'minimal'});
    });

    test('put off for an hour comes back alone, the others as they were', () async {
      await start(
        habits: _asked,
        has: [
          habit('spacer', time: _passed),
          habit('joga', time: _passed),
        ],
      );
      await keeper().switchOn();
      final fits = hourLeft();
      final tapped = DateTime.now();
      phone.alarms.ticked.add('habit:spacer:$today:later');
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(sent(), isEmpty);
      if (!fits) return;
      expect(to('/?habit=spacer').first.at.difference(tapped).inSeconds, closeTo(3600, 5));
      expect(phone.alarms.staying, hasLength(1), reason: 'the other one stays where it is');
    });

    test('never undoes or lowers what was written in the app since it came', () async {
      await start(
        habits: _asked,
        has: [
          _minutes('joga', logged: 16),
          habit('sen', time: _passed, log: HabitLogStatus.skipped),
          _minutes('bieg', logged: 25),
          _minutes('spacer', logged: 5),
          _minutes('woda', logged: 5),
          habit('czytanie', time: _passed, log: HabitLogStatus.partial),
        ],
      );
      await keeper().switchOn();
      (HabitLogStatus?, double?) log(String id) {
        final log = todays().day!.habits.firstWhere((item) => item.habit.id == id).log;
        return (log?.status, log?.value);
      }

      expect(log('joga'), (HabitLogStatus.minimal, 16));
      expect({for (final id in phone.alarms.staying) id}, hasLength(3), reason: 'an amount logged in part still waits');

      // The notifications are old: each of these was offered before the day had what it has.
      phone.alarms.ticked.addAll([
        'habit:joga:$today',
        'habit:joga:$today:skipped',
        'habit:sen:$today',
        'habit:sen:$today:minimal',
        'habit:bieg:$today:minimal',
        'habit:bieg:$today:skipped',
        'habit:woda:$today:skipped',
        'habit:czytanie:$today:minimal',
      ]);
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(sent(), isEmpty);
      expect(
        [
          for (final id in ['joga', 'sen', 'bieg', 'spacer', 'woda', 'czytanie']) log(id),
        ],
        [
          (HabitLogStatus.minimal, 16),
          (HabitLogStatus.skipped, null),
          (HabitLogStatus.done, 25),
          (HabitLogStatus.partial, 5),
          (HabitLogStatus.partial, 5),
          (HabitLogStatus.partial, null),
        ],
      );

      // An amount logged in part is raised: to the whole, or to the smaller version.
      phone.alarms.ticked.addAll(['habit:spacer:$today', 'habit:woda:$today:minimal']);
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect((log('spacer'), log('woda')), ((HabitLogStatus.done, 20), (HabitLogStatus.minimal, 15)));
      expect(sent(), unorderedEquals(['PUT /api/v1/habits/spacer/logs/$today', 'PUT /api/v1/habits/woda/logs/$today']));
      expect(body('/api/v1/habits/spacer/logs/$today'), {'status': 'done'});
      expect(body('/api/v1/habits/woda/logs/$today'), {'status': 'minimal'});
      expect(phone.alarms.staying, hasLength(1));
    });

    test('with an amount logged in part does not offer a day off', () async {
      await start(
        habits: _asked,
        has: [
          _minutes('spacer', logged: 5).copyWith(habit: _minutes('spacer').habit.copyWith(time: _ahead, minimalTarget: null)),
          habit('joga', time: _ahead),
        ],
      );
      await keeper().switchOn();
      final comesBack = to('/?habit=joga').first.buttons.length == 3;
      expect(labels(to('/?habit=joga').first), [word(NoticeAction.done), if (comesBack) word(NoticeAction.later), word(NoticeAction.skip)]);
      expect(labels(to('/?habit=spacer').first), [word(NoticeAction.done), if (comesBack) word(NoticeAction.later)]);
      expect(labels(to('/?habit=spacer').last), contains(word(NoticeAction.skip)), reason: 'another day starts with nothing logged');
    });

    test('tapped after its day is over goes by what the phone knows of that day, and a day it does not know is let go', () async {
      await start(
        habits: _asked,
        has: [habit('spacer', time: _passed)],
      );
      await keeper().switchOn();
      final (yesterday, before) = (addDays(today, -1), addDays(today, -2));
      await todays().keep(
        'today:$yesterday',
        day(yesterday, [habit('spacer'), habit('joga', log: HabitLogStatus.minimal), habit('sen'), habit('woda')]).toJson(),
      );
      for (var round = 0; round < 2; round++) {
        phone.alarms.ticked.addAll([
          'habit:spacer:$yesterday',
          'habit:joga:$yesterday',
          'habit:sen:$yesterday:skipped',
          'habit:woda:$yesterday:minimal',
          'habit:spacer:$before',
          'habit:nikt:$yesterday',
        ]);
        await keeper().takeTicks();
        expect(phone.alarms.ticked, isEmpty);
      }
      await todays().sendFirst();
      expect(sent(), unorderedEquals(['PUT /api/v1/habits/spacer/logs/$yesterday', 'PUT /api/v1/habits/sen/logs/$yesterday']));
      expect(body('/api/v1/habits/sen/logs/$yesterday'), {'status': 'skipped'});
      expect(todays().day!.habits.single.log, isNull, reason: 'today is another day');
    });
  });

  group('the notification "now"', () {
    test('has the buttons of what is on, and each does what it says', () async {
      await start(
        has: [_called(habit('joga', time: _passed, minimalLabel: 'Trzy oddechy'), 'Joga')],
      );
      await keeper().switchNowOn();
      List<NoticeButton> buttons() => phone.alarms.now.lastWhere((frame) => !frame.at.isAfter(DateTime.now())).buttons;
      expect(buttons().map((button) => button.label), [word(NoticeAction.done), word(NoticeAction.minimal), word(NoticeAction.skip)]);

      phone.alarms.press(word(NoticeAction.minimal));
      expect(phone.alarms.ticked, ['habit:joga:$today:minimal']);
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(todays().day!.habits.single.log?.status, HabitLogStatus.minimal);
      expect(body('/api/v1/habits/joga/logs/$today'), {'status': 'minimal'});
      expect(phone.alarms.now.lastWhere((frame) => !frame.at.isAfter(DateTime.now())).title, isNot(contains('Joga')), reason: 'it moves on');
    });

    test('ticks off what has no hour from the button the list has for it: a habit, then a task', () async {
      await start(has: [_called(habit('spacer'), 'Spacer')]);
      await keeper().switchNowOn();
      NowFrame frame() => phone.alarms.now.lastWhere((frame) => !frame.at.isAfter(DateTime.now()));
      String named(String name) => t('now.tick', {'name': name});
      // Nothing is "on": neither has an hour.
      expect(frame().title, t('now.open', {'n': 2}));
      expect(frame().buttons.map((button) => button.label), [named('faktura'), named('Spacer')]);

      phone.alarms.press(named('Spacer'));
      expect(phone.alarms.ticked, ['habit:spacer:$today']);
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(todays().day!.habits.single.log?.status, HabitLogStatus.done);
      expect(body('/api/v1/habits/spacer/logs/$today'), {'status': 'done'});
      expect(frame().buttons.map((button) => button.label), [named('faktura')], reason: 'the list moves on');

      phone.alarms.press(named('faktura'));
      expect(phone.alarms.ticked, ['task:faktura:$today']);
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(frame().title, isNot(t('now.open', {'n': 1})), reason: 'nothing of today is left');
      expect(frame().buttons, isEmpty);
    });

    test('lets a habit have a day off', () async {
      await start(has: [habit('spacer', time: _passed)]);
      await keeper().switchNowOn();
      phone.alarms.press(word(NoticeAction.skip));
      await keeper().takeTicks();
      expect(todays().day!.habits.single.log?.status, HabitLogStatus.skipped);
      expect(body('/api/v1/habits/spacer/logs/$today'), {'status': 'skipped'});
    });
  });

  group('a timer of the kitchen', () {
    const step = '/nutrition/recipes/dish/cook?portions=2&step=1';
    KitchenTimers kitchen() => phone.container.read(kitchenTimersProvider);
    int left() => kitchen().timers.single.endsAt.difference(DateTime.now()).inSeconds;

    test('off the screen counts down quietly with two buttons, which also stand under its ring', () async {
      await start();
      await kitchen().start(label: 'Krok 1 · Ryż z jabłkiem', path: step, minutes: 10);
      expect(phone.alarms.kitchen, hasLength(1), reason: 'on the screen the app counts down itself');
      await phone.container.read(timerBookProvider).leave();
      final [countdown, ring] = phone.alarms.kitchen;
      expect((countdown.title, countdown.quiet, countdown.ongoing, countdown.channel), ('Krok 1 · Ryż z jabłkiem', true, true, NoticeChannel.timers));
      expect((countdown.countsTo, countdown.until), (ring.at, ring.at));
      expect((ring.id, ring.untilHeard, ring.exact, ring.quiet), (countdown.id, true, true, false));
      for (final notice in [countdown, ring]) {
        expect(labels(notice), [t('recipes.timers.more'), t('recipes.timers.stop')]);
        expect('${notice.locked}', isNot(contains('Ryż')), reason: 'a locked screen does not say what is cooking');
      }
      await phone.container.read(timerBookProvider).comeBack();
      expect(phone.alarms.kitchen.single.at, ring.at, reason: 'the ring stays planned');
    });

    test('gets a minute more or is switched off from there, also after the app was killed, and a tap taken in twice counts once', () async {
      await start();
      await kitchen().start(label: 'Krok 1 · Ryż z jabłkiem', path: step, minutes: 10);
      await phone.container.read(timerBookProvider).leave();

      phone.alarms.press(t('recipes.timers.more'));
      final line = phone.alarms.ticked.single;
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(left(), closeTo(660, 2));
      expect(phone.alarms.kitchen.last.at, kitchen().timers.single.endsAt, reason: 'Android rings at the new end');

      phone.alarms.ticked.add(line);
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(left(), closeTo(660, 2), reason: 'the timer it named has another end by now');

      // Android closes the app. What it shows goes on, and a tap finds the timer on the phone.
      await phone.restart();
      phone.container.read(timerBookProvider).away = true;
      phone.alarms.press(t('recipes.timers.stop'));
      await keeper().takeTicks();
      expect(phone.alarms.ticked, isEmpty);
      expect(kitchen().timers, isEmpty);
      expect(phone.alarms.kitchen, isEmpty, reason: 'neither the countdown nor the ring stays');

      await phone.restart();
      await kitchen().restored;
      expect(kitchen().timers, isEmpty);
    });

    test('that rings gets its minute from this moment on', () async {
      await start();
      await kitchen().start(label: 'Krok 1 · Ryż z jabłkiem', path: step, minutes: 0.01);
      await Future<void>.delayed(const Duration(milliseconds: 1200));
      expect(left(), lessThanOrEqualTo(0));
      phone.alarms.press(t('recipes.timers.more'));
      await keeper().takeTicks();
      expect(left(), closeTo(60, 2));
      expect(phone.alarms.kitchen.single.at, kitchen().timers.single.endsAt);

      await Future<void>.delayed(const Duration(milliseconds: 10));
      phone.alarms.press(t('recipes.timers.stop'));
      await keeper().takeTicks();
      expect(kitchen().timers, isEmpty);
      expect(phone.alarms.kitchen, isEmpty);
    });
  });

  group('nobody', () {
    test('logged in any more: all of it is taken off the phone', () async {
      await start(checkin: _noon);
      await keeper().switchOn();
      phone.alarms.ticked.add('reminder:checkin:$today:quiet');
      await phone.alarms.forget();
      expect(phone.alarms.reminders, isEmpty);
      expect(phone.alarms.ticked, isEmpty);
    });
  });

  testWidgets('a tap on a reminder opens the day where it is about: the details of the check-in, the row of the habit', (tester) async {
    final today = localDateAt(DateTime.now(), 'Europe/Warsaw', 3);
    final checkin = Checkin(
      date: today,
      mood: 4,
      energy: null,
      stress: null,
      sleepHours: null,
      sleepQuality: null,
      tags: const [],
      note: null,
      updatedAt: _stamp,
    );
    phone = await openAt(tester, '/plan', {
      'GET /api/v1/today': day(today, [habit('spacer'), habit('joga')]).copyWith(checkin: checkin).toJson(),
      'GET /api/v1/planner/items': const PlannerList(items: []).toJson(),
      'GET /api/v1/training/pack': _noPack.toJson(),
    });
    expect(find.byType(TodayPage), findsNothing);

    openPath('/?checkin=1');
    await settle(tester);
    expect(find.byType(TodayPage), findsOneWidget);
    expect(find.text(t('checkin.energy')), findsOneWidget, reason: 'the details stand open');

    openPath('/?habit=joga');
    await settle(tester);
    await tester.pump(const Duration(milliseconds: 400));
    expect(tester.widget<TodayPage>(find.byType(TodayPage)).habit, 'joga');
    expect(find.text('joga'), findsOneWidget);
    await close(tester, phone);
  });
}
