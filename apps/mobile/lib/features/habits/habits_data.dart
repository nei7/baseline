import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../domain/dates.dart';
import '../../domain/habit_rule_text.dart';
import '../../domain/habit_rules.dart';
import '../today/today_store.dart';

/// Every habit of the person, archived ones included.
final habitsProvider = FutureProvider.autoDispose<List<Habit>>((ref) async {
  ref.watch(userIdProvider);
  return (await ref.watch(apiProvider).listHabits()).items;
});

const historyWeeks = 12;

final habitHistoryProvider = FutureProvider.autoDispose.family<HabitHistory, String>((ref, id) {
  ref.watch(userIdProvider);
  final to = ref.read(sessionProvider).today();
  return ref.watch(apiProvider).getHabitHistory(id: id, from: addDays(startOfIsoWeek(to), -7 * (historyWeeks - 1)), to: to);
});

/// A habit as it is sent. The server keeps the rule a habit had when `rule` is left out, which
/// is how an app from before rules saves, and the generated code leaves out what is null. So the
/// rule is always said here, also when there is none: a habit moved back to ticking by hand has to
/// lose its rule. `auto` goes with it, as an app from before rules reads the same thing.
///
/// The one exception is a rule this version of the app cannot read. It may hold more than this
/// version knows how to write down, so it is not sent at all: left out, with the `auto` the habit
/// came with, the server keeps it exactly as it is.
Json habitBody(RuleTable table, HabitInput habit) {
  final rule = habit.rule;
  final body = {...habit.toJson(), 'auto': habit.auto?.toJson()};
  rule != null && !readsRule(table, rule) ? body.remove('rule') : body['rule'] = rule?.toJson();
  return body;
}

/// Creating, changing and removing habits. Unlike ticking one off, these need a connection: they
/// are rare, and a habit that exists only on one phone would be a puzzle later.
Future<void> saveHabit(WidgetRef ref, String id, HabitInput Function(LocalDate effectiveFrom) habit) async {
  final body = habitBody(ref.read(contentProvider).ruleTable, habit(ref.read(sessionProvider).today()));
  await ref.read(apiProvider).send('PUT', ApiPath.putHabit(id: id), body);
  await _refresh(ref, id);
}

Future<void> removeHabit(WidgetRef ref, String id) async {
  await ref.read(apiProvider).deleteHabit(id: id);
  await _refresh(ref, null);
}

Future<void> _refresh(WidgetRef ref, String? id) async {
  if (!ref.context.mounted) return;
  ref.invalidate(habitsProvider);
  if (id != null) ref.invalidate(habitHistoryProvider(id));
  await ref.read(todayProvider).load();
}
