/// Arithmetic and order the way the TypeScript side does them, where Dart differs. Small things,
/// but with them the two sides of the app give the same number.
library;

import 'package:collection/collection.dart';

/// Rounds halves up, like Math.round. Dart rounds them away from zero.
double jsRound(double value) {
  final floor = value.floorToDouble();
  return value - floor >= 0.5 ? floor + 1 : floor;
}

/// Sorts a copy. Unlike List.sort it keeps the order of equal items.
List<T> sortedBy<T>(Iterable<T> items, int Function(T a, T b) compare) {
  final copy = [...items];
  mergeSort(copy, compare: compare);
  return copy;
}

T clampNum<T extends num>(T value, T low, T high) => value < low
    ? low
    : value > high
    ? high
    : value;

const Map<String, String> _letters = {
  'à': 'a', 'á': 'a', 'â': 'a', 'ã': 'a', 'ä': 'a', 'å': 'a', 'ā': 'a', 'ă': 'a', 'ą': 'a', //
  'ç': 'c', 'ć': 'c', 'č': 'c', 'ď': 'd', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e', 'ē': 'e', 'ę': 'e', 'ě': 'e', //
  'ğ': 'g', 'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ī': 'i', 'ľ': 'l', 'ĺ': 'l', 'ł': 'l', 'ñ': 'n', 'ń': 'n', 'ň': 'n', //
  'ò': 'o', 'ó': 'o', 'ô': 'o', 'õ': 'o', 'ö': 'o', 'ō': 'o', 'ő': 'o', 'ŕ': 'r', 'ř': 'r', 'ś': 's', 'š': 's', 'ş': 's', 'ș': 's', //
  'ť': 't', 'ţ': 't', 'ț': 't', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u', 'ū': 'u', 'ů': 'u', 'ű': 'u', 'ý': 'y', 'ÿ': 'y', 'ź': 'z', 'ż': 'z', 'ž': 'z',
};
final _marked = RegExp('[${_letters.keys.join()}]');
final _marks = RegExp(r'\p{Diacritic}', unicode: true);

/// Lower case and without diacritics, so "sciaganie" finds "Ściąganie".
String plainText(String text) => text.toLowerCase().replaceAllMapped(_marked, (match) => _letters[match[0]]!).replaceAll(_marks, '');

/// The order of two names already made plain: punctuation, then digits, then letters.
int compareNames(String a, String b) {
  int weight(int unit) => unit >= 0x61 && unit <= 0x7a
      ? 2000 + unit
      : unit >= 0x30 && unit <= 0x39
      ? 1000 + unit
      : unit > 0x7f
      ? 4000 + unit
      : _punctuation.indexOf(String.fromCharCode(unit));
  for (var index = 0; index < a.length && index < b.length; index++) {
    final difference = weight(a.codeUnitAt(index)) - weight(b.codeUnitAt(index));
    if (difference != 0) return difference;
  }
  return a.length - b.length;
}

const _punctuation = ' _-,;:!?.\'"()[]{}@*/\\&#%`^+<=>|~\$';
