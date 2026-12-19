/// Nights worked out on the phone from what a strap wrote down every second: which way was down, the
/// pulse and the times between beats.
///
/// The night is found by lying still, the way van Hees and others described it: from when to when in
/// doi:10.1038/s41598-018-31266-z, and the sleep within it in doi:10.1371/journal.pone.0142533. The
/// numbers below are theirs. The stages are told by a network of our own (sleep_stages.dart). Where it
/// has seen enough of the heart, it also says how much of the night was sleep: lying still and being
/// awake looks like sleep to an arm, but not to a heart.
library;

import 'dart:math';
import 'dart:typed_data';

import 'package:timezone/timezone.dart' as tz;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'nights.dart';
import 'sleep_stages.dart';
import 'strap_frames.dart';

/// What a second takes when it is kept.
const secondBytes = 23;

/// What it took before the steps were kept too.
const _bytesWithoutSteps = 20;
const _noCounter = 255;
const _gravity = 16384;

/// Seconds the way they are kept on the phone: the moment, the pulse, up to four times between
/// beats, the three axes, and where the counter of steps stood with what the movement was taken for.
Uint8List packSeconds(Iterable<StrapSecond> seconds) {
  final all = seconds.toList();
  final packed = ByteData(all.length * secondBytes);
  for (final (index, StrapSecond(:at, :heart, :beats, :down, :steps, :gait)) in all.indexed) {
    final start = index * secondBytes;
    packed
      ..setUint32(start, at)
      ..setUint8(start + 4, heart)
      ..setUint8(start + 5, min(beats.length, 4));
    for (final (place, beat) in beats.take(4).indexed) {
      packed.setUint16(start + 6 + 2 * place, beat);
    }
    for (final (place, axis) in [down.$1, down.$2, down.$3].indexed) {
      packed.setInt16(start + 14 + 2 * place, axis.isFinite ? (axis * _gravity).round().clamp(-32768, 32767) : 0);
    }
    packed
      ..setUint16(start + 20, steps ?? 0)
      ..setUint8(start + 22, steps == null ? _noCounter : gait.index);
  }
  return packed.buffer.asUint8List();
}

/// Seconds kept with [size] bytes each, perhaps by an earlier version of the app, in the form of today.
Uint8List secondsOf(Uint8List packed, int size) {
  if (size == secondBytes) return packed;
  if (size != _bytesWithoutSteps) throw ArgumentError('seconds of $size bytes');
  final count = packed.length ~/ size;
  final wide = Uint8List(count * secondBytes);
  for (var index = 0; index < count; index++) {
    wide
      ..setRange(index * secondBytes, index * secondBytes + size, packed, index * size)
      ..[(index + 1) * secondBytes - 1] = _noCounter;
  }
  return wide;
}

/// Five seconds: the step in which the arm is looked at.
const _step = 5;
const _perMinute = 60 ~/ _step;

/// The arm is still where the usual turn within five minutes is below a threshold: fifteen times that
/// of the stillest tenth of the day, but never less or more than these, in degrees.
const _window = 5 * _perMinute;
const _stillest = 0.1;
const _times = 15;
const (double, double) _threshold = (0.13, 0.5);

/// Stillness shorter than this is no part of a night, and moving about for less than that does not end it.
const _shortestStill = 30 * _perMinute;
const _longestStir = 60 * _perMinute;

/// Within the night, sleep is where the arm did not turn by more than this for at least five minutes.
const _turn = 5.0;
const _shortestSleep = 5 * _perMinute;

/// Whether the strap was on a wrist is known by the pulse: over these ten minutes it found one in at
/// least a quarter of the seconds it wrote down.
const _wornWindow = 10 * _perMinute;
const _wornShare = 0.25;

/// A hole in the record this short passes for the arm lying where it was.
const _shortestHole = 1 * _perMinute;

/// How much of the record next to a night there has to be. Without it nobody can say that the night
/// began or ended there: the strap may have been empty, or the rest is still to be fetched.
const _before = 5 * _perMinute;
const _after = 1 * _perMinute;

/// What the records are written down under. They never leave this file.
const _strap = 'strap';

/// The heart is looked at in pieces this long, as is usual for RMSSD, in seconds.
const _piece = 300;

/// In how much of the night the pulse has to be known for its stages to be told.
const _seenShare = 0.6;

