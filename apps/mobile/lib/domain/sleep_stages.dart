/// The stages of sleep in a night of the strap, told by small neural networks from the pulse, the
/// times between beats and the movement of the arm. They were trained for this app on nights of
/// people whose sleep was measured in a laboratory as well. On whom, how, and how often they are
/// wrong is written down in research/sleep-stages; their numbers are in assets/sleep/stages.bin.
///
/// What it is given is worked out here exactly as it was for the training (strapform.py there), so a
/// change on one side is a change on both, and a new training.
library;

import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:collection/collection.dart';

import 'basics.dart';
import 'nights.dart';

/// A network sees two points a second, and tells a stage for every half a minute.
const _perSecond = 2;
const epochSeconds = 30;

/// What it is given at each point: the pulse from one beat to the next and how far that is from its
/// mean of twenty seconds, the mean of ten seconds, and how much the arm turned; after each, whether
/// it is known at all. Padded to eight.
const _pulse = 0, _quick = 1, _caught = 2, _slow = 3, _slowKnown = 4, _turned = 5, _turnedKnown = 6;
const _channels = 8;

/// Less than this of a pulse says nothing, in seconds.
const _leastPulse = 600;

/// What a strap wrote down each second, from one second on: the pulse it told (0 when it found none),
/// up to four times between beats, and which way was down, in [gravity]ths of g.
typedef Seconds = ({
  int length,
  bool Function(int second) written,
  int Function(int second) heart,
  Iterable<int> Function(int second) beats,
  int Function(int second, int axis) down,
  int gravity,
});

/// What the networks are given of a night.
Float32List stageInputs(Seconds night) {
  final inputs = Float32List(night.length * _perSecond * _channels);
  final grid = _pulseGrid(night);
  final caught = [
    for (final value in grid)
      if (!value.isNaN) value,
  ];
  if (caught.length > _leastPulse * _perSecond) {
    final (middle, width) = _spread(caught);
    final calm = _smooth(grid, 20 * _perSecond);
    final quick = Float64List(grid.length);
    for (var at = 0; at < grid.length; at++) {
      if (!grid[at].isNaN && !calm[at].isNaN) quick[at] = grid[at] - calm[at];
    }
    final (_, quickWidth) = _spread([
      for (var at = 0; at < grid.length; at++)
        if (!grid[at].isNaN) quick[at],
    ]);
    for (var at = 0; at < grid.length; at++) {
      if (grid[at].isNaN) continue;
      inputs[at * _channels + _pulse] = clampNum((grid[at] - middle) / width, -8, 8);
      inputs[at * _channels + _quick] = clampNum(quick[at] / quickWidth, -8, 8);
      inputs[at * _channels + _caught] = 1;
    }
  }
  // Where single beats were lost, the pulse the strap itself tells steps in.
  for (var at = 0; at < grid.length; at++) {
    final told = night.heart(at ~/ _perSecond);
    if (grid[at].isNaN && told > 0) grid[at] = told.toDouble();
  }
  final slow = _smooth(grid, 10 * _perSecond);
  final known = [
    for (final value in slow)
      if (!value.isNaN) value,
  ];
  if (known.length > _leastPulse * _perSecond) {
    final (middle, width) = _spread(known);
    for (var at = 0; at < slow.length; at++) {
      if (slow[at].isNaN) continue;
      inputs[at * _channels + _slow] = clampNum((slow[at] - middle) / width, -8, 8);
      inputs[at * _channels + _slowKnown] = 1;
    }
  }
  for (var second = 1; second < night.length; second++) {
    if (!night.written(second) || !night.written(second - 1)) continue;
    var square = 0.0;
    for (var axis = 0; axis < 3; axis++) {
      final turn = (night.down(second, axis) - night.down(second - 1, axis)) / night.gravity;
      square += turn * turn;
    }
    final turned = log(1 + max(0, sqrt(square) - 0.01) / 0.03);
    for (var at = second * _perSecond; at < (second + 1) * _perSecond; at++) {
      inputs[at * _channels + _turned] = turned;
      inputs[at * _channels + _turnedKnown] = 1;
    }
  }
  return inputs;
}

