import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:baseline/app/strap.dart';
import 'package:baseline/domain/strap_frames.dart';
import 'package:baseline/features/nights/strap_talk.dart';

/// For a strap that answers at once, or never.
const quick = StrapPace(
  settle: Duration.zero,
  again: Duration(milliseconds: 5),
  answer: Duration(milliseconds: 60),
  begin: Duration(milliseconds: 60),
  silence: Duration(milliseconds: 120),
);

/// What a wrist does while a strap is on it, second by second: always the same for the same second.
List<StrapSecond> wrist(DateTime from, DateTime to, {required List<(DateTime, DateTime)> asleep, List<(DateTime, DateTime)> off = const []}) {
  final (start, end) = (from.millisecondsSinceEpoch ~/ 1000, to.millisecondsSinceEpoch ~/ 1000);
  (int, int) seconds((DateTime, DateTime) span) => (span.$1.millisecondsSinceEpoch ~/ 1000, span.$2.millisecondsSinceEpoch ~/ 1000);
  final (sleeps, lying) = (asleep.map(seconds).toList(), off.map(seconds).toList());
  bool within(List<(int, int)> spans, int at) => spans.any((span) => at >= span.$1 && at < span.$2);
  return [
    for (var at = start; at < end; at++)
      if (within(lying, at)) StrapSecond(at: at, heart: 0, down: const (0.99, -0.04, -0.12)) else _onWrist(at, asleep: within(sleeps, at)),
  ];
}

StrapSecond _onWrist(int at, {required bool asleep}) {
  final dice = Random(at);
  // Asleep, the arm is turned every 50 minutes and lies still in between; awake it is hardly ever still.
  final tilt = asleep ? Random(at ~/ 3000).nextDouble() * 120 - 60 + dice.nextDouble() * 0.04 : 50 * sin(at / 7) + dice.nextDouble() * 12;
  final turn = asleep ? 0.3 : at / 11;
  final (up, flat) = (sin(tilt * pi / 180), cos(tilt * pi / 180));
  // One beat a second: asleep each is 40 ms longer or shorter than the one before it.
  final beat = asleep ? (at.isEven ? 1020 : 980) : 800 + dice.nextInt(20);
  return StrapSecond(at: at, heart: asleep ? 52 + (at ~/ 900) % 5 : 74, beats: [beat], down: (flat * cos(turn), flat * sin(turn), up));
}

/// A strap that exists only in a test, and the Bluetooth of the phone next to it. It speaks the
/// language of the real one, byte by byte, and forgets what it is told to forget.
class FakeStrap implements StrapRadio {
  FakeStrap({List<StrapSecond> seconds = const []}) : _written = seconds;

  // ---- the phone ----

  bool exists = true;
  bool agrees = true;
  bool allows = false;
  bool on = true;
  int settingsOpened = 0;
  int pairingsOpened = 0;
  int connections = 0;

  // ---- the strap ----

  List<StrapSecond> _written;
  int _forgotten = 0;

  /// What it noted about itself. It gives that with the seconds from before and around it.
  List<StrapNote> notes = [];

  /// What it has written down and not yet been told to forget, oldest first.
  Iterable<StrapSecond> get memory => _written.skip(_forgotten);
  set memory(Iterable<StrapSecond> seconds) {
    _written = [...seconds];
    _forgotten = 0;
  }

  void _forget(int upTo) {
    while (_forgotten < _written.length && _written[_forgotten].at <= upTo) {
      _forgotten++;
    }
    notes = notes.skip(_notesBefore(_forgotten).length).toList();
  }

  /// The notes from before the second it would give at some place, and all of them after the last one.
  List<StrapNote> _notesBefore(int place) => [
    for (final note in notes)
      if (place >= _written.length || note.at < _written[place].at) note,
  ];

  String address = 'F0:E1:D2:C3:B4:A5';
  String serial = '5AG0000001';
  String firmware = '50.36.1.0';
  int battery = 71;

