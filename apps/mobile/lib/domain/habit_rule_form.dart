/// The rule of a habit as its form holds it, and the way from there to the rule that is saved and
/// back. The form offers only what the table of sources allows, so the one thing a person can get
/// wrong here is a number. The same as apps/web/app/utils/habit-rule-form.ts.
library;

import '../api/schema.g.dart';
import 'aims.dart';
import 'dates.dart';
import 'habit_rules.dart';
import 'habits.dart';
import 'words.dart';

/// When a condition counts: all day, between two hours, or next to sleep.
enum RuleWhen { day, hours, bedtime, waking }

/// One condition in the form. Every field has a value; the source says which of them count.
class ConditionDraft {
  const ConditionDraft({
    required this.of,
    required this.limit,
    required this.amount,
    required this.when,
    required this.from,
    required this.to,
    required this.within,
    required this.only,
  });

  /// The name of a source this version of the app knows.
  final String of;
  final RuleLimit limit;

  /// The number as it is typed.
  final String amount;
  final RuleWhen when;
  final int from;
  final int to;
  final int within;
  final List<String> only;

  bool get nearSleep => when == RuleWhen.bedtime || when == RuleWhen.waking;

  ConditionDraft copyWith({String? of, RuleLimit? limit, String? amount, RuleWhen? when, int? from, int? to, int? within, List<String>? only}) =>
      ConditionDraft(
        of: of ?? this.of,
        limit: limit ?? this.limit,
        amount: amount ?? this.amount,
        when: when ?? this.when,
        from: from ?? this.from,
        to: to ?? this.to,
        within: within ?? this.within,
        only: only ?? this.only,
      );

  Json toJson() => {'of': of, 'limit': limit.name, 'amount': amount, 'when': when.name, 'from': from, 'to': to, 'within': within, 'only': only};
}

/// The rule in the form. [on] false: the habit is ticked by hand, and the rest waits unused.
class RuleDraft {
  const RuleDraft({required this.on, required this.weekly, required this.all});
  final bool on;
  final bool weekly;
  final List<ConditionDraft> all;

  RuleDraft copyWith({bool? on, bool? weekly, List<ConditionDraft>? all}) => RuleDraft(on: on ?? this.on, weekly: weekly ?? this.weekly, all: all ?? this.all);

  Json toJson() => {
    'on': on,
    'weekly': weekly,
    'all': [for (final condition in all) condition.toJson()],
  };
}

/// What is wrong in the form: the name of the field it is said at, and the key of the words with what goes into them.
typedef FieldProblem = ({String name, String key, Map<String, String>? named});

/// The hours a window begins with: a morning. They are there to be changed.
const _firstHours = (from: 6, to: 12);

/// A number a rule keeps, as text for its field: nothing of it is lost on the way back.
String _numberText(double value) => formatDecimal(value, 6);

/// The name of the field that holds the number of a condition.
String amountField(int index) => 'rule.all.$index.amount';

/// The sources a habit of a kind can be counted by, in the order of the form.
List<String> sourcesFor(RuleTable table, HabitKind kind, {required bool weekly}) => [
  for (final MapEntry(key: name, value: of) in table.sources.entries)
    if (!(weekly && !of.weekly) &&
        switch (kind) {
          // A limit is kept by staying under it, which is asked of few things.
          HabitKind.limit => of.most,
          // A time to reach is counted in time.
          HabitKind.duration => of.unit == RuleUnit.minutes || of.unit == RuleUnit.hours,
          // What is so or is not on a day is no amount of one day. Over a week it is a number of days.
          _ => kind == HabitKind.boolean || of.unit != RuleUnit.yes || weekly,
        })
      name,
];

/// When a condition of a source can count. Next to sleep is a matter of one day.
List<RuleWhen> whensFor(HabitSource of, {required bool weekly}) => [
  RuleWhen.day,
  if (of.window) RuleWhen.hours,
  if (of.near && !weekly) ...[RuleWhen.bedtime, RuleWhen.waking],
];

