/// One night looked at closely: what every half a minute of it was, how much of it passed awake, and
/// where on the clock it began and ended. None of it is a score: these are numbers to show next to
/// what is usual for the same person. The same as packages/shared/src/domain/night-detail.ts.
library;

import 'dart:math';

import 'package:timezone/timezone.dart' as tz;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'nights.dart';

/// The timeline of a night says what the person was in every stretch this long, in seconds.
const stageSec = 30;

/// What such a stretch can be, by its letter in the timeline.
enum Stage {
  awake('a'),
  light('l'),
  deep('d'),
  rem('r'),
  asleep('s'),
  missing('-');

  const Stage(this.letter);
  final String letter;

  /// A letter a newer server may send one day says nothing to this app.
  static Stage of(String letter) => values.firstWhere((stage) => stage.letter == letter, orElse: () => missing);
}

/// The longest timeline, in letters: that of the longest night.
const maxStages = maxNightMinutes * 60 ~/ stageSec;

/// Being awake for less than this, in minutes, is not counted as waking up in the night.
const awakeningMin = 5;

/// One stage in a row, from a half minute of the night up to another (not included).
typedef StageRun = ({Stage stage, int from, int to});

/// The stretches a timeline is made of, in order.
List<StageRun> stageRuns(String stages) {
  final runs = <StageRun>[];
  for (var at = 0; at < stages.length; at++) {
    final stage = Stage.of(stages[at]);
    if (runs.isNotEmpty && runs.last.stage == stage) {
      runs.last = (stage: stage, from: runs.last.from, to: at + 1);
    } else {
      runs.add((stage: stage, from: at, to: at + 1));
    }
  }
  return runs;
}

/// How many times the person woke up in the night for long enough to count. Lying awake before the
/// first sleep and after the last is not waking up in the night, whatever is missing around it.
int awakenings(String stages) {
  final runs = stageRuns(stages);
  bool asleep(StageRun run) => run.stage != Stage.awake && run.stage != Stage.missing;
  final (first, last) = (runs.indexWhere(asleep), runs.lastIndexWhere(asleep));
  return [
    for (final (index, run) in runs.indexed)
      if (run.stage == Stage.awake && index > first && index < last && (run.to - run.from) * stageSec >= awakeningMin * 60) run,
  ].length;
}

/// The minutes of a night its timeline says nothing about. Nobody knows whether they were sleep, so
/// the time awake and the share of sleep of such a night are less sure, and the screen says so.
int missingMinOf(String stages) {
  final missing = stageRuns(stages).fold(0, (sum, run) => sum + (run.stage == Stage.missing ? run.to - run.from : 0));
  return jsRound(missing * stageSec / 60).toInt();
}

int _spanMin(Night night) {
  final length = DateTime.parse(night.endedAt).millisecondsSinceEpoch - DateTime.parse(night.startedAt).millisecondsSinceEpoch;
  return jsRound(length / Duration.millisecondsPerMinute).toInt();
}

/// The minutes between falling asleep and waking up that were not sleep.
int awakeMinOf(Night night) => max(0, _spanMin(night) - night.asleepMin);

/// Sleep as a share of the time between falling asleep and waking up, from 0 to 1.
double asleepShareOf(Night night) {
  final span = _spanMin(night);
  return span > 0 ? min(1.0, night.asleepMin / span) : 0;
}

const _dayMin = 24 * 60;

/// What the clock of the person showed at a moment, in minutes counted from noon: 0 at 12:00, 690 at
/// 23:30, 750 at 0:30, 1140 at 7:00. Counted from midnight, the evenings of somebody who falls asleep
/// around it would lie at both ends of the day, and nothing between them could be called usual.
int clockMinutes(DateTime moment, String timeZone) {
  final there = tz.TZDateTime.from(moment, zoneNamed(timeZone));
  return (there.hour * 60 + there.minute + _dayMin ~/ 2) % _dayMin;
}

// ---- the last nights next to those before them ------------------------------------------------

/// The last nights are those of this many days, the night that is looked at among them, and at least this many of them.
const latelyDays = 7;
const latelyMinNights = 5;

/// A mean, and how many nights it is of.
typedef NightsMean = ({double mean, int nights});

/// [lately]: the week that ends on the night. [before]: the four weeks before that week.
typedef LatelyAndBefore = ({NightsMean lately, NightsMean before});

/// The mean of one number of the nights in the week that ends on a night, next to its mean in the four
/// weeks before that week. Two numbers to read side by side, and no verdict about the difference. As
/// in [usualRange], only the nights of the same tracker count. null when either has too few nights.
///
/// How many are too few is our own choice and no finding: five of the seven, since a week is rarely
/// whole, and of the four weeks as many as a usual range needs. The source is with the same rule in
/// packages/shared/src/domain/night-detail.ts.
LatelyAndBefore? latelyAndBefore(Iterable<NightValue> nights, {required LocalDate date, required String tracker}) {
  final week = addDays(date, -latelyDays);
  final from = addDays(week, -usualWindowDays);
  NightsMean meanOf(LocalDate after, LocalDate until) {
    final values = [
      for (final night in nights)
        if (night.tracker == tracker && night.date > after && night.date <= until) ?night.value,
    ];
    return (mean: values.isEmpty ? double.nan : values.reduce((sum, value) => sum + value) / values.length, nights: values.length);
  }

  final (lately, before) = (meanOf(week, date), meanOf(from, week));
  return lately.nights < latelyMinNights || before.nights < usualMinNights ? null : (lately: lately, before: before);
}
