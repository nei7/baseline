/// Steps and the pulse: worked out of the seconds of the strap and of what Health Connect has, sent
/// to the server, and the pulse heard live while somebody trains.
library;

import 'dart:async';
import 'dart:typed_data';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/health.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/signals.dart';
import 'package:baseline/domain/strap_day.dart';
import 'package:baseline/domain/strap_frames.dart';
import 'package:baseline/domain/strap_sleep.dart';
import 'package:baseline/features/nights/nights_store.dart';
import 'package:baseline/features/nights/signals_store.dart';
import 'package:baseline/features/nights/strap_diary.dart';
import 'package:baseline/features/nights/strap_store.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:timezone/data/latest_all.dart' as zones;

import 'support/app.dart';
import 'support/night_server.dart';

const _strap = 'baseline.strap.5AG0000001';
const _watch = 'com.example.watch';

void main() {
  zones.initializeTimeZones();
  setUpAll(prepare);
  final warsaw = zoneNamed('Europe/Warsaw');

  int second(LocalDate day, String time) => momentOf(day, time, warsaw).millisecondsSinceEpoch ~/ 1000;

  /// A wrist at rest with one beat a second, and a counter that goes up by [walking] every second.
  List<StrapSecond> still(int from, int to, {int counter = 0, int walking = 0, int heart = 60}) => [
    for (var at = from; at < to; at++)
      StrapSecond(
        at: at,
        heart: heart,
        beats: [at.isEven ? 1020 : 980],
        down: const (0, 0, 1),
        steps: (counter + (at - from) * walking) % 0x10000,
        gait: walking > 0 ? Gait.walk : Gait.unknown,
      ),
  ];

  group('a day of the strap', () {
    const day = '2026-12-18';
    int at(String time) => second(day, time);
    StrapDay? dayOf(List<StrapSecond> seconds, {LocalDate date = day}) => strapDay([packSeconds(seconds)], day: date, zone: warsaw);

    test('has the steps of each hour, also when the counter begins from the start', () {
      // 120 of them, in the middle of which it goes past 65535; and then ten minutes later 60 more in the next hour.
      final found = dayOf([
        ...still(at('08:57'), at('08:59'), counter: 65500, walking: 1),
        ...still(at('08:59'), at('09:04'), counter: 84),
        ...still(at('09:04'), at('09:05'), counter: 84, walking: 1),
      ])!.steps!;
      // The first second has none before it to be compared with, and the step of the last one was still on its way.
      expect((found.steps[8], found.steps[9]), (120, 59));
      expect((found.wornMin[8], found.wornMin[9]), (3, 5));
      expect(
        [
          for (final hour in found.steps.indexed)
            if (hour.$2 != null) hour.$1,
        ],
        [8, 9],
      );
    });

    test('takes no leap of the counter for steps', () {
      // Started anew after a long time, and then missing for an hour: nobody knows when those were made.
      final found = dayOf([
        ...still(at('10:00'), at('10:02'), counter: 50000),
        ...still(at('10:02'), at('10:04'), counter: 30),
        ...still(at('11:30'), at('11:32'), counter: 500),
      ])!.steps!;
      expect((found.steps[10], found.steps[11]), (0, 0));
    });

    test('counts the steps from midnight on, and not those before it', () {
      final around = still(at('00:00') - 300, at('00:05'), walking: 1);
      expect(dayOf(around)!.steps!.steps[0], 300);
      expect(dayOf(around, date: addDays(day, -1))!.steps!.steps[23], 299);
    });

    test('says nothing about steps in seconds kept before the counter was', () {
      final old = [for (var at_ = at('10:00'); at_ < at('10:10'); at_++) StrapSecond(at: at_, heart: 70, down: const (0, 0, 1))];
      final found = dayOf(old)!;
      expect(found.steps, isNull);
      expect(found.heart!.beats[120], 70);
    });

    test('does not take a counter the strap never fills in for a day without a step', () {
      final found = dayOf(still(at('10:00'), at('11:00')))!;
      expect((found.steps, found.heart!.beats[120]), (null, 60));
    });

    test('knows minutes off the wrist', () {
      final off = [for (var at_ = at('10:05'); at_ < at('10:30'); at_++) StrapSecond(at: at_, heart: 0, down: const (0, 0, 1), steps: 300, gait: Gait.unknown)];
      final found = dayOf([...still(at('10:00'), at('10:05'), walking: 1), ...off])!;
      expect((found.steps!.steps[10], found.steps!.wornMin[10]), (300, 5));
      expect(found.heart!.beats.sublist(120, 123), [60, null, null]);
    });

    test('has the pulse every five minutes, and at rest only where the body was', () {
      final found = dayOf([
        ...still(at('10:00'), at('10:05')),
        ...still(at('10:05'), at('10:10'), walking: 1, heart: 95),
        // An arm in motion, without a step.
        for (var at_ = at('10:10'); at_ < at('10:15'); at_++)
          StrapSecond(at: at_, heart: 88, beats: const [690], down: (at_ ~/ 5).isEven ? const (0, 0, 1) : const (1, 0, 0), steps: 300),
        ...still(at('10:15'), at('10:16'), counter: 300, heart: 70).take(50),
      ])!.heart!;
      expect(found.beats.sublist(119, 125), [null, 60, 95, 88, null, null]);
      expect(found.stillBeats.sublist(119, 125), [null, 60, null, null, null, null]);
      expect(found.hrv.sublist(119, 125), [null, 40, null, null, null, null]);
    });

    test('is whole when the clocks change', () {
      // The last Sunday of October has 25 hours, and that of March 23.
      for (final (date, hours) in [('2026-10-25', 25), ('2026-03-29', 23)]) {
        final (from, to) = dayBounds(date, warsaw);
        expect(to - from, hours * 3600);
        final found = dayOf(still(from, to, walking: 1), date: date)!;
        final counted = found.steps!.steps.nonNulls.fold(0, (sum, hour) => sum + hour);
        expect(counted, hours * 3600 - 1);
        expect((found.steps!.steps[2], found.steps!.wornMin[2]), hours == 25 ? (7200, 60) : (null, null));
        expect(found.heart!.beats.nonNulls, hasLength(hours == 25 ? 288 : 276));
      }
    });

    test('remembers the pulse of every moment, also through the phone', () {
      final kept = StrapDay.fromJson(dayOf(still(at('10:00'), at('10:01'), heart: 143))!.toJson());
      expect(
        (kept.pulseAt(at('10:00') + 57), kept.pulseAt(at('10:02')), kept.pulseAt(at('00:00') - 1), kept.pulseAt(at('23:59') + 90)),
        (143, null, null, null),
      );
    });

    test('without anything is none', () => expect(dayOf(const []), isNull));
  });

  group('what Health Connect has', () {
    const day = '2026-12-18';
    const phone = TrackerInput(id: 'baseline.phone.1', name: 'Telefon');
    int at(String time) => second(day, time);

    test('steps go to the hours they were made in, and none is lost on the way', () {
      final [ofPhone, ofWatch] = stepsToSend(
        SignalRecords(
          steps: [
            (source: 'android', start: at('08:50'), end: at('09:20'), count: 100),
            (source: 'com.android.healthconnect.phone.7f', start: at('09:30'), end: at('09:30'), count: 7),
            (source: _watch, start: at('10:00'), end: at('10:10'), count: 900),
            (source: _watch, start: at('00:00') - 3600, end: at('00:00') - 10, count: 50),
            (source: '', start: at('10:00'), end: at('10:10'), count: 1),
          ],
          apps: const {_watch: 'Zegarek'},
        ),
        first: day,
        zone: warsaw,
        phone: phone,
      );
      expect((ofPhone.tracker.id, ofPhone.tracker.name, ofWatch.tracker.name), (phone.id, 'Telefon', 'Zegarek'));
      final hours = ofPhone.days.single.steps;
      expect((hours[8], hours[9], hours[10]), (33, 74, null));
      expect(ofPhone.days.single.wornMin, everyElement(isNull));
      expect((ofWatch.days.single.date, ofWatch.days.single.steps[10]), (day, 900));
    });

    test('the pulse is the mean of each five minutes, and only a pulse', () {
      final found = heartToSend(
        SignalRecords(
          heart: {
            _watch: (at: Int64List.fromList([at('10:00'), at('10:04'), at('10:05'), at('10:06')]), beats: Int64List.fromList([60, 71, 0, 80])),
            'left.out': (at: Int64List.fromList([at('10:00')]), beats: Int64List.fromList([60])),
          },
        ),
        first: day,
        zone: warsaw,
        leftOut: {'left.out'},
      ).single;
      expect(found.days.single.beats.sublist(119, 123), [null, 66, 80, null]);
      expect([...found.days.single.stillBeats, ...found.days.single.hrv], everyElement(isNull));
    });

    test('the pulse of a workout begins with it', () {
      final samples = (at: Int64List.fromList([1000, 1002, 1012, 2000]), beats: Int64List.fromList([100, 110, 120, 90]));
      DateTime moment(int at) => DateTime.fromMillisecondsSinceEpoch(at * 1000, isUtc: true);
      expect(workoutBeats(moment(1000), moment(1020), pulseOf(samples)), [105, null, 120, null]);
      expect(workoutBeats(moment(5000), moment(5020), pulseOf(samples)), isNull);
    });
  });

  group('the diary of the strap', () {
    late LocalDb db;
    late StrapDiary diary;
    final today = localDateAt(DateTime.now(), 'Europe/Warsaw');
    setUp(() {
      db = LocalDb.inMemory();
      diary = StrapDiary(db, warsaw);
    });
    tearDown(() => db.close());

    test('keeps a day until the server has it as it is now', () async {
      final yesterday = addDays(today, -1);
      await diary.keep(still(second(yesterday, '10:00'), second(yesterday, '10:10'), walking: 1));
      await diary.workOut();
      final first = (await diary.days()).single;
      expect((first.day.date, first.sent, first.day.steps!.steps[10]), (yesterday, false, 599));
      await diary.daySent(first.day);
      await diary.workOut();
      expect((await diary.days()).single.sent, isTrue, reason: 'nothing is new');
      await diary.keep(still(second(yesterday, '11:00'), second(yesterday, '11:05')));
      await diary.workOut();
      final more = (await diary.days()).single;
      expect((more.sent, more.day.steps!.steps[11]), (false, 0));
      // Sent before that, it is not what the server should have.
      await diary.daySent(first.day);
      expect((await diary.days()).single.sent, isFalse);
      await diary.forget();
      expect(await diary.days(), isEmpty);
    });

    test('does not spoil a day with what is left of its seconds', () async {
      for (var ago = 4; ago >= 1; ago--) {
        final day = addDays(today, -ago);
        await diary.keep(still(second(day, '08:00'), second(day, '08:10'), walking: 1));
        await diary.keep(still(second(day, '20:00'), second(day, '20:10'), walking: 1));
        await diary.workOut();
      }
      await diary.workOut();
      final days = await diary.days();
      expect(days.map((kept) => kept.day.date), [for (var ago = 4; ago >= 1; ago--) addDays(today, -ago)]);
      for (final (:day, sent: _) in days) {
        expect((day.steps!.steps[8], day.steps!.steps[20]), (599, 599));
      }
    });
  });

  group('on the phone', () {
    late NightServer server;
    late Phone phone;
    late LocalDate yesterday;
    StrapStore strap() => phone.container.read(strapProvider);
    SignalsStore signals() => phone.container.read(signalsProvider);

    Future<void> start({bool paired = true}) async {
      yesterday = addDays(localDateAt(DateTime.now(), 'Europe/Warsaw'), -1);
      server = NightServer();
      phone = await Phone.start(server.answers);
      phone.strap
        ..memory = still(second(yesterday, '17:00'), second(yesterday, '17:30'), walking: 1, heart: 120)
        ..burst = 600;
      if (!paired) return;
      await strap().look();
      await strap().pair((address: phone.strap.address, name: 'WHOOP'));
      await phone.container.read(nightsProvider).load();
      await signals().loadAnew();
    }

    tearDown(() => phone.container.dispose());

    WorkoutSummary workout(String id, String from, String? to) => WorkoutSummary(
      id: id,
      date: yesterday,
      name: 'Trening',
      startedAt: momentOf(yesterday, from, warsaw).toIso8601String(),
      finishedAt: to == null ? null : momentOf(yesterday, to, warsaw).toIso8601String(),
      exercises: 1,
      sets: 1,
      volumeKg: 0,
    );

    test('the days of the strap reach the server once, and its workouts when they are there', () async {
      await start();
      final sent = server.steps.single;
      expect((sent.tracker.id, sent.days.single.date, sent.days.single.steps[17]), (_strap, yesterday, 1799));
      expect(server.hearts.single.days.single.beats[17 * 12], 120);
      await signals().loadAnew();
      expect((server.steps.length, server.hearts.length, server.workoutHearts.length), (1, 1, 0));

      // Written down later, on another device. One that is not over yet has to wait.
      server.workouts.addAll([workout('one', '17:10', '17:20'), workout('two', '17:25', null), workout('three', '12:00', '13:00')]);
      await signals().loadAnew();
      final (id, heart) = server.workoutHearts.single;
      expect((id, heart.tracker.id, heart.beats.length, heart.beats.toSet().single), ('one', _strap, 120, 120));
      await signals().loadAnew();
      expect(server.workoutHearts, hasLength(1));
      // The end of it was put right.
      server.workouts.first = workout('one', '17:10', '17:15');
      await signals().loadAnew();
      expect(server.workoutHearts.last.$2.beats, hasLength(60));
    });

    test('a day the server could not be told of waits for it', () async {
      await start();
      phone.strap.memory = still(second(yesterday, '18:00'), second(yesterday, '18:10'), counter: 1800);
      phone.server.online = false;
      await strap().visit(asked: true);
      await signals().loadAnew();
      expect(signals().unsentKey, isNotNull);
      phone.server.online = true;
      await phone.restart();
      await signals().load();
      expect(server.steps.last.days.single.steps.sublist(17, 19), [1799, 0]);
      expect(signals().unsentKey, isNull);
    });

    test('an hour with the app closed is enough for all of it', () async {
      await start();
      phone.container.dispose();
      phone.strap.memory = still(second(yesterday, '18:00'), second(yesterday, '18:10'), counter: 1800, walking: 1);
      server.workouts.add(workout('one', '18:00', '18:05'));
      await phone.whileClosed();
      expect(server.steps.last.days.single.steps[18], 599);
      expect(server.workoutHearts.single.$1, 'one');
      await phone.restart();
    });

    test('Health Connect is read only as far as the person said', () async {
      await start(paired: false);
      phone.health.signalRecords = SignalRecords(
        steps: [(source: 'android', start: second(yesterday, '08:00'), end: second(yesterday, '08:10'), count: 500)],
        heart: {
          _watch: (at: Int64List.fromList([second(yesterday, '08:00')]), beats: Int64List.fromList([66])),
        },
        apps: const {_watch: 'Zegarek'},
      );
      await signals().load();
      expect((phone.health.signalReads.length, server.steps.length, signals().here), (0, 0, (steps: false, heart: false)));

      expect(await signals().switchOn(HealthKind.steps), isTrue);
      expect((signals().here, phone.health.hourly), ((steps: true, heart: false), true));
      final counted = server.steps.last;
      expect((counted.tracker.name, countedByPhone(counted.tracker.id), counted.days.single.steps[8]), ('Telefon', true, 500));
      expect((phone.health.signalReads.last.$2, server.hearts.length), (null, 0));

      server.workouts.add(workout('one', '07:59', '08:01'));
      await signals().switchOn(HealthKind.heart);
      expect((server.hearts.last.tracker.id, '${server.workoutHearts.last.$2.beats.nonNulls}'), (_watch, '(66)'));
      // All there is the first time, and then only the last days.
      final firstTime = phone.health.signalReads.lastWhere((read) => read.$2 != null).$2!;
      await phone.restart();
      await signals().load();
      expect(phone.health.signalReads.last.$2!.isAfter(firstTime), isTrue);
      expect(server.steps.last.tracker.id, counted.tracker.id, reason: 'the phone is the same one');

      // Removed, it does not come back within the hour; switched off and on again, it does.
      final before = server.steps.length;
      await phone.container.read(deviceProvider).setSignalsLeftOut({counted.tracker.id});
      await signals().loadAnew();
      expect(server.steps, hasLength(before));
      await signals().switchOff(HealthKind.heart);
      await signals().switchOff(HealthKind.steps);
      await signals().switchOn(HealthKind.steps);
      expect(server.steps.length, greaterThan(before));
    });

    test('a person who says no is asked for nothing more', () async {
      await start(paired: false);
      phone.health.agrees = false;
      expect(await signals().switchOn(HealthKind.heart), isFalse);
      expect((phone.container.read(deviceProvider).healthHeart, phone.health.signalReads.length), (false, 0));
    });

    // ---- the pulse while somebody trains ----

    Future<void> until(bool Function() what) async {
      final patience = Stopwatch()..start();
      while (!what()) {
        if (patience.elapsed > const Duration(seconds: 5)) fail('It did not come to that');
        await Future<void>.delayed(const Duration(milliseconds: 2));
      }
    }

    bool hears() => phone.strap.log.contains('pulse on');

    test('the pulse is heard live, and a visit goes over the same connection', () async {
      await start();
      phone.strap.log.clear();
      final before = phone.strap.connections;
      unawaited(strap().follow());
      await until(hears);
      expect(phone.strap.orders, [145, 3], reason: 'on a connection of its own the app is introduced first');
      phone.strap.link!.beat(131);
      await until(() => strap().pulse.value == 131);
      // Off the wrist there is none.
      phone.strap.link!.beat(90, worn: false);
      await until(() => strap().pulse.value == null);

      phone.strap.memory = still(second(yesterday, '18:00'), second(yesterday, '18:10'), counter: 1800);
      await strap().afterWorkout();
      expect(phone.strap.memory, isEmpty);
      expect((phone.strap.connections, phone.strap.link!.isOpen), (before + 1, true));
      phone.strap.link!.beat(99);
      await until(() => strap().pulse.value == 99);
      await strap().unfollow();
      expect((strap().pulse.value, phone.strap.link!.isOpen), (null, false));
      expect(phone.strap.log.where((line) => line.startsWith('pulse')), ['pulse on', 'pulse off'], reason: 'it costs the strap its battery');
      expect(phone.strap.orders.toSet().difference({for (final order in StrapOrder.values) order.number}), isEmpty);
    });

    test('a strap that cannot be listened to the way every strap for the heart is tells its pulse all the same', () async {
      await start();
      phone.strap.heartless = true;
      unawaited(strap().follow());
      await until(hears);
      phone.strap.link!.beat(77);
      await until(() => strap().pulse.value == 77);
      await strap().unfollow();
    });

    test('a strap that stops telling the pulse by itself is asked for it again', () async {
      await start();
      unawaited(strap().follow());
      await until(hears);
      phone.strap.link!.tellsPulse = false;
      phone.strap.log.clear();
      await until(hears);
      phone.strap.link!.beat(88);
      await until(() => strap().pulse.value == 88);
      await strap().unfollow();
      expect(phone.strap.link!.tellsPulse, isFalse);
    });

    test('a strap that went away is found again, until nobody looks', () async {
      await start();
      unawaited(strap().follow());
      await until(() => phone.strap.link!.isOpen && hears());
      phone.strap.log.clear();
      final before = phone.strap.connections;
      await phone.strap.link!.close();
      await until(hears);
      expect(phone.strap.connections, before + 1);
      phone.strap.link!.beat(120);
      await until(() => strap().pulse.value == 120);

      // The app goes behind another and comes back at once.
      unawaited(strap().unfollow());
      unawaited(strap().follow());
      phone.strap.log.clear();
      await until(hears);
      await strap().unfollow();
      final last = phone.strap.connections;
      await Future<void>.delayed(const Duration(milliseconds: 60));
      expect((phone.strap.connections, phone.strap.link!.isOpen), (last, false));
    });

    test('a visit that was there first lets the pulse through', () async {
      await start();
      phone.strap
        ..memory = still(second(yesterday, '18:00'), second(yesterday, '19:30'), counter: 1800)
        ..burst = 10
        ..log.clear();
      final visit = strap().visit(asked: true);
      await until(() => strap().upTo != null);
      unawaited(strap().follow());
      await visit;
      await until(hears);
      await strap().unfollow();
      expect(phone.strap.memory, isEmpty);
    });

    test('on a connection a visit opened the pulse is heard too, and the app is introduced once', () async {
      await start();
      phone.strap.near = false;
      final before = phone.strap.connections;
      unawaited(strap().follow());
      // Out of reach, it is looked for after a longer and longer while: the visit comes in one of them.
      await until(() => phone.strap.connections >= before + 4);
      phone.strap
        ..near = true
        ..memory = still(second(yesterday, '18:00'), second(yesterday, '19:30'), counter: 1800)
        ..burst = 10
        ..log.clear();
      final visit = strap().afterWorkout();
      await until(hears);
      phone.strap.link!.beat(101);
      await until(() => strap().pulse.value == 101);
      await visit;
      expect(phone.strap.memory, isEmpty);
      expect(phone.strap.log.takeWhile((line) => line != 'close').where((line) => line == 'order 145'), hasLength(1));
      await strap().unfollow();
    });

    test('without a strap nothing is looked for', () async {
      await start(paired: false);
      await strap().follow();
      expect(phone.strap.connections, 0);
      phone.strap.allows = false;
      await strap().unfollow();
    });
  });
}
