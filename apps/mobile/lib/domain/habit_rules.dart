/// A habit kept by a rule: conditions over what the rest of the app records, so that nothing is
/// ticked twice. "At most 2 hours of the phone", "three workouts in a week".
///
/// The same as packages/shared/src/domain/habit-rules.ts, as far as the phone needs it: what a rule
/// may look like, for the form, and how it stands to the three things a habit could be kept by
/// before rules existed (`auto`). What a rule counts on a day only the server works out, and that
/// has no version here.
///
/// The table of sources is not written down here. It comes with the content of the app
/// (assets/content/content.json), which `pnpm mobile:sync` copies from the TypeScript side.
library;

import '../api/schema.g.dart';

/// Next to sleep: the minutes before falling asleep, or the minutes after waking up.
const nearSides = ['bedtime', 'waking'];

/// How many days back a rule is tried on before it is saved.
const tryDays = 28;

/// times    how many (workouts, entries, unlocks)
/// minutes  whole minutes
/// hours    hours, with a fraction
/// steps    steps
/// grams    grams
/// yes      it is so on a day or it is not; over a week, on how many days
enum RuleUnit { times, minutes, hours, steps, grams, yes }

/// What `only` picks among.
enum RuleOnly { apps, projects, journal }

/// A condition says at least or at most, one of the two.
enum RuleLimit { least, most }

/// What a number may be for one day, the step of the form and what it begins with.
typedef RuleAmount = ({double min, double max, double step, double start});

RuleAmount _amount(Json json) => (
  min: (json['min'] as num).toDouble(),
  max: (json['max'] as num).toDouble(),
  step: (json['step'] as num).toDouble(),
  start: (json['start'] as num).toDouble(),
);

/// One thing a rule can count, and what it allows.
class HabitSource {
  HabitSource.fromJson(Json json)
    : part = json['part'] as String,
      unit = RuleUnit.values.byName(json['unit'] as String),
      window = json['window'] as bool,
      only = json['only'] == null ? null : RuleOnly.values.byName(json['only'] as String),
      near = json['near'] as bool,
      weekly = json['weekly'] as bool,
      most = json['most'] as bool,
      amount = json['amount'] == null ? null : _amount(json['amount'] as Json);

  /// The part of the app it is recorded in: `training`, `sleep`, `journal`, `steps`, `screen`, `coding` or `food`.
  final String part;
  final RuleUnit unit;

  /// Two hours of the day can be named: only what lies between them counts.
  final bool window;

  /// What `only` picks among. null: there is nothing to pick.
  final RuleOnly? only;

  /// It can be counted next to sleep instead of between hours.
  final bool near;

  /// It adds up from Monday to Sunday.
  final bool weekly;

  /// "At most" can be asked of it. Where it cannot, less of it is never the point.
  final bool most;

  /// null: the source has no number.
  final RuleAmount? amount;
}

/// A beginning of a rule: a name and a rule of a yes/no habit, offered at the top of the form.
class HabitRulePreset {
  HabitRulePreset.fromJson(Json json)
    : id = json['id'] as String,
      name = (json['name'] as Json)['pl'] as String,
      rule = HabitRule.fromJson(json['rule'] as Json);
  final String id;
  final String name;
  final HabitRule rule;
}

/// Everything a rule can be made of: the sources in the order of the form, the numbers around
/// them, the rules the form offers to begin with, and the kinds of journal entries by their names.
class RuleTable {
  RuleTable.fromJson(Json json, {required this.journal})
    : sources = (json['sources'] as Json).map((name, source) => MapEntry(name, HabitSource.fromJson(source as Json))),
      nearWithin = _amount(json['nearWithin'] as Json),
      maxConditions = json['maxConditions'] as int,
      maxOnly = json['maxOnly'] as int,
      presets = [for (final preset in json['presets'] as List) HabitRulePreset.fromJson(preset as Json)],
      about = (json['about'] as Json).cast<String, Object?>();

  final Map<String, HabitSource> sources;

  /// How many minutes next to sleep a condition can look at, and what the form begins with.
  final RuleAmount nearWithin;

  /// The most conditions in one rule.
  final int maxConditions;

  /// The most apps, projects or kinds of entries one condition can name.
  final int maxOnly;
  final List<HabitRulePreset> presets;

  /// The numbers that go into the words about a source (`habits.rule.about.*`).
  final Map<String, Object?> about;

  /// The names of the kinds of journal entries, by kind and in the order of the journal.
  final Map<String, String> journal;

  HabitSource? sourceOf(String name) => sources[name];
}

/// The highest number a condition of a source can ask for: of one day, or of the seven of a week.
double mostOf(HabitSource of, {required bool weekly}) {
  final days = weekly ? 7 : 1;
  return of.amount == null ? days.toDouble() : of.amount!.max * days;
}

bool _isJournalKind(String kind) => JournalKind.values.any((known) => known.wire == kind);