/// The night that ended on [day], from [packed] seconds in any order and possibly repeated. null when
/// there was none, or when the strap did not see the whole of it. Without [model] it has no stages.
NightInput? strapNight(Iterable<Uint8List> packed, {required LocalDate day, required tz.Location zone, StageModel? model}) {
  final (from, to) = strapWindow(day, zone);
  final record = StrapRecord(from, to - from, packed);
  final night = _nightIn(record, notBefore: _seconds(momentOf(day, '00:00', zone)));
  if (night == null) return null;
  final (:start, :end, :asleep) = night;
  DateTime moment(int step) => DateTime.fromMillisecondsSinceEpoch((from + step * _step) * 1000, isUtc: true);
  final offset = tz.TZDateTime.from(moment(end), zone).timeZoneOffset;
  Sample sample(int at, double value) => Sample(source: _strap, at: DateTime.fromMillisecondsSinceEpoch(at * 1000, isUtc: true), offset: offset, value: value);
  final hearts = <double>[];
  final variations = <Sample>[];
  for (var at = start * _step; at + _piece <= end * _step; at += _piece) {
    if (record.meanHeart(at, asleep: asleep) case final heart?) hearts.add(heart);
    if (rmssd(record.beats(at, asleep)) case final variation?) variations.add(sample(from + at + _piece ~/ 2, variation));
  }
  final records = HealthRecords(
    sleep: [
      SleepSession(
        source: _strap,
        start: moment(start),
        end: moment(end),
        offset: offset,
        modified: moment(end),
        stages: [for (final (start, end) in _runs(asleep)) (stage: SleepStage.sleeping, start: moment(start), end: moment(end))],
      ),
    ],
    // The lowest five minutes: what the heart does when nothing is asked of it.
    restingHr: [if (hearts.isNotEmpty) sample(from + start * _step, hearts.reduce(min))],
    hrv: variations,
  );
  final result = nightsFrom(records, _strap)[day];
  if (result == null || model == null) return result;
  final inputs = stageInputs(record.between(start * _step, (end - start) * _step ~/ epochSeconds * epochSeconds));
  return pulseKnown(inputs) < _seenShare ? result : _withStages(result, model.tell(inputs));
}

/// What the network expects of each stage, in minutes. Adding up how likely a stage was in each half
/// a minute is closer to the truth than counting only the likeliest one.
NightInput _withStages(NightInput night, List<StageShares> shares) {
  int minutes(double Function(StageShares share) of) => jsRound(shares.fold(0.0, (sum, share) => sum + of(share)) * epochSeconds / 60).toInt();
  final (asleep, deep, rem) = (minutes((share) => 1 - share.awake), minutes((share) => share.deep), minutes((share) => share.rem));
  return night.copyWith(asleepMin: asleep, deepMin: deep, remMin: rem, lightMin: asleep - deep - rem);
}

/// Between which seconds a night that ended on [day] is looked for: from noon the day before, when
/// hardly anybody sleeps, to the end of the day.
(int, int) strapWindow(LocalDate day, tz.Location zone) =>
    (_seconds(momentOf(addDays(day, -1), '12:00', zone)) ~/ _step * _step, _seconds(momentOf(addDays(day, 1), '00:00', zone)) ~/ _step * _step);

int _seconds(DateTime moment) => moment.millisecondsSinceEpoch ~/ 1000;

/// RMSSD: how much the time from one beat to the next usually differs from the one before it. [beats]
/// are the moment each came at, in seconds, and the time since the one before, in milliseconds. null
/// when too little of the [_piece] was caught cleanly.
double? rmssd(List<(int, int)> beats) {
  bool sound(int index) {
    final length = beats[index].$2;
    if (length < 300 || length > 2000) return false;
    final around = [for (var near = max(0, index - 2); near <= min(beats.length - 1, index + 2); near++) beats[near].$2]..sort();
    final usual = around[around.length ~/ 2];
    return (length - usual).abs() <= usual * 0.2;
  }

  var (sum, count, covered) = (0.0, 0, 0);
  for (var index = 1; index < beats.length; index++) {
    final ((before, earlier), (at, later)) = (beats[index - 1], beats[index]);
    // A beat that was missed in between: these two do not follow each other.
    if (((at - before) * 1000 - later).abs() >= 1000) continue;
    if (!sound(index - 1) || !sound(index)) continue;
    sum += (later - earlier) * (later - earlier);
    count++;
    covered += later;
  }
  return covered < _piece * 1000 / 2 ? null : sqrt(sum / count);
}

