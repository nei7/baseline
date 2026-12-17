import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/schema.g.dart';
import '../../app/providers.dart';
import '../../domain/dates.dart';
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

/// Creating, changing and removing habits. Unlike ticking one off, these need a connection: they
/// are rare, and a habit that exists only on one phone would be a puzzle later.
Future<void> saveHabit(WidgetRef ref, String id, HabitInput Function(LocalDate effectiveFrom) habit) async {
  await ref.read(apiProvider).putHabit(id: id, body: habit(ref.read(sessionProvider).today()));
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
