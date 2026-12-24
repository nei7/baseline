/// The week of a review: which one an address stands for, up to which day it counts, which of its
/// parts have numbers, and when the server writes one by itself. The same rules as
/// packages/shared/src/domain/weeks.ts, compared with it case by case; the moments at which the
/// phone looks whether a review is written are its own.
library;

import '../api/schema.g.dart';
import 'dates.dart';
import 'notices.dart';
import 'planner.dart';

final _day = RegExp(r'^\d{4}-\d{2}-\d{2}$');

bool _isDay(String text) => _day.hasMatch(text) && dateOf(toUtc(text)) == text;

/// The Monday an address of a week stands for: that of the week the day in it belongs to. Anything
/// that is not a day, and a week that has not begun, stand for the week that is going on.
LocalDate weekAt(String? address, LocalDate today) {
  final current = startOfIsoWeek(today);
  if (address == null || !_isDay(address)) return current;
  final monday = startOfIsoWeek(address);
  return monday > current ? current : monday;
}

/// Up to which day a review of a week is asked for: today while the week goes on, its Sunday once it is over.
LocalDate countedTo(LocalDate monday, LocalDate today) {
  final sunday = addDays(monday, 6);
  return sunday < today ? sunday : today;
}

/// The parts of a week that have numbers, in the order of the page. The server keeps a paragraph
/// of the model by the same rule, so a paragraph never stands without numbers above it.
List<WeekArea> areasOf(WeekFacts facts) => [
  for (final area in WeekArea.values)
    if (switch (area) {
      WeekArea.habits => facts.habits != null,
      WeekArea.plan => facts.tasks != null,
      WeekArea.training => facts.training != null,
      WeekArea.nutrition => facts.nutrition != null || facts.weight != null,
      WeekArea.sleep => facts.sleep != null,
      WeekArea.movement => facts.steps != null,
      WeekArea.mood => facts.mood != null || facts.journal != null,
    })
      area,
];

/// A value for each of the seven days from the Monday on; null for a day without one, and for a day
/// that has a row but not this value.
List<num?> byDay<Row>(LocalDate monday, List<Row> rows, {required LocalDate Function(Row row) date, required num? Function(Row row) value}) => [
  for (var day = 0; day < 7; day++) rows.where((row) => date(row) == addDays(monday, day)).map(value).firstOrNull,
];

const _monday = 1;
const _tuesday = 2;

/// The Monday of the week whose review the server writes by itself at this moment, or null: on
/// Monday from [time] on the person's own clock, and all of Tuesday, which makes up for a Monday the
/// server was down. The day is the person's own: an hour before it starts belongs to the day before.
LocalDate? weekDue(DateTime now, {required String timeZone, required int dayStartHour, required String time}) {
  final today = localDateAt(now, timeZone, dayStartHour);
  final weekday = isoWeekday(today);
  final isTime = weekday == _tuesday || (weekday == _monday && intoDay(clockIn(zoneNamed(timeZone), now), dayStartHour) >= intoDay(time, dayStartHour));
  return isTime ? addDays(startOfIsoWeek(today), -7) : null;
}

/// How long after the hour the server begins at the phone looks whether the review is there. The
/// server tries up to three times, an hour apart.
const readyAfter = [Duration(minutes: 5), Duration(minutes: 65), Duration(minutes: 125)];

/// The moment the server begins to write by itself in the week of [monday]: [time] of that Monday on
/// the person's own clock. An hour before the day starts belongs to the Monday that began the day
/// before on the calendar.
DateTime reviewHour(LocalDate monday, {required String timeZone, required int dayStartHour, required String time}) =>
    momentOf(addDays(monday, minutesOf(time) < dayStartHour * 60 ? 1 : 0), time, zoneNamed(timeZone));

/// The moments from [now] on at which to look whether the review of the week before is written: on
/// the Monday that is going on, and on the one after it.
List<DateTime> readyChecks(DateTime now, {required String timeZone, required int dayStartHour, required String time}) {
  final monday = startOfIsoWeek(localDateAt(now, timeZone, dayStartHour));
  return [
    for (final week in [monday, addDays(monday, 7)])
      for (final after in readyAfter)
        if (reviewHour(week, timeZone: timeZone, dayStartHour: dayStartHour, time: time).add(after) case final at when at.isAfter(now)) at,
  ];
}