  /// Whether it is within reach, knows this phone, and agrees to get to know it.
  bool near = true;
  bool knows = false;
  bool pairs = true;

  /// Connects only when this is over.
  Future<void>? slow;

  /// How many times it refuses to speak right after the pairing.
  int shy = 0;

  /// How far its clock is off.
  Duration clockOff = Duration.zero;

  /// Answers, and keeps the history to itself.
  bool locked = false;

  /// Does not answer at all.
  bool deaf = false;

  /// How many times it misses being asked for the history.
  int distracted = 0;

  /// Gives everything, and goes on holding what it was told to forget.
  bool stubborn = false;

  /// Cannot read its clock, and answers with what lay there before.
  bool timeless = false;

  /// The layout it writes the seconds down in.
  int layout = 18;

  /// Loses a piece of the burst on the way: told the burst and the try, says which piece, if any.
  int? Function(int burst, int attempt) loses = (_, _) => null;

  /// What it says about the number of parts, when not the truth.
  int Function(int parts) claims = (parts) => parts;

  /// Says the end of a burst again, as when the answer took too long.
  bool impatient = false;

  /// Goes out of reach after so many bursts.
  int? leavesAfter;

  /// What it answers when asked for the pulse: that it will tell it (1), that it could not (0), or
  /// that it knows no such order (3).
  int pulseAnswer = 1;

  /// Tells the pulse the way every strap for the heart does as well. A real 5.0 is silent there.
  bool standard = false;

  /// Cannot be listened to that way at all.
  bool heartless = false;

  /// Everything it was asked to do, by number, and what happened to the phone's side of the talk.
  final List<String> log = [];
  Iterable<int> get orders => log.where((line) => line.startsWith('order ')).map((line) => int.parse(line.split(' ')[1]));

  /// How many seconds it gives at once. The real one gives about fifty.
  int burst = 50;

  @override
  Future<bool> available() async => exists;
  @override
  Future<bool> allowed() async => allows;
  @override
  Future<bool> ask() async => allows = agrees;
  @override
  Future<bool> switchOn() async => on;
  @override
  Future<void> openSettings() async => settingsOpened++;
  @override
  Future<void> openPairings() async => pairingsOpened++;
  @override
  Stream<FoundStrap> look() async* {
    if (near) yield (address: address, name: 'WHOOP $serial');
    // Goes on looking until nobody listens any more.
    await Completer<void>().future;
  }

  /// The last connection there was.
  FakeStrapLink? link;

  @override
  Future<StrapLink> connect(String address) async {
    connections++;
    await slow;
    if (!on) throw const StrapProblem(StrapTrouble.off);
    if (!near || address != this.address) throw const StrapProblem(StrapTrouble.away);
    return link = FakeStrapLink(this);
  }
}

class FakeStrapLink implements StrapLink {
  FakeStrapLink(this._strap);

  final FakeStrap _strap;
  final _air = StreamController<(StrapVoice, Uint8List)>();
  final _speaks = <StrapVoice>{};
  int _bursts = 0;
  int _tries = 0;

  /// The last second of the burst it waits to hear about. What is said of another one goes past it.
  int? _offered;
  int _own = 0;

  /// Whether it was asked to tell the pulse.
  bool tellsPulse = false;

  /// The phone does one thing at a time, and refuses a second one.
  bool _busy = false;
  Future<void> _alone() async {
    if (_busy) throw const StrapProblem(StrapTrouble.lost, 'another thing is still being done');
    _busy = true;
    await Future<void>.value();
    _busy = false;
  }

  /// How much of what it holds it has given since it was asked for the history.
  int _past = 0;

  @override
  bool get paired => _strap.knows;

  @override
  Future<void> pair() async {
    _strap.log.add('pair');
    if (!_strap.pairs) throw const StrapProblem(StrapTrouble.refused);
    _strap.knows = true;
  }

  @override
  Future<void> listen(StrapVoice voice) async {
    await _alone();
    _strap.log.add('listen ${voice.name}');
    if (voice == StrapVoice.heart && _strap.heartless) throw const StrapProblem(StrapTrouble.foreign);
    if (_strap.shy > 0) {
      _strap.shy--;
      throw const StrapProblem(StrapTrouble.refused);
    }
    _speaks.add(voice);
  }

