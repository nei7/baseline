/// A rule of a habit, and what it counted, in words. Nothing here is Polish: every function gives
/// back the key of a text with what goes into it, and the screen asks `t()`. The same as
/// apps/web/app/utils/habit-rule-text.ts, and it has to come to the same keys.
library;

import '../api/schema.g.dart';
import 'basics.dart';
import 'habit_rules.dart';
import 'words.dart';

/// A text of pl.json: its key, what goes into it (other such texts among it), and the number that picks its form.
class Words {
  const Words(this.key, {this.named, this.count});
  final String key;

  /// By name: a `String`, or other [Words].
  final Map<String, Object>? named;
  final num? count;

  Json toJson() => {
    'key': key,
    if (named != null) 'named': {for (final MapEntry(key: name, :value) in named!.entries) name: value is Words ? value.toJson() : value},
    'count': ?count,
  };
}

typedef Translate = String Function(String key, [Map<String, Object?> named, num? count]);

/// The words as a sentence: what goes into a text is said first.
String wordsText(Words words, Translate t) {
  final named = {
    for (final MapEntry(key: name, :value) in (words.named ?? const <String, Object>{}).entries) name: value is Words ? wordsText(value, t) : value,
  };
  return words.count == null ? t(words.key, named) : t(words.key, named, words.count);
}

/// The habit as far as its rule needs it: an amount has its threshold in the target.
typedef Ruled = ({HabitKind kind, double? target, HabitRule? rule});

Ruled ruledOf(Habit habit) => (kind: habit.kind, target: habit.target, rule: habit.rule);

/// As many names are said in full; the rest is counted.
const _namesSaid = 3;

String _hourText(int hour) => '$hour:00';

/// Minutes as `45 min`, `1 h`, `1 h 30 min`. A fraction of a minute, which only a threshold can have, is said as it is.
String _minutesText(num minutes) => minutes == minutes.truncate() ? formatMinutes(minutes.toInt()) : '${formatDecimal(minutes)} min';

/// A number in the unit of its source, as it is written next to another: `2 h`, `7 h 30 min`, `100 g`, `8000`.
String ruleAmountText(RuleUnit unit, double value) => switch (unit) {
  RuleUnit.minutes => _minutesText(value),
  RuleUnit.hours => _minutesText(jsRound(value * 60)),
  RuleUnit.grams => '${formatDecimal(value)} g',
  _ => formatDecimal(value),
};

/// An end of the range the number of a day mostly lay in. It falls between the numbers of two days,
/// so it is said as roughly as a day is counted: whole, and sleep to the minute.
String ruleUsualText(RuleUnit unit, double value) => ruleAmountText(unit, unit == RuleUnit.hours ? value : jsRound(value));

/// What a source is counted in, as the end of a key under habits.rule.units. A thing counted in
/// times has its own name there ("treningi"), and what is so or is not on a day adds up to days.
String ruleUnitOf(String name, HabitSource of) => switch (of.unit) {
  RuleUnit.times => name,
  RuleUnit.yes => 'days',
  final unit => unit.name,
};

/// How much a condition asks for: its own threshold, or for a habit with an amount the target of the habit.
({RuleLimit limit, double amount})? _askedOf(Ruled habit, HabitCondition condition) {
  if (habit.kind == HabitKind.boolean) {
    if (condition.most != null) return (limit: RuleLimit.most, amount: condition.most!);
    return condition.least == null ? null : (limit: RuleLimit.least, amount: condition.least!);
  }
  return habit.target == null ? null : (limit: habit.kind == HabitKind.limit ? RuleLimit.most : RuleLimit.least, amount: habit.target!);
}

/// A condition this version of the app can read: a source it knows, next to sleep on a side it knows.
bool _isKnown(RuleTable table, HabitCondition condition) =>
    table.sourceOf(condition.of) != null && (condition.near == null || nearSides.contains(condition.near));

/// Whether this version of the app can read every condition of a rule. One it cannot read is shown as it is and never changed here.
bool readsRule(RuleTable table, HabitRule rule) => rule.all.every((condition) => _isKnown(table, condition));

/// What is counted, with the apps, projects or kinds of entries it is narrowed to.
Words _subjectOf(RuleTable table, HabitCondition condition, HabitSource of, Map<String, String> apps) {
  final what = Words('habits.rule.subjects.${condition.of}');
  final only = condition.only;
  if (only == null || only.isEmpty) return what;
  final all = [
    for (final id in only)
      switch (of.only) {
        RuleOnly.journal => table.journal[id] ?? id,
        // An app nobody has named here is said by its id.
        RuleOnly.apps => apps[id] ?? id,
        _ => id,
      },
  ];
  final said = all.take(_namesSaid).join(', ');
  final more = all.length - _namesSaid;
  return Words(
    'habits.rule.words.only',
    named: {
      'what': what,
      'names': more > 0 ? Words('habits.rule.words.andMore', named: {'names': said, 'n': '$more'}) : said,
    },
  );
}

