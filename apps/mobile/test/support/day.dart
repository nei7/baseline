/// Things to put into a day. Their names are their ids, so a test reads what it sees.
library;

import 'package:baseline/api/schema.g.dart';
import 'package:baseline/domain/dates.dart';

const _stamp = '2026-12-01T08:00:00.000Z';

const _start = LevelProgress(level: 1, xp: 0, intoLevel: 0, levelSpan: 100, fraction: 0);
const noProgress = Progress(
  overall: _start,
  areas: AreaLevels(strength: _start, nutrition: _start, mind: _start, organisation: _start),
);

PlannerItem _item(PlannerKind kind, String id, LocalDate date, {String? time, int? durationMin, Priority? priority, EnergyLevel? energy, LocalDate? done}) =>
    PlannerItem(
      id: id,
      kind: kind,
      title: id,
      notes: '',
      date: date,
      time: time,
      durationMin: durationMin,
      priority: priority ?? Priority.normal,
      energy: energy,
      repeat: null,
      doneDate: done,
      activity: null,
      seriesId: null,
      doneAt: null,
      createdAt: _stamp,
      updatedAt: _stamp,
    );

PlannerItem task(String id, {required LocalDate date, String? time, Priority? priority, EnergyLevel? energy, LocalDate? done}) =>
    _item(PlannerKind.task, id, date, time: time, priority: priority, energy: energy, done: done);

PlannerItem event(String id, {required LocalDate date, String? time, int? durationMin}) =>
    _item(PlannerKind.event, id, date, time: time, durationMin: durationMin);

/// A habit on a day. The [log] gets the date in [day].
TodayHabit habit(
  String id, {
  String? time,
  HabitSchedule schedule = const HabitScheduleDaily(),
  HabitAuto? auto,
  String? minimalLabel,
  HabitLogStatus? log,
  bool due = true,
  int keptThisWeek = 0,
}) => TodayHabit(
  habit: Habit(
    id: id,
    name: id,
    area: Area.mind,
    kind: HabitKind.boolean,
    unit: null,
    target: null,
    minimalTarget: null,
    minimalLabel: minimalLabel,
    schedule: schedule,
    cue: null,
    templateId: null,
    auto: auto,
    rule: null,
    time: time,
    startDate: '2026-12-01',
    position: 0,
    archivedAt: null,
    createdAt: _stamp,
  ),
  log: log == null ? null : HabitLog(habitId: id, date: '', status: log, value: null, auto: false, updatedAt: _stamp),
  due: due,
  counted: null,
  stats: HabitStats(consistency: null, kept: 0, expected: 0, streak: 0, streakUnit: StreakUnit.days, keptThisWeek: keptThisWeek),
);

Today day(LocalDate date, List<TodayHabit> habits, {DayMode mode = DayMode.normal}) => Today(
  date: date,
  mode: mode,
  checkin: null,
  habits: [for (final item in habits) item.copyWith(log: item.log?.copyWith(date: date))],
  progress: noProgress,
);

Program program(List<int> weekdays) => Program(
  id: 'program',
  name: 'Plan',
  note: null,
  active: true,
  days: [ProgramDay(id: 'a', name: 'Dzień A', weekdays: weekdays, exercises: const [])],
  createdAt: _stamp,
  updatedAt: _stamp,
);
