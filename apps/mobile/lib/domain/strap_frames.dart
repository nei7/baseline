/// The language of a WHOOP 5.0 strap: what is asked of it over Bluetooth, and what it answers. The
/// maker does not describe it. What is known was found out by people who read their own straps, and
/// is written down in the open projects ryanbr/noop, b-nnett/goose, johnmiddleton12/my-whoop and
/// OpenStrap/protocol. This is written anew from those facts, and speaks only as much as it takes to
/// get the history out.
///
/// A frame is AA 01, the length of what follows the first eight bytes, two bytes of a header, a sum
/// of those six, the content in whole fours, and a sum of the content. Numbers are little-endian.
library;

import 'dart:typed_data';

/// All that this app ever asks of a strap. Others exist that erase its memory, restart it or change
/// its software: there is no way to send them from here, and none should be added.
enum StrapOrder {
  hello(145),
  readClock(11),
  setClock(10),

  /// How much history is waiting.
  range(34),

  /// Hand the history over, burst after burst.
  history(22),

  /// What came of a burst: kept for good, so the strap may forget it, or not whole, so once more.
  burst(23),

  /// Tell the pulse as it is now (1), or stop (0). It changes nothing the strap keeps. Asked only
  /// while somebody trains with the screen on: a real 5.0 says nothing on [StrapVoice.heart] without it.
  pulse(3);

  const StrapOrder(this.number);
  final int number;
}

const _request = 35;
const _replies = {36, 38};
const _boundaries = {49, 56};
const _record = 47;
const _event = 48;

/// Everything that counts towards the number of parts a burst should have.
const _parts = {_record, _event, 50, 53, 54, 55};

/// Records that hold something else than the seconds of the day (raw signals, summaries). They are
/// known, and nothing is lost for the nights when the strap forgets them.
const _otherLayouts = {16, 17, 20, 21, 22, 26};

/// One record a second: the heart, and which way is down.
const _secondLayout = 18;

const _outside = 12;
const _longestFrame = 8192;

/// CRC-16 as in Modbus.
int crc16(Uint8List bytes) {
  var sum = 0xffff;
  for (final byte in bytes) {
    sum ^= byte;
    for (var bit = 0; bit < 8; bit++) {
      sum = sum.isOdd ? (sum >> 1) ^ 0xa001 : sum >> 1;
    }
  }
  return sum;
}

final Uint32List _crcTable = Uint32List.fromList([
  for (var index = 0; index < 256; index++) Iterable<int>.generate(8).fold(index, (value, _) => value.isOdd ? (value >> 1) ^ 0xedb88320 : value >> 1),
]);

/// CRC-32 as in zip files.
int crc32(Uint8List bytes) {
  var sum = 0xffffffff;
  for (final byte in bytes) {
    sum = _crcTable[(sum ^ byte) & 0xff] ^ (sum >> 8);
  }
  return sum ^ 0xffffffff;
}

/// Wraps [content] the way the strap reads it, filled up with zeros to whole fours.
Uint8List frameOf(List<int> content) {
  final length = (content.length + 3) & ~3;
  final frame = Uint8List(length + _outside)..setAll(8, content);
  final fields = ByteData.sublistView(frame)
    ..setUint16(0, 0x01aa, Endian.little)
    ..setUint16(2, length + 4, Endian.little)
    ..setUint16(4, 0x0100, Endian.little);
  fields
    ..setUint16(6, crc16(Uint8List.sublistView(frame, 0, 6)), Endian.little)
    ..setUint32(8 + length, crc32(Uint8List.sublistView(frame, 8, 8 + length)), Endian.little);
  return frame;
}

/// A question or a wish, ready to be sent. [number] counts them, so that an answer can be told from another.
Uint8List orderFrame(StrapOrder order, int number, [List<int> details = const []]) => frameOf([_request, number & 0xff, order.number, ...details]);

/// A moment as the strap keeps it: seconds, and parts of a second of which there are 32768.
Uint8List clockDetails(DateTime moment) {
  final micros = moment.microsecondsSinceEpoch;
  return Uint8List(8)
    ..buffer.asByteData().setUint32(0, micros ~/ Duration.microsecondsPerSecond, Endian.little)
    ..buffer.asByteData().setUint32(4, micros % Duration.microsecondsPerSecond * 32768 ~/ Duration.microsecondsPerSecond, Endian.little);
}