/// When it is counted. null: a night, which is one a day anyway.
Words? _whenOf(HabitCondition condition, HabitSource of, {required bool weekly}) {
  if (condition.near != null && condition.within != null) {
    final side = condition.near == 'waking' ? 'waking' : 'bedtime';
    return condition.within == 60 ? Words('habits.rule.when.${side}Hour') : Words('habits.rule.when.$side', named: {'time': _minutesText(condition.within!)});
  }
  if (condition.from != null && condition.to != null) {
    return Words(weekly ? 'habits.rule.when.hoursWeek' : 'habits.rule.when.hours', named: {'from': _hourText(condition.from!), 'to': _hourText(condition.to!)});
  }
  if (weekly) return const Words('habits.rule.when.week');
  return of.part == 'sleep' ? null : const Words('habits.rule.when.day');
}

/// A number with the thing it counts, where that reads better than a bare number: "3 treningi", "1 wpis", "5 dni".
Object _amountOf(String name, HabitSource of, double value) => of.unit != RuleUnit.times && of.unit != RuleUnit.yes
    ? ruleAmountText(of.unit, value)
    : Words('habits.rule.amounts.${ruleUnitOf(name, of)}', named: {'n': formatDecimal(value)}, count: value);

Words _conditionWords(RuleTable table, Ruled habit, HabitCondition condition, Map<String, String> apps, {required bool weekly}) {
  final of = table.sourceOf(condition.of);
  if (of == null || !_isKnown(table, condition)) return const Words('habits.rule.words.unknown');
  final what = _subjectOf(table, condition, of, apps);
  // What is so or is not on a day has no number to say.
  if (of.unit == RuleUnit.yes && !weekly) return what;
  final asked = _askedOf(habit, condition);
  if (asked == null) {
    // An amount is asked up to its target, also before the target is typed. A yes/no condition without its number says only what it counts.
    return habit.kind == HabitKind.boolean
        ? what
        : Words('habits.rule.words.toTarget', named: {'what': what, 'limit': Words('habits.rule.limits.${habit.kind == HabitKind.limit ? 'most' : 'least'}')});
  }
  final amount = _amountOf(condition.of, of, asked.amount);
  final when = _whenOf(condition, of, weekly: weekly);
  // A number of workouts says by itself that it is the least: "3 treningi w tygodniu".
  if (condition.of == 'workouts' && asked.limit == RuleLimit.least && when != null) {
    return Words('habits.rule.words.count', named: {'amount': amount, 'when': when});
  }
  final limit = Words('habits.rule.limits.${asked.limit.name}');
  return when == null
      ? Words('habits.rule.words.asked', named: {'what': what, 'limit': limit, 'amount': amount})
      : Words('habits.rule.words.askedWhen', named: {'what': what, 'limit': limit, 'amount': amount, 'when': when});
}

/// The rule of a habit, a sentence for each condition: „Telefon: najwyżej 2 h dziennie”,
/// „Kodowanie: co najmniej 1 h między 6:00 a 12:00”, „3 treningi w tygodniu”. A condition of a later
/// version of the app is said to be one, and nothing more. No rule, no words. [apps] are the names
/// of apps by their ids.
List<Words> ruleWords(RuleTable table, Ruled habit, [Map<String, String> apps = const {}]) => [
  for (final condition in habit.rule?.all ?? const <HabitCondition>[]) _conditionWords(table, habit, condition, apps, weekly: habit.rule!.weekly),
];

/// The one number a rule asks for, when it has one condition with a number: where the line of a
/// chart goes. null with several conditions, and for what is so or is not on a day.
({RuleLimit limit, double amount, RuleUnit unit})? ruleThreshold(RuleTable table, Ruled habit) {
  final rule = habit.rule;
  if (rule == null || rule.all.length != 1) return null;
  final of = table.sourceOf(rule.all.single.of);
  if (of == null || (of.unit == RuleUnit.yes && !rule.weekly)) return null;
  final asked = _askedOf(habit, rule.all.single);
  return asked == null ? null : (limit: asked.limit, amount: asked.amount, unit: of.unit);
}

