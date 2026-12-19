/**
 * Habit arithmetic: is a habit expected on a day, did a log keep it, how consistent has the
 * person been, how long is the run. Pure functions, so the server and the app (offline included)
 * give the same answers.
 *
 * Two ideas shape the numbers. Consistency over the last 30 days is the main measure, because
 * forming a habit depends on repetition over time and one missed day does not undo it. The streak
 * is forgiving for the same reason: one missed day in a row does not break it, two do.
 */
import { type LocalDate, addDays, diffDays, isoWeekday, startOfIsoWeek } from '../dates'
import type { HabitAuto, HabitKind, HabitLogInput, HabitLogStatus, HabitSchedule, HabitStats } from '../schemas/habits'

/** A schedule and the day it came into force. A habit keeps every version it ever had. */
export interface ScheduleVersion {
  effectiveFrom: LocalDate
  schedule: HabitSchedule
  target: number | null
  minimalTarget: number | null
}

/** The version in force on a day: the latest one that started on or before it. */
export function versionOn(versions: readonly ScheduleVersion[], date: LocalDate): ScheduleVersion {
  const first = versions[0]
  if (first === undefined) throw new RangeError('A habit has at least one schedule version')
  let earliest = first
  let inForce: ScheduleVersion | undefined
  for (const version of versions) {
    if (version.effectiveFrom < earliest.effectiveFrom) earliest = version
    if (version.effectiveFrom <= date && (inForce === undefined || version.effectiveFrom > inForce.effectiveFrom)) inForce = version
  }
  // For a day before the first version existed, the first one applies.
  return inForce ?? earliest
}

/** Whether the schedule expects the habit on this day. A times-per-week habit may be done on any day. */
export function isDueOn(schedule: HabitSchedule, date: LocalDate): boolean {
  return schedule.type === 'weekdays' ? schedule.days.includes(isoWeekday(date)) : true
}

/** What the rest of the app recorded on a day, as far as habits care. */
export interface DayFacts {
  /** Workouts finished with at least one set done. */
  workouts: number
  /** Sleep reported in the check-in of the day; without it, the night measured by a strap. */
  sleepHours: number | null
  /** The kinds of the journal entries written that day. */
  journalKinds: readonly string[]
}

export const NO_FACTS: DayFacts = { workouts: 0, sleepHours: null, journalKinds: [] }

/** Whether what was recorded on a day keeps a habit that is kept by itself. */
export function keptByFacts(auto: HabitAuto, facts: DayFacts): boolean {
  if (auto.type === 'workout') return facts.workouts > 0
  if (auto.type === 'journal') return auto.kind === null ? facts.journalKinds.length > 0 : facts.journalKinds.includes(auto.kind)
  return facts.sleepHours !== null && facts.sleepHours >= auto.hours
}

/** A log that counts: the target was met, or the minimal version was done. */
export const isKept = (status: HabitLogStatus | undefined): boolean => status === 'done' || status === 'minimal'

export interface ResolvedLog {
  status: HabitLogStatus
  value: number | null
}

/**
 * Turns what the person sent into what is stored. The status of an amount is always worked out
 * here from the target in force, so it cannot disagree with the number next to it.
 */
export function resolveLog(kind: HabitKind, version: Pick<ScheduleVersion, 'target' | 'minimalTarget'>, input: HabitLogInput): ResolvedLog {
  if (input.status === 'skipped') return { status: 'skipped', value: null }

  if (kind === 'boolean') return { status: input.status === 'minimal' ? 'minimal' : 'done', value: null }

  const target = version.target ?? 0

  if (kind === 'limit') {
    // "done" without a number means: stayed within the limit, nothing to count.
    const value = input.value ?? 0
    return { status: value <= target ? 'done' : 'missed', value }
  }

  // quantity and duration
  const minimal = version.minimalTarget
  const value = input.value ?? (input.status === 'minimal' && minimal !== null ? minimal : target)
  if (value >= target) return { status: 'done', value }
  if (minimal !== null && value >= minimal) return { status: 'minimal', value }
  return { status: 'partial', value }
}

export interface HabitHistory {
  versions: readonly ScheduleVersion[]
  startDate: LocalDate
  /** Status per day; days without a log are absent. */
  logs: ReadonlyMap<LocalDate, HabitLogStatus>
}

const WINDOW_DAYS = 30