/// The strap may forget the burst that ended with [token]. Say it only once the burst is stored for good.
List<int> burstKept(Uint8List token) => [1, ...token];

/// The burst was not whole: the strap gives it once more.
const List<int> burstAgain = [0, 0];

/// Puts frames together from the pieces that come over the air. Each characteristic has its own.
class FrameReader {
  Uint8List _held = Uint8List(0);

  /// How many times something other than a whole and healthy frame was skipped.
  int garbled = 0;

  /// The content of the frames that [piece] completed. A lost piece spoils the frame it belonged to;
  /// the reader finds the beginning of the next one.
  List<Uint8List> take(Uint8List piece) {
    final bytes = _held.isEmpty
        ? piece
        : (Uint8List(_held.length + piece.length)
            ..setAll(0, _held)
            ..setAll(_held.length, piece));
    final found = <Uint8List>[];
    final fields = ByteData.sublistView(bytes);
    var at = 0;
    while (bytes.length - at >= 8) {
      final whole = fields.getUint16(at + 2, Endian.little) + 8;
      final begins =
          bytes[at] == 0xaa &&
          bytes[at + 1] == 1 &&
          whole > _outside &&
          whole <= _longestFrame &&
          fields.getUint16(at + 6, Endian.little) == crc16(Uint8List.sublistView(bytes, at, at + 6));
      if (begins && bytes.length - at < whole) break;
      if (begins && fields.getUint32(at + whole - 4, Endian.little) == crc32(Uint8List.sublistView(bytes, at + 8, at + whole - 4))) {
        found.add(bytes.sublist(at + 8, at + whole - 4));
        at += whole;
        continue;
      }
      garbled++;
      at = _nextStart(bytes, at + 1);
    }
    _held = bytes.sublist(at);
    return found;
  }

  static int _nextStart(Uint8List bytes, int from) {
    final next = bytes.indexOf(0xaa, from);
    return next == -1 ? bytes.length : next;
  }
}

/// The pulse in a piece of [StrapVoice.heart]: flags, and the beats a minute in one byte or two. The
/// times between beats may follow, and are in the history as well. null when there is none, or when
/// the strap says that it does not touch the skin.
int? pulseIn(Uint8List piece) {
  if (piece.isEmpty) return null;
  final wide = piece[0] & 1 == 1;
  if (piece.length < (wide ? 3 : 2)) return null;
  final offSkin = (piece[0] >> 1) & 3 == 2;
  final pulse = wide ? piece[1] | piece[2] << 8 : piece[1];
  return offSkin || pulse < _pulse.$1 || pulse > _pulse.$2 ? null : pulse;
}

/// What a wrist can have, in beats a minute.
const _pulse = (25, 230);

/// What the strap takes a movement for. It says [unknown] also before it has made up its mind.
enum Gait { unknown, walk, run }

/// What may happen to the strap so that it writes no seconds down, by the numbers it has for it.
enum StrapEvent {
  charging(7),

  /// It found that it is on nobody's wrist. That may also be one it lies too loosely on.
  unworn(10);

  const StrapEvent(this.number);
  final int number;
}

/// Something the strap said.
sealed class StrapMessage {
  const StrapMessage();

  /// null for what is of no interest here, or cut short.
  static StrapMessage? read(Uint8List content) {
    final fields = ByteData.sublistView(content);
    int wide(int at) => fields.getUint32(at, Endian.little);
    if (content.length < 4) return null;
    final kind = content[0];
    if (_replies.contains(kind)) {
      return content.length < 5 ? null : StrapReply(content[2], done: content[4] == 1, pending: content[4] == 2, details: Uint8List.sublistView(content, 5));
    }
    if (_boundaries.contains(kind)) {
      return switch (content[2]) {
        1 => const BurstBegins(),
        2 when content.length >= 21 => BurstEnds(parts: wide(9), token: content.sublist(13, 21)),
        3 => const HistoryEnds(),
        _ => null,
      };
    }
    if (kind == _record && content[1] == _secondLayout && content.length >= 49) return StrapSecond._read(content, fields);
    if (kind == _record && !_otherLayouts.contains(content[1])) return UnknownRecord(content[1]);
    if (kind == _event && content.length >= 8) {
      final number = fields.getUint16(2, Endian.little);
      for (final event in StrapEvent.values) {
        if (event.number == number) return StrapNote(wide(4), event);
      }
    }
    return _parts.contains(kind) ? const OtherPart() : null;
  }
}

