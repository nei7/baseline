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
import 'night_detail.dart';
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

/// The timeline of a night says what each half a minute was: this many steps.
const _perStage = stageSec ~/ _step;

/// What the strap saw of the night that ended on a day. There is no [night] when nobody slept, and when
/// the record breaks off in the sleep or next to it, so that nobody can say when it began or ended. Then
/// [holes] are the times, from and to, in which nothing was written down.
typedef SeenNight = ({NightInput? night, List<(DateTime, DateTime)> holes});

/// The night that ended on [day], from [packed] seconds in any order and possibly repeated. [told] is
/// when the strap last had no more to tell: what is missing up to then it did not write down. Without
/// [model] the night has no stages.
SeenNight strapNight(Iterable<Uint8List> packed, {required LocalDate day, required tz.Location zone, DateTime? told, StageModel? model}) {
  final (from, to) = strapWindow(day, zone);
  final record = StrapRecord(from, to - from, packed);
  final found = _nightIn(record, notBefore: _seconds(momentOf(day, '00:00', zone)) - from, told: told == null ? 0 : _seconds(told) - from);
  if (found == null) return (night: null, holes: const []);
  final (:start, :end, :asleep, :holes) = found;
  DateTime second(int at) => DateTime.fromMillisecondsSinceEpoch((from + at) * 1000, isUtc: true);
  if (holes.isNotEmpty) {
    return (
      night: null,
      // One that had begun before the window has no length, and nothing can be said about it.
      holes: [
        for (final (from, to) in holes)
          if (to > from) (second(from), second(to)),
      ],
    );
  }
  DateTime moment(int step) => second(step * _step);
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
  final night = nightsFrom(records, _strap)[day];
  if (night == null) return (night: null, holes: const []);
  final arm = _armStages(record, start, end, asleep);
  // A night in which the arm never lay still for long enough was counted above as a sleep of which only
  // the beginning and the end are known. Half minutes that all say "awake" would contradict its minutes.
  final result = night.copyWith(stages: asleep.contains(true) ? timelineOf(arm, moment(start), moment(end)) : null);
  if (model == null) return (night: result, holes: const []);
  final inputs = stageInputs(record.between(start * _step, (end - start) * _step ~/ epochSeconds * epochSeconds));
  return (night: pulseKnown(inputs) < _seenShare ? result : _withStages(result, model.tell(inputs), arm), holes: const []);
}

/// What the arm alone says of each half a minute of a night, from step to step: asleep where it lay
/// still for most of it. The rest is being awake, but nothing where the strap wrote down less than
/// half of it: a hole in the record is not somebody lying awake.
List<Stage> _armStages(StrapRecord record, int start, int end, List<bool> asleep) {
  final stages = <Stage>[];
  for (var from = start; from < end; from += _perStage) {
    final to = min(end, from + _perStage);
    var (still, written) = (0, 0);
    for (var step = from; step < to; step++) {
      if (asleep[step]) still++;
      written += record.at(step).$1;
    }
    stages.add(
      still * 2 > to - from
          ? Stage.asleep
          : written * 2 < (to - from) * _step
          ? Stage.missing
          : Stage.awake,
    );
  }
  return stages;
}

/// What the network expects of each stage, in minutes. Adding up how likely a stage was in each half
/// a minute is closer to the truth than counting only the likeliest one. The timeline has room for one
/// stage in each, and that is the likeliest: counted from it, the minutes would come out differently.
/// Where the [arm] has nothing because the strap wrote nothing down, the timeline says nothing either.
NightInput _withStages(NightInput night, List<StageShares> shares, List<Stage> arm) {
  int minutes(double Function(StageShares share) of) => jsRound(shares.fold(0.0, (sum, share) => sum + of(share)) * epochSeconds / 60).toInt();
  final (asleep, deep, rem) = (minutes((share) => 1 - share.awake), minutes((share) => share.deep), minutes((share) => share.rem));
  return night.copyWith(
    asleepMin: asleep,
    deepMin: deep,
    remMin: rem,
    lightMin: asleep - deep - rem,
    stages: timelineOf(
      [for (final (at, share) in shares.indexed) arm[at] == Stage.missing ? Stage.missing : _likeliest(share)],
      DateTime.parse(night.startedAt),
      DateTime.parse(night.endedAt),
    ),
  );
}

