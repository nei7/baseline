/// A week in words and its numbers as the page shows them. The same as the second half of
/// apps/web/app/utils/week.ts. What that file says of the phone and of coding is compared with it
/// case by case.
library;

import '../../api/schema.g.dart';
import '../../domain/dates.dart';
import '../../domain/words.dart';
import '../../i18n/day_names.dart';

/// `14–20 grudnia`, `30 listopada – 6 grudnia`. The year is said when the week does not end in this
/// one; one that lies across two years names both.
String weekText(LocalDate monday, LocalDate today) {
  final sunday = addDays(monday, 6);
  if (monday.substring(0, 4) != sunday.substring(0, 4)) return '${dayMonthYear(monday)} – ${dayMonthYear(sunday)}';
  final end = sunday.substring(0, 4) == today.substring(0, 4) ? dayMonth(sunday) : dayMonthYear(sunday);
  return monday.substring(5, 7) == sunday.substring(5, 7) ? '${toUtc(monday).day}–$end' : '${dayMonth(monday)} – $end';
}

/// What a number is set against: the person's own target, what is usual for them, or how fast it changes.
enum AsideKind { target, usual, rate }

/// A number of a week as the page shows it. All of it is counted by the app.
class WeekNumber {
  const WeekNumber(this.key, this.value, {this.aside, this.before});

  /// Which number it is: the page has a name for each.
  final String key;
  final String value;
  final ({AsideKind kind, String value})? aside;

  /// The same number of the week before; null when that week had none.
  final String? before;
}

/// Between a number and its unit, so that a line never ends with the number and begins with the unit.
const _tie = '\u00A0';

String _whole(num value) => formatDecimal(value, 0);
String Function(num value) _withUnit(String unit, [int digits = 0]) =>
    (value) => '${formatDecimal(value, digits)}$_tie$unit';
final _kcal = _withUnit('kcal');
final _grams = _withUnit('g');
final _kilograms = _withUnit('kg', 1);
final _hours = _withUnit('h', 1);
String _ofFive(num value) => '${formatDecimal(value, 1)}$_tie/${_tie}5';

/// A change with its sign, and a real minus.
String _signed(num value, int digits) =>
    '${value > 0
        ? '+'
        : value < 0
        ? '−'
        : ''}${formatDecimal(value.abs(), digits)}';

/// `6,5–8 h`; one value when both ends read the same.
String hoursRange(UsualHours usual) {
  final (from, to) = (formatDecimal(usual.low, 1), formatDecimal(usual.high, 1));
  return from == to ? '$from${_tie}h' : '$from–$to${_tie}h';
}

/// A number as it stands in a text put together in TypeScript: a whole one without a fraction.
String _plain(num value) => value == value.truncate() ? '${value.toInt()}' : '$value';

/// `1 h 30 min`, with no place for a line to break in it. The server sends whole minutes; a part of
/// one would be written as formatMinutes of the web app writes it.
String _minutes(num value) {
  final (hours, rest) = ((value / 60).floor(), value % 60);
  final text = hours == 0
      ? '${_plain(rest)} min'
      : rest == 0
      ? '$hours h'
      : '$hours h ${_plain(rest)} min';
  return text.replaceAll(' ', _tie);
}

/// `45 min – 1 h 25 min`; one value when both ends read the same. A line may break at the dash and nowhere else.
String minutesRange(WeekTimeRange usual) {
  final (from, to) = (_minutes(usual.low), _minutes(usual.high));
  return from == to ? from : '$from – $to';
}

/// The two things the part of a week about time is made of. They are no areas of a review: those are
/// a closed list an older app reads.
enum WeekHalf { screen, coding }

/// Those of the two a week has numbers of. None in a review written before the app knew of them, by
/// a server from before, or of a week the assistant may read neither in: then the page has no such part.
List<WeekHalf> halvesOf(WeekFacts facts) => [if (facts.time?.screen != null) WeekHalf.screen, if (facts.time?.coding != null) WeekHalf.coding];

