/// The time this phone was in use, on its way to the server: read only when the person says so and
/// Android lets the app, and sent with the app open and closed. What the days are made of is in
/// screen_test.dart.
library;

import 'dart:convert';

import 'package:baseline/api/problem.dart';
import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/providers.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/screen.dart';
import 'package:baseline/domain/signals.dart';
import 'package:baseline/features/nights/nights_store.dart';
import 'package:baseline/features/screen/screen_store.dart';
import 'package:baseline/features/settings/settings_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:timezone/data/latest_all.dart' as zones;

import 'support/app.dart';
import 'support/fake_server.dart';
import 'support/fake_usage.dart';
import 'support/night_server.dart';

const _reader = 'com.example.reader';
const _home = 'com.example.launcher/.Home';

/// A server that takes the days a phone sends of its own use. Like the real one, it then lists the
/// phone among the trackers with nothing it measures: the time in use is none of the signals.
class _Server {
  final nights = NightServer();

  /// What the phone sent, each time.
  final List<ScreenInput> got = [];

  /// One from before it took them, which has no such address.
  bool older = false;

  /// One that fails at whatever changes something.
  bool broken = false;

  Tracker _phone(TrackerInput phone) => Tracker(
    id: phone.id,
    name: phone.name,
    hasKey: false,
    nights: 0,
    lastNight: null,
    syncedAt: NightServer.at,
    main: nights.nights.isEmpty,
    measures: const [],
    mainFor: const [],
    joinedTo: null,
  );

  Map<String, Object?> get answers => {
    ...nights.answers,
    'PUT /api/v1/screen': (http.Request request) {
      if (older) return FakeServer.problem(404, 'not_found');
      if (broken) return FakeServer.problem(500, 'internal_error');
      final input = ScreenInput.fromJson(jsonDecode(request.body) as Json);
      got.add(input);
      if (nights.others.every((tracker) => tracker.id != input.tracker.id)) nights.others = [...nights.others, _phone(input.tracker)];
      return {'saved': input.days.length};
    },
    'DELETE /api/v1/trackers/*': (http.Request request) {
      if (broken) return FakeServer.problem(500, 'internal_error');
      final id = request.url.pathSegments.last;
      nights.nights.remove(id);
      nights.others = [...nights.others.where((tracker) => tracker.id != id)];
      return {'id': id};
    },
  };
}