/// What the strap wrote down between two moments, by the second. Every second is counted from [from].
class StrapRecord {
  StrapRecord(this.from, this.length, Iterable<Uint8List> packed)
    : _written = Uint8List(length),
      _heart = Uint8List(length),
      _beats = Uint16List(length * 4),
      _down = Int16List(length * 3),
      _counter = Uint16List(length),
      _counted = Uint8List(length) {
    for (final piece in packed) {
      final fields = ByteData.sublistView(piece);
      for (var start = 0; start + secondBytes <= piece.length; start += secondBytes) {
        final at = fields.getUint32(start) - from;
        if (at < 0 || at >= length) continue;
        _written[at] = 1;
        _heart[at] = fields.getUint8(start + 4);
        for (var place = 0; place < 4; place++) {
          _beats[at * 4 + place] = place < fields.getUint8(start + 5) ? fields.getUint16(start + 6 + 2 * place) : 0;
        }
        for (var axis = 0; axis < 3; axis++) {
          _down[at * 3 + axis] = fields.getInt16(start + 14 + 2 * axis);
        }
        _counter[at] = fields.getUint16(start + 20);
        _counted[at] = fields.getUint8(start + 22) == _noCounter ? 0 : 1;
      }
    }
  }

  final int from;
  final int length;
  final Uint8List _written;
  final Uint8List _heart;
  final Uint16List _beats;
  final Int16List _down;
  final Uint16List _counter;
  final Uint8List _counted;

  bool has(int second) => _written[second] == 1;

  /// 0 when none was found.
  int heartAt(int second) => _heart[second];

  /// Where the counter of steps stood. null when it was not written down.
  int? counterAt(int second) => _counted[second] == 1 ? _counter[second] : null;

  int get steps => length ~/ _step;

  /// A part of it, as the network is told of it.
  Seconds between(int first, int length) => (
    length: length,
    written: (second) => _written[first + second] == 1,
    heart: (second) => _heart[first + second],
    beats: (second) => _beats.getRange((first + second) * 4, (first + second) * 4 + 4).where((beat) => beat > 0),
    down: (second, axis) => _down[(first + second) * 3 + axis],
    gravity: _gravity,
  );

  /// How many seconds of a step were written down, and in how many of them there was a pulse.
  (int, int) at(int step) {
    var (written, beating) = (0, 0);
    for (var second = step * _step; second < (step + 1) * _step; second++) {
      written += _written[second];
      if (_heart[second] > 0) beating++;
    }
    return (written, beating);
  }

  /// How far the back of the strap was tilted up or down in a step, in degrees. null when too little was written down.
  double? tilt(int step) {
    double? middle(int axis) {
      final values = [
        for (var second = step * _step; second < (step + 1) * _step; second++)
          if (_written[second] == 1) _down[second * 3 + axis],
      ]..sort();
      return values.length * 2 <= _step ? null : values[values.length ~/ 2] / _gravity;
    }

    final (x, y, z) = (middle(0), middle(1), middle(2));
    if (x == null || y == null || z == null) return null;
    // Without half of the pull of the Earth it was falling, or measured nothing.
    return x * x + y * y + z * z < 0.25 ? null : atan2(z, sqrt(x * x + y * y)) * 180 / pi;
  }

  /// In what share of the five minutes that begin at [second] the arm stayed where it was.
  double resting(int second) {
    final first = second ~/ _step;
    var count = 0;
    double? last;
    for (var step = first; step < first + _piece ~/ _step; step++) {
      final now = tilt(step);
      if (now != null && last != null && (now - last).abs() <= _turn) count++;
      last = now;
    }
    // The first step has none before it to be compared with.
    return count / (_piece ~/ _step - 1);
  }

  /// The mean pulse in the [length] seconds from [second], only over the time [asleep] when that is
  /// given. null when it was found in fewer than [atLeast] of them.
  double? meanHeart(int second, {List<bool>? asleep, int length = _piece, int atLeast = _piece ~/ 2}) {
    var (sum, count) = (0, 0);
    for (var at = second; at < second + length; at++) {
      if (_heart[at] == 0 || asleep?[at ~/ _step] == false) continue;
      sum += _heart[at];
      count++;
    }
    return count < atLeast ? null : sum / count;
  }

  /// The beats in the five minutes that begin at [second], only over the time [asleep] when that is given.
  List<(int, int)> beats(int second, [List<bool>? asleep]) => [
    for (var at = second; at < second + _piece; at++)
      if (asleep?[at ~/ _step] ?? true)
        for (var place = at * 4; place < at * 4 + 4; place++)
          if (_beats[place] > 0) (at, _beats[place]),
  ];
}