List<RuleLimit> limitsFor(HabitSource of) => of.most ? RuleLimit.values : const [RuleLimit.least];

/// Whether these conditions can be about the sum of a week: each of a source that adds up, and none next to sleep.
bool canBeWeekly(RuleTable table, List<ConditionDraft> all) => all.every((condition) => table.sources[condition.of]!.weekly && !condition.nearSleep);

/// A condition of a source as the form first shows it.
ConditionDraft newCondition(RuleTable table, String of, {required bool weekly}) {
  final source = table.sources[of]!;
  // A source without a number is so or is not on a day. Over a week it is a number of days, which begins where the aim of days with meals does.
  final start = source.amount?.start ?? (weekly ? (aimRules[AimKind.foodDays]!.amount?.start ?? 1.0) : 1.0);
  return ConditionDraft(
    of: of,
    // Of the phone people ask less; of everything else, more.
    limit: source.part == 'screen' ? RuleLimit.most : RuleLimit.least,
    amount: _numberText(start),
    when: RuleWhen.day,
    from: _firstHours.from,
    to: _firstHours.to,
    within: table.nearWithin.start.toInt(),
    only: const [],
  );
}

/// A condition moved to another source: it begins again, and keeps its hours where the new source has them too.
ConditionDraft withSource(RuleTable table, ConditionDraft condition, String of, {required bool weekly}) => newCondition(table, of, weekly: weekly).copyWith(
  when: whensFor(table.sources[of]!, weekly: weekly).contains(condition.when) ? condition.when : RuleWhen.day,
  from: condition.from,
  to: condition.to,
  within: condition.within,
);

/// The draft with nothing in it that the kind of the habit, or the week, does not go with. A habit with an amount is counted by one condition.
RuleDraft fittedDraft(RuleTable table, RuleDraft draft, HabitKind kind) {
  final offered = sourcesFor(table, kind, weekly: draft.weekly);
  return draft.copyWith(
    all: [
      for (final condition in kind == HabitKind.boolean ? draft.all : draft.all.take(1))
        if (offered.contains(condition.of) ? condition : withSource(table, condition, offered.first, weekly: draft.weekly) case final moved)
          if (table.sources[moved.of]! case final of)
            moved.copyWith(
              limit: limitsFor(of).contains(moved.limit) ? moved.limit : RuleLimit.least,
              when: whensFor(of, weekly: draft.weekly).contains(moved.when) ? moved.when : RuleWhen.day,
            ),
    ],
  );
}

ConditionDraft _conditionDraft(RuleTable table, HabitCondition condition, {required bool weekly}) {
  final fresh = newCondition(table, condition.of, weekly: weekly);
  final amount = condition.most ?? condition.least;
  return fresh.copyWith(
    limit: condition.most != null
        ? RuleLimit.most
        : condition.least != null
        ? RuleLimit.least
        : fresh.limit,
    amount: amount == null ? fresh.amount : _numberText(amount),
    when: condition.near != null
        ? (condition.near == RuleWhen.waking.name ? RuleWhen.waking : RuleWhen.bedtime)
        : condition.from != null
        ? RuleWhen.hours
        : RuleWhen.day,
    from: condition.from,
    to: condition.to,
    within: condition.within,
    only: [...?condition.only],
  );
}

/// The form of a rule that this version of the app can read (`readsRule`). Without a rule the habit
/// is ticked by hand, and a first condition waits for the moment that changes.
RuleDraft draftOf(RuleTable table, HabitRule? rule, HabitKind kind) => rule == null
    ? RuleDraft(on: false, weekly: false, all: [newCondition(table, sourcesFor(table, kind, weekly: false).first, weekly: false)])
    : RuleDraft(
        on: true,
        weekly: rule.weekly,
        all: [for (final condition in rule.all) _conditionDraft(table, condition, weekly: rule.weekly)],
      );

