/// What is on now, what comes next and what is left to tick off, for today and the days ahead. The
/// phone shows it in one quiet notification, which changes by itself at the moments worked out here.
library;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';
import 'habit_rules.dart';
import 'habits.dart';
import 'notices.dart';
import 'planner.dart';
import 'reminders.dart';

enum ThingKind { task, event, habit, workout }

/// One thing of a day. [at] is the moment its hour comes, null for one without an hour.
class NowThing {
  const NowThing(this.kind, this.id, this.name, this.date, {this.at, this.end, this.minimalLabel, this.answers = const []});
  final ThingKind kind;
  final String id;
  final String name;
  final LocalDate date;
  final DateTime? at;

  /// When it is over by itself. Null for what stays until it is ticked off.
  final DateTime? end;

  /// On a hard day: the smaller version, which is all that day asks for.
  final String? minimalLabel;

  /// For a habit: what one touch under the notification can record of it.
  final List<NoticeAction> answers;

  String get key => '${kind.name}:$id:$date';

  bool isOnAt(DateTime moment) => at != null && !at!.isAfter(moment) && (end == null || moment.isBefore(end!));
}

/// How things stand from [at] until the next state begins.
class NowState {
  const NowState(this.at, {this.current, this.next, this.open = const []});
  final DateTime at;

  /// What started last and is still on; the next thing of the same day with an hour.
  final NowThing? current;
  final NowThing? next;

  /// What is left to do this day, [current] included. Events are not here: they happen by themselves.
  final List<NowThing> open;

  String get _content => [current?.key, next?.key, ...open.map((thing) => thing.key)].join(' ');
}

/// An event with no length given is taken to last this long.
const _eventLength = Duration(hours: 1);

/// The states from the one at [now] on, for [reminderDays] days. Somebody who does not open the
/// app for longer is left in peace: the last state is empty.
List<NowState> nowStates(KnownDays known, {required DateTime now, required String timeZone, required int dayStartHour, String? workoutTime}) {
  final zone = zoneNamed(timeZone);
  final today = localDateAt(now, timeZone, dayStartHour);
  final dayStart = timeOf(dayStartHour * 60);
  final states = <NowState>[];
  for (var ahead = 0; ahead < reminderDays; ahead++) {
    final date = addDays(today, ahead);
    // An hour before the person's day starts belongs to the day that is still going on.
    DateTime? moment(String? time) => time == null ? null : momentOf(time.compareTo(dayStart) < 0 ? addDays(date, 1) : date, time, zone);
    final things = _thingsOf(known, date, moment, workoutTime);
    final (start, over) = (momentOf(date, dayStart, zone), momentOf(addDays(date, 1), dayStart, zone));
    final moments = {
      start,
      for (final thing in things) ...[?thing.at, ?thing.end],
    }.where((at) => !at.isBefore(start) && at.isBefore(over)).toList()..sort();
    states.addAll(moments.map((at) => _stateAt(things, at)));
  }
  states.add(NowState(momentOf(addDays(today, reminderDays), dayStart, zone)));

  final changing = [
    for (final (index, state) in states.indexed)
      if (index == 0 || state._content != states[index - 1]._content) state,
  ];
  // The one at this moment is the first; what was before it is of no use any more.
  final current = changing.lastIndexWhere((state) => !state.at.isAfter(now));
  return changing.sublist(current < 0 ? 0 : current);
}

NowState _stateAt(List<NowThing> things, DateTime at) {
  NowThing? current;
  NowThing? next;
  for (final thing in things) {
    if (thing.isOnAt(at) && (current == null || thing.at!.isAfter(current.at!))) current = thing;
    if (thing.at case final start? when start.isAfter(at) && (next == null || start.isBefore(next.at!))) next = thing;
  }
  return NowState(at, current: current, next: next, open: [...things.where((thing) => thing.kind != ThingKind.event)]);
}

/// The things of a day that are not done yet: what has an hour first, then tasks by importance, the workout and the habits.
List<NowThing> _thingsOf(KnownDays known, LocalDate date, DateTime? Function(String? time) moment, String? workoutTime) {
  final today = known.today;
  final hard = today?.date == date && today?.mode == DayMode.hard;
  final habits = [...?today?.habits.where((item) => today.date == date ? item.due : isDueOn(item.habit.schedule, date))];
  final workout = known.workoutOn(date);
  final things = [
    for (final Occurrence(:item) in dayPlan(known.items, date))
      if (item.kind == PlannerKind.event)
        NowThing(
          ThingKind.event,
          item.id,
          item.title,
          date,
          at: moment(item.time),
          end: moment(item.time)?.add(item.durationMin == null ? _eventLength : Duration(minutes: item.durationMin!)),
        )
      // A hard day asks only for what takes little energy, like the first screen.
      else if (isOpenTask(item) && (!hard || item.energy == EnergyLevel.low))
        NowThing(ThingKind.task, item.id, item.title, date, at: moment(item.time)),
    // A habit kept by a workout stands for the workout: the same thing is not named twice.
    if (workout != null && !hard && !habits.any((item) => item.habit.auto is HabitAutoWorkout))
      NowThing(ThingKind.workout, workout.id, workout.name, date, at: moment(workoutTime)),
    for (final item in habits)
      // A habit kept by staying under something is not a thing to do: the day says by itself how it went.
      if (!isAtMost(kind: item.habit.kind, rule: item.habit.rule) && _isOpen(item, today!.date, date))
        NowThing(
          ThingKind.habit,
          item.habit.id,
          item.habit.name,
          date,
          at: moment(item.habit.time),
          minimalLabel: hard ? item.habit.minimalLabel : null,
          answers: _answers(item, today: date == today.date),
        ),
  ];
  return sortedBy(
    things,
    (a, b) => switch ((a.at, b.at)) {
      (final at?, final other?) => at.compareTo(other),
      (_?, null) => -1,
      (null, _?) => 1,
      _ => 0,
    },
  );
}

/// Whether the habit still waits on [date]. What the phone knows is how things stand on [today].
/// What a button could write for a habit that is open: today what [buttonLog] lets through as the
/// day stands, on a day to come all that the habit has.
List<NoticeAction> _answers(TodayHabit item, {required bool today}) => [
  for (final answer in habitAnswers)
    if (today ? buttonLog(item, answer) != null : answer != NoticeAction.minimal || hasMinimal(item.habit)) answer,
];

bool _isOpen(TodayHabit item, LocalDate today, LocalDate date) {
  if (date == today && item.log != null && item.log!.status != HabitLogStatus.partial) return false;
  if (item.habit.schedule case HabitScheduleTimesPerWeek(:final times)) {
    return startOfIsoWeek(date) != startOfIsoWeek(today) || item.stats.keptThisWeek < times;
  }
  return true;
}