  @override
  Stream<(StrapVoice, Uint8List)> get heard => _air.stream;

  @override
  Future<Uint8List> read(StrapFact fact) async {
    await _alone();
    return switch (fact) {
      StrapFact.serial => utf8.encode(_strap.serial),
      StrapFact.firmware => utf8.encode(_strap.firmware),
      StrapFact.battery => Uint8List.fromList([_strap.battery]),
    };
  }

  @override
  Future<void> close() async {
    _strap.log.add('close');
    if (!_air.isClosed) unawaited(_air.close());
  }

  bool get isOpen => !_air.isClosed;

  /// Tells the pulse, when it was asked for it: in a frame of its own, where the history comes too.
  /// [worn]: whether it is on somebody.
  void beat(int pulse, {bool worn = true}) {
    if (!tellsPulse) return;
    _say(StrapVoice.data, liveOf(pulse, worn: worn));
    // The standard way: one byte for the flags and one for the beats, then a time between beats.
    if (_strap.standard && !_air.isClosed && _speaks.contains(StrapVoice.heart)) {
      _air.add((StrapVoice.heart, Uint8List.fromList([worn ? 0x16 : 0x04, pulse, 0xe8, 0x03])));
    }
  }

  void _say(StrapVoice voice, List<int> content, {int? losing}) {
    if (_air.isClosed || !_speaks.contains(voice)) return;
    final frame = frameOf(content);
    // In pieces, as they fit the air.
    for (var (start, piece) = (0, 0); start < frame.length; start += 100, piece++) {
      if (piece != losing) _air.add((voice, frame.sublist(start, min(start + 100, frame.length))));
    }
  }

  void _answer(int order, {int result = 1, List<int> details = const []}) => _say(StrapVoice.replies, [36, _own++ & 0xff, order, 0, result, ...details]);

  @override
  Future<void> send(Uint8List frame) async {
    if (_air.isClosed) throw const StrapProblem(StrapTrouble.lost);
    await _alone();
    final [kind, _, order, ...details] = FrameReader().take(frame).single;
    if (kind != 35) throw ArgumentError('not a request: $kind');
    _strap.log.add('order $order');
    if (_strap.deaf) return;
    // It answers when the one who asked is listening again.
    scheduleMicrotask(() => _obey(order, details));
  }

  void _obey(int order, List<int> details) {
    switch (order) {
      case 3:
        tellsPulse = details[0] == 1 && _strap.pulseAnswer == 1;
        _strap.log.add('pulse ${tellsPulse ? 'on' : 'off'}');
        _answer(order, result: _strap.pulseAnswer);
      case 145:
        _answer(order);
      case 11:
        final now = DateTime.now().add(_strap.clockOff).millisecondsSinceEpoch ~/ 1000;
        _answer(order, result: _strap.timeless ? 0 : 1, details: _wide([now, 0]));
      case 10:
        _strap.log.add('clock set');
        _strap.clockOff = DateTime.fromMillisecondsSinceEpoch(
          ByteData.sublistView(Uint8List.fromList(details)).getUint32(0, Endian.little) * 1000,
        ).difference(DateTime.now());
        _answer(order);
      case 34:
        _answer(order, result: 2);
        final pages = (_strap.memory.length / 30).ceil();
        const room = 131072;
        // The memory goes round: the writing has begun again from its start.
        final details = Uint8List(65)
          ..setAll(9, _wide([pages > 5 ? pages - 5 : pages, pages > 5 ? room - 5 : 0, 1]))
          ..setAll(21, _wide([room]));
        _answer(order, details: details);
      case 22:
        if (_strap.distracted > 0) {
          _strap.distracted--;
          return;
        }
        _past = 0;
        if (_strap.locked) return _answer(order, result: 0);
        _answer(order);
        _offer();
      case 23:
        if (details[0] == 1) {
          final upTo = ByteData.sublistView(Uint8List.fromList(details)).getUint32(1, Endian.little);
          if (upTo != _offered) return;
          _offered = null;
          _strap.log.add('forget $upTo');
          _strap.stubborn ? _past += _strap.burst : _strap._forget(upTo);
          _bursts++;
          _tries = 0;
        } else {
          _strap.log.add('again');
          _tries++;
        }
        _offer();
      case _:
        throw ArgumentError('an order nobody should give: $order');
    }
  }