/// In what share of [inputs] the pulse is known, be it from single beats or as the strap told it.
double pulseKnown(Float32List inputs) {
  var known = 0;
  for (var at = _slowKnown; at < inputs.length; at += _channels) {
    if (inputs[at] > 0) known++;
  }
  return inputs.isEmpty ? 0 : known / (inputs.length ~/ _channels);
}

/// The pulse at each point, between the middles of neighbouring beats. Not a number where none was caught.
Float64List _pulseGrid(Seconds night) {
  final grid = Float64List(night.length * _perSecond)..fillRange(0, night.length * _perSecond, double.nan);
  // Only the second a beat ended in is written down. But the lengths add up, so within an unbroken
  // run the moments are exact.
  final (ends, lengths) = (<double>[], <int>[]);
  var last = double.negativeInfinity;
  for (var second = 0; second < night.length; second++) {
    for (final length in night.beats(second)) {
      var end = last + length / 1000;
      if ((end - (second + 0.5)).abs() > 1) end = second + 0.5;
      ends.add(last = end);
      lengths.add(length);
    }
  }
  if (lengths.length < 5) return grid;
  final beats = sortedBy([
    for (var index = 0; index < lengths.length; index++)
      if (_sound(lengths, index)) (middle: ends[index] - lengths[index] / 2000, pulse: 60000 / lengths[index]),
  ], (a, b) => a.middle.compareTo(b.middle));
  var after = 0;
  for (var at = 0; at < grid.length; at++) {
    final moment = at / _perSecond + 0.25;
    while (after < beats.length && beats[after].middle <= moment) {
      after++;
    }
    if (after == 0 || after == beats.length) continue;
    final (before, next) = (beats[after - 1], beats[after]);
    final width = next.middle - before.middle;
    // Beyond this there was a beat that was not caught.
    if (width > 2.5) continue;
    grid[at] = before.pulse + (width > 0 ? (moment - before.middle) / width : 0) * (next.pulse - before.pulse);
  }
  return grid;
}

/// Whether a heart may beat like this, and whether it is like the beats around it.
bool _sound(List<int> lengths, int index) {
  final length = lengths[index];
  if (length < 300 || length > 2000) return false;
  final around = [for (var near = index - 2; near <= index + 2; near++) lengths[clampNum(near, 0, lengths.length - 1)]]..sort();
  return (length - around[2]).abs() <= 0.25 * around[2];
}

/// The mean of what is known around each point. Not a number where less than a third of it is.
Float64List _smooth(Float64List grid, int points) {
  final (sums, counts) = (Float64List(grid.length + 1), Int32List(grid.length + 1));
  for (var at = 0; at < grid.length; at++) {
    sums[at + 1] = sums[at] + (grid[at].isNaN ? 0 : grid[at]);
    counts[at + 1] = counts[at] + (grid[at].isNaN ? 0 : 1);
  }
  final result = Float64List(grid.length);
  for (var at = 0; at < grid.length; at++) {
    final (low, high) = (max(0, at - points ~/ 2), min(grid.length, at + points ~/ 2 + 1));
    final known = counts[high] - counts[low];
    result[at] = known * 3 >= high - low ? (sums[high] - sums[low]) / max(1, known) : double.nan;
  }
  return result;
}

/// The middle of the values, and how far the middle half of them reaches.
(double, double) _spread(List<double> values) {
  final sorted = Float64List.fromList(values)..sort();
  return (quantile(sorted, 0.5), max(1e-6, (quantile(sorted, 0.75) - quantile(sorted, 0.25)) / 1.349));
}

/// How likely each stage was in half a minute.
typedef StageShares = ({double awake, double light, double deep, double rem});

/// Networks that learnt from the same nights, each on its own. Together they are wrong less often than any of them.
class StageModel {
  StageModel._(this._networks);

