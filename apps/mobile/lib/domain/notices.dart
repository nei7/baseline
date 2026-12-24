/// What a notification lets a person do without opening the app. The phone goes by these rules
/// when it shows its own, the server when it sends one to a browser: the same as
/// packages/shared/src/domain/notices.ts.
library;

import '../api/schema.g.dart';
import 'habit_rules.dart';
import 'planner.dart';

/// plan, workout, checkin  the reminders of the day, each at the hour the person chose
/// habit                   a habit at its own hour
/// week                    the review of the week is written
enum NoticeKind { plan, workout, checkin, habit, week }

/// done     the habit is kept
/// minimal  its smallest version is
/// skip     a day off from the habit: nothing is expected of this day
/// later    come back in an hour
/// quiet    not today
enum NoticeAction { done, minimal, skip, later, quiet }

/// What a reminder can be answered with where nothing in the app changes by it.
const reminderAnswers = [NoticeAction.later, NoticeAction.quiet];

/// The buttons that write something into the day of a habit.
const habitAnswers = [NoticeAction.done, NoticeAction.minimal, NoticeAction.skip];

/// Android shows this many buttons under a notification.
const mostActions = 3;

/// The buttons of a notification, the most useful first. [minimal] says whether the habit has a
/// smaller version to offer.
List<NoticeAction> noticeActions(NoticeKind kind, {bool minimal = false}) => switch (kind) {
  NoticeKind.week => const [],
  NoticeKind.habit =>
    minimal ? const [NoticeAction.done, NoticeAction.minimal, NoticeAction.later] : const [NoticeAction.done, NoticeAction.later, NoticeAction.skip],
  _ => const [NoticeAction.later, NoticeAction.quiet],
};

/// Whether a habit has a smaller version that one touch can record. A limit has none.
bool hasMinimal(Habit habit) => habit.kind != HabitKind.limit && (habit.minimalTarget != null || habit.minimalLabel != null);

/// Whether a habit still waits on the day its item is of: it is expected, nothing final is logged,
/// and a habit of some times a week has not had its times yet. An amount logged in part still waits.
/// A habit whose rule asks for at most so much never waits: it is not done by doing something, and
/// the day says by itself how it went.
bool habitWaits(TodayHabit item) {
  if (item.habit.archivedAt != null || !item.due || isAtMost(kind: item.habit.kind, rule: item.habit.rule)) return false;
  if (item.log != null && item.log!.status != HabitLogStatus.partial) return false;
  return switch (item.habit.schedule) {
    HabitScheduleTimesPerWeek(:final times) => item.stats.keptThisWeek < times,
    _ => true,
  };
}

/// What a button under a notification writes into the day of a habit; null when it writes nothing.
/// A notification can be hours old, and a button must never undo or lower what the person wrote in
/// the app since. So it works only on a habit that still waits, the smaller version only where
/// there is one, and a day off never takes away an amount logged in part.
HabitLogInput? buttonLog(TodayHabit item, NoticeAction answer) {
  if (!habitWaits(item)) return null;
  return switch (answer) {
    NoticeAction.done => const HabitLogInput(status: HabitLogAction.done),
    NoticeAction.minimal => hasMinimal(item.habit) ? const HabitLogInput(status: HabitLogAction.minimal) : null,
    NoticeAction.skip => item.log == null ? const HabitLogInput(status: HabitLogAction.skipped) : null,
    NoticeAction.later || NoticeAction.quiet => null,
  };
}

/// The buttons of a notification as the day stands when it is shown: none that could write nothing
/// (a day off after an amount logged in part), and no "in an hour" when [comesBack] says that hour
/// is past the end of the person's day. [item] is the habit's day, for a notification about a habit.
List<NoticeAction> buttonsNow(NoticeKind kind, {TodayHabit? item, required bool comesBack}) => [
  for (final action in noticeActions(kind, minimal: item != null && hasMinimal(item.habit)))
    if ((action != NoticeAction.later || comesBack) && (item == null || !habitAnswers.contains(action) || buttonLog(item, action) != null)) action,
];

/// A reminder put off comes back after this long.
const laterMinutes = 60;

/// The hour a reminder put off at [clock] comes back at, as `HH:MM`. null when that would be past
/// the end of the person's day, which starts at [dayStartHour]: tomorrow has its own reminders.
String? laterAt(String clock, int dayStartHour) =>
    intoDay(clock, dayStartHour) + laterMinutes >= 1440 ? null : timeOf((minutesOf(clock) + laterMinutes) % 1440);

/// How far into the person's day an hour is, in minutes: 01:00 of a day that starts at 4 is late, not early.
int intoDay(String time, int dayStartHour) => (minutesOf(time) - dayStartHour * 60 + 1440) % 1440;