/** Days of the ISO week of `monday` that are kept, counting only days from `from` to `to`. */
function keptInWeek(history: HabitHistory, monday: LocalDate, from: LocalDate, to: LocalDate): number {
  let kept = 0
  for (let offset = 0; offset < 7; offset++) {
    const day = addDays(monday, offset)
    if (day >= from && day <= to && isKept(history.logs.get(day))) kept++
  }
  return kept
}

function dailyStats(history: HabitHistory, today: LocalDate): HabitStats {
  const from = history.startDate > addDays(today, -(WINDOW_DAYS - 1)) ? history.startDate : addDays(today, -(WINDOW_DAYS - 1))
  let expected = 0
  let kept = 0
  for (let day = from; day <= today; day = addDays(day, 1)) {
    const status = history.logs.get(day)
    if (!isDueOn(versionOn(history.versions, day).schedule, day) || status === 'skipped') continue
    if (isKept(status)) {
      expected++
      kept++
    } else if (day !== today) {
      // Today is not over: it counts once it is kept, and does not count against the person before.
      expected++
    }
  }

  // Walk back from today. Days that are not due, and planned days off, are stepped over.
  let streak = 0
  let missedInARow = 0
  const oldest = statsWindowStart(history.startDate, today)
  for (let day = today; day >= oldest; day = addDays(day, -1)) {
    const status = history.logs.get(day)
    if (!isDueOn(versionOn(history.versions, day).schedule, day) || status === 'skipped') continue
    if (isKept(status)) {
      streak++
      missedInARow = 0
    } else if (day !== today) {
      missedInARow++
      if (missedInARow === 2) break
    }
  }

  return { consistency: expected === 0 ? null : kept / expected, kept, expected, streak, streakUnit: 'days', keptThisWeek: keptInWeek(history, startOfIsoWeek(today), history.startDate, today) }
}

function weeklyStats(history: HabitHistory, today: LocalDate): HabitStats {
  const thisMonday = startOfIsoWeek(today)
  const firstMonday = startOfIsoWeek(history.startDate)
  const timesIn = (monday: LocalDate): number => {
    // The schedule in force at the end of the week decides how many days that week needed.
    const sunday = addDays(monday, 6)
    const schedule = versionOn(history.versions, sunday < today ? sunday : today).schedule
    return schedule.type === 'timesPerWeek' ? schedule.times : 7
  }

  const keptThisWeek = keptInWeek(history, thisMonday, history.startDate, today)

  // Consistency: the four finished weeks before this one. The week the habit started in is
  // graded only if it started on its Monday; a week cut short would be unfair either way.
  let expected = 0
  let kept = 0
  for (let back = 1; back <= 4; back++) {
    const monday = addDays(thisMonday, -7 * back)
    if (monday < history.startDate) break
    const times = timesIn(monday)
    expected += times
    kept += Math.min(times, keptInWeek(history, monday, history.startDate, today))
  }
  // This week adds what is already done, and never counts against the person before it ends.
  const thisWeekKept = Math.min(timesIn(thisMonday), keptThisWeek)
  expected += thisWeekKept
  kept += thisWeekKept

  let streak = keptThisWeek >= timesIn(thisMonday) ? 1 : 0
  let missedInARow = 0
  const oldestMonday = startOfIsoWeek(statsWindowStart(history.startDate, today))
  for (let monday = addDays(thisMonday, -7); monday >= firstMonday && monday >= oldestMonday; monday = addDays(monday, -7)) {
    // The starting week counts when it was kept, and is not held against the person when it was not.
    const partial = monday < history.startDate
    if (keptInWeek(history, monday, history.startDate, today) >= timesIn(monday)) {
      streak++
      missedInARow = 0
    } else if (!partial) {
      missedInARow++
      if (missedInARow === 2) break
    }
  }

  return { consistency: expected === 0 ? null : kept / expected, kept, expected, streak, streakUnit: 'weeks', keptThisWeek }
}

/** Consistency over the last 30 days and the current run, as of `today`. */
export function habitStats(history: HabitHistory, today: LocalDate): HabitStats {
  const current = versionOn(history.versions, today).schedule
  return current.type === 'timesPerWeek' ? weeklyStats(history, today) : dailyStats(history, today)
}

/** How many days of history the statistics above can need, counted back from today. */
export const HABIT_STATS_LOOKBACK_DAYS = 400

/** The first day whose logs matter for the statistics of a habit as of `today`. */
export function statsWindowStart(startDate: LocalDate, today: LocalDate): LocalDate {
  const earliest = addDays(today, -HABIT_STATS_LOOKBACK_DAYS)
  return diffDays(earliest, startDate) > 0 ? startDate : earliest
}
