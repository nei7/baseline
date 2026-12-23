/// Which reminders are due in the days ahead, and what becomes of one the person answered. The
/// phone plans them itself, with the rules the server has for the browsers (isWorthIt, waitingHabit
/// and answerReminder in apps/api/src/reminders/service.ts).
library;

import 'package:timezone/timezone.dart' as tz;

import '../api/schema.g.dart';
import 'dates.dart';
import 'habits.dart';
import 'notices.dart';
import 'planner.dart';

/// plan     in the morning, when the day has something in the plan
/// workout  on a day the active plan has a workout for, when none was done yet
/// checkin  in the evening, when the day has no check-in yet
enum ReminderKind { plan, workout, checkin }

/// How many days are planned ahead. Somebody who does not open the app for longer is left in peace.
const reminderDays = 7;

/// A habit among the reminders, named the way the server names its row.
String habitRow(String habitId) => 'habit:$habitId';

extension ReminderTimes on ReminderSettings {
  String? timeOf(ReminderKind kind) => switch (kind) {
    ReminderKind.plan => plan,
    ReminderKind.workout => workout,
    ReminderKind.checkin => checkin,
  };

  ReminderSettings withTime(ReminderKind kind, String? time) => switch (kind) {
    ReminderKind.plan => copyWith(plan: time),
    ReminderKind.workout => copyWith(workout: time),
    ReminderKind.checkin => copyWith(checkin: time),
  };
}

/// What the phone knows about the days a reminder may be about.
class KnownDays {
  const KnownDays({this.items = const [], this.program, this.trained = const {}, this.checkedIn = const {}, this.today});
  final List<PlannerItem> items;
  final Program? program;

  /// The day it is now, with the habits. The days after it have the same ones.
  final Today? today;

  /// Days with a finished workout, and days with a check-in.
  final Set<LocalDate> trained;
  final Set<LocalDate> checkedIn;

  /// The workout the active plan has for a day, when none was done on it.
  ProgramDay? workoutOn(LocalDate date) => trained.contains(date) ? null : program?.days.where((day) => day.weekdays.contains(isoWeekday(date))).firstOrNull;

  /// Whether there is anything to be reminded of. An empty plan or a check-in already done stays quiet.
  bool isWorthIt(ReminderKind kind, LocalDate date) => switch (kind) {
    ReminderKind.checkin => !checkedIn.contains(date),
    ReminderKind.workout => workoutOn(date) != null,
    ReminderKind.plan => dayPlan(items, date).any((found) => found.item.kind == PlannerKind.event || isOpenTask(found.item)),
  };

  /// The habits as they stand on a day: as the phone knows them on the day it knows, with nothing
  /// done yet on another.
  List<TodayHabit> habitsOn(LocalDate date) => switch (today) {
    null => const [],
    final known => known.date == date ? known.habits : dayAfter(known, date).habits,
  };
}

/// What the person answered reminders with, on this phone: for each reminder of a day whether it
/// is put off, and until when, or wanted no more that day. Nothing of it goes to the server.
class ReminderAnswers {
  const ReminderAnswers([this._given = const {}]);

  factory ReminderAnswers.fromJson(Json json) => ReminderAnswers({
    for (final MapEntry(:key, :value) in json.entries)
      if (value == 'quiet') key: null else if (value is int) key: DateTime.fromMillisecondsSinceEpoch(value),
  });

  /// By reminder and day. A moment: when it comes back. null: not on that day any more.
  final Map<String, DateTime?> _given;

  static String _key(String row, LocalDate date) => '$row|$date';

  bool isQuiet(String row, LocalDate date) => _given.containsKey(_key(row, date)) && _given[_key(row, date)] == null;

  /// The moment a reminder that was put off comes back at, or came back at.
  DateTime? againAt(String row, LocalDate date) => _given[_key(row, date)];

  /// "In an hour", said at [now]. It comes back once more when the day it was of is still going on
  /// then: tomorrow has its own reminders. Said twice about the same hour, it keeps that hour.
  ReminderAnswers later(String row, LocalDate date, {required DateTime now, required String timeZone, required int dayStartHour}) {
    if (isQuiet(row, date) || (againAt(row, date)?.isAfter(now) ?? false)) return this;
    final goesOn = localDateAt(now, timeZone, dayStartHour) == date && laterAt(clockIn(zoneNamed(timeZone), now), dayStartHour) != null;
    if (!goesOn) return this;
    return ReminderAnswers({..._given, _key(row, date): now.add(const Duration(minutes: laterMinutes))});
  }