/// What half a minute most likely was.
Stage _likeliest(StageShares share) => [
  (Stage.awake, share.awake),
  (Stage.light, share.light),
  (Stage.deep, share.deep),
  (Stage.rem, share.rem),
].reduce((most, other) => other.$2 > most.$2 ? other : most).$1;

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

  /// The hole in the record that is the nearest going [by] one second, back or on, from a second next
  /// to it: from the first missing one to the first that is there again.
  (int, int) holeFrom(int second, int by) {
    bool within(int at) => at >= 0 && at < length;
    var near = second;
    while (!within(near) || !has(near)) {
      near -= by;
    }
    var at = near + by;
    for (; within(at) && (at - near).abs() <= _shortestHole * _step; at += by) {
      if (has(at)) near = at;
    }
    while (within(at) && !has(at)) {
      at += by;
    }
    return by > 0 ? (near + 1, at) : (at + 1, near);
  }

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

/// The longest night in a record that ended in it, not before a second: from step to step, in which
/// steps the person was asleep, and the holes in and next to it, from second to second. With a hole it is
/// only what was seen of a night. Up to the second [told] the strap has told all that it wrote down.
({int start, int end, List<bool> asleep, List<(int, int)> holes})? _nightIn(StrapRecord record, {required int notBefore, required int told}) {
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

  bool seenBefore(int step) => inside(written, step - _before, step) * 2 >= _before * _step;
  bool seenAfter(int step) => inside(written, step, step + _after) * 2 > _after * _step;

  final still = _runs([for (var step = 0; step < steps; step++) worn[step] && usual[step] < limit]).toList();
  // Where the record breaks off next to a shorter stillness, nobody knows how long that really was. It
  // is a part of the night when they had been lying for longer than they were up before it. Otherwise a
  // stir half an hour before a hole would pass for the end of the night.
  bool isPart((int, int) piece) {
    final (start, end) = piece;
    final length = end - start;
    if (length > _shortestStill) return true;
    if (length < _shortestSleep || (seenBefore(start) && seenAfter(end))) return false;
    return still.any((other) => other.$2 - other.$1 > _shortestStill && max(start - other.$2, other.$1 - end) < length);
  }

  // The holes between two stretches of one night. null when they belong to different ones.
  List<(int, int)>? between(int end, int start) {
    if (start - end < _longestStir) return const [];
    final (before, after) = (seenAfter(end), seenBefore(start));
    // Lying still right up to a longer hole, or from the very end of it, they may have slept through it.
    // Not when they were seen up for half an hour. That is a choice of ours: it changes no time of a
    // night, only whether one is told.
    if (before && after || inside(written, end, start) >= _shortestStill * _step) return null;
    return {if (!before) record.holeFrom(end * _step, 1), if (!after) record.holeFrom(start * _step, -1)}.toList();
  }

  final nights = <({int start, int end, List<(int, int)> holes})>[];
  for (final (start, end) in still.where(isPart)) {
    final last = nights.lastOrNull;
    final holes = last == null ? null : between(last.end, start);
    if (last == null || holes == null) {
      nights.add((start: start, end: end, holes: const []));
    } else {
      nights.last = (start: last.start, end: end, holes: [...last.holes, ...holes]);
    }
  }
  final all = min(told, record.length);
  final seen = [
    for (final (:start, :end, :holes) in nights)
      // One the record ends in is not over: it may be the beginning of the next. Unless the strap has
      // been asked since, and wrote nothing more down.
      if (inside(written, end, steps) * 2 > _after * _step || all - end * _step >= _shortestStill * _step)
        (
          start: start,
          end: end,
          holes: [
            if (!seenBefore(start)) record.holeFrom(start * _step, -1),
            ...holes,
            if (!seenAfter(end))
              switch (record.holeFrom(end * _step, 1)) {
                (final from, final to) => (from, to < record.length ? to : all),
              },
          ],
        ),
  ].where((night) => max(night.end * _step, night.holes.lastOrNull?.$2 ?? 0) >= notBefore);
  if (seen.isEmpty) return null;
  // Two naps with the strap put away in between must not pass for the longest.
  final (:start, :end, :holes) = seen.reduce((a, b) => inside(written, b.start, b.end) > inside(written, a.start, a.end) ? b : a);
  if (holes.isNotEmpty) {
    // Even with all that is missing it would be too short for a night.
    final longest = max(end * _step, holes.last.$2) - min(start * _step, holes.first.$1);
    return longest < shortestNightMin * 60 ? null : (start: start, end: end, asleep: const [], holes: holes);
  }

  final asleep = List.filled(steps, false);
  for (final (from, to) in _runs([for (var step = 0; step < steps; step++) step >= start && step < end && worn[step] && turns[step] <= _turn])) {
    if (to - from >= _shortestSleep) asleep.fillRange(from, to, true);
  }
  return (start: start, end: end, asleep: asleep, holes: holes);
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
