/// The planner: tasks and events on the person's own days, and the rules of repeating. The same
/// as packages/shared/src/domain/planner.ts, so the plan can be shown without a connection.
library;

import '../api/schema.g.dart';
import 'basics.dart';
import 'dates.dart';

/// Whether something that starts on [start] and repeats by [repeat] falls on [date]. The first
/// day always counts, also when a weekly rule names other weekdays: it is the day the person chose.
bool occursOn(LocalDate start, Repeat? repeat, LocalDate date) {
  if (date == start) return true;
  if (repeat == null || date < start) return false;
  if (repeat.until case final until? when date > until) return false;
  final interval = repeat.interval < 1 ? 1 : repeat.interval;

  switch (repeat.every) {
    case RepeatUnit.day:
      return diffDays(start, date) % interval == 0;
    case RepeatUnit.week:
      final weekdays = repeat.weekdays.isNotEmpty ? repeat.weekdays : [isoWeekday(start)];
      if (!weekdays.contains(isoWeekday(date))) return false;
      return (diffDays(startOfIsoWeek(start), startOfIsoWeek(date)) ~/ 7) % interval == 0;
    case RepeatUnit.month:
      final (from, on) = (toUtc(start), toUtc(date));
      if (((on.year - from.year) * 12 + (on.month - from.month)) % interval != 0) return false;
      // The 31st falls on the last day of a shorter month.
      final last = daysInMonth(on.year, on.month);
      return on.day == (from.day < last ? from.day : last);
  }
}

/// The days between [from] and [to], both included, that it falls on.
List<LocalDate> occurrencesBetween(LocalDate start, Repeat? repeat, LocalDate from, LocalDate to) {
  if (repeat == null) return start >= from && start <= to ? [start] : [];
  final until = repeat.until;
  final last = until != null && until < to ? until : to;
  return [
    for (var date = from < start ? start : from; date <= last; date = addDays(date, 1))
      if (occursOn(start, repeat, date)) date,
  ];
}

/// One thing on one day: an item on its own day, or a later day of a repeating event.
class Occurrence {
  const Occurrence(this.item, this.date, {required this.repeated});
  final PlannerItem item;
  final LocalDate date;

  /// A later day of a repeating event: shown, but it is the same item as on its first day.
  final bool repeated;
}

bool isOpenTask(PlannerItem item) => item.kind == PlannerKind.task && item.doneDate == null;

int _weight(Priority priority) => switch (priority) {
  Priority.high => 0,
  Priority.normal => 1,
  Priority.low => 2,
};

int _firstOf(List<int> comparisons) => comparisons.firstWhere((value) => value != 0, orElse: () => 0);

/// By importance, then in the order they were written down.
int byPriority(PlannerItem a, PlannerItem b) => _firstOf([_weight(a.priority) - _weight(b.priority), a.createdAt.compareTo(b.createdAt), a.id.compareTo(b.id)]);

/// The order of a day: what has an hour first, by the hour; then what is open, by importance; what is done last.
int byDayOrder(PlannerItem a, PlannerItem b) {
  final (timeA, timeB) = (a.time, b.time);
  if (timeA != null && timeB != null) return _firstOf([timeA.compareTo(timeB), byPriority(a, b)]);
  if (timeA != null) return -1;
  if (timeB != null) return 1;
  return _firstOf([(a.doneDate != null ? 1 : 0) - (b.doneDate != null ? 1 : 0), byPriority(a, b)]);
}

/// What is on each day between [from] and [to]: tasks planned for the day or done on it, and events that fall on it.
Map<LocalDate, List<Occurrence>> planBetween(Iterable<PlannerItem> items, LocalDate from, LocalDate to) {
  final days = <LocalDate, List<Occurrence>>{};
  void put(LocalDate date, PlannerItem item, {required bool repeated}) => (days[date] ??= []).add(Occurrence(item, date, repeated: repeated));
  for (final item in items) {
    if (item.kind == PlannerKind.task) {
      final date = item.doneDate ?? item.date;
      if (date != null && date >= from && date <= to) put(date, item, repeated: false);
    } else if (item.date case final start?) {
      for (final date in occurrencesBetween(start, item.repeat, from, to)) {
        put(date, item, repeated: date != start);
      }
    }
  }
  return days.map((date, found) => MapEntry(date, sortedBy(found, (a, b) => byDayOrder(a.item, b.item))));
}

/// What is on one day, in the order of the day.
List<Occurrence> dayPlan(Iterable<PlannerItem> items, LocalDate date) => planBetween(items, date, date)[date] ?? const [];

/// Open tasks planned for a day before [today], the oldest first.
List<PlannerItem> earlierTasks(Iterable<PlannerItem> items, LocalDate today) => sortedBy(
  items.where((item) => isOpenTask(item) && item.date != null && item.date! < today),
  (a, b) => _firstOf([a.date!.compareTo(b.date!), byDayOrder(a, b)]),
);

/// Open tasks not yet put on a day.
List<PlannerItem> inboxTasks(Iterable<PlannerItem> items) => sortedBy(items.where((item) => isOpenTask(item) && item.date == null), byPriority);

/// `HH:MM` as minutes from midnight.
int minutesOf(String time) => int.parse(time.substring(0, 2)) * 60 + int.parse(time.substring(3, 5));

/// Minutes from midnight as `HH:MM`.
String timeOf(int minutes) => '${(minutes ~/ 60).toString().padLeft(2, '0')}:${(minutes % 60).toString().padLeft(2, '0')}';

/// The hour something that starts at [time] and takes [durationMin] ends at; past midnight it wraps.
String endTime(String time, int durationMin) => timeOf((minutesOf(time) + durationMin) % 1440);

/// `17:00–17:45` for something with an hour and a length, `17:00` with an hour alone, null without an hour.
String? timeRange(String? time, int? durationMin) => time == null || durationMin == null ? time : '$time–${endTime(time, durationMin)}';
