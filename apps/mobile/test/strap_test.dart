// The strap read over Bluetooth: its language, the talk with it, and the nights made of its seconds.
import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/app/strap.dart';
import 'package:baseline/domain/dates.dart';
import 'package:baseline/domain/night_detail.dart';
import 'package:baseline/domain/sleep_stages.dart';
import 'package:baseline/domain/strap_frames.dart';
import 'package:baseline/domain/strap_sleep.dart';
import 'package:baseline/features/nights/strap_diary.dart';
import 'package:baseline/features/nights/strap_talk.dart';
import 'package:baseline/features/nights/strap_visit.dart';
import 'package:baseline/offline/local_db.dart';
import 'package:flutter/foundation.dart' show debugPrint;
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:timezone/data/latest_all.dart' as zones;

import 'support/app.dart';
import 'support/fake_strap.dart';

Uint8List _bytes(String hex) => Uint8List.fromList([for (final byte in hex.split(' ')) int.parse(byte, radix: 16)]);

bool _never() => false;

void main() {
  // Before the groups are put together: they name their time zone.
  zones.initializeTimeZones();
  setUpAll(prepare);

  group('the language of the strap', () {
    test('has the sums everybody else counts too', () {
      final digits = ascii.encode('123456789');
      expect((crc16(digits), crc32(digits)), (0x4b37, 0xcbf43926));
    });

    test('greets the way the strap is known to understand', () {
      expect(orderFrame(StrapOrder.hello, 1, [1]), _bytes('AA 01 08 00 00 01 E6 71 23 01 91 01 36 3E 5C 8D'));
    });

    test('fills a frame up to whole fours', () {
      expect(orderFrame(StrapOrder.history, 2), orderFrame(StrapOrder.history, 2, [0]));
      expect(orderFrame(StrapOrder.burst, 3, burstKept(Uint8List(8))), hasLength(24));
    });

    test('a moment is seconds and parts of a second', () {
      final fields = ByteData.sublistView(clockDetails(DateTime.fromMillisecondsSinceEpoch(1765000000500, isUtc: true)));
      expect((fields.getUint32(0, Endian.little), fields.getUint32(4, Endian.little)), (1765000000, 16384));
    });

    test('knows no order that would harm the strap', () {
      // Erase, restart, change the software, switch off: these and others do exist.
      expect(StrapOrder.values.map((order) => order.number), unorderedEquals([145, 11, 10, 34, 22, 23, 3]));
    });

    test('frames come together from pieces of any size, also around rubbish', () {
      final frames = [for (var index = 0; index < 5; index++) frameOf(List.generate(10 + 40 * index, (place) => place & 0xff))];
      final stream = [1, 0xaa, 2, ...frames[0], ...frames[1], 0xaa, 1, 0, 0, ...frames[2], 9, ...frames[3], ...frames[4]];
      for (final size in [1, 7, 20, 64, 244, 4000]) {
        final reader = FrameReader();
        final found = [for (var at = 0; at < stream.length; at += size) ...reader.take(Uint8List.fromList(stream.sublist(at, min(at + size, stream.length))))];
        expect(found, [for (final frame in frames) frame.sublist(8, frame.length - 4)], reason: 'pieces of $size');
        expect(reader.garbled, greaterThan(0));
      }
    });

    test('a piece that got lost spoils one frame, and not those after it', () {
      final second = StrapSecond(at: 1765000000, heart: 60, down: const (0, 0, 1));
      final frames = [for (var index = 0; index < 4; index++) frameOf(recordOf(second))];
      final reader = FrameReader();
      final found = [
        for (final (index, frame) in frames.indexed) ...[...reader.take(frame.sublist(0, 100)), if (index != 1) ...reader.take(frame.sublist(100))],
      ];
      expect(found, hasLength(3));
    });

    test('a frame with one bit turned over is no frame', () {
      final frame = frameOf(recordOf(StrapSecond(at: 1765000000, heart: 60, down: const (0, 0, 1))));
      for (final place in [2, 5, 6, 30, frame.length - 1]) {
        final spoilt = Uint8List.fromList(frame)..[place] ^= 4;
        expect(FrameReader().take(spoilt), isEmpty, reason: 'at $place');
      }
    });

    test('a second is read from where it is written down', () {
      // By the places in the whole frame, the way the open projects describe it.
      final frame = ByteData(124)
        ..setUint8(8, 47)
        ..setUint8(9, 18)
        ..setUint32(15, 1765000000, Endian.little)
        ..setUint8(22, 57)
        ..setUint8(23, 2)
        ..setUint16(24, 1020, Endian.little)
        ..setUint16(26, 998, Endian.little)
        ..setFloat32(45, -0.5, Endian.little)
        ..setFloat32(49, 0.25, Endian.little)
        ..setFloat32(53, 0.75, Endian.little);
      StrapSecond read() => StrapMessage.read(Uint8List.sublistView(frame, 8, 120))! as StrapSecond;
      final second = read();
      expect((second.at, second.heart, second.down), (1765000000, 57, (-0.5, 0.25, 0.75)));
      expect(second.beats, [1020, 998]);

      // Nobody's heart beats like that, and there is no room for so many beats. The rest of the second is as good as any.
      for (final (pulse, found) in [(0, 0), (24, 0), (25, 25), (230, 230), (255, 0)]) {
        frame.setUint8(22, pulse);
        expect((read().heart, read().at), (found, 1765000000));
      }
      frame.setUint8(23, 5);
      expect(read().beats, isEmpty);

      expect((read().steps, read().gait), (0, Gait.unknown));
      for (final (kind, gait) in [(1, Gait.walk), (2, Gait.run), (0, Gait.unknown), (7, Gait.unknown), (255, Gait.unknown)]) {
        frame
          ..setUint16(57, 65534, Endian.little)
          ..setUint8(63, kind);
        expect((read().steps, read().gait), (65534, gait));
      }
      // A shorter record ends before the steps, and is as good without them.
      final short = StrapMessage.read(Uint8List.sublistView(frame, 8, 8 + 49))! as StrapSecond;
      expect((short.at, short.steps, short.gait), (1765000000, null, Gait.unknown));
    });

    test('the pulse of this moment is read the way every strap for the heart tells it', () {
      int? read(List<int> bytes) => pulseIn(Uint8List.fromList(bytes));
      expect(read([0x00, 72]), 72);
      // With the times between beats after it, and with two bytes for the pulse.
      expect((read([0x16, 141, 0xa8, 0x01]), read([0x01, 0x8d, 0x00])), (141, 141));
      // Not on the skin, though it still tells a number.
      expect(read([0x04, 72]), isNull);
      expect([
        read([]),
        read([0x00]),
        read([0x01, 72]),
        read([0x00, 0]),
        read([0x00, 240]),
        read([0x01, 0x48, 0x01]),
      ], everyElement(isNull));
    });

    test('the pulse a 5.0 tells in a frame of its own is read from where it is written down', () {
      // What a real one said, on a wrist.
      final told = _bytes('28 02 9E A0 26 6A AE 47 62 02 5B 02 4B 02 00 00 00 00 01 00');
      LivePulse? read({int kind = 40, int revision = 2, int? pulse, int worn = 1, int length = 20}) => LivePulse.read(
        Uint8List(length)
          ..setAll(0, told)
          ..[0] = kind
          ..[1] = revision
          ..[8] = pulse ?? told[8]
          ..[18] = worn,
      );
      expect(LivePulse.read(told)!.pulse, 98);
      // It found none, it is on nobody, or nobody's heart beats like that.
      expect([read(pulse: 0), read(worn: 0), read(pulse: 24), read(pulse: 231)], everyElement(isA<LivePulse>().having((live) => live.pulse, 'pulse', isNull)));
      expect((read(pulse: 25)!.pulse, read(pulse: 230)!.pulse), (25, 230));
      // The longer one that comes with the history is written down differently, and so may another revision be.
      expect([read(length: 116), read(length: 24), read(revision: 3), read(kind: 47), LivePulse.read(told.sublist(0, 16))], everyElement(isNull));
      // Neither is a part of the history.
      expect([StrapMessage.read(told), StrapMessage.read(Uint8List(116)..setAll(0, told))], everyElement(isNull));
    });

    test('other records are no loss, and unknown ones are told apart', () {
      StrapMessage? read(int kind, int layout) => StrapMessage.read(Uint8List(112)..setAll(0, [kind, layout, 0]));
      expect(read(47, 26), isA<OtherPart>());
      expect(read(48, 0), isA<OtherPart>());
      expect(read(47, 25), isA<UnknownRecord>().having((record) => record.layout, 'layout', 25));
      // Shorter than it has to be, it is not what it says it is.
      expect(StrapMessage.read(Uint8List.fromList([47, 18, 0, 0, 0])), isA<UnknownRecord>());
      expect(read(52, 0), isNull);
    });

    test('what happened to the strap is told apart from what does not matter here', () {
      // By the places in the whole frame, the way the open projects describe it.
      StrapMessage? read(int number, {int length = 20}) {
        final frame = ByteData(32)
          ..setUint8(8, 48)
          ..setUint8(9, 0xfc)
          ..setUint16(10, number, Endian.little)
          ..setUint32(12, 1765000000, Endian.little);
        return StrapMessage.read(Uint8List.sublistView(frame, 8, 8 + length));
      }

      for (final (number, event) in [(7, StrapEvent.charging), (10, StrapEvent.unworn)]) {
        expect(read(number), isA<StrapNote>().having((note) => (note.at, note.event), 'when and what', (1765000000, event)));
      }
      // The state of the battery, back on the wrist, a double tap, and one cut short: still parts of a burst.
      expect([read(3), read(9), read(14), read(10, length: 6)], everyElement(isA<OtherPart>()));
    });

    test('what waits is counted around the end of the memory', () {
      int? waiting(int end, int begin, {int pages = 1000}) {
        final reply = ByteData(70)
          ..setUint8(0, 36)
          ..setUint8(2, 34)
          ..setUint8(4, 1)
          ..setUint32(14, end, Endian.little)
          ..setUint32(18, begin, Endian.little)
          ..setUint32(26, pages, Endian.little);
        return (StrapMessage.read(Uint8List.sublistView(reply))! as StrapReply).waiting;
      }

      expect((waiting(700, 650), waiting(20, 990), waiting(5, 5)), (50, 30, 0));
      expect(StrapReply(34, done: true, details: Uint8List(3)).waiting, isNull);
      expect((waiting(0, 0, pages: 0), waiting(1200, 5), waiting(5, 1000)), (null, null, null));
    });
  });

  group('the talk with the strap', () {
    final night = DateTime.utc(2026, 12, 18, 1);
    late FakeStrap strap;
    late List<StrapSecond> kept;
    late List<StrapNote> noted;
    setUp(() {
      strap = FakeStrap(seconds: wrist(night, night.add(const Duration(minutes: 12)), asleep: const []));
      kept = [];
      noted = [];
    });

    Future<StrapTalk> open({bool mayPair = true}) => StrapTalk.open(strap, strap.address, mayPair: mayPair, pace: quick);
    Future<bool> fetch(StrapTalk talk, {bool Function() until = _never}) => talk.fetch((seconds, notes) async {
      kept.addAll(seconds);
      noted.addAll(notes);
    }, until: until);
    Matcher trouble(StrapTrouble trouble) => throwsA(isA<StrapProblem>().having((problem) => problem.trouble, 'trouble', trouble));
    List<int> moments(Iterable<StrapSecond> seconds) => [for (final second in seconds) second.at];

    test('goes in the order the strap expects', () async {
      strap.shy = 2;
      final talk = await open();
      expect(await talk.facts(), (serial: '5AG0000001', firmware: '50.36.1.0', battery: 71));
      await talk.greet(DateTime.now);
      final all = moments(strap.memory);
      expect(await fetch(talk), isTrue);
      await talk.close();
      expect(strap.log.where((line) => !line.startsWith('forget') && line != 'order 23'), [
        'pair',
        // Right after the pairing it refused twice.
        ...['listen replies', 'listen replies', 'listen replies', 'listen data', 'listen events'],
        ...['order 145', 'order 11', 'order 34', 'order 22', 'order 34', 'close'],
      ]);
      expect(moments(kept), all);
      expect(strap.memory, isEmpty);
    });

    test('the strap may forget only what is already stored', () async {
      final talk = await open();
      var bursts = 0;
      await expectLater(
        talk.fetch((seconds, _) async {
          // Nothing of what is being stored is gone yet.
          expect(moments(strap.memory.take(seconds.length)), moments(seconds));
          if (++bursts == 3) throw Exception('the disk is full');
          kept.addAll(seconds);
        }, until: _never),
        throwsException,
      );
      expect((kept.length, strap.memory.length), (100, 720 - 100));
      expect(strap.log.where((line) => line.startsWith('forget')), hasLength(2));
    });

    test('what happened to the strap comes along, once, and is a part of its burst', () async {
      final second = strap.memory.elementAt(120).at;
      strap
        ..notes = [StrapNote(second, StrapEvent.unworn), StrapNote(second + 3, StrapEvent.charging), StrapNote(second + 9000, StrapEvent.unworn)]
        ..loses = (burst, attempt) => burst == 2 && attempt == 0 ? 7 : null;
      expect(await open().then(fetch), isTrue);
      expect(strap.log.where((line) => line == 'again'), hasLength(1));
      expect(kept, hasLength(720));
      expect([for (final note in noted) (note.at - second, note.event)], [(0, StrapEvent.unworn), (3, StrapEvent.charging), (9000, StrapEvent.unworn)]);
      expect(strap.notes, isEmpty);
    });

    test('a burst that lost something on the way is asked for again', () async {
      strap.loses = (burst, attempt) => burst == 2 && attempt < 2 ? 7 : null;
      final all = moments(strap.memory);
      final talk = await open();
      expect(await fetch(talk), isTrue);
      expect(strap.log.where((line) => line == 'again'), hasLength(2));
      expect(moments(kept), all);
    });

    test('a burst that never comes whole does not hold up the rest', () async {
      strap.loses = (burst, attempt) => burst == 2 ? 7 + attempt : null;
      final talk = await open();
      expect(await fetch(talk), isTrue);
      expect(strap.log.where((line) => line == 'again'), hasLength(3));
      expect(kept, hasLength(720 - 1));
    });

    test('a strap that counts in its own way is believed no more', () async {
      strap.claims = (parts) => parts + 4;
      final talk = await open();
      expect(await fetch(talk), isTrue);
      expect((strap.log.where((line) => line == 'again').length, kept.length), (3, 720));
    });

    test('an end that is said twice is answered twice, and nothing is asked for again', () async {
      strap.impatient = true;
      final all = moments(strap.memory);
      final talk = await open();
      expect(await fetch(talk), isTrue);
      expect(strap.log, isNot(contains('again')));
      expect(strap.orders.where((order) => order == 23), hasLength(2 * strap.log.where((line) => line.startsWith('forget')).length));
      expect(moments(kept), all);
    });

    test('seconds in an unknown form are left in the strap', () async {
      strap.layout = 25;
      final talk = await open();
      await expectLater(fetch(talk), trouble(StrapTrouble.unreadable));
      expect((strap.orders.contains(23), strap.memory.length, kept.length), (false, 720, 0));
    });

    test('the clock is put right only when it is wrong', () async {
      for (final (off, set) in [
        (Duration.zero, false),
        (const Duration(seconds: 3), false),
        (const Duration(minutes: -2), true),
        (const Duration(days: 900), true),
      ]) {
        strap
          ..clockOff = off
          ..log.clear();
        final talk = await open();
        await talk.greet(DateTime.now);
        await talk.close();
        expect(strap.log.contains('clock set'), set, reason: '$off');
      }
      // It could not read its clock: whatever it says then is no reason to leave it alone.
      strap
        ..clockOff = Duration.zero
        ..timeless = true
        ..log.clear();
      await (await open()).greet(DateTime.now);
      expect(strap.log, contains('clock set'));
    });

    test('a strap that missed being asked for its history is asked once more', () async {
      strap.distracted = 1;
      final all = moments(strap.memory);
      expect(await open().then(fetch), isTrue);
      expect(strap.orders.where((order) => order == 22), hasLength(2));
      expect(moments(kept), all);
    });

    test('one that does not forget is not asked for ever', () async {
      strap.stubborn = true;
      expect(await open().then(fetch), isFalse);
      expect(strap.orders.where((order) => order == 22), hasLength(1));
      expect(kept, hasLength(720));
    });

    test('the pulse is heard while the history is fetched, once it is asked for', () async {
      final talk = await open();
      final pulses = <int?>[];
      final ended = talk.pulses.listen(pulses.add).asFuture<void>();
      strap.link!.beat(70);
      await pumpEventQueue();
      expect(pulses, isEmpty, reason: 'a real strap is silent until it is asked to tell it');
      await talk.tellPulse(on: true);
      await pumpEventQueue();
      strap.link!.beat(71);
      final all = moments(strap.memory);
      final fetched = talk.fetch((seconds, _) async {
        strap.link!.beat(90);
        kept.addAll(seconds);
      }, until: _never);
      expect(await fetched, isTrue);
      strap.link!.beat(72, worn: false);
      await pumpEventQueue();
      // Once for each burst, and nothing else passed for a pulse: the strap says more of that kind with its history.
      expect(pulses, [71, ...List.filled(15, 90), null]);
      // The pulse in the middle of a burst is no part of it: every burst was whole the first time.
      expect(strap.log, isNot(contains('again')));
      expect(moments(kept), all);
      expect(strap.orders.toSet(), {3, 34, 22, 23});
      await talk.close();
      await ended;
    });

    test('a strap that tells the pulse the way every strap for the heart does is heard there too', () async {
      strap.standard = true;
      final talk = await open();
      final pulses = <int?>[];
      talk.pulses.listen(pulses.add);
      await talk.tellPulse(on: true);
      await pumpEventQueue();
      strap.link!.beat(80);
      await pumpEventQueue();
      expect(pulses, [80], reason: 'nobody listens there yet');
      await talk.listenToHeart();
      strap.link!
        ..beat(81)
        ..beat(82, worn: false);
      await pumpEventQueue();
      expect(pulses, [80, 81, 81, null, null]);
      await talk.close();
    });

    test('a strap that will not tell its pulse says so, and gives its history all the same', () async {
      final (print, said) = (debugPrint, <String?>[]);
      debugPrint = (message, {wrapWidth}) => said.add(message);
      addTearDown(() => debugPrint = print);
      for (final (answer, why) in [(0, 'it failed'), (3, 'it knows no such order')]) {
        strap.pulseAnswer = answer;
        final talk = await open();
        await talk.tellPulse(on: true);
        expect(await fetch(talk), isTrue);
        expect(said.single, endsWith(why));
        said.clear();
        await talk.close();
      }
      expect((kept.length, strap.memory.length), (720, 0));
    });

    test('what is asked for at the same moment goes to the strap one after another', () async {
      final talk = await open();
      final fetched = talk.fetch((seconds, _) async {
        unawaited(talk.tellPulse(on: kept.length.isEven));
        kept.addAll(seconds);
      }, until: _never);
      unawaited(talk.listenToHeart());
      await talk.tellPulse(on: true);
      expect((await talk.facts()).serial, strap.serial);
      expect(await fetched, isTrue);
      expect(kept, hasLength(720));
    });

    test('when time runs out, the rest waits in the strap', () async {
      final talk = await open();
      expect(await fetch(talk, until: () => kept.length >= 200), isFalse);
      await talk.close();
      expect((kept.length, strap.memory.length), (200, 520));
      final again = await open();
      expect(await fetch(again), isTrue);
      expect((kept.length, strap.memory.length), (720, 0));
    });

    test('each trouble is told apart', () async {
      await expectLater(open(mayPair: false), trouble(StrapTrouble.refused));
      expect(strap.log, ['close']);

      strap.pairs = false;
      await expectLater(open(), trouble(StrapTrouble.refused));
      strap.pairs = true;

      strap.locked = true;
      await expectLater(open().then(fetch), trouble(StrapTrouble.locked));
      strap
        ..locked = false
        ..distracted = 2;
      await expectLater(open().then(fetch), trouble(StrapTrouble.locked));
      expect(strap.distracted, 0);

      strap.leavesAfter = 3;
      await expectLater(open().then(fetch), trouble(StrapTrouble.lost));
      expect(kept, hasLength(150));
      strap.leavesAfter = null;

      strap.deaf = true;
      await expectLater(open().then((talk) => talk.greet(DateTime.now)), trouble(StrapTrouble.silent));
      await expectLater(open().then(fetch), trouble(StrapTrouble.silent));
      strap.deaf = false;

      strap.near = false;
      await expectLater(open(), trouble(StrapTrouble.away));
    });

    test('a strap with nothing new is no trouble', () async {
      strap.memory = [];
      expect(await open().then(fetch), isTrue);
    });
  });

  group('a night made of seconds', () {
    final warsaw = zoneNamed('Europe/Warsaw');
    const day = '2026-12-18';
    DateTime at(String time, [LocalDate date = day]) => momentOf(date, time, warsaw);
    final evening = addDays(day, -1);
    final (asleep, awake) = (at('23:12', evening), at('06:48'));
    Iterable<Uint8List> pack(List<StrapSecond> seconds) => [packSeconds(seconds)];
    List<StrapSecond> without(List<StrapSecond> seconds, DateTime from, DateTime to) => [
      for (final second in seconds)
        if (second.at < from.millisecondsSinceEpoch ~/ 1000 || second.at >= to.millisecondsSinceEpoch ~/ 1000) second,
    ];
    SeenNight seen(List<StrapSecond> seconds, {DateTime? told}) => strapNight(pack(seconds), day: day, zone: warsaw, told: told);
    void expectMissing(SeenNight seen, List<(DateTime, DateTime)> holes) {
      String written(List<(DateTime, DateTime)> holes) => [for (final (from, to) in holes) '$from – $to'].join(', ');
      expect((seen.night, written(seen.holes)), (null, written(holes)));
    }

    void near(String? moment, DateTime expected, {int minutes = 4}) =>
        expect(DateTime.parse(moment!).difference(expected).inSeconds.abs(), lessThanOrEqualTo(minutes * 60), reason: '$moment is not about $expected');

    /// How long a night was, in seconds.
    int lengthOf(NightInput night) => DateTime.parse(night.endedAt).difference(DateTime.parse(night.startedAt)).inSeconds;

    /// The moment a half minute of the timeline of a night begins at: they are counted from when the night began.
    String halfMinute(NightInput night, int index) => DateTime.parse(night.startedAt).add(Duration(seconds: index * 30)).toIso8601String();

    test('keeps all that is needed of a second', () {
      const second = StrapSecond(at: 1765000000, heart: 57, beats: [1020, 998], down: (-0.5, 0.25, 1));
      final fields = ByteData.sublistView(packSeconds([second, second]));
      expect(fields.lengthInBytes, 2 * secondBytes);
      expect((fields.getUint32(23), fields.getUint8(27), fields.getUint8(28)), (1765000000, 57, 2));
      expect([for (var place = 29; place < 43; place += 2) fields.getInt16(place)], [1020, 998, 0, 0, -8192, 4096, 16384]);
      expect((fields.getUint16(43), fields.getUint8(45)), (0, 255), reason: 'it had no counter');
      final walking = ByteData.sublistView(packSeconds([const StrapSecond(at: 1, heart: 60, down: (0, 0, 1), steps: 65535, gait: Gait.run)]));
      expect((walking.getUint16(20), walking.getUint8(22)), (65535, 2));
      // Four at most, whatever came, and no number that does not fit.
      const odd = StrapSecond(at: 1, heart: 60, beats: [1, 2, 3, 4, 5], down: (double.nan, 9, -9));
      expect(packSeconds([odd]), hasLength(secondBytes));
    });

    test('is read from seconds kept before the steps were', () {
      const seconds = [
        StrapSecond(at: 1765000000, heart: 57, beats: [1020], down: (-0.5, 0.25, 1)),
        StrapSecond(at: 1765000001, heart: 58, down: (0, 0, 1)),
      ];
      final packed = packSeconds(seconds);
      final old = Uint8List.fromList([...packed.sublist(0, 20), ...packed.sublist(secondBytes, secondBytes + 20)]);
      expect(secondsOf(old, 20), packed);
      expect(secondsOf(packed, secondBytes), same(packed));
    });

    test('begins and ends with lying still, and the turns in it are no sleep', () {
      final (:night!, :holes) = seen(wrist(at('19:00', evening), at('09:00'), asleep: [(asleep, awake)]));
      expect(holes, isEmpty);
      expect(night.date, day);
      near(night.startedAt, asleep);
      near(night.endedAt, awake);
      expect(night.asleepMin, inInclusiveRange(444, 462));
      expect((night.deepMin, night.remMin, night.lightMin, night.breathsPerMin), (null, null, null, null));
      // One beat is 40 ms longer than the next all night, and the calmest quarters of an hour have 52 a minute.
      expect(night.hrvMs, closeTo(40, 0.5));
      expect(night.restingHr, closeTo(52, 0.3));
    });

    test('says of each half a minute whether the arm lay still, counted from when it began', () {
      // Asleep until three, up for forty minutes, and asleep again until eight.
      final night = seen(wrist(at('19:00', evening), at('11:00'), asleep: [(asleep, at('03:00')), (at('03:40'), at('08:00'))])).night!;
      final [first, up, second] = stageRuns(night.stages!);
      expect((first.stage, up.stage, second.stage), (Stage.asleep, Stage.awake, Stage.asleep));
      near(halfMinute(night, up.from), at('03:00'), minutes: 1);
      near(halfMinute(night, up.to), at('03:40'), minutes: 1);
      // Two letters for each minute of sleep.
      expect((first.to - first.from + second.to - second.from) / 2, closeTo(night.asleepMin, 2));
    });

    test('has a letter for the half a minute it ends in, and none after it', () {
      final over = <int>{};
      for (final later in [0, 5, 10]) {
        final night = seen(wrist(at('19:00', evening), at('09:00'), asleep: [(asleep, awake.add(Duration(seconds: later)))])).night!;
        over.add(lengthOf(night) % 30);
        expect(night.stages, hasLength((lengthOf(night) / 30).ceil()));
        // What the server asks for: the last letter begins before the night ends.
        expect((night.stages!.length - 1) * 30, lessThan(lengthOf(night)));
      }
      // One of them ended with a whole half a minute, and the others in the middle of one.
      expect((over.length, over.contains(0)), (3, true));
    });

    test('of one in which the arm never lay still for long, nothing is told by the half minute', () {
      // All night it is tilted by ten degrees more every other four minutes: by the rule, no five minutes of that are sleep.
      StrapSecond tilted(StrapSecond second) {
        final (x, y, z) = second.down;
        final (flat, tilt) = (sqrt(x * x + y * y), atan2(z, sqrt(x * x + y * y)) + 10 * pi / 180);
        return StrapSecond(at: second.at, heart: second.heart, beats: second.beats, down: (x / flat * cos(tilt), y / flat * cos(tilt), sin(tilt)));
      }

      final (from, to) = (asleep.millisecondsSinceEpoch ~/ 1000, awake.millisecondsSinceEpoch ~/ 1000);
      final night = seen([
        for (final second in wrist(at('19:00', evening), at('09:00'), asleep: [(asleep, awake)]))
          second.at >= from && second.at < to && (second.at ~/ 240).isOdd ? tilted(second) : second,
      ]).night!;
      // Its minutes are those of a sleep of which only the beginning and the end are known: half minutes that all say "awake" would contradict them.
      expect(night.stages, isNull);
    });

    group('with the network', () {
      final model = StageModel.read(ByteData.sublistView(File('assets/sleep/stages.bin').readAsBytesSync()));
      final seconds = wrist(at('19:00', evening), at('09:00'), asleep: [(asleep, awake)]);
      NightInput told(List<StrapSecond> seconds) => strapNight(pack(seconds), day: day, zone: warsaw, model: model).night!;
      late final staged = told(seconds);

      test('has stages that add up to its sleep, and is otherwise the same', () {
        final still = seen(seconds).night!;
        final NightInput(:asleepMin, :deepMin, :remMin, :lightMin) = staged;
        expect(deepMin! + remMin! + lightMin!, asleepMin);
        expect([deepMin, remMin, lightMin].every((minutes) => minutes >= 0), isTrue);
        // Between lying down and getting up there are 456 minutes.
        expect(asleepMin, inInclusiveRange(0, 460));
        expect(staged.copyWith(asleepMin: still.asleepMin, deepMin: null, remMin: null, lightMin: null, stages: still.stages).toJson(), still.toJson());
      });

      test('says what each half a minute most likely was, up to the last whole one', () {
        // The network tells a stage for the same stretches the timeline is made of.
        expect(epochSeconds, stageSec);
        expect(staged.stages, matches(RegExp(r'^[aldr]+$')));
        // This night ends in the middle of a half minute, and of a part of one the network says nothing.
        expect(lengthOf(staged) % 30, isNot(0));
        expect(staged.stages, hasLength(lengthOf(staged) ~/ 30));
      });

      test('says nothing of what the strap did not write down', () {
        final holed = told(without(seconds, at('02:00'), at('02:20')));
        expect(holed.stages, matches(RegExp(r'^[aldr]+-+[aldr]+$')));
        final hole = stageRuns(holed.stages!).singleWhere((run) => run.stage == Stage.missing);
        near(halfMinute(holed, hole.from), at('02:00'), minutes: 2);
        near(halfMinute(holed, hole.to), at('02:20'), minutes: 1);
      });

      test('has none when the pulse was lost for too long, and its sleep is told by lying still', () {
        final lost = told([for (final second in seconds) second.at % 300 < 120 ? second : StrapSecond(at: second.at, heart: 0, down: second.down)]);
        expect((lost.deepMin, lost.remMin, lost.lightMin), (null, null, null));
        expect(lost.asleepMin, inInclusiveRange(444, 462));
        expect(lost.stages, seen(seconds).night!.stages);
        expect(lost.stages, matches(RegExp(r'^[sa]+$')));
      });
    });

    test('is the same whatever the order of the seconds, and when some came twice', () {
      final seconds = wrist(at('19:00', evening), at('09:00'), asleep: [(asleep, awake)]);
      final whole = seen(seconds).night!;
      final parts = [for (var start = 0; start < seconds.length; start += 1000) packSeconds(seconds.sublist(start, min(start + 1200, seconds.length)))];
      expect(strapNight(parts.reversed, day: day, zone: warsaw).night!.toJson(), whole.toJson());
    });

    test('goes on after a short break, and not after a long one', () {
      NightInput? slept(String first, String second) =>
          seen(wrist(at('19:00', evening), at('11:00'), asleep: [(asleep, at(first)), (at(second), at('08:00'))])).night;
      final short = slept('03:00', '03:40')!;
      near(short.startedAt, asleep);
      near(short.endedAt, at('08:00'));
      expect(short.asleepMin, inInclusiveRange(470, 490));
      final long = slept('03:00', '04:20')!;
      near(long.endedAt, at('03:00'));
    });

    test('is not there until it is over', () {
      SeenNight seenUntil(DateTime end) => seen(wrist(at('19:00', evening), end, asleep: [(asleep, awake)]), told: end);
      for (final end in [at('05:00'), awake]) {
        // The strap has told all it has, so nothing is missing either.
        expectMissing(seenUntil(end), const []);
      }
      near(seenUntil(awake.add(const Duration(minutes: 6))).night!.endedAt, awake);
    });

    test('is not there when the strap did not see it begin or end', () {
      final seconds = wrist(at('19:00', evening), at('09:00'), asleep: [(asleep, awake)]);
      // The rest went to another app, or the battery was empty.
      expectMissing(seen(without(seconds, at('20:00', evening), at('02:00'))), [(at('20:00', evening), at('02:00'))]);
      expectMissing(seen(without(seconds, at('05:00'), at('08:00'))), [(at('05:00'), at('08:00'))]);
      // A hole in the middle is another thing: both ends are known.
      final (night: holed!, :holes) = seen(without(seconds, at('02:00'), at('02:20')));
      expect(holes, isEmpty);
      near(holed.startedAt, asleep);
      near(holed.endedAt, awake);
      expect(holed.asleepMin, inInclusiveRange(420, 442));
      // Of those minutes the timeline says nothing: a hole in the record is not somebody lying awake.
      final [before, hole, after] = stageRuns(holed.stages!);
      expect((before.stage, hole.stage, after.stage), (Stage.asleep, Stage.missing, Stage.asleep));
      near(halfMinute(holed, hole.from), at('02:00'), minutes: 2);
      near(halfMinute(holed, hole.to), at('02:20'), minutes: 1);
    });

    group('where the record breaks off', () {
      // They stirred at 6:57, slept on until eleven, and from 7:27 the strap wrote nothing down for four hours.
      final slept = wrist(at('19:00', evening), at('12:00'), asleep: [(asleep, at('06:57')), (at('07:01'), at('11:00'))]);

      test('a stir shortly before is not taken for the end', () {
        near(seen(slept).night!.endedAt, at('11:00'));
        expectMissing(seen(without(slept, at('07:27'), at('11:27'))), [(at('07:27'), at('11:27'))]);
      });

      test('nor a stir shortly after for the beginning', () {
        final seconds = wrist(at('19:00', evening), at('09:00'), asleep: [(asleep, at('02:20')), (at('02:24'), awake)]);
        near(seen(seconds).night!.startedAt, asleep);
        expectMissing(seen(without(seconds, at('23:40', evening), at('02:00'))), [(at('23:40', evening), at('02:00'))]);
      });

      test('somebody who was up by then has their night', () {
        List<StrapSecond> until(String end, {List<(DateTime, DateTime)> still = const []}) =>
            without(wrist(at('19:00', evening), at('12:00'), asleep: [(asleep, awake), ...still]), at(end), at('11:27'));
        // Out of bed and moving, with the strap taken off to be charged.
        near(seen(until('06:55')).night!.endedAt, awake);
        near(seen(until('07:27')).night!.endedAt, awake);
        // Sitting still for a while after half an hour on their feet is no sleep.
        near(seen(until('07:27', still: [(at('07:15'), at('07:27'))])).night!.endedAt, awake);
      });

      test('a few minutes in the last hour spoil nothing', () {
        final (:night!, :holes) = seen(without(wrist(at('19:00', evening), at('09:00'), asleep: [(asleep, awake)]), at('06:20'), at('06:26')));
        near(night.startedAt, asleep);
        near(night.endedAt, awake);
        expect(holes, isEmpty);
      });

      test('sleep on both sides of a longer hole is one night, also after some stirring', () {
        // They got up for a few minutes just after the strap came back, or just before it went silent.
        for (final (parts, hole) in [
          ([(asleep, at('03:00')), (at('03:07'), awake)], (at('01:00'), at('03:00'))),
          ([(asleep, at('04:00')), (at('04:06'), at('08:30'))], (at('04:06'), at('07:30'))),
        ]) {
          final seconds = wrist(at('19:00', evening), at('12:00'), asleep: parts);
          near(seen(seconds).night!.startedAt, asleep);
          expectMissing(seen(without(seconds, hole.$1, hole.$2)), [hole]);
        }
      });

      test('a hole in the evening, after which they were up for long enough, spoils nothing', () {
        final seconds = wrist(at('19:00', evening), at('09:00'), asleep: [(at('20:00', evening), at('22:20', evening)), (asleep, awake)]);
        final (:night!, :holes) = seen(without(seconds, at('21:00', evening), at('22:20', evening)));
        near(night.startedAt, asleep);
        near(night.endedAt, awake);
        expect(holes, isEmpty);
      });

      test('two naps around a day without the strap do not hide the night', () {
        final seconds = wrist(at('19:00', evening), at('23:00'), asleep: [(asleep, awake), (at('09:00'), at('10:00')), (at('20:00'), at('21:00'))]);
        near(seen(without(seconds, at('10:00'), at('20:00'))).night!.endedAt, awake);
      });

      test('what was slept afterwards does not pass for the night', () {
        final seconds = wrist(at('19:00', evening), at('12:00'), asleep: [(asleep, at('05:30')), (at('05:45'), at('09:00'))]);
        expectMissing(seen(without(seconds, at('04:00'), at('05:30'))), [(at('04:00'), at('05:30'))]);
      });

      test('it is told once the strap has been silent for long enough', () {
        final silent = without(slept, at('07:27'), at('12:00'));
        // Not asked since, or only just: the rest may still be in the strap.
        expectMissing(seen(silent), const []);
        expectMissing(seen(silent, told: at('07:40')), const []);
        expectMissing(seen(silent, told: at('10:10')), [(at('07:27'), at('10:10'))]);
      });

      test('of one that began before noon nothing is known, nor what is missing', () {
        final seconds = wrist(at('11:00', evening), at('03:00'), asleep: [(at('11:30', evening), at('00:40'))]);
        expectMissing(seen(seconds), const []);
      });

      test('a nap that broke off is no night', () {
        final seconds = wrist(at('10:00'), at('20:00'), asleep: [(at('15:00'), at('16:00'))]);
        expectMissing(seen(without(seconds, at('15:40'), at('16:40'))), const []);
      });
    });

    test('a strap on the bedside table sleeps alone', () {
      expectMissing(seen(wrist(at('19:00', evening), at('10:00'), asleep: const [], off: [(at('22:00', evening), at('09:00'))])), const []);
      // Put away for the first half, it knows only the second, and that it was put on then.
      final late = seen(wrist(at('19:00', evening), at('10:00'), asleep: [(at('01:30'), awake)], off: [(at('22:00', evening), at('01:30'))])).night!;
      near(late.startedAt, at('01:30'), minutes: 6);
    });

    test('a nap is none, and neither is the evening after', () {
      final seconds = wrist(at('19:00', evening), at('23:59'), asleep: [(asleep, awake), (at('14:00'), at('15:30')), (at('22:00'), at('23:59'))]);
      near(seen(seconds).night!.endedAt, awake);
      // On a short night it must not be taken for one either.
      final tired = wrist(at('19:00', evening), at('23:59'), asleep: [(at('03:00'), at('06:20')), (at('19:30'), at('23:59'))]);
      near(seen(tired).night!.startedAt, at('03:00'));
    });

    test('the night the clocks change is as long as it was', () {
      // In the night to 25 October 2026 the hour after two o'clock came twice.
      const day = '2026-10-25';
      final (from, to) = (momentOf(addDays(day, -1), '23:00', warsaw), momentOf(day, '07:00', warsaw));
      final seconds = wrist(from.subtract(const Duration(hours: 4)), to.add(const Duration(hours: 2)), asleep: [(from, to)]);
      final night = strapNight(pack(seconds), day: day, zone: warsaw).night!;
      expect(to.difference(from).inHours, 9);
      expect(night.asleepMin, inInclusiveRange(525, 542));
    });

    test('RMSSD leaves out what is no beat, and what does not follow', () {
      List<(int, int)> beats(int Function(int index) length, {int count = 300}) {
        final all = <(int, int)>[];
        for (var (index, time) = (0, 0); index < count; index++) {
          time += length(index);
          all.add((time ~/ 1000, length(index)));
        }
        return all;
      }

      expect(rmssd(beats((index) => index.isEven ? 950 : 1000)), closeTo(50, 0.01));
      expect(rmssd(beats((_) => 1000)), 0);
      // One in twenty caught twice as late: without the rule it would be about 440 ms.
      expect(rmssd(beats((index) => index % 20 == 7 ? 1950 : (index.isEven ? 950 : 1000))), closeTo(50, 0.5));
      // Half of the five minutes is the least.
      expect(rmssd(beats((index) => index.isEven ? 950 : 1000, count: 140)), isNull);
      expect(rmssd(const []), isNull);
      // Every other beat was missed: what is left does not follow one another.
      final holes = beats((index) => index.isEven ? 950 : 1000, count: 600);
      expect(
        rmssd([
          for (final (index, beat) in holes.indexed)
            if (index.isEven) beat,
        ]),
        isNull,
      );
    });
  });

  group('what the phone keeps of a strap', () {
    final warsaw = zoneNamed('Europe/Warsaw');
    final today = localDateAt(DateTime.now(), 'Europe/Warsaw');
    DateTime at(int daysAgo, String time) => momentOf(addDays(today, -daysAgo), time, warsaw);
    const strap = PairedStrap(address: 'F0:E1', serial: '5AG1', firmware: '50.36.1.0');
    late LocalDb db;
    late StrapDiary diary;
    setUp(() {
      db = LocalDb.inMemory();
      diary = StrapDiary(db, warsaw);
    });
    tearDown(() => db.close());

    /// Nights from 23:00 to 7:00, on each of the last days.
    List<StrapSecond> days(int from, int to, {String until = '20:00'}) =>
        wrist(at(from, '08:00'), at(to, until), asleep: [for (var day = from; day >= to; day--) (at(day, '23:00'), at(day - 1, '07:00'))]);
    Future<void> keep(List<StrapSecond> seconds) async {
      for (var start = 0; start < seconds.length; start += 5000) {
        await diary.keep(seconds.sublist(start, min(start + 5000, seconds.length)));
      }
    }

    /// Of which nights the server is told, by how many days ago they ended, and between which days there are no others.
    Future<void> expectTold(List<int> nights, {int? from, int? to}) async {
      final input = await diary.nightsOf(strap);
      int? ago(LocalDate? date) => date == null ? null : diffDays(date, today);
      expect([for (final night in input?.nights ?? const <NightInput>[]) ago(night.date)], nights);
      expect((ago(input?.complete?.from), ago(input?.complete?.to)), (from, to));
    }

    test('nights appear as the days come in, and the seconds of old ones go', () async {
      await keep(days(5, 3));
      await diary.workOut();
      await expectTold([4, 3], from: 4, to: 3);
      await keep(days(3, 1).where((second) => second.at >= at(3, '20:00').millisecondsSinceEpoch ~/ 1000).toList());
      await diary.workOut();
      await expectTold([4, 3, 2, 1], from: 4, to: 1);
      final (first, last) = (await db.secondsSpan())!;
      expect(first, greaterThanOrEqualTo(at(3, '12:00').millisecondsSinceEpoch ~/ 1000 - 5000));
      expect(last, at(1, '20:00').millisecondsSinceEpoch ~/ 1000 - 1);
    });

    test('a night made from the whole of the seconds is not spoilt by what is left of them', () async {
      await keep(days(4, 1));
      await diary.workOut();
      final before = await diary.nightsOf(strap);
      for (var round = 0; round < 3; round++) {
        await diary.workOut();
      }
      expect((await diary.nightsOf(strap))!.toJson(), before!.toJson());
      await expectTold([3, 2, 1], from: 3, to: 1);
      // What each half a minute was is kept with the night, and the server is told it again every time.
      expect(before.nights.map((night) => night.stages), everyElement(matches(RegExp(r'^[aldr]+$'))));
    });

    test('a night kept by an earlier version has no timeline until it is worked out anew', () async {
      await keep(days(4, 1));
      await diary.workOut();
      // That version kept nights without one.
      final kept = (await db.read('strap-nights', (json) => json! as Json))!;
      await db.write('strap-nights', {
        ...kept,
        'nights': [
          for (final night in kept['nights'] as List) {...night as Json}..remove('stages'),
        ],
      });
      final told = (await diary.nightsOf(strap))!;
      expect(told.nights.map((night) => night.stages), [null, null, null]);
      expect(told.toJson()['nights'], everyElement(isNot(contains('stages'))));
      // The seconds of the oldest are gone, so that one stays as it is.
      await diary.workOut();
      expect([for (final night in (await diary.nightsOf(strap))!.nights) night.stages != null], [false, true, true]);
    });

    test('nothing is claimed about a day that was not seen from the start', () async {
      // The app was installed anew in the morning: the server has last night from before.
      await keep(wrist(at(1, '08:00'), at(1, '23:00'), asleep: const []));
      await diary.workOut();
      await expectTold([]);
      // The next day is the first whose noon it has seen, and there it knows that nobody slept.
      await keep(wrist(at(1, '23:00'), at(0, '00:10'), asleep: const []));
      await diary.workOut();
      await expectTold([], from: 0, to: 0);
    }, skip: DateTime.now().isBefore(at(0, '00:10')) ? 'the day has only just begun' : false);

    test('seconds kept by an earlier version are still there', () async {
      final path = '${await databaseFactory.getDatabasesPath()}/earlier.db';
      final packed = packSeconds([const StrapSecond(at: 1765000000, heart: 57, down: (0, 0, 1))]);
      final earlier = await databaseFactory.openDatabase(
        path,
        options: OpenDatabaseOptions(
          version: 2,
          onCreate: (db, _) async {
            await db.execute('create table strap_seconds (first integer not null, last integer not null, packed blob not null)');
            await db.insert('strap_seconds', {'first': 1765000000, 'last': 1765000000, 'packed': packed.sublist(0, 20)});
          },
        ),
      );
      await earlier.close();
      final now = LocalDb(path);
      addTearDown(now.close);
      await now.keepSeconds(1765000000, 1765000000, packed, size: secondBytes);
      final found = await now.seconds(1765000000, 1765000001);
      expect([for (final (:packed, :size) in found) secondsOf(packed, size)], [packed, packed]);
    });

    test('seconds dated by a clock gone wrong belong to no day', () async {
      await keep([
        const StrapSecond(at: 12, heart: 60, down: (0, 0, 1)),
        StrapSecond(at: at(-300, '08:00').millisecondsSinceEpoch ~/ 1000, heart: 60, down: const (0, 0, 1)),
      ]);
      expect(await db.secondsSpan(), isNull);
    });

    test('forgetting the strap forgets all that came from it', () async {
      await diary.setStrap(strap);
      await keep(days(3, 1));
      await diary.workOut();
      expect((await diary.strap())!.tracker, 'baseline.strap.5AG1');
      await diary.forget();
      expect((await diary.strap(), await diary.nightsOf(strap), await db.secondsSpan()), (null, null, null));
    });

    test('a strap without a serial number still has a name the server takes', () {
      expect(const PairedStrap(address: 'F0:E1:D2', serial: '', firmware: '').tracker, 'baseline.strap.F0-E1-D2');
      expect((strap.name, const PairedStrap(address: '', serial: '5AM2', firmware: '').name), ('WHOOP 5.0', 'WHOOP MG'));
    });

    group('after a visit', () {
      late FakeStrap radio;
      setUp(
        () => radio = FakeStrap(seconds: days(2, 1))
          ..allows = true
          ..burst = 1000,
      );
      Future<void> visit({String? meet, bool Function() until = _never, Future<void> Function()? onNews}) =>
          visitStrap(radio, diary, meet: meet, until: until, onNews: onNews, pace: quick);

      test('there is none to a strap nobody has paired', () async {
        await visit();
        expect((radio.connections, await diary.strap()), (0, null));
      });

      test('it is paired, emptied, and its nights are worked out', () async {
        var news = 0;
        radio.memory = days(3, 1);
        await visit(meet: radio.address, onNews: () async => news++);
        final paired = (await diary.strap())!;
        expect((paired.serial, paired.firmware, paired.battery, paired.emptied), ('5AG0000001', '50.36.1.0', 71, true));
        expect(paired.visitedAt!.difference(DateTime.now()).inMinutes, 0);
        await expectTold([2, 1], from: 2, to: 1);
        expect(radio.memory, isEmpty);
        // When it was paired, as each of the two days that followed began, and at the end.
        expect(news, 4);

        // The next visit finds it by itself, and needs nobody.
        radio.memory = wrist(at(1, '20:00'), at(1, '20:10'), asleep: const []);
        await visit();
        expect(radio.memory, isEmpty);
        expect(radio.log.where((line) => line == 'pair'), hasLength(1));
      });

      test('what came before it broke off counts', () async {
        radio.leavesAfter = radio.memory.where((second) => second.at < at(1, '09:00').millisecondsSinceEpoch ~/ 1000).length ~/ radio.burst;
        await expectLater(visit(meet: radio.address), throwsA(isA<StrapProblem>()));
        await expectTold([1], from: 1, to: 1);
        expect(((await diary.strap())!.emptied, radio.log.last), (false, 'close'));
      });

      test('cut short in the middle, it does not pass for one that got everything', () async {
        await visit(meet: radio.address);
        radio.memory = wrist(at(1, '20:00'), at(1, '20:10'), asleep: const []);
        final meanwhile = <Future<PairedStrap?>>[];
        await visitStrap(radio, diary, onKept: (_) => meanwhile.add(diary.strap()), pace: quick);
        expect([for (final strap in await meanwhile.wait) strap!.emptied], [false]);
        expect((await diary.strap())!.emptied, isTrue);
      });

      test('another strap starts anew, and the same one goes on', () async {
        await visit(meet: radio.address);
        radio.knows = false;
        await visit(meet: radio.address);
        await expectTold([1], from: 1, to: 1);
        radio
          ..knows = false
          ..serial = '5AG0000002';
        await visit(meet: radio.address);
        await expectTold([]);
        expect((await diary.strap())!.serial, '5AG0000002');
      });

      test('a night the record breaks off in is missing, with the hours and the reason', () async {
        final (from, to) = (at(1, '05:00'), at(1, '09:00'));
        int second(DateTime moment) => moment.millisecondsSinceEpoch ~/ 1000;
        final all = days(2, 1);
        Future<String> missing() async => [
          for (final MapEntry(key: day, value: holes) in (await diary.missing()).entries)
            for (final (:from, :to, :why) in holes) '${diffDays(day, today)}: $from – $to, ${why?.name}',
        ].join('; ');
        radio
          ..memory = all.where((second) => second.at < from.millisecondsSinceEpoch ~/ 1000)
          ..notes = [StrapNote(second(from) - 40, StrapEvent.unworn), StrapNote(second(from) + 20, StrapEvent.charging)];
        await visit(meet: radio.address);
        // The strap has nothing more to say about that day, and the server is told that there is no night.
        await expectTold([], from: 1, to: 1);
        expect(await missing(), '1: $from – ${at(0, '00:00')}, charging');
        // That stays known when it goes out of reach in the middle of the next visit.
        radio.leavesAfter = 0;
        await expectLater(visit(), throwsA(isA<StrapProblem>()));
        expect(await missing(), '1: $from – ${at(0, '00:00')}, charging');
        radio.leavesAfter = null;

        // On the wrist again, it is known when the hole ended.
        radio.memory = all.where((second) => second.at >= to.millisecondsSinceEpoch ~/ 1000);
        await visit();
        await expectTold([], from: 1, to: 1);
        expect(await missing(), '1: $from – $to, charging');
        await diary.forget();
        expect(await diary.missing(), isEmpty);
      });

      test('what happened long before the hole is no reason for it', () async {
        final from = at(1, '05:00').millisecondsSinceEpoch ~/ 1000;
        radio
          ..memory = days(2, 1).where((second) => second.at < from || second.at >= from + 2 * 3600)
          ..notes = [StrapNote(from - 3600, StrapEvent.unworn)];
        await visit(meet: radio.address);
        expect((await diary.missing()).values.single.single.why, isNull);
      });

      test('it is not tried without the permission', () async {
        await visit(meet: radio.address);
        radio
          ..allows = false
          ..connections = 0;
        await expectLater(visit(), throwsA(isA<StrapProblem>().having((problem) => problem.trouble, 'trouble', StrapTrouble.denied)));
        expect(radio.connections, 0);
      });
    });
  });
}