/// The rule the form stands for, written the way a saved one is, and the numbers in it that are no
/// numbers. A yes/no habit says how much in each condition; a habit with an amount has one
/// condition without it, because its target is the threshold.
({HabitRule? rule, List<FieldProblem> problems}) readDraft(RuleTable table, RuleDraft draft, HabitKind kind) {
  if (!draft.on) return (rule: null, problems: const []);
  final problems = <FieldProblem>[];
  final all = <HabitCondition>[];
  for (final (index, from) in draft.all.take(kind == HabitKind.boolean ? table.maxConditions : 1).indexed) {
    final of = table.sources[from.of]!;
    double? least;
    double? most;
    if (kind == HabitKind.boolean) {
      // What is so or is not on a day is asked for once.
      final amount = of.unit == RuleUnit.yes && !draft.weekly ? 1.0 : parseDecimal(from.amount);
      if (amount == null || amount.isNaN) {
        problems.add((name: amountField(index), key: 'habits.rule.problems.number', named: null));
      } else if (from.limit == RuleLimit.most) {
        most = amount;
      } else {
        least = amount;
      }
    }
    all.add(
      HabitCondition(
        of: from.of,
        from: from.when == RuleWhen.hours ? from.from : null,
        to: from.when == RuleWhen.hours ? from.to : null,
        // Next to sleep the phone is counted as a whole, not app by app.
        only: !from.nearSleep && of.only != null && from.only.isNotEmpty ? from.only : null,
        near: from.nearSleep ? from.when.name : null,
        within: from.nearSleep ? from.within : null,
        least: least,
        most: most,
      ),
    );
  }
  return (rule: normalRule(HabitRule(weekly: draft.weekly, all: all)), problems: problems);
}

/// Where the form says what `ruleProblem` found at [path], and in which words. A number too big or
/// too small is said at its field. Anything else the form never offers, so it gets one sentence under the rule.
FieldProblem fieldProblem(RuleTable table, String path, HabitRule rule) {
  final parts = path.split('.');
  final index = parts.length > 2 ? int.tryParse(parts[2]) : null;
  final field = parts.length > 3 ? parts[3] : null;
  final of = index == null || index >= rule.all.length ? null : table.sourceOf(rule.all[index].of);
  if (of == null || (field != 'least' && field != 'most')) return (name: 'rule', key: 'habits.rule.problems.other', named: null);
  return (
    name: amountField(index!),
    key: of.unit == RuleUnit.yes ? 'habits.rule.problems.days' : 'habits.rule.problems.$field',
    named: {'max': formatDecimal(mostOf(of, weekly: rule.weekly))},
  );
}

/// A day of the preview as it is drawn: whether every condition had something to go by, whether it
/// was kept, and how high its bar stands, from 0 to 1.
typedef TryBar = ({LocalDate date, bool known, bool kept, double share});

/// With several conditions a day has no one number: kept, its bar goes to the top, and otherwise this high.
const _notKeptShare = 0.4;

/// The days a rule was tried on, as bars, and how high the line of what is asked lies among them.
/// [asked] is the threshold of a rule with one condition, which always fits under the top; null
/// with several conditions, or when there is no number to draw a line at.
({List<TryBar> bars, double? line}) tryChart(List<HabitTryDay> days, double? asked) {
  var top = asked ?? 0.0;
  for (final day in days) {
    if ((day.value ?? 0) > top) top = day.value!;
  }
  return (
    bars: [
      for (final day in days)
        if (isKept(day.status) case final kept)
          (
            date: day.date,
            known: day.known,
            kept: kept,
            share: day.value != null
                ? (top > 0 ? day.value! / top : 0.0)
                : day.known
                ? (kept ? 1.0 : _notKeptShare)
                : 0.0,
          ),
    ],
    line: asked == null || top <= 0 ? null : asked / top,
  );
}
