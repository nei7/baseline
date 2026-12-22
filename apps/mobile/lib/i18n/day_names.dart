/// Days and moments in words.
library;

import 'package:intl/intl.dart';
import 'package:timezone/timezone.dart' as tz;

import '../domain/dates.dart';
import 'texts.dart';

/// `17 grudnia`
String dayMonth(LocalDate date) => DateFormat.MMMMd('pl').format(toUtc(date));

/// `17 gru`
String dayMonthShort(LocalDate date) => DateFormat.MMMd('pl').format(toUtc(date));

/// `17 gru 2026`
String dayMonthYearShort(LocalDate date) => DateFormat.yMMMd('pl').format(toUtc(date));

/// `17 grudnia 2026`
String dayMonthYear(LocalDate date) => DateFormat.yMMMMd('pl').format(toUtc(date));

/// `czwartek, 17 grudnia`, and with [today] given also the year of a day from another one.
String weekdayDayMonth(LocalDate date, {LocalDate? today}) =>
    (_sameYear(date, today) ? DateFormat.MMMMEEEEd('pl') : DateFormat.yMMMMEEEEd('pl')).format(toUtc(date));

/// `czw., 17 gru`, and with [today] given also the year of a day from another one.
String weekdayDayMonthShort(LocalDate date, {LocalDate? today}) =>
    (_sameYear(date, today) ? DateFormat.MMMEd('pl') : DateFormat.yMMMEd('pl')).format(toUtc(date));

bool _sameYear(LocalDate date, LocalDate? today) => today == null || date.substring(0, 4) == today.substring(0, 4);

/// `czw., 17 grudnia 2026`
String weekdayDayMonthYear(LocalDate date) => DateFormat('EEE, d MMMM y', 'pl').format(toUtc(date));

/// `gru 2026`
String monthYearShort(LocalDate date) => DateFormat.yMMM('pl').format(toUtc(date));

/// `grudzień 2026`
String monthYear(LocalDate date) => DateFormat('LLLL y', 'pl').format(toUtc(date));

String capitalised(String text) => text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);

/// `17:05` in the time zone of the person.
String clockTime(String instant, String timeZone) => DateFormat.Hm('pl').format(tz.TZDateTime.from(DateTime.parse(instant), zoneNamed(timeZone)));

/// `dziś o 07:15`, `wczoraj o 22:40`, `16 grudnia o 07:15`, in the time zone of the person.
String momentText(String instant, String timeZone, [DateTime? now]) {
  final (day, today) = (localDateAt(DateTime.parse(instant), timeZone), localDateAt(now ?? DateTime.now(), timeZone));
  final time = clockTime(instant, timeZone);
  if (day == today) return t('moment.today', {'time': time});
  if (day == addDays(today, -1)) return t('moment.yesterday', {'time': time});
  return t('moment.day', {'day': dayMonth(day), 'time': time});
}
