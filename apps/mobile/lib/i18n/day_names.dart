/// Days and moments in words.
library;

import 'package:intl/intl.dart';
import 'package:timezone/timezone.dart' as tz;

import '../domain/dates.dart';

/// `17 grudnia`
String dayMonth(LocalDate date) => DateFormat.MMMMd('pl').format(toUtc(date));

/// `17 gru`
String dayMonthShort(LocalDate date) => DateFormat.MMMd('pl').format(toUtc(date));

/// `17 grudnia 2026`
String dayMonthYear(LocalDate date) => DateFormat.yMMMMd('pl').format(toUtc(date));

/// `czwartek, 17 grudnia`
String weekdayDayMonth(LocalDate date) => DateFormat.MMMMEEEEd('pl').format(toUtc(date));

/// `czw., 17 gru`
String weekdayDayMonthShort(LocalDate date) => DateFormat.MMMEd('pl').format(toUtc(date));

/// `czw., 17 grudnia 2026`
String weekdayDayMonthYear(LocalDate date) => DateFormat('EEE, d MMMM y', 'pl').format(toUtc(date));

/// `grudzień 2026`
String monthYear(LocalDate date) => DateFormat('LLLL y', 'pl').format(toUtc(date));

String capitalised(String text) => text.isEmpty ? text : text[0].toUpperCase() + text.substring(1);

/// `17:05` in the time zone of the person.
String clockTime(String instant, String timeZone) => DateFormat.Hm('pl').format(tz.TZDateTime.from(DateTime.parse(instant), zoneNamed(timeZone)));
