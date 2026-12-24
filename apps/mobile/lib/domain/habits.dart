/// What a log of a habit means, and what its row shows right after a tap, before the server has
/// answered. The same as packages/shared/src/domain/habits.ts and apps/web/app/utils/habit-optimistic.ts.
library;

import 'dart:math';

import '../api/schema.g.dart';
import 'dates.dart';

/// A log that counts: the target was met, or the minimal version was done.
bool isKept(HabitLogStatus? status) => status == HabitLogStatus.done || status == HabitLogStatus.minimal;

/// Whether the schedule expects the habit on this day. A times-per-week habit may be done on any day.
bool isDueOn(HabitSchedule schedule, LocalDate date) => switch (schedule) {
  HabitScheduleWeekdays(:final days) => days.contains(isoWeekday(date)),
  _ => true,
};

/// What one tap on an open habit records. A limit is kept by confirming the count so far (what
/// was logged, or else what its rule counted); the others by reaching the target, or the minimal
/// version on a [hard] day.
HabitLogInput tickOf(TodayHabit item, {required bool hard}) => item.habit.kind == HabitKind.limit
    ? HabitLogInput(status: null, value: item.log?.value ?? item.counted?.value ?? 0)
    : HabitLogInput(status: hard ? HabitLogAction.minimal : HabitLogAction.done, value: null);

/// A day the server has not been asked about yet, worked out from the [last] one this phone
/// knows: the same habits, nothing done, and nothing counted by a rule, which only the server
/// works out. Without a connection this is what gets ticked off.
Today dayAfter(Today last, LocalDate date) {
  final sameWeek = startOfIsoWeek(last.date) == startOfIsoWeek(date);
  return last.copyWith(
    date: date,
    mode: DayMode.normal,
    checkin: null,
    habits: [
      for (final item in last.habits)
        item.copyWith(due: isDueOn(item.habit.schedule, date), log: null, counted: null, stats: sameWeek ? item.stats : item.stats.copyWith(keptThisWeek: 0)),
    ],
  );
}

typedef ResolvedLog = ({HabitLogStatus status, double? value});

/// Turns what the person did into what is stored. The status of an amount is always worked out
/// from the target, so it cannot disagree with the number next to it.
ResolvedLog resolveLog(HabitKind kind, {required double? target, required double? minimalTarget, required HabitLogInput input}) {
  if (input.status == HabitLogAction.skipped) return (status: HabitLogStatus.skipped, value: null);
  if (kind == HabitKind.boolean) return (status: input.status == HabitLogAction.minimal ? HabitLogStatus.minimal : HabitLogStatus.done, value: null);

  final goal = target ?? 0;
  if (kind == HabitKind.limit) {
    // "done" without a number means: stayed within the limit, nothing to count.
    final value = input.value ?? 0;
    return (status: value <= goal ? HabitLogStatus.done : HabitLogStatus.missed, value: value);
  }

  // quantity and duration
  final value = input.value ?? (input.status == HabitLogAction.minimal && minimalTarget != null ? minimalTarget : goal);
  if (value >= goal) return (status: HabitLogStatus.done, value: value);
  if (minimalTarget != null && value >= minimalTarget) return (status: HabitLogStatus.minimal, value: value);
  return (status: HabitLogStatus.partial, value: value);
}

/// The row with a log made here and now, and the statistics moved by the one day that changed.
/// The server's answer replaces all of it; offline, this is what stays on the screen until the
/// connection is back. A null [input] clears the log of the day.
TodayHabit withLocalLog(TodayHabit item, String date, HabitLogInput? input, [DateTime? now]) {
  final habit = item.habit;
  final wasKept = isKept(item.log?.status);
  HabitLog? log;
  if (input != null) {
    final resolved = resolveLog(habit.kind, target: habit.target, minimalTarget: habit.minimalTarget, input: input);
    log = HabitLog(
      habitId: habit.id,
      date: date,
      status: resolved.status,
      value: resolved.value,
      auto: false,
      updatedAt: (now ?? DateTime.now()).toUtc().toIso8601String(),
    );
  }
  final nowKept = isKept(log?.status);
  if (wasKept == nowKept) return item.copyWith(log: log);

  final change = nowKept ? 1 : -1;
  var HabitStats(:kept, :expected, :streak, :keptThisWeek) = item.stats;
  if (item.stats.streakUnit == StreakUnit.days) {
    // An open today is in neither number, so keeping it adds one to each, and to the run.
    kept = max(0, kept + change);
    expected = max(0, expected + change);
    streak = max(0, streak + change);
    keptThisWeek = max(0, keptThisWeek + change);
  } else {
    final times = switch (habit.schedule) {
      HabitScheduleTimesPerWeek(:final times) => times,
      _ => 7,
    };
    final before = min(times, keptThisWeek);
    keptThisWeek = max(0, keptThisWeek + change);
    final after = min(times, keptThisWeek);
    // Days beyond the weekly target change nothing.
    kept += after - before;
    expected += after - before;
    if (before < times && after >= times) streak += 1;
    if (before >= times && after < times) streak = max(0, streak - 1);
  }
  return item.copyWith(
    log: log,
    stats: item.stats.copyWith(consistency: expected == 0 ? null : kept / expected, kept: kept, expected: expected, streak: streak, keptThisWeek: keptThisWeek),
  );
}

/// A sensible amount for one tap on plus or minus.
double stepFor(HabitKind kind, double? target) {
  if (kind == HabitKind.limit) return 1;
  final goal = target ?? 1;
  if (goal >= 1000) return 250;
  if (goal >= 100) return 10;
  if (goal >= 20) return 5;
  if (goal > 4) return 1;
  return 0.5;
}

enum HabitField { target, minimalTarget }

/// Which number of the habit makes no sense, or null when they all do.
HabitField? habitTargetProblem({required HabitKind kind, required double? target, required double? minimalTarget}) {
  if (kind == HabitKind.boolean) {
    if (target != null) return HabitField.target;
    return minimalTarget == null ? null : HabitField.minimalTarget;
  }
  if (target == null) return HabitField.target;
  if (kind == HabitKind.limit) return minimalTarget == null ? null : HabitField.minimalTarget;
  if (target <= 0) return HabitField.target;
  if (minimalTarget != null && (minimalTarget <= 0 || minimalTarget >= target)) return HabitField.minimalTarget;
  return null;
}
