/// Which reminders are due in the days ahead. The phone plans them itself, with the rules the
/// server has for the browsers (isWorthIt in apps/api/src/reminders/service.ts).
library;

import 'package:timezone/timezone.dart' as tz;

import '../api/schema.g.dart';
import 'dates.dart';
import 'planner.dart';

/// plan     in the morning, when the day has something in the plan
/// workout  on a day the active plan has a workout for, when none was done yet
/// checkin  in the evening, when the day has no check-in yet
enum ReminderKind { plan, workout, checkin }

/// How many days are planned ahead. Somebody who does not open the app for longer is left in peace.
const reminderDays = 7;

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
  const KnownDays({this.items = const [], this.program, this.trained = const {}, this.checkedIn = const {}});
  final List<PlannerItem> items;
  final Program? program;

  /// Days with a finished workout, and days with a check-in.
  final Set<LocalDate> trained;
  final Set<LocalDate> checkedIn;

  /// Whether there is anything to be reminded of. An empty plan or a check-in already done stays quiet.
  bool isWorthIt(ReminderKind kind, LocalDate date) => switch (kind) {
    ReminderKind.checkin => !checkedIn.contains(date),
    ReminderKind.workout => !trained.contains(date) && (program?.days.any((day) => day.weekdays.contains(isoWeekday(date))) ?? false),
    ReminderKind.plan => dayPlan(items, date).any((found) => found.item.kind == PlannerKind.event || isOpenTask(found.item)),
  };
}

typedef DueReminder = ({ReminderKind kind, LocalDate date, DateTime at});

/// The reminders of the next [reminderDays] days, by the person's own clock: 20:30 stays 20:30
/// when the clocks change. The day one belongs to follows the hour the person's day starts at.
List<DueReminder> dueReminders(ReminderSettings settings, KnownDays known, {required DateTime now, required String timeZone, required int dayStartHour}) {
  final zone = zoneNamed(timeZone);
  final today = localDateAt(now, timeZone);
  final until = now.add(const Duration(days: reminderDays));
  return [
    for (final kind in ReminderKind.values)
      if (settings.timeOf(kind) case final time?)
        for (var ahead = 0; ahead <= reminderDays; ahead++)
          if (_moment(addDays(today, ahead), time, zone) case final at when at.isAfter(now) && !at.isAfter(until))
            if (localDateAt(at, timeZone, dayStartHour) case final date when known.isWorthIt(kind, date)) (kind: kind, date: date, at: at),
  ];
}

DateTime _moment(LocalDate date, String time, tz.Location zone) {
  final day = toUtc(date);
  final minutes = minutesOf(time);
  return tz.TZDateTime(zone, day.year, day.month, day.day, minutes ~/ 60, minutes % 60).toUtc();
}
