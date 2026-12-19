/// Local dates, `YYYY-MM-DD` in the person's own time zone. A habit or a meal belongs to a day as
/// the person lived it. Arithmetic goes through UTC, where every day has 24 hours, so the change
/// of the clocks does not touch it. The same as packages/shared/src/dates.ts.
library;

import 'package:timezone/timezone.dart' as tz;

typedef LocalDate = String;

/// One number of a day.
typedef DayValue = ({LocalDate date, double value});

DateTime toUtc(LocalDate date) => DateTime.utc(int.parse(date.substring(0, 4)), int.parse(date.substring(5, 7)), int.parse(date.substring(8, 10)));

String _two(int value) => value.toString().padLeft(2, '0');

LocalDate dateOf(DateTime date) => '${date.year.toString().padLeft(4, '0')}-${_two(date.month)}-${_two(date.day)}';

LocalDate addDays(LocalDate date, int days) => dateOf(toUtc(date).add(Duration(days: days)));

/// Whole days from [from] to [to]; negative when [to] is earlier.
int diffDays(LocalDate from, LocalDate to) => toUtc(to).difference(toUtc(from)).inDays;

/// ISO weekday: 1 = Monday ... 7 = Sunday.
int isoWeekday(LocalDate date) => toUtc(date).weekday;

/// The Monday of the week the date falls in.
LocalDate startOfIsoWeek(LocalDate date) => addDays(date, 1 - isoWeekday(date));

/// Days are text in a form that sorts by itself.
extension DateOrder on LocalDate {
  bool operator <(LocalDate other) => compareTo(other) < 0;
  bool operator >(LocalDate other) => compareTo(other) > 0;
  bool operator <=(LocalDate other) => compareTo(other) <= 0;
  bool operator >=(LocalDate other) => compareTo(other) >= 0;
}

tz.Location zoneNamed(String name) {
  try {
    return tz.getLocation(name);
  } on tz.LocationNotFoundException {
    return tz.UTC;
  }
}

/// The day a moment belongs to for a person in [timeZone] whose day starts at [dayStartHour].
LocalDate localDateAt(DateTime instant, String timeZone, [int dayStartHour = 0]) =>
    dateOf(tz.TZDateTime.from(instant.toUtc().subtract(Duration(hours: dayStartHour)), zoneNamed(timeZone)));

/// The moment [time] (`HH:MM`) comes on a calendar day in [zone].
DateTime momentOf(LocalDate date, String time, tz.Location zone) =>
    tz.TZDateTime(zone, toUtc(date).year, toUtc(date).month, toUtc(date).day, int.parse(time.substring(0, 2)), int.parse(time.substring(3, 5))).toUtc();

/// The hour and minute a clock in [zone] shows at [moment], `HH:MM`.
String clockIn(tz.Location zone, DateTime moment) {
  final there = tz.TZDateTime.from(moment, zone);
  return '${_two(there.hour)}:${_two(there.minute)}';
}

int daysInMonth(int year, int month) => DateTime.utc(year, month + 1, 0).day;

/// Whole years between a date of birth and a day.
int ageOn(LocalDate birthDate, LocalDate today) {
  final (born, now) = (toUtc(birthDate), toUtc(today));
  final before = now.month < born.month || (now.month == born.month && now.day < born.day);
  return now.year - born.year - (before ? 1 : 0);
}

/// The days of a month as the calendar shows it: whole weeks, Monday first, with the days around the month.
List<List<LocalDate>> monthGrid(LocalDate month) {
  final first = '${month.substring(0, 7)}-01';
  final last = '${month.substring(0, 8)}${_two(daysInMonth(int.parse(month.substring(0, 4)), int.parse(month.substring(5, 7))))}';
  return [for (var monday = startOfIsoWeek(first); monday <= last; monday = addDays(monday, 7)) List.generate(7, (day) => addDays(monday, day))];
}

/// The first day of the month [by] months away from the one [month] lies in.
LocalDate shiftMonth(LocalDate month, int by) {
  final index = int.parse(month.substring(0, 4)) * 12 + int.parse(month.substring(5, 7)) - 1 + by;
  return '${(index ~/ 12).toString().padLeft(4, '0')}-${_two(index % 12 + 1)}-01';
}

/// The Monday the map of the last year begins on: 53 whole weeks up to the week of [today].
LocalDate yearStart(LocalDate today) => addDays(startOfIsoWeek(today), -7 * 52);