  /// From the file made by export.py: how long the description is, the description, and whole numbers
  /// to be multiplied by the scale of each table.
  factory StageModel.read(ByteData file) {
    final length = file.getUint32(0, Endian.little);
    final about = jsonDecode(utf8.decode(Uint8List.sublistView(file, 4, 4 + length))) as Map<String, dynamic>;
    var at = 4 + length;
    _Table table(int rows, int width, double scale) {
      final numbers = _Table(rows, width);
      for (var row = 0; row < rows; row++) {
        for (var place = 0; place < width; place++, at += 2) {
          numbers.set(row, place, file.getInt16(at, Endian.little) * scale);
        }
      }
      return numbers;
    }

    return StageModel._([
      for (final network in (about['networks'] as List).cast<Map<String, dynamic>>())
        _Network(network, {
          for (final {'name': String name, 'rows': int rows, 'width': int width, 'scale': num scale}
              in (network['tables'] as List).cast<Map<String, dynamic>>())
            name: table(rows, width, scale.toDouble()),
        }),
    ]);
  }

  final List<_Network> _networks;

  /// What they make of [inputs] on average, half a minute after half a minute.
  List<StageShares> tell(Float32List inputs) {
    final told = [for (final network in _networks) network.tell(inputs)];
    return [
      for (var at = 0; at < told.first.length; at++)
        (
          awake: told.map((shares) => shares[at].awake).average,
          light: told.map((shares) => shares[at].light).average,
          deep: told.map((shares) => shares[at].deep).average,
          rem: told.map((shares) => shares[at].rem).average,
        ),
    ];
  }
}

/// One of them. What happens within half a minute is boiled down to a few numbers, and these are
/// read through the night in both directions.
class _Network {
  _Network._(this._blocks, this._memory, this._out);

  factory _Network(Map<String, dynamic> about, Map<String, _Table> tables) {
    _Layer layer(String name) => (weights: tables[name]!, added: tables['$name.added']!);
    return _Network._(
      [
        for (final (index, block) in (about['blocks'] as List).indexed)
          (
            one: layer('$index.one'),
            two: layer('$index.two'),
            past: tables.containsKey('$index.past') ? layer('$index.past') : null,
            pool: (block as Map<String, dynamic>)['pool'] as int,
          ),
      ],
      [
        for (var index = 0; index < (about['layers'] as int); index++)
          (forwards: _Gates(tables, '$index.forwards'), backwards: _Gates(tables, '$index.backwards')),
      ],
      layer('out'),
    );
  }

  final List<({_Layer one, _Layer two, _Layer? past, int pool})> _blocks;
  final List<({_Gates forwards, _Gates backwards})> _memory;
  final _Layer _out;

  List<StageShares> tell(Float32List inputs) {
    var sheet = _Table(inputs.length ~/ _channels, _channels)..numbers.setAll(0, inputs);
    for (final (:one, :two, :past, :pool) in _blocks) {
      final inner = _convolved(sheet, one);
      for (var at = 0; at < inner.numbers.length; at++) {
        if (inner.numbers[at] < 0) inner.numbers[at] = 0;
      }
      final whole = _convolved(inner, two);
      final beside = past == null ? sheet : _convolved(sheet, past);
      final pooled = _Table(sheet.rows ~/ pool, whole.width);
      for (var row = 0; row < pooled.rows; row++) {
        for (var place = 0; place < whole.width; place++) {
          // What is below zero counts as zero.
          var most = 0.0;
          for (var from = row * pool; from < (row + 1) * pool; from++) {
            most = max(most, whole.get(from, place) + beside.get(from, place));
          }
          pooled.set(row, place, most);
        }
      }
      sheet = pooled;
    }
    for (final (:forwards, :backwards) in _memory) {
      final both = _Table(sheet.rows, forwards.size + backwards.size);
      forwards.read(sheet, both, 0, [for (var row = 0; row < sheet.rows; row++) row]);
      backwards.read(sheet, both, forwards.size, [for (var row = sheet.rows - 1; row >= 0; row--) row]);
      sheet = both;
    }
    final said = _convolved(sheet, _out);
    return [
      for (var row = 0; row < said.rows; row++) _shares([for (var stage = 0; stage < said.width; stage++) said.get(row, stage)]),
    ];
  }

