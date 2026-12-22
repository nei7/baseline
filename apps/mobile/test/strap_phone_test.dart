/// The strap as a part of the phone: pairing it, visiting it with the app open and closed, what
/// reaches the server, and what the person sees of it.
library;

import 'dart:async';
import 'dart:typed_data';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/app/router.dart';
import 'package:baseline/app/strap.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/nights.dart';
import 'package:baseline/domain/strap_frames.dart';
import 'package:baseline/domain/strap_sleep.dart';
import 'package:baseline/features/nights/nights_card.dart';
import 'package:baseline/features/nights/nights_store.dart';
import 'package:baseline/features/nights/signals_store.dart';
import 'package:baseline/features/nights/sleep_page.dart';
import 'package:baseline/features/nights/strap_card.dart';
import 'package:baseline/features/nights/strap_store.dart';
import 'package:baseline/features/settings/settings_page.dart';
import 'package:baseline/features/today/today_page.dart';
import 'package:baseline/i18n/texts.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:baseline/widgets/basics.dart';
import 'package:collection/collection.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

import 'support/app.dart';
import 'support/fake_server.dart';
import 'support/fake_strap.dart';
import 'support/night_server.dart';

const _tracker = 'baseline.strap.5AG0000001';

/// What the strap wrote down since yesterday evening, until half past seven. The person slept from eleven to seven.
List<StrapSecond> _lastDay(LocalDate today) {
  final zone = zoneNamed('Europe/Warsaw');
  final yesterday = addDays(today, -1);
  return wrist(
    momentOf(yesterday, '22:30', zone),
    momentOf(today, '07:30', zone),
    asleep: [(momentOf(yesterday, '23:00', zone), momentOf(today, '07:00', zone))],
  );
}