/// What came of a question or a wish. [pending] means that the real answer is yet to come.
class StrapReply extends StrapMessage {
  const StrapReply(this.order, {required this.done, this.pending = false, required this.details});

  /// The number of the [StrapOrder] it answers.
  final int order;
  final bool done;
  final bool pending;
  final Uint8List details;

  /// The time on the strap, in an answer to [StrapOrder.readClock].
  DateTime? get clock => details.length < 4 ? null : DateTime.fromMillisecondsSinceEpoch(_wide(0) * 1000, isUtc: true);

  /// How many pages of history are waiting, in an answer to [StrapOrder.range]. They go round and
  /// round in a memory of a fixed size: the end may be at a lower number than the beginning.
  int? get waiting {
    if (details.length < 25) return null;
    final (end, begin, pages) = (_wide(9), _wide(13), _wide(21));
    // One that failed to count says zeros.
    if (end >= pages || begin >= pages) return null;
    return end >= begin ? end - begin : end + pages - begin;
  }

  int _wide(int at) => ByteData.sublistView(details).getUint32(at, Endian.little);
}

class BurstBegins extends StrapMessage {
  const BurstBegins();
}

class BurstEnds extends StrapMessage {
  const BurstEnds({required this.parts, required this.token});

  /// How many parts were sent since the burst before.
  final int parts;

  /// What to give back once they are kept.
  final Uint8List token;
}

/// Nothing more for now.
class HistoryEnds extends StrapMessage {
  const HistoryEnds();
}

/// What happened to the strap, written down among the seconds.
class StrapNote extends StrapMessage {
  const StrapNote(this.at, this.event);

  /// Seconds since 1970.
  final int at;
  final StrapEvent event;
}

/// A part of a burst that is of no use here.
class OtherPart extends StrapMessage {
  const OtherPart();
}

/// A record this app does not know. It may be the very one the nights are made of, written down
/// differently by newer software, so it must not be forgotten by the strap on our word.
class UnknownRecord extends StrapMessage {
  const UnknownRecord(this.layout);
  final int layout;
}

/// One second on the wrist, or off it.
class StrapSecond extends StrapMessage {
  const StrapSecond({required this.at, required this.heart, this.beats = const [], required this.down, this.steps, this.gait = Gait.unknown});

  factory StrapSecond._read(Uint8List content, ByteData fields) {
    // More than there is room for, or a pulse nobody has: it did not measure any.
    final beats = content[15] > _mostBeats ? 0 : content[15];
    final heart = content[14];
    return StrapSecond(
      at: fields.getUint32(7, Endian.little),
      heart: heart < _pulse.$1 || heart > _pulse.$2 ? 0 : heart,
      beats: [for (var index = 0; index < beats; index++) fields.getUint16(16 + 2 * index, Endian.little)],
      down: (fields.getFloat32(37, Endian.little), fields.getFloat32(41, Endian.little), fields.getFloat32(45, Endian.little)),
      steps: content.length < 56 ? null : fields.getUint16(49, Endian.little),
      gait: content.length < 56 ? Gait.unknown : Gait.values.elementAtOrNull(content[55]) ?? Gait.unknown,
    );
  }

  static const _mostBeats = 4;

  /// Seconds since 1970.
  final int at;

  /// Beats a minute. 0 when no pulse was found, as when the strap is not worn.
  final int heart;

  /// The times between the beats that ended in this second, in milliseconds.
  final List<int> beats;

  /// Which way is down, in the axes of the strap, in units of gravity.
  final (double, double, double) down;

  /// Where the counter of steps stood. It only ever grows, and begins anew after 65535. null when the
  /// record has none.
  final int? steps;
  final Gait gait;
}
