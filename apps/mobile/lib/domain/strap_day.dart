/// A day worked out on the phone from what a strap wrote down every second: steps by the hour, the
/// pulse in pieces of five minutes, and finer, for workouts.
library;

import 'dart:convert';
import 'dart:math';
import 'dart:typed_data';

import 'package:timezone/timezone.dart' as tz;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'signals.dart';
import 'strap_sleep.dart';

/// Nobody makes more steps than this in a second. A counter that jumped further was started anew.
const _mostStepsASecond = 4;

/// The counter goes on while nothing is written down, but after a hole longer than this nobody can
/// say when the steps were made.
const _longestHole = 600;

/// It has 16 bits, and begins from the start after the last of them.
const _counterSize = 0x10000;

/// The strap was on a wrist in a minute in which it found a pulse in at least this share of the seconds it wrote down.
const _wornShare = 0.25;

/// The mean pulse of a piece takes at least this many seconds with one. To call it the pulse at rest, half of them.
const _fewestSeconds = 60;

/// The body was still when the arm did not turn in at least this share of the steps of five seconds,
/// and nobody walked. Somebody who sits and talks moves a hand now and then. A choice of ours: there
/// is no study for this strap to take it from. The times between beats are looked at apart (rmssd),
/// and where movement spoils them there is no variability at all.
const _stillShare = 0.8;

const _piece = pieceMin * 60;

/// What a strap says about a day. The pulse in [fine] is for every five seconds from [from], with 0 where there was none.
class StrapDay {
  const StrapDay({required this.date, required this.from, required this.fine, this.steps, this.heart});

  factory StrapDay.fromJson(Json json) => StrapDay(
    date: json['date']! as LocalDate,
    from: json['from']! as int,
    fine: base64Decode(json['fine']! as String),
    steps: json['steps'] == null ? null : StepDayInput.fromJson(json['steps']! as Json),
    heart: json['heart'] == null ? null : HeartDayInput.fromJson(json['heart']! as Json),
  );

  final LocalDate date;
  final int from;
  final Uint8List fine;

  /// null when it says nothing about them: the counter was never filled in, or the app did not keep it yet.
  final StepDayInput? steps;
  final HeartDayInput? heart;

  /// The pulse at a moment of this day.
  int? pulseAt(int second) {
    final piece = (second - from) ~/ workoutPieceSec;
    return second < from || piece >= fine.length || fine[piece] == 0 ? null : pulseWithin(fine[piece]);
  }

  Json toJson() => {'date': date, 'from': from, 'fine': base64Encode(fine), 'steps': steps?.toJson(), 'heart': heart?.toJson()};
}

/// What was measured on [day], from [packed] seconds in any order and possibly repeated. null when nothing was.
StrapDay? strapDay(Iterable<Uint8List> packed, {required LocalDate day, required tz.Location zone}) {
  final (from, to) = dayBounds(day, zone);
  // From a little before midnight, so that the first steps of the day are told from those before.
  final record = StrapRecord(from - _longestHole, to - from + _longestHole, packed);
  final made = _stepsMade(record);
  // A counter at zero all day is one the strap does not fill in. Taken for no steps at all, it would
  // hide those the phone counted.
  final counts = Iterable.generate(record.length, record.counterAt).any((counter) => counter != null && counter > 0);
  final steps = List<int?>.filled(hoursInDay, null);
  final worn = List<int>.filled(hoursInDay, 0);
  final beats = List<int?>.filled(piecesInDay, null);
  final still = List<int?>.filled(piecesInDay, null);
  final hrv = List<int?>.filled(piecesInDay, null);
  final fine = Uint8List((to - from) ~/ workoutPieceSec);

  for (var at = _longestHole; at < record.length; at += 60) {
    final hour = clockAt(record.from + at, zone).$2 ~/ 60;
    var (written, beating) = (0, 0);
    for (var second = at; second < at + 60; second++) {
      if (counts && record.counterAt(second) != null) steps[hour] = (steps[hour] ?? 0) + made[second];
      if (!record.has(second)) continue;
      written++;
      if (record.heartAt(second) > 0) beating++;
    }
    // An hour that comes twice, when the clocks go back, is one.
    if (beating > 0 && beating >= written * _wornShare && worn[hour] < 60) worn[hour]++;
  }

  for (var at = _longestHole; at < record.length; at += _piece) {
    final place = clockAt(record.from + at, zone).$2 ~/ pieceMin;
    final pulse = pulseWithin(record.meanHeart(at, atLeast: _fewestSeconds));
    if (pulse == null || beats[place] != null) continue;
    beats[place] = pulse;
    if (_walked(made, at) || record.resting(at) < _stillShare) continue;
    still[place] = pulseWithin(record.meanHeart(at, atLeast: _piece ~/ 2));
    if (still[place] == null) continue;
    final variation = rmssd(record.beats(at));
    if (variation != null && variation >= calmHrvRange.$1 && variation <= calmHrvRange.$2) hrv[place] = jsRound(variation).toInt();
  }

  for (var piece = 0; piece < fine.length; piece++) {
    fine[piece] = pulseWithin(record.meanHeart(_longestHole + piece * workoutPieceSec, length: workoutPieceSec, atLeast: 1)) ?? 0;
  }

  final (counted, measured) = (steps.any((hour) => hour != null), beats.any((piece) => piece != null));
  if (!counted && !measured && fine.every((pulse) => pulse == 0)) return null;
  return StrapDay(
    date: day,
    from: from,
    fine: fine,
    steps: counted
        ? StepDayInput(
            date: day,
            steps: [for (final hour in steps) hour == null ? null : min(hour, mostStepsAnHour)],
            wornMin: [for (var hour = 0; hour < hoursInDay; hour++) steps[hour] == null ? null : worn[hour]],
          )
        : null,
    heart: measured ? HeartDayInput(date: day, beats: beats, stillBeats: still, hrv: hrv) : null,
  );
}

/// How many steps were made up to each second since the one before it that was written down.
Uint16List _stepsMade(StrapRecord record) {
  final made = Uint16List(record.length);
  int? last;
  for (var second = 0; second < record.length; second++) {
    final counter = record.counterAt(second);
    if (counter == null) continue;
    if (last != null && second - last <= _longestHole) {
      final more = (counter - record.counterAt(last)!) % _counterSize;
      if (more <= (second - last) * _mostStepsASecond) made[second] = more;
    }
    last = second;
  }
  return made;
}

bool _walked(Uint16List made, int from) {
  for (var second = from; second < from + _piece; second++) {
    if (made[second] > 0) return true;
  }
  return false;
}