/// Where a rule makes no sense for a habit, as the path of the field, or null when it does. The
/// server says the same of what it is sent, with a sentence for whoever reads its answer.
String? ruleProblem(RuleTable table, {required HabitKind kind, required HabitRule? rule, required HabitSchedule schedule, required double? minimalTarget}) {
  if (rule == null) return null;
  final counted = kind != HabitKind.boolean;
  if (counted && rule.all.length != 1) return 'rule.all';

  for (final (index, condition) in rule.all.indexed) {
    final at = 'rule.all.$index';
    final of = table.sourceOf(condition.of);
    if (of == null) return '$at.of';
    if (rule.weekly && !of.weekly) return '$at.of';
    if (of.unit == RuleUnit.yes && counted && !rule.weekly) return '$at.of';

    if ((condition.from == null) != (condition.to == null)) return '$at.from';
    if (condition.from != null) {
      if (!of.window) return '$at.from';
      if (condition.from == condition.to) return '$at.to';
    }

    if (condition.only case final only?) {
      if (of.only == null) return '$at.only';
      if (only.toSet().length != only.length) return '$at.only';
      if (of.only == RuleOnly.journal && !only.every(_isJournalKind)) return '$at.only';
    }

    if ((condition.near == null) != (condition.within == null)) return '$at.near';
    if (condition.near != null && condition.within != null) {
      if (!of.near) return '$at.near';
      if (!nearSides.contains(condition.near)) return '$at.near';
      if (condition.within! < table.nearWithin.min || condition.within! > table.nearWithin.max) return '$at.within';
      if (condition.from != null || condition.only != null) return '$at.near';
      if (rule.weekly) return '$at.near';
    }

    final given = [condition.least, condition.most].nonNulls.length;
    if (counted) {
      // The number of the habit is its target, kept with the day it came into force.
      if (given > 0) return '$at.least';
      if (kind == HabitKind.limit && !of.most) return '$at.of';
      continue;
    }
    if (given != 1) return '$at.least';
    final top = mostOf(of, weekly: rule.weekly);
    if (condition.most case final most?) {
      if (!of.most) return '$at.most';
      if (most > top) return '$at.most';
    }
    if (condition.least case final least?) {
      if (least <= 0) return '$at.least';
      if (least > top) return '$at.least';
      if (of.unit == RuleUnit.yes && least != least.truncateToDouble()) return '$at.least';
    }
  }

  if (rule.weekly) {
    // The week is kept once, on the day its sum got there.
    if (schedule is! HabitScheduleTimesPerWeek || schedule.times != 1) return 'schedule';
    if (minimalTarget != null) return 'minimalTarget';
  }
  return null;
}

/// A rule always written the same way, so that two saves of it compare equal.
HabitRule normalRule(HabitRule rule) => HabitRule(
  weekly: rule.weekly,
  all: [
    for (final condition in rule.all)
      HabitCondition(
        of: condition.of,
        from: condition.to == null ? null : condition.from,
        to: condition.from == null ? null : condition.to,
        only: condition.only == null ? null : (condition.only!.toSet().toList()..sort()),
        near: condition.within == null ? null : condition.near,
        within: condition.near == null ? null : condition.within,
        least: condition.least,
        most: condition.most,
      ),
  ],
);

/// What a habit was kept by before rules existed, as a rule.
HabitRule? ruleOfAuto(HabitAuto? auto) => switch (auto) {
  null => null,
  HabitAutoWorkout() => const HabitRule(weekly: false, all: [HabitCondition(of: 'workouts', least: 1)]),
  HabitAutoSleep(:final hours) => HabitRule(
    weekly: false,
    all: [HabitCondition(of: 'sleep_hours', least: hours)],
  ),
  HabitAutoJournal(:final kind) => HabitRule(
    weekly: false,
    all: [
      HabitCondition(of: 'journal', only: kind == null ? null : [kind.wire], least: 1),
    ],
  ),
};

/// A rule as an app from before rules understands it, or null when it cannot: only a yes/no habit
/// with one of the three conditions that existed then. Such an app shows the habit as ticked by hand.
HabitAuto? autoOfRule(HabitKind kind, HabitRule? rule) {
  if (rule == null || kind != HabitKind.boolean || rule.weekly || rule.all.length != 1) return null;
  final HabitCondition(:of, :from, :to, :only, :near, :within, :least, :most) = rule.all.single;
  if (from != null || to != null || near != null || within != null || most != null) return null;
  if (of == 'workouts' && only == null && least == 1) return const HabitAutoWorkout();
  if (of == 'sleep_hours' && only == null && least != null && least >= 1 && least <= 14) return HabitAutoSleep(hours: least);
  if (of == 'journal' && least == 1) {
    if (only == null) return const HabitAutoJournal(kind: null);
    if (only.length == 1 && _isJournalKind(only.single)) return HabitAutoJournal(kind: JournalKind.of(only.single));
  }
  return null;
}

/// Whether a rule asks for at most so much. Such a habit is not done by doing something, so it
/// never waits to be ticked off and gets no reminder with a button.
bool isAtMost({required HabitKind kind, required HabitRule? rule}) =>
    rule != null && (kind == HabitKind.limit || rule.all.any((condition) => condition.most != null));

/// Whether a condition counts between hours that go over midnight. It belongs to the day it ends in, like a night.
bool overMidnight(HabitCondition condition) => condition.from != null && condition.to != null && condition.from! > condition.to!;
