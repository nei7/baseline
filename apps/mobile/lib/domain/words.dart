/// Numbers and counts in Polish, as they are typed and as they are shown.
library;

import 'package:intl/intl.dart';

/// Reads a number the way a person in Poland types it: a comma or a dot, spaces between
/// thousands. null for an empty field, NaN for text that is not a number, so a form can tell
/// "nothing entered" from "entered wrongly".
double? parseDecimal(String? input) {
  final text = (input ?? '').replaceAll(RegExp(r'\s'), '').replaceFirst(',', '.');
  if (text.isEmpty) return null;
  if (!RegExp(r'^[+-]?(\d+\.?\d*|\.\d+)$').hasMatch(text)) return double.nan;
  return double.parse(text.endsWith('.') ? '${text}0' : text);
}

/// A number as text: a comma as the separator, no trailing zeros. Rounds the number as it is
/// written (1.005 is 1,01), not as the computer holds it.
String formatDecimal(num? value, [int maxFractionDigits = 2]) {
  if (value == null || value.isNaN) return '';
  final text = value.abs().toString();
  final negative = value.isNegative;
  if (text.contains('e')) return value.toStringAsFixed(maxFractionDigits).replaceAll('.', ',');
  final [whole, ...rest] = text.split('.');
  final fraction = rest.isEmpty ? '' : rest.first;
  var digits = whole + fraction.padRight(maxFractionDigits, '0').substring(0, maxFractionDigits);
  if (fraction.length > maxFractionDigits && fraction.codeUnitAt(maxFractionDigits) >= 0x35) {
    digits = (BigInt.parse(digits) + BigInt.one).toString().padLeft(digits.length, '0');
  }
  final split = digits.length - maxFractionDigits;
  final shown = digits.substring(split).replaceFirst(RegExp(r'0+$'), '');
  return '${negative ? '-' : ''}${digits.substring(0, split)}${shown.isEmpty ? '' : ',$shown'}';
}

/// An amount of a vitamin or a mineral: three figures or so, whatever the unit.
String formatNutrient(double value) => formatDecimal(
  value,
  value >= 100
      ? 0
      : value >= 10
      ? 1
      : 2,
);

/// Which form of a Polish message to use for a number: 1 trening, 2 treningi, 5 treningów, and a
/// fourth one, where there is one, for parts of a whole.
int polishPlural(num choice, int forms) {
  if (forms == 4 && choice != choice.truncate()) return 3;
  final count = choice.truncate().abs();
  if (forms < 3) return count == 1 ? 0 : (forms - 1 < 1 ? forms - 1 : 1);
  if (count == 1) return 0;
  final (digit, two) = (count % 10, count % 100);
  return digit >= 2 && digit <= 4 && !(two >= 12 && two <= 14) ? 1 : 2;
}

/// ISO weekday (1 = Monday) as a short name. 2026-12-14 is a Monday.
String weekdayShort(int day) => DateFormat.E('pl').format(DateTime.utc(2026, 12, 13 + day));

/// ISO weekday (1 = Monday) as its full name.
String weekdayLong(int day) => DateFormat.EEEE('pl').format(DateTime.utc(2026, 12, 13 + day));

/// `45 min`, `1 h`, `1 h 30 min`.
String formatMinutes(int minutes) {
  final (hours, rest) = (minutes ~/ 60, minutes % 60);
  if (hours == 0) return '$rest min';
  return rest == 0 ? '$hours h' : '$hours h $rest min';
}

/// Minutes and seconds of a timer: "1:05".
String formatClock(num totalSeconds) {
  final seconds = totalSeconds < 0 ? 0 : (totalSeconds + 0.5).floor();
  final (hours, minutes) = (seconds ~/ 3600, seconds % 3600 ~/ 60);
  final rest = (seconds % 60).toString().padLeft(2, '0');
  return hours > 0 ? '$hours:${minutes.toString().padLeft(2, '0')}:$rest' : '$minutes:$rest';
}