/// The longest night in a record that ended in it, not before a moment: from step to step, and in
/// which steps the person was asleep.
({int start, int end, List<bool> asleep})? _nightIn(StrapRecord record, {required int notBefore}) {
  final steps = record.steps;
  final written = Int32List(steps + 1);
  final beating = Int32List(steps + 1);
  final turns = Float64List(steps);
  double? last;
  var since = 0;
  for (var step = 0; step < steps; step++) {
    final (seconds, beats) = record.at(step);
    written[step + 1] = written[step] + seconds;
    beating[step + 1] = beating[step] + beats;
    final tilt = record.tilt(step);
    since = tilt == null ? since + 1 : 0;
    if (since > _shortestHole) last = null;
    turns[step] = tilt == null && last != null
        ? 0
        : tilt == null || last == null
        ? double.nan
        : (tilt - last).abs();
    last = tilt ?? last;
  }

  int inside(Int32List sums, int from, int to) => sums[min(steps, to)] - sums[max(0, from)];
  final worn = [
    for (var step = 0; step < steps; step++)
      inside(beating, step - _wornWindow ~/ 2, step + _wornWindow ~/ 2) >=
          max(1, inside(written, step - _wornWindow ~/ 2, step + _wornWindow ~/ 2) * _wornShare),
  ];
  final usual = _rollingMedian(turns);
  final wornTurns = [
    for (var step = 0; step < steps; step++)
      if (worn[step] && !usual[step].isNaN) usual[step],
  ]..sort();
  if (wornTurns.isEmpty) return null;
  final limit = clampNum(_times * quantile(wornTurns, _stillest), _threshold.$1, _threshold.$2);

  final nights = <(int, int)>[];
  for (final (start, end) in _runs([for (var step = 0; step < steps; step++) worn[step] && usual[step] < limit])) {
    if (end - start <= _shortestStill) continue;
    if (nights.isNotEmpty && start - nights.last.$2 < _longestStir) {
      nights.last = (nights.last.$1, end);
    } else {
      nights.add((start, end));
    }
  }
  // One that has not ended yet, or ended unseen, is not over: it may be the beginning of the next.
  final ended = nights.where((night) => record.from + night.$2 * _step >= notBefore && inside(written, night.$2, night.$2 + _after) * 2 > _after * _step);
  if (ended.isEmpty) return null;
  final (start, end) = ended.reduce((a, b) => b.$2 - b.$1 > a.$2 - a.$1 ? b : a);
  if (inside(written, start - _before, start) * 2 < _before * _step) return null;

  final asleep = List.filled(steps, false);
  for (final (from, to) in _runs([for (var step = 0; step < steps; step++) step >= start && step < end && worn[step] && turns[step] <= _turn])) {
    if (to - from >= _shortestSleep) asleep.fillRange(from, to, true);
  }
  return (start: start, end: end, asleep: asleep);
}

/// Where [marks] are set without a break, from and to (not including the last).
Iterable<(int, int)> _runs(List<bool> marks) sync* {
  var start = -1;
  for (var index = 0; index <= marks.length; index++) {
    final marked = index < marks.length && marks[index];
    if (marked && start == -1) start = index;
    if (!marked && start != -1) {
      yield (start, index);
      start = -1;
    }
  }
}

/// The middle value of the [_window] around each place. Not a number where less than half of it is known.
Float64List _rollingMedian(Float64List values) {
  final result = Float64List(values.length);
  final window = <double>[];
  int placeOf(double value) {
    var (low, high) = (0, window.length);
    while (low < high) {
      final middle = (low + high) ~/ 2;
      window[middle] < value ? low = middle + 1 : high = middle;
    }
    return low;
  }

  void add(int index) {
    if (index < values.length && !values[index].isNaN) window.insert(placeOf(values[index]), values[index]);
  }

  for (var index = 0; index < _window ~/ 2; index++) {
    add(index);
  }
  for (var index = 0; index < values.length; index++) {
    add(index + _window ~/ 2);
    final left = index - _window ~/ 2 - 1;
    if (left >= 0 && !values[left].isNaN) window.removeAt(placeOf(values[left]));
    result[index] = window.length * 2 < _window ? double.nan : quantile(window, 0.5);
  }
  return result;
}