  /// "Not today": nothing more of it on that day, also when it was put off before.
  ReminderAnswers quiet(String row, LocalDate date) => isQuiet(row, date) ? this : ReminderAnswers({..._given, _key(row, date): null});

  /// Without the days before [date]: nothing comes back on them any more.
  ReminderAnswers from(LocalDate date) => ReminderAnswers({
    for (final MapEntry(:key, :value) in _given.entries)
      if (key.substring(key.lastIndexOf('|') + 1) >= date) key: value,
  });

  Json toJson() => {for (final MapEntry(:key, :value) in _given.entries) key: value?.millisecondsSinceEpoch ?? 'quiet'};

  /// The same answers, to the millisecond that is kept.
  @override
  bool operator ==(Object other) =>
      other is ReminderAnswers &&
      other._given.length == _given.length &&
      _given.entries.every(
        (entry) => other._given.containsKey(entry.key) && other._given[entry.key]?.millisecondsSinceEpoch == entry.value?.millisecondsSinceEpoch,
      );

  @override
  int get hashCode => Object.hashAllUnordered(_given.keys);
}

/// One reminder of one day: of the plan, a workout or the check-in, or of a habit at its own hour.
class Reminder {
  const Reminder(this.kind, this.date, this.at, {this.item, this.shown = false});
  final NoticeKind kind;

  /// The day of the person it belongs to.
  final LocalDate date;

  /// The moment it comes at, or came at.
  final DateTime at;

  /// The habit it is of, as it stands on that day.
  final TodayHabit? item;

  Habit? get habit => item?.habit;

  /// Its moment has passed on a day that is still going on, and what it is about still waits: it
  /// may be on the screen, and stays there.
  final bool shown;

  String get row => habit == null ? kind.name : habitRow(habit!.id);
}

/// The moment the day of a person ends at, when it starts at [dayStartHour].
DateTime dayEnd(LocalDate date, tz.Location zone, int dayStartHour) => momentOf(addDays(date, 1), timeOf(dayStartHour * 60), zone);

/// The reminders of the next [reminderDays] days, by the person's own clock: 20:30 stays 20:30
/// when the clocks change. The day one belongs to follows the hour the person's day starts at.
/// With them come those of today whose moment has passed ([Reminder.shown]).
///
/// A reminder put off comes at the moment it was put off to, while that is still worth it. One the
/// person wanted no more of that day is left out, and so is a habit when [habits] are not on.
List<Reminder> remindersAhead(
  ReminderSettings settings,
  KnownDays known, {
  required DateTime now,
  required String timeZone,
  required int dayStartHour,
  HabitReminders habits = const HabitReminders(on: false, names: false),
  ReminderAnswers answers = const ReminderAnswers(),
}) {
  final zone = zoneNamed(timeZone);
  final calendar = localDateAt(now, timeZone);
  final today = localDateAt(now, timeZone, dayStartHour);
  final until = now.add(const Duration(days: reminderDays));

  // An hour of yesterday's calendar may belong to the day that is still going on.
  Iterable<Reminder> of(NoticeKind kind, String time, {bool Function(LocalDate date)? waits, String? habitId}) sync* {
    final row = habitId == null ? kind.name : habitRow(habitId);
    for (var ahead = -1; ahead <= reminderDays; ahead++) {
      final hour = momentOf(addDays(calendar, ahead), time, zone);
      final date = localDateAt(hour, timeZone, dayStartHour);
      if (hour.isAfter(until) || date < today || answers.isQuiet(row, date) || !(waits?.call(date) ?? true)) continue;
      final item = habitId == null ? null : known.habitsOn(date).where((item) => item.habit.id == habitId).firstOrNull;
      if (habitId != null && (item == null || !habitWaits(item))) continue;
      final again = answers.againAt(row, date);
      // Put off to a moment past the end of its day, it would never have been: the hour it had counts.
      final at = again != null && again.isAfter(hour) && again.isBefore(dayEnd(date, zone, dayStartHour)) ? again : hour;
      if (at.isAfter(now)) {
        yield Reminder(kind, date, at, item: item);
      } else if (date == today) {
        yield Reminder(kind, date, at, item: item, shown: true);
      }
    }
  }

  return [
    for (final kind in ReminderKind.values)
      if (settings.timeOf(kind) case final time?) ...of(NoticeKind.values.byName(kind.name), time, waits: (date) => known.isWorthIt(kind, date)),
    if (habits.on)
      for (final TodayHabit(:habit) in known.today?.habits ?? const <TodayHabit>[])
        if (habit.time case final time?) ...of(NoticeKind.habit, time, habitId: habit.id),
  ];
}