/// What a condition has nothing to go by without, as the end of a key: its part of the app, or
/// more exactly where the part does not say it. Of a day that is still going the energy is not
/// said yet; of one that is over it is missing only without a target.
String _lackOf(HabitCondition condition, HabitSource of, {required bool past}) {
  if (condition.near != null) return 'near';
  if (condition.of == 'focus_minutes') return 'focus';
  if (condition.of == 'energy_on_target') return past ? 'target' : 'energy';
  return of.part;
}

/// What the rule counted so far next to what it asks for, a line for each condition: „1 h 20 min z
/// najwyżej 2 h”, „2 z 3 w tym tygodniu”. With several conditions each line begins with what it
/// counts. Nothing recorded is said as that, never as a zero. A condition of a later version of
/// the app has no line. [past]: the day is not today, so "this week" would be wrong.
List<Words> countedWords(RuleTable table, Ruled habit, List<HabitCount>? parts, {bool past = false}) {
  final rule = habit.rule;
  if (rule == null || parts == null) return const [];
  final several = rule.all.length > 1;
  final lines = <Words>[];
  for (final (index, condition) in rule.all.indexed) {
    final of = table.sourceOf(condition.of);
    if (of == null || !_isKnown(table, condition) || index >= parts.length) continue;
    final part = parts[index];
    Words line;
    if (part.value == null) {
      line = Words('habits.rule.nothing.${_lackOf(condition, of, past: past)}');
    } else if (of.unit == RuleUnit.yes && !rule.weekly) {
      line = Words(
        part.value! >= 1
            ? 'habits.rule.counted.yes'
            : part.final_
            ? 'habits.rule.counted.no'
            : 'habits.rule.counted.notYet',
      );
    } else {
      final asked = _askedOf(habit, condition);
      if (asked == null) continue;
      final amount = ruleAmountText(of.unit, asked.amount);
      // A bare number at the end says what it is a number of.
      final named = switch (of.unit) {
        RuleUnit.steps => 'steps',
        RuleUnit.yes => 'days',
        _ => null,
      };
      line = Words(
        'habits.rule.counted.${asked.limit.name}',
        named: {
          'value': ruleAmountText(of.unit, part.value!),
          'asked': named == null ? amount : Words('habits.rule.counted.$named', named: {'n': amount}, count: asked.amount),
        },
      );
      if (rule.weekly) line = Words(past ? 'habits.rule.counted.weekThen' : 'habits.rule.counted.week', named: {'line': line});
    }
    lines.add(several ? Words('habits.rule.counted.named', named: {'what': Words('habits.rule.subjects.${condition.of}'), 'line': line}) : line);
  }
  return lines;
}

/// What the row of today says of a rule. The server keeps no count of a day on which no condition
/// had anything to go by, and then each condition says what it is missing: a row that said nothing
/// would look like a habit nobody counts.
List<Words> todayWords(RuleTable table, Ruled habit, HabitCounted? counted) => habit.rule == null
    ? const []
    : countedWords(table, habit, counted?.parts ?? [for (final _ in habit.rule!.all) const HabitCount(value: null, final_: false)]);

/// Whether the rule is still on its way to a verdict today: it has a number, the number can change,
/// and the day is neither kept nor past a limit. Only then do the row and the page say that the
/// count goes on.
bool stillCounting({required HabitCounted? counted, required HabitLog? log}) {
  if (counted == null || counted.final_ || !counted.parts.any((part) => part.value != null)) return false;
  return log == null || log.status == HabitLogStatus.partial;
}

/// What has to be recorded before a rule can be tried on days already lived, as the ends of keys
/// under habits.rule.preview.needs, each once: for the conditions that had nothing to go by on any
/// of the days.
List<String> ruleNeeds(RuleTable table, HabitRule rule, List<HabitTryDay> days) => {
  for (final (index, condition) in rule.all.indexed)
    if (table.sourceOf(condition.of) case final of?)
      if (_isKnown(table, condition) && !days.any((day) => index < day.parts.length && day.parts[index].value != null)) _lackOf(condition, of, past: true),
}.toList();

/// What has to be said next to a rule so that it is not misread, as the ends of keys under
/// habits.rule.notes, in the order they are said.
List<String> ruleNotes({required HabitKind kind, required HabitRule? rule}) => rule == null
    ? const []
    : [
        if (rule.weekly) 'weekly',
        if (rule.all.any(overMidnight)) 'overMidnight',
        if (rule.all.any((condition) => condition.near == 'bedtime')) 'bedtime',
        if (isAtMost(kind: kind, rule: rule)) 'atMost',
      ];