/// The numbers of the phone and of coding in a week: minutes a day next to what is usual for the
/// person and to the week before, and nothing more. `weekNumbers(facts, 'time')` of the web app.
List<WeekNumber> weekTimeNumbers(WeekFacts facts) {
  final (screen, coding) = (facts.time?.screen, facts.time?.coding);
  final list = <WeekNumber>[];
  void add(String key, num? value, String Function(num value) text, {num? earlier, WeekTimeRange? usual}) {
    if (value == null) return;
    final aside = usual == null ? null : (kind: AsideKind.usual, value: minutesRange(usual));
    list.add(WeekNumber(key, text(value), aside: aside, before: earlier == null ? null : text(earlier)));
  }

  add('screenPerDay', screen?.perDayMin, _minutes, earlier: screen?.beforePerDayMin, usual: screen?.usual);
  add('unlocksPerDay', screen?.unlocksPerDay, _whole);
  add('screenDays', screen?.days, _whole);
  add('codingPerDay', coding?.perDayMin, _minutes, earlier: coding?.beforePerDayMin, usual: coding?.usual);
  add('codingTotal', coding?.minutes, _minutes);
  add('focus', coding?.focusMin, _minutes);
  add('codingDays', coding?.days, _whole);
  return list;
}

/// The numbers of one part of a week, each next to the same number of the week before where that
/// week has it. Nothing here compares or grades: two numbers stand side by side, and that is all.
List<WeekNumber> weekNumbers(WeekFacts facts, WeekArea area) {
  final before = facts.before;
  final list = <WeekNumber>[];
  void add<Value extends Object>(String key, Value? value, String Function(Value value) text, {Value? earlier, ({AsideKind kind, String value})? aside}) {
    if (value == null) return;
    list.add(WeekNumber(key, text(value), aside: aside, before: earlier == null ? null : text(earlier)));
  }

  ({AsideKind kind, String value})? target(num? value, String Function(num value) text) => value == null ? null : (kind: AsideKind.target, value: text(value));

  switch (area) {
    case WeekArea.habits:
      // A week in which nothing was expected of any habit has no share to show.
      String? share(int? kept, int? expected) => kept != null && expected != null && expected > 0 ? '$kept$_tie/$_tie$expected' : null;
      add<String>('habits', share(facts.habits?.kept, facts.habits?.expected), (text) => text, earlier: share(before?.habits?.kept, before?.habits?.expected));
    case WeekArea.plan:
      add<num>('tasksDone', facts.tasks?.done, _whole, earlier: before?.tasks?.done);
      add<num>('tasksOpen', facts.tasks?.open, _whole, earlier: before?.tasks?.open);
    case WeekArea.training:
      final training = facts.training;
      add<num>('workouts', training?.workouts, _whole, earlier: before?.training?.workouts);
      add<num>('sets', training?.sets, _whole, earlier: before?.training?.sets);
      add<num>('volume', training?.volumeKg, _withUnit('kg'), earlier: before?.training?.volumeKg);
      // No records is not a number worth a place: a week is not measured by them.
      if (training != null && training.records > 0) add<num>('records', training.records, _whole);
    case WeekArea.nutrition:
      final food = facts.nutrition;
      add<num>('foodDays', food?.days.length, _whole, earlier: before?.nutrition?.days);
      add<num>('kcal', food?.kcal, _kcal, earlier: before?.nutrition?.kcal, aside: target(food?.targetKcal, _kcal));
      add<num>('protein', food?.proteinG, _grams, earlier: before?.nutrition?.proteinG, aside: target(food?.targetProteinG, _grams));
      final rate = facts.weight?.perWeekKg;
      add<num>(
        'weight',
        facts.weight?.trendKg,
        _kilograms,
        earlier: before?.weight?.trendKg,
        aside: rate == null ? null : (kind: AsideKind.rate, value: '${_signed(rate, 2)}${_tie}kg'),
      );
    case WeekArea.sleep:
      final usual = facts.sleep?.usual;
      add<num>(
        'sleepHours',
        facts.sleep?.hours,
        _hours,
        earlier: before?.sleep?.hours,
        aside: usual == null ? null : (kind: AsideKind.usual, value: hoursRange(usual)),
      );
      add<num>('nights', facts.sleep?.nights.length, _whole, earlier: before?.sleep?.nights);
    case WeekArea.movement:
      add<num>('steps', facts.steps?.perDay, _whole, earlier: before?.steps?.perDay);
      add<num>('stepDays', facts.steps?.days.length, _whole, earlier: before?.steps?.days);
    case WeekArea.mood:
      final mood = facts.mood;
      add<num>('mood', mood?.mood, _ofFive, earlier: before?.mood?.mood);
      add<num>('energy', mood?.energy, _ofFive, earlier: before?.mood?.energy);
      add<num>('tension', mood?.stress, _ofFive, earlier: before?.mood?.stress);
      add<num>('typedSleep', mood?.sleepHours, _hours, earlier: before?.mood?.sleepHours);
      add<num>('checkins', mood?.days.length, _whole, earlier: before?.mood?.checkins);
      add<num>('journal', facts.journal?.entries, _whole, earlier: before?.journal?.entries);
  }
  return list;
}