  void _offer() {
    if (_strap.leavesAfter == _bursts) {
      unawaited(_air.close());
      return;
    }
    final seconds = _strap.memory.skip(_past).take(_strap.burst).toList();
    if (seconds.isEmpty) return _say(StrapVoice.data, [49, 0, 3, ...List.filled(17, 0)]);
    final token = _wide([seconds.last.at, 7]);
    final notes = _strap._notesBefore(_strap._forgotten + _past + seconds.length);
    _say(StrapVoice.data, [49, 0, 1, ...List.filled(17, 0)]);
    // With its history a real one sends something longer of the kind the pulse comes in, written
    // down differently. It is no part of the burst.
    _say(StrapVoice.data, liveOf(200, length: 116));
    for (final note in notes) {
      _say(StrapVoice.data, noteOf(note));
    }
    final lost = _strap.loses(_bursts, _tries);
    for (final (index, second) in seconds.indexed) {
      _say(StrapVoice.data, recordOf(second, layout: _strap.layout), losing: index == lost ? 1 : null);
    }
    final end = [
      49,
      0,
      2,
      ..._wide([seconds.last.at]),
      0,
      0,
      ..._wide([_strap.claims(seconds.length + notes.length)]),
      ...token,
    ];
    _offered = seconds.last.at;
    _say(StrapVoice.data, end);
    if (_strap.impatient) _say(StrapVoice.data, end);
  }
}

List<int> _wide(List<int> numbers) {
  final bytes = ByteData(numbers.length * 4);
  for (final (index, number) in numbers.indexed) {
    bytes.setUint32(index * 4, number, Endian.little);
  }
  return bytes.buffer.asUint8List();
}

/// The content of a frame with the pulse of the moment, by the places a real 5.0 was seen to use.
Uint8List liveOf(int pulse, {bool worn = true, int length = 20}) =>
    (ByteData(length)
          ..setUint8(0, 40)
          ..setUint8(1, 2)
          ..setUint32(2, DateTime.now().millisecondsSinceEpoch ~/ 1000, Endian.little)
          ..setUint8(8, pulse)
          ..setUint8(18, worn ? 1 : 0))
        .buffer
        .asUint8List();

/// The content of a frame with something that happened to the strap: its number, when it was, and more that does not matter here.
Uint8List noteOf(StrapNote note) =>
    (ByteData(20)
          ..setUint8(0, 48)
          ..setUint16(2, note.event.number, Endian.little)
          ..setUint32(4, note.at, Endian.little))
        .buffer
        .asUint8List();

/// The content of a frame with one second, written down by the places known from the open projects.
Uint8List recordOf(StrapSecond second, {int layout = 18}) {
  final content = ByteData(112)
    ..setUint8(0, 47)
    ..setUint8(1, layout)
    ..setUint32(3, second.at & 0xffffff, Endian.little)
    ..setUint32(7, second.at, Endian.little)
    ..setUint8(14, second.heart)
    ..setUint8(15, second.beats.length)
    ..setFloat32(37, second.down.$1, Endian.little)
    ..setFloat32(41, second.down.$2, Endian.little)
    ..setFloat32(45, second.down.$3, Endian.little);
  if (second.steps case final steps?) {
    content
      ..setUint16(49, steps, Endian.little)
      ..setUint8(55, second.gait.index);
  }
  for (final (index, beat) in second.beats.indexed) {
    content.setUint16(16 + 2 * index, beat, Endian.little);
  }
  return content.buffer.asUint8List();
}