void main() {
  /// By the calendar: for the app the day begins at three.
  late LocalDate today;
  late List<StrapSecond> lastDay;
  setUpAll(() async {
    await prepare();
    today = localDateAt(DateTime.now(), 'Europe/Warsaw');
    lastDay = _lastDay(today);
  });

  late NightServer server;
  late Phone phone;

  StrapStore strap() => phone.container.read(strapProvider);
  NightsStore nights() => phone.container.read(nightsProvider);
  FoundStrap found() => (address: phone.strap.address, name: 'WHOOP');

  Future<void> start({bool paired = true}) async {
    server = NightServer();
    phone = await Phone.start(server.answers);
    phone.strap
      ..memory = lastDay
      ..burst = 600;
    if (!paired) return;
    await strap().look();
    await strap().pair(found());
    await nights().load();
    await phone.container.read(signalsProvider).loadAnew();
  }

  group('the strap of this phone', () {
    tearDown(() => phone.container.dispose());

    test('is found, paired and emptied, and its night is on the server', () async {
      await start(paired: false);
      await strap().load();
      expect((strap().available, strap().strap), (true, null));
      await strap().look();
      await pumpEventQueue();
      expect((strap().looking, strap().found.single.address), (true, phone.strap.address));

      await strap().pair(strap().found.single);
      expect((strap().looking, strap().pairing, strap().visiting, strap().trouble), (false, null, false, null));
      expect((strap().strap!.name, strap().strap!.battery, strap().strap!.emptied), ('WHOOP 5.0', 71, true));
      expect(phone.strap.log.take(2), ['pair', 'listen replies']);
      expect(phone.strap.memory, isEmpty);

      await nights().load();
      final night = server.nights[_tracker]!.values.single;
      expect(night['date'], today);
      // The stages of a made-up heart mean nothing, but they are there, and add up to the sleep.
      final stages = [
        for (final stage in ['deepMin', 'remMin', 'lightMin']) night[stage]! as int,
      ];
      expect(stages.sum, night['asleepMin']);
      expect(night['asleepMin'], lessThanOrEqualTo(8 * 60 + 5));
      // So is what each half a minute most likely was.
      expect(night['stages'], matches(RegExp(r'^[aldr]+$')));
      expect(night['breathsPerMin'], isNull);
      expect(server.got.last.tracker!.name, 'WHOOP 5.0');
      expect(nights().nightOf(today)!.restingHr, inInclusiveRange(50, 56));
      // Android sees to it from now on, with nothing of Health Connect.
      expect((phone.health.hourly, phone.health.asked, phone.health.reads.length), (true, 0, 0));
    });

    test('is asked again when the app opens, but not every few minutes', () async {
      await start();
      expect(phone.strap.connections, 1);
      await strap().visit();
      await phone.restart();
      await strap().visit();
      expect(phone.strap.connections, 1);
      await strap().visit(asked: true);
      expect(phone.strap.connections, 2);
    });

    test('asked twice at once, it is visited once', () async {
      await start();
      await [strap().visit(asked: true), strap().visit(), strap().visit(asked: true)].wait;
      expect(phone.strap.connections, 2);
    });

    test('out of reach it is asked the next time, and its nights stay', () async {
      await start();
      phone.strap.near = false;
      await strap().visit(asked: true);
      expect((strap().trouble, strap().strap!.emptied), (StrapTrouble.away, true));
      phone.server.online = false;
      await phone.restart();
      await nights().load();
      expect(nights().nightOf(today)!.tracker, _tracker);
      phone.strap.near = true;
      await strap().visit(asked: true);
      expect(strap().trouble, isNull);
    });

    test('Android and the person may say no, and change their mind', () async {
      await start(paired: false);
      phone.strap
        ..agrees = false
        ..on = false;
      await strap().look();
      expect((strap().trouble, strap().looking), (StrapTrouble.denied, false));
      phone.strap.agrees = true;
      await strap().look();
      expect((strap().trouble, strap().looking), (StrapTrouble.off, false));
      phone.strap.on = true;
      await strap().look();
      expect((strap().trouble, strap().looking), (null, true));
      strap().stopLooking();
      expect(phone.strap.connections, 0);
    });

    test('one that forgot this phone is paired again only when the person asks', () async {
      await start();
      phone.strap
        ..knows = false
        ..memory = lastDay.skip(lastDay.length - 100);
      phone.strap.log.clear();
      await phone.whileClosed();
      expect(phone.strap.log, ['close']);
      phone.strap.log.clear();
      await strap().visit(asked: true);
      expect(phone.strap.log.first, 'pair');
      expect((strap().trouble, phone.strap.memory.length), (null, 0));
    });

    test('what it would not give away is told, and what is here stays', () async {
      await start();
      phone.strap
        ..memory = lastDay
        ..locked = true
        ..firmware = '50.43.1.0';
      final visited = strap().strap!.visitedAt;
      await strap().visit(asked: true);
      expect((strap().trouble, strap().strap!.firmware, strap().strap!.emptied), (StrapTrouble.locked, '50.43.1.0', false));
      expect(strap().strap!.visitedAt, visited);
      expect(server.nights[_tracker], hasLength(1));
    });

    test('let go, it leaves nothing on the phone, and its nights on the server', () async {
      await start();
      await strap().leave();
      expect((strap().strap, phone.health.hourly, nights().ofStrap), (null, false, null));
      final db = phone.container.read(localDbProvider);
      expect((await db.read('strap', (json) => json), await db.read('strap-nights', (json) => json), await db.secondsSpan()), (null, null, null));
      expect(server.nights[_tracker], hasLength(1));
      expect(nights().nights, hasLength(1));
      await strap().visit(asked: true);
      await phone.whileClosed();
      expect(phone.strap.connections, 1);
    });

    test('removed among the trackers, it is let go as well', () async {
      await start();
      await nights().remove(nights().trackers.single);
      expect((server.nights.length, strap().strap, nights().nights.length), (0, null, 0));
      await phone.whileClosed();
      await nights().load();
      expect(server.nights, isEmpty);
    });

    test('it stands next to those read from Health Connect', () async {
      await start();
      phone.health.records = HealthRecords(
        sleep: [
          SleepSession(
            source: 'com.example.watch',
            start: DateTime.now().subtract(const Duration(hours: 10)),
            end: DateTime.now().subtract(const Duration(hours: 3)),
            offset: const Duration(hours: 1),
            modified: DateTime.now(),
          ),
        ],
        apps: const {'com.example.watch': 'Zegarek'},
      );
      await nights().switchOn();
      expect(server.nights.keys, unorderedEquals([_tracker, 'com.example.watch']));
      final [own, watch] = [
        for (final id in [_tracker, 'com.example.watch']) nights().trackers.firstWhere((tracker) => tracker.id == id),
      ];
      expect((nights().isOfStrap(own), nights().isOfApp(own)), (true, false));
      expect((nights().isOfStrap(watch), nights().isOfApp(watch)), (false, true));
      // Without Health Connect the strap still has its hour.
      await nights().switchOff();
      expect(phone.health.hourly, isTrue);
    });

    test('goes with the person who logs out', () async {
      await start();
      final (device, id) = (phone.container.read(deviceProvider), phone.container.read(sessionProvider).userId);
      await phone.container.read(sessionProvider).forget();
      expect(phone.container.read(strapProvider).strap, isNull);
      await leaveNothing(id, device);
      final db = LocalDb(LocalDb.nameFor(id!));
      expect((await db.read('strap', (json) => json), await db.secondsSpan()), (null, null));
      await db.close();
    });
  });

  group('while the app is closed', () {
    tearDown(() => phone.container.dispose());

    test('the strap is visited, and what it measured goes to the server', () async {
      await start();
      server.nights.clear();
      phone.server.requests.clear();
      final last = lastDay.last.at;
      phone.strap.memory = wrist(
        DateTime.fromMillisecondsSinceEpoch((last + 1) * 1000),
        DateTime.fromMillisecondsSinceEpoch((last + 901) * 1000),
        asleep: const [],
      );
      await phone.whileClosed();
      expect(phone.server.log, ['PUT /api/v1/nights', 'PUT /api/v1/heart', 'GET /api/v1/workouts']);
      expect(server.nights[_tracker]!.keys, [today]);
      expect((phone.strap.memory.length, phone.health.hourly), (0, true));
    });

    test('out of reach, what is here still reaches the server', () async {
      server = NightServer();
      phone = await Phone.start(server.answers);
      phone.strap
        ..memory = lastDay
        ..burst = 600;
      await strap().look();
      phone.server.online = false;
      await strap().pair(found());
      await nights().load();
      expect((server.nights.length, nights().unsentKey), (0, 'errors.network'));
      phone.server.online = true;
      phone.strap.near = false;
      await phone.whileClosed();
      expect(server.nights[_tracker], hasLength(1));
      // With what each half a minute was: that is kept with the night, and told again every time.
      expect(server.nights[_tracker]!.values.single['stages'], matches(RegExp(r'^[aldr]+$')));
      expect(phone.health.hourly, isTrue);
    });

    test('a Health Connect that fails does not hold the strap up', () async {
      await start();
      await nights().switchOn();
      phone.health.fails = true;
      server.nights.clear();
      final before = phone.strap.connections;
      await phone.whileClosed();
      expect(phone.strap.connections, before + 1);
      expect(server.nights.keys, [_tracker]);
    });

    test('with neither, Android is told to ask no more', () async {
      await start(paired: false);
      phone.health.hourly = true;
      await phone.whileClosed();
      expect(phone.health.hourly, isFalse);
      expect(phone.server.log.where((line) => line.startsWith('PUT')), isEmpty);
    });

    test('a session that has ended ends it', () async {
      await start();
      phone.server.answers['PUT /api/v1/nights'] = FakeServer.problem(401, 'unauthorized');
      await phone.whileClosed();
      expect(phone.health.hourly, isFalse);
      final before = phone.strap.connections;
      await phone.whileClosed();
      expect(phone.strap.connections, before);
    });
  });

  group('on the screen', () {
    Future<void> open(WidgetTester tester, String path) async {
      server = NightServer();
      phone = await openAt(tester, '/mind', server.answers);
      phone.strap
        ..memory = lastDay
        ..burst = 2000;
      phone.container.read(routerProvider).go(path);
      await settle(tester);
    }

    Finder btn(String key, [Map<String, Object?> named = const {}]) => find.widgetWithText(Btn, t(key, named));
    Future<void> visited(WidgetTester tester) async {
      for (var round = 0; round < 100 && (strap().visiting || strap().strap == null); round++) {
        await settle(tester);
      }
      await settle(tester);
    }

    testWidgets('a strap is paired step by step, and then shown in the settings', (tester) async {
      await open(tester, '/settings');
      final card = find.byType(StrapCard);
      await tester.ensureVisible(card);
      await settle(tester);
      await tap(tester, btn('strap.connect'));
      for (final key in ['strap.steps.free', 'strap.steps.blue', 'strap.steps.near', 'strap.once', 'strap.onceBody', 'strap.firmware']) {
        expect(find.text(t(key)), findsOneWidget, reason: key);
      }
      await tap(tester, btn('strap.look'));
      expect(find.text(t('strap.looking')), findsOneWidget);
      expect(find.text('WHOOP 5AG0000001'), findsOneWidget);
      await tap(tester, find.bySemanticsLabel(t('strap.chooseLabel', {'name': 'WHOOP 5AG0000001'})));
      await visited(tester);
      expect(find.text('WHOOP 5.0'), findsOneWidget);
      expect(find.textContaining('Bateria 71% · pobrano dziś o'), findsOneWidget);
      expect(find.textContaining('Zapis z opaski sięga do: '), findsOneWidget);
      expect(find.text(t('strap.byItself')), findsOneWidget);
      // There is a night already.
      expect(find.text(t('strap.first')), findsNothing);
      expect(find.text(t('strap.before')), findsNothing);

      phone.container.read(routerProvider).go('/settings');
      await settle(tester);
      await tester.ensureVisible(card);
      await settle(tester);
      expect(find.descendant(of: card, matching: find.text('WHOOP 5.0')), findsOneWidget);
      expect(find.descendant(of: find.byType(NightsCard), matching: find.text('WHOOP 5.0')), findsOneWidget);

      await tap(tester, find.descendant(of: card, matching: btn('strap.leave.open')));
      expect(find.text(t('strap.leave.body')), findsOneWidget);
      await tap(tester, find.descendant(of: find.byType(AlertDialog), matching: find.text(t('strap.leave.submit'))));
      await settle(tester);
      expect(btn('strap.connect'), findsOneWidget);
      expect(server.nights[_tracker], hasLength(1));
      await close(tester, phone);
    });

    testWidgets('what went wrong is told with what to do about it', (tester) async {
      await open(tester, '/settings/strap');
      phone.strap.agrees = false;
      await tap(tester, btn('strap.look'));
      expect(find.text(t('strap.troubles.denied.title')), findsOneWidget);
      await tap(tester, btn('strap.settings.app'));
      expect(phone.strap.settingsOpened, 1);

      phone.strap
        ..agrees = true
        ..pairs = false;
      await tap(tester, btn('common.retry'));
      await tap(tester, btn('strap.choose'));
      expect(find.text(t('strap.troubles.refused.title')), findsOneWidget);
      await tap(tester, btn('strap.settings.bluetooth'));
      expect(phone.strap.pairingsOpened, 1);

      phone.strap
        ..pairs = true
        ..locked = true
        ..firmware = '50.43.1.0';
      await tap(tester, btn('strap.choose'));
      await visited(tester);
      expect(find.textContaining('Jej oprogramowanie to 50.43.1.0.'), findsOneWidget);
      expect(find.text(t('strap.first')), findsOneWidget);
      phone.strap.locked = false;
      await tap(tester, btn('common.retry'));
      await visited(tester);
      expect(find.byType(Notice), findsNothing);
      expect(find.text(t('strap.first')), findsNothing);
      await close(tester, phone);
    });

    testWidgets('looking ends when nobody looks any more, and after a minute', (tester) async {
      await open(tester, '/settings/strap');
      phone.strap.near = false;
      await tap(tester, btn('strap.look'));
      expect((strap().looking, find.text(t('strap.looking')).evaluate().length), (true, 1));
      await tester.pump(const Duration(minutes: 1));
      await settle(tester);
      expect(find.text(t('strap.troubles.away.title')), findsOneWidget);
      await tap(tester, btn('common.retry'));
      expect(strap().looking, isTrue);
      phone.container.read(routerProvider).go('/mind');
      await settle(tester);
      await tester.pump(const Duration(seconds: 1));
      expect(strap().looking, isFalse);
      await close(tester, phone);
    });

    testWidgets('its nights say who worked them out, and show only what it measures', (tester) async {
      await open(tester, '/mind/sleep');
      expect(find.text(t('nights.emptyBody')), findsOneWidget);
      await begin(tester, () async {
        await strap().look();
        await strap().pair(found());
      });
      await visited(tester);
      expect(find.text(t('nights.metrics.hrv')), findsOneWidget);
      expect(find.text(t('nights.short.restingHr')), findsOneWidget);
      expect(find.text(t('nights.short.breaths')), findsNothing);
      expect(find.text(t('nights.stagesTitle')), findsOneWidget);
      await tap(tester, find.text(t('nights.evidence.title')));
      expect(find.text(t('nights.evidence.own')), findsOneWidget);
      for (final source in content.ownNightSources) {
        expect(find.text(source.citation), findsOneWidget);
      }

      phone.strap.near = false;
      await begin(tester, () => strap().visit(asked: true));
      expect(find.text(t('strap.troubles.away.title')), findsOneWidget);
      phone.strap.near = true;
      await tap(tester, btn('common.retry'));
      await visited(tester);
      expect(find.text(t('strap.troubles.away.title')), findsNothing);
      await close(tester, phone);
    });

    testWidgets('the first screen says that the night is on its way', (tester) async {
      await open(tester, '/');
      final shown = phone.container.read(sessionProvider).today();
      await begin(tester, () async {
        await strap().look();
        await strap().pair(found());
      });
      await visited(tester);
      // Left in the middle of a visit, the app asks Android to let it go on.
      final gate = Completer<void>();
      phone.strap.slow = gate.future;
      server.nights.clear();
      await begin(tester, () async {
        unawaited(strap().visit(asked: true));
        await strap().db.forget('strap-nights');
        await nights().loadAnew();
      });
      expect((strap().visiting, nights().nightOf(shown)), (true, null));
      expect(find.text(t('strap.today')), findsOneWidget);
      expect(phone.health.wentOn, 0);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
      expect(phone.health.wentOn, 1);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      gate.complete();
      await visited(tester);
      expect(find.text(t('strap.today')), findsNothing);
      await close(tester, phone);
    });

    testWidgets('a night the strap did not see the whole of is not shown, and why is told', (tester) async {
      await open(tester, '/');
      final shown = phone.container.read(sessionProvider).today();
      final (zone, yesterday) = (zoneNamed('Europe/Warsaw'), addDays(shown, -1));
      int at(String time) => momentOf(shown, time, zone).millisecondsSinceEpoch ~/ 1000;
      phone.strap
        ..memory = [
          // From before noon: then it can tell the server that there was no other night.
          ...wrist(momentOf(yesterday, '11:00', zone), momentOf(yesterday, '22:30', zone), asleep: const []),
          ..._lastDay(shown).where((second) => second.at < at('05:00') || second.at >= at('07:10')),
        ]
        ..notes = [StrapNote(at('05:00'), StrapEvent.unworn)];
      // An earlier version of the app made a short night of it.
      server.nights[_tracker] = {
        shown: {
          ...NightInput(date: shown, startedAt: '${addDays(shown, -1)}T22:00:00.000Z', endedAt: '${shown}T04:00:00.000Z', asleepMin: 320).toJson(),
          'tracker': _tracker,
          'updatedAt': NightServer.at,
        },
      };
      await begin(tester, () async {
        await strap().look();
        await strap().pair(found());
      });
      await visited(tester);
      expect(server.nights[_tracker], isEmpty);
      Finder told(Type page) =>
          find.descendant(of: find.byType(page), matching: find.textContaining(t('strap.missing.unworn', {'from': '05:00', 'to': '07:10'})));
      expect(told(TodayPage), findsOneWidget);
      phone.container.read(routerProvider).go('/mind/sleep');
      await settle(tester);
      expect(told(SleepPage), findsOneWidget);
      expect(find.descendant(of: find.byType(SleepPage), matching: find.text(t('strap.missing.title'))), findsOneWidget);

      // Another tracker saw it all.
      server.nights['com.example.watch'] = {
        shown: {
          ...NightInput(date: shown, startedAt: '${addDays(shown, -1)}T22:00:00.000Z', endedAt: '${shown}T06:00:00.000Z', asleepMin: 440).toJson(),
          'tracker': 'com.example.watch',
          'updatedAt': NightServer.at,
        },
      };
      await begin(tester, () => nights().loadAnew());
      await settle(tester);
      expect(nights().nightOf(shown)!.asleepMin, 440);
      expect(told(SleepPage), findsNothing);
      await close(tester, phone);
    });

    testWidgets('a phone that cannot do it says so', (tester) async {
      server = NightServer();
      phone = await openAt(tester, '/mind', server.answers);
      phone.strap.exists = false;
      phone.container.read(routerProvider).go('/settings');
      await settle(tester);
      expect(find.text(t('strap.unavailable')), findsOneWidget);
      expect(btn('strap.connect'), findsNothing);
      await close(tester, phone);
    });
  });

  test('a phone with an earlier version of the app keeps what it has', () async {
    const name = 'before-the-strap.db';
    await databaseFactory.deleteDatabase(name);
    final before = await databaseFactory.openDatabase(
      name,
      options: OpenDatabaseOptions(
        version: 1,
        onCreate: (db, _) async {
          await db.execute(
            'create table outbox (id text primary key, request text not null, created_at integer not null, '
            'attempts integer not null, next_attempt_at integer not null, state text not null, last_error text)',
          );
          await db.execute('create table cache (key text primary key, value text not null, saved_at integer not null)');
          await db.insert('cache', {'key': 'today', 'value': '"kept"', 'saved_at': 0});
        },
      ),
    );
    await before.close();
    final now = LocalDb(name);
    expect(await now.read('today', (json) => json), 'kept');
    expect(await now.secondsSpan(), isNull);
    await now.keepSeconds(1, 2, Uint8List(secondBytes), size: secondBytes);
    expect(await now.secondsSpan(), (1, 2));
    await now.close();
  });
}