  /// From wake, N1, N2, N3 and REM. The first two stages of sleep are the light one.
  static StageShares _shares(List<double> said) {
    final most = said.reduce(max);
    final likely = [for (final value in said) exp(value - most)];
    final sum = likely.reduce((a, b) => a + b);
    return (awake: likely[0] / sum, light: (likely[1] + likely[2]) / sum, deep: likely[3] / sum, rem: likely[4] / sum);
  }
}

typedef _Layer = ({_Table weights, _Table added});

/// Rows of numbers. They lie in whole fours, because the processor multiplies four at once.
class _Table {
  _Table(this.rows, this.width) : fours = (width + 3) ~/ 4, vectors = Float32x4List(rows * ((width + 3) ~/ 4));

  final int rows;
  final int width;

  /// How many fours there are in a row.
  final int fours;
  final Float32x4List vectors;
  late final Float32List numbers = vectors.buffer.asFloat32List();

  double get(int row, int place) => numbers[row * fours * 4 + place];
  void set(int row, int place, double value) => numbers[row * fours * 4 + place] = value;
}

/// The sum of the products of [count] fours of one table and of another. Four sums grow side by side:
/// the processor need not wait for one addition to begin the next.
double _product(Float32x4List a, int atA, Float32x4List b, int atB, int count) {
  var (first, second, third, fourth) = (Float32x4.zero(), Float32x4.zero(), Float32x4.zero(), Float32x4.zero());
  var index = 0;
  for (; index + 4 <= count; index += 4) {
    first += a[atA + index] * b[atB + index];
    second += a[atA + index + 1] * b[atB + index + 1];
    third += a[atA + index + 2] * b[atB + index + 2];
    fourth += a[atA + index + 3] * b[atB + index + 3];
  }
  for (; index < count; index++) {
    first += a[atA + index] * b[atB + index];
  }
  final sum = first + second + (third + fourth);
  return sum.x + sum.y + sum.z + sum.w;
}

/// Each row of [sheet] with those around it, as many as a row of weights covers. Beyond the ends there are zeros.
_Table _convolved(_Table sheet, _Layer layer) {
  final (:weights, :added) = layer;
  final result = _Table(sheet.rows, weights.rows);
  final covered = weights.fours ~/ sheet.fours;
  for (var row = 0; row < sheet.rows; row++) {
    final first = row - covered ~/ 2;
    final (from, to) = (max(0, first), min(sheet.rows, first + covered));
    for (var place = 0; place < weights.rows; place++) {
      result.set(
        row,
        place,
        added.get(0, place) +
            _product(sheet.vectors, from * sheet.fours, weights.vectors, place * weights.fours + (from - first) * sheet.fours, (to - from) * sheet.fours),
      );
    }
  }
  return result;
}

/// A gated recurrent unit: it goes through the night, and at each step decides what to keep of what it knew.
class _Gates {
  _Gates(Map<String, _Table> tables, String name)
    : _seen = tables['$name.seen']!,
      _known = tables['$name.known']!,
      _added = tables['$name.added']!,
      _addedLast = tables['$name.addedLast']!;

  /// Three times [size] rows: what to forget, what to keep, and what is new.
  final _Table _seen;
  final _Table _known;
  final _Table _added;
  final _Table _addedLast;

  int get size => _known.width;

  void read(_Table sheet, _Table result, int place, List<int> order) {
    var known = _Table(1, size);
    for (final row in order) {
      double seen(int line) => _added.get(0, line) + _product(sheet.vectors, row * sheet.fours, _seen.vectors, line * _seen.fours, _seen.fours);
      double before(int line) => _product(known.vectors, 0, _known.vectors, line * _known.fours, _known.fours);
      final next = _Table(1, size);
      for (var unit = 0; unit < size; unit++) {
        final reset = _share(seen(unit) + before(unit));
        final kept = _share(seen(size + unit) + before(size + unit));
        final sum = seen(2 * size + unit) + reset * (before(2 * size + unit) + _addedLast.get(0, unit));
        // The hyperbolic tangent.
        final fresh = 2 * _share(2 * sum) - 1;
        final value = (1 - kept) * fresh + kept * known.get(0, unit);
        next.set(0, unit, value);
        result.set(row, place + unit, value);
      }
      known = next;
    }
  }

  static double _share(double value) => 1 / (1 + exp(-value));
}