void main() {
  zones.initializeTimeZones();
  setUpAll(prepare);
  final warsaw = zoneNamed('Europe/Warsaw');

  /// The phone unlocked between two times of a day, with a screen of an app in front all along.
  List<UsageEvent> used(LocalDate day, String from, String to) {
    final (began, ended) = (momentOf(day, from, warsaw), momentOf(day, to, warsaw));
    return [
      (began, UsageKind.screenOn, ofPhone),
      (began, UsageKind.lockHidden, ofPhone),
      (began, UsageKind.resumed, '$_reader/.Pages'),
      (ended, UsageKind.paused, '$_reader/.Pages'),
      (ended, UsageKind.lockShown, ofPhone),
      (ended, UsageKind.screenOff, ofPhone),
    ];
  }

  /// Half an hour of reading yesterday morning, and ten minutes the evening before: the earliest
  /// day Android remembers is never whole.
  void remember(Phone phone) {
    final today = localDateAt(DateTime.now(), 'Europe/Warsaw');
    phone.usage
      ..events = [...used(addDays(today, -2), '20:00', '20:10'), ...used(addDays(today, -1), '08:00', '08:30')]
      ..names = const {_reader: 'Czytnik'}
      ..homes = const {_home};
  }

  /// Away to another screen of the phone, and back to the app.
  Future<void> comeBack(WidgetTester tester) async {
    for (final state in [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
    await settle(tester);
  }

  group('the time this phone was in use', () {
    late _Server server;
    late Phone phone;
    late LocalDate today;
    ScreenStore screen() => phone.container.read(screenProvider);
    NightsStore nights() => phone.container.read(nightsProvider);
    DeviceSettings device() => phone.container.read(deviceProvider);

    Future<void> start({bool allowed = true}) async {
      server = _Server();
      phone = await Phone.start(server.answers);
      today = localDateAt(DateTime.now(), 'Europe/Warsaw');
      remember(phone);
      phone.usage.allows = allowed;
    }

    tearDown(() => phone.container.dispose());

    test('is not read until the person says so, whatever Android allows', () async {
      await start();
      await screen().load();
      await nights().load();
      expect((screen().available, screen().here, phone.health.hourly), (true, false, false));
      await phone.whileClosed();
      expect(phone.usage.reads, isEmpty);
      expect(server.got, isEmpty);
    });

    test('is read once Android lets the app, sent under the name of this phone, and leaves no copy on it', () async {
      await start();
      expect(await screen().switchOn(), isTrue);
      expect((phone.usage.opened, device().screen, screen().here), (0, true, true));
      final sent = server.got.single;
      expect((sent.tracker.name, countedByPhone(sent.tracker.id)), ('Telefon', true));
      // Without the day Android no longer remembers the beginning of. Today goes as far as it has come.
      expect(sent.days.map((day) => day.date).where((date) => date != today), [addDays(today, -1)]);
      expect(sent.days.first.toJson(), {
        'date': addDays(today, -1),
        'until': 86400,
        'unlocks': [for (var hour = 0; hour < 24; hour++) hour == 8 ? 1 : 0],
        'sessions': [
          {'at': 8 * 3600, 'seconds': 1800},
        ],
        'apps': [
          {
            'id': _reader,
            'name': 'Czytnik',
            'seconds': [for (var hour = 0; hour < 24; hour++) hour == 8 ? 1800 : 0],
          },
        ],
      });
      final (from, to) = phone.usage.reads.single;
      expect(to.difference(from).inDays, maxScreenDays);
      // Nothing else is read here, and still Android is asked to see to it every hour.
      expect(phone.health.hourly, isTrue);
      expect(phone.container.read(outboxProvider).pending, 0);
      expect(await phone.container.read(localDbProvider).all(), isEmpty);

      // After the app is closed and opened it goes on by itself, as the same phone.
      await phone.restart();
      await screen().load();
      expect((screen().here, server.got.length, server.got.last.tracker.id), (true, 2, sent.tracker.id));
    });

    test('begins when the person comes back from the page where Android is told', () async {
      await start(allowed: false);
      expect(await screen().switchOn(), isTrue);
      expect((phone.usage.opened, device().screen, screen().here), (1, false, false));
      // Back, without having allowed it.
      await screen().load();
      expect((device().screen, phone.usage.reads.length), (false, 0));
      // Back again, having allowed it.
      phone.usage.allows = true;
      await screen().load();
      expect((device().screen, screen().here, server.got.length, phone.health.hourly), (true, true, 1, true));
    });

    test('stays off on a phone that has no such page', () async {
      await start(allowed: false);
      phone.usage.hasPage = false;
      expect(await screen().switchOn(), isFalse);
      // Allowed some other way later, it is still for the person to switch on.
      phone.usage.allows = true;
      await screen().load();
      expect((device().screen, phone.usage.reads.length), (false, 0));
    });

    test('is read no more when Android stops allowing it, and the person is told', () async {
      await start();
      await screen().switchOn();
      phone.usage.allows = false;
      await screen().load();
      await nights().load();
      expect((screen().refused, screen().here, device().screen), (true, false, true));
      expect((phone.usage.reads.length, phone.health.hourly), (1, false));
      // Allowed again, it goes on without being asked for anew.
      phone.usage.allows = true;
      await screen().load();
      expect((screen().refused, screen().here, server.got.length), (false, true, 2));
      // Given up here, there is nothing to tell.
      phone.usage.allows = false;
      await screen().switchOff();
      expect((screen().refused, device().screen), (false, false));
    });

    test('a server from before it took this, and one out of reach, are tried again without a word', () async {
      await start();
      server.older = true;
      await screen().switchOn();
      expect((screen().unsentKey, phone.usage.reads.length), (null, 1));
      phone.server.online = false;
      await screen().load();
      expect(screen().unsentKey, isNull);
      phone.server.online = true;
      server.older = false;
      await screen().load();
      expect((screen().unsentKey, server.got.length), (null, 1));

      // One that fails is worth a word.
      server.broken = true;
      await screen().load();
      expect(screen().unsentKey, isNotNull);
      server.broken = false;
      await screen().load();
      expect((screen().unsentKey, server.got.length), (null, 2));
    });

    test('a phone that fails to hand it over says so, and has another go', () async {
      await start();
      phone.usage.fails = true;
      await screen().switchOn();
      expect(screen().unreadable, isTrue);
      expect(server.got, isEmpty);
      phone.usage.fails = false;
      await screen().load();
      expect((screen().unreadable, server.got.length), (false, 1));
    });

    test('taken off the list of what measures, this phone is read no more', () async {
      await start();
      await screen().switchOn();
      final phoneHere = nights().trackers.single;
      expect((phoneHere.id, nights().isThisPhone(phoneHere)), (server.got.single.tracker.id, true));
      // The server could not be told: nothing changes here either.
      server.broken = true;
      await expectLater(nights().remove(phoneHere), throwsA(isA<ApiProblem>()));
      expect((device().screen, nights().trackers.length), (true, 1));
      // Otherwise all of it would be back within the hour.
      server.broken = false;
      await nights().remove(phoneHere);
      expect((device().screen, screen().here, phone.health.hourly), (false, false, false));
      expect(nights().trackers, isEmpty);
      await screen().load();
      await phone.whileClosed();
      expect(server.got, hasLength(1));
    });

    test('stops being read for whoever logs in next', () async {
      await start();
      await screen().switchOn();
      await leaveNothing(null, device());
      expect(device().screen, isFalse);
    });

    group('while the app is closed', () {
      Future<void> startClosed() async {
        await start();
        await screen().switchOn();
        phone.server.requests.clear();
      }

      test('goes to the server every hour, though nothing lets a closed app into Health Connect', () async {
        await startClosed();
        await phone.whileClosed();
        expect(phone.server.log, ['PUT /api/v1/screen']);
        expect(phone.server.requests.single.headers['authorization'], 'Bearer one');
        expect((server.got.length, phone.health.allowsWhileClosed, phone.health.hourly), (2, false, true));
      });

      test('a phone without a connection, or one that fails to read, has another go the next hour', () async {
        await startClosed();
        phone.server.online = false;
        await phone.whileClosed();
        phone.server.online = true;
        phone.usage.fails = true;
        await phone.whileClosed();
        expect(phone.server.log, isEmpty);
        expect(phone.health.hourly, isTrue);
        phone.usage.fails = false;
        await phone.whileClosed();
        expect(server.got, hasLength(2));
      });

      test('what Android no longer allows ends it', () async {
        await startClosed();
        phone.usage.allows = false;
        await phone.whileClosed();
        expect(phone.server.log, isEmpty);
        expect(phone.health.hourly, isFalse);
      });

      test('a session that has ended ends it', () async {
        await startClosed();
        phone.server.answers['PUT /api/v1/screen'] = FakeServer.problem(401, 'unauthorized');
        await phone.whileClosed();
        expect(phone.health.hourly, isFalse);
        phone.server.requests.clear();
        await phone.whileClosed();
        expect(phone.server.log, isEmpty);
      });
    });
  });

  group('while the app is open', () {
    testWidgets('opening the app, coming back to it and the hour of Android send it too, until the person logs out', (tester) async {
      final server = _Server();
      final phone = await openAt(tester, '/', server.answers);
      remember(phone);
      phone.usage.allows = true;
      await tester.runAsync(() => phone.container.read(deviceProvider).setScreen(on: true));
      expect(server.got, isEmpty);
      // Closed, and opened again.
      await tester.pumpWidget(const SizedBox());
      await tester.runAsync(phone.restart);
      await tester.pumpWidget(phone.app);
      await settle(tester);
      expect(server.got, hasLength(1));
      await begin(tester, phone.health.onHour);
      expect(server.got, hasLength(2));
      // Coming back to the app is enough, whatever is on its screen.
      await comeBack(tester);
      expect(server.got, hasLength(3));

      // Logged out, nothing is read, and Android no longer asks.
      phone.health.hourly = true;
      await begin(tester, phone.container.read(sessionProvider).forget);
      expect(phone.health.hourly, isFalse);
      final reads = phone.usage.reads.length;
      await begin(tester, phone.health.onHour);
      expect(phone.usage.reads, hasLength(reads));
      await close(tester, phone);
    });
  });
}
