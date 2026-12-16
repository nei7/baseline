/**
 * The planner: tasks and events on the person's own days, and the rules of repeating. The app
 * uses them to show the plan without a connection, the server when a repeating task is done.
 */
import { type LocalDate, addDays, diffDays, isoWeekday, startOfIsoWeek } from '../dates'

/** A task is something to do and can be ticked off. An event happens on its day whatever one does. */
export const PLANNER_KINDS = ['task', 'event'] as const
export type PlannerKind = (typeof PLANNER_KINDS)[number]

export const PRIORITIES = ['low', 'normal', 'high'] as const
export type Priority = (typeof PRIORITIES)[number]

/** How much energy a task takes. On a hard day the app shows the light ones first. */
export const ENERGY_LEVELS = ['low', 'medium', 'high'] as const
export type EnergyLevel = (typeof ENERGY_LEVELS)[number]

export const REPEAT_UNITS = ['day', 'week', 'month'] as const
export type RepeatUnit = (typeof REPEAT_UNITS)[number]

/** The longest step of a rule: every 30 days, weeks or months. */
export const MAX_REPEAT_INTERVAL = 30

export interface Repeat {
  every: RepeatUnit
  /** Every n-th day, week or month. */
  interval: number
  /** For weeks: the ISO weekdays (1 = Monday) it falls on. Empty: the weekday of the first day. */
  weekdays: readonly number[]
  /** The last day it can fall on; null when it has no end. */
  until: LocalDate | null
}

const parts = (date: LocalDate) => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)) })
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/**
 * Whether something that starts on `start` and repeats by `repeat` falls on `date`. The first
 * day always counts, also when a weekly rule names other weekdays: it is the day the person chose.
 */
export function occursOn(start: LocalDate, repeat: Repeat | null, date: LocalDate): boolean {
  if (date === start) return true
  if (!repeat || date < start) return false
  if (repeat.until !== null && date > repeat.until) return false
  const interval = Math.max(1, Math.floor(repeat.interval))

  if (repeat.every === 'day') return diffDays(start, date) % interval === 0

  if (repeat.every === 'week') {
    const weekdays = repeat.weekdays.length > 0 ? repeat.weekdays : [isoWeekday(start)]
    if (!weekdays.includes(isoWeekday(date))) return false
    return (diffDays(startOfIsoWeek(start), startOfIsoWeek(date)) / 7) % interval === 0
  }

  const from = parts(start)
  const on = parts(date)
  if (((on.year - from.year) * 12 + (on.month - from.month)) % interval !== 0) return false
  // The 31st falls on the last day of a shorter month.
  return on.day === Math.min(from.day, daysInMonth(on.year, on.month))
}

/** No rule skips more than 30 months, so the next day is found within this many, or never. */
const SCAN_DAYS = 31 * (MAX_REPEAT_INTERVAL + 1)

/** The first day after `after` it falls on, or null when the rule has ended by then. */
export function nextOccurrence(start: LocalDate, repeat: Repeat, after: LocalDate): LocalDate | null {
  let date = after < start ? start : addDays(after, 1)
  for (let step = 0; step < SCAN_DAYS; step++) {
    if (repeat.until !== null && date > repeat.until) return null
    if (occursOn(start, repeat, date)) return date
    date = addDays(date, 1)
  }
  return null
}

/** The days between `from` and `to`, both included, that it falls on. */
export function occurrencesBetween(start: LocalDate, repeat: Repeat | null, from: LocalDate, to: LocalDate): LocalDate[] {
  if (!repeat) return start >= from && start <= to ? [start] : []
  const found: LocalDate[] = []
  const last = repeat.until !== null && repeat.until < to ? repeat.until : to
  for (let date = from < start ? start : from; date <= last; date = addDays(date, 1)) {
    if (occursOn(start, repeat, date)) found.push(date)
  }
  return found
}

/**
 * The day the next round of a repeating task falls on once this round is done.
 *
 * `from` is the first day of the whole task and `round` the day the rule put this round on;
 * neither moves when the person moves the round to another day, so "every month on the 31st"
 * stays that. The next round comes after the later of `round` and the day the task was done: a
 * round done early is not offered again, and one done late leaves no queue of missed rounds.
 */
export function nextRound(from: LocalDate, repeat: Repeat, round: LocalDate, doneDate: LocalDate): LocalDate | null {
  return nextOccurrence(from, repeat, doneDate > round ? doneDate : round)
}

// ---- the plan of a day ------------------------------------------------------------------------

/** What the rules below need to know about an item. */
export interface Planned {
  id: string
  kind: PlannerKind
  /** null: a task not yet put on a day. */
  date: LocalDate | null
  /** `HH:MM`, or null for no hour. */
  time: string | null
  priority: Priority
  repeat: Repeat | null
  /** The day a task was done on; null while it is open, and always for events. */
  doneDate: LocalDate | null
  createdAt: string
}

/** One thing on one day: an item on its own day, or a later day of a repeating event. */
export interface Occurrence<T extends Planned> {
  item: T
  date: LocalDate
  /** A later day of a repeating event: shown, but it is the same item as on its first day. */
  repeated: boolean
}

export const isOpenTask = (item: Planned): boolean => item.kind === 'task' && item.doneDate === null

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, normal: 1, low: 2 }
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** By importance, then in the order they were written down. */
export function byPriority<T extends Planned>(a: T, b: T): number {
  return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || compare(a.createdAt, b.createdAt) || compare(a.id, b.id)
}

/** The order of a day: what has an hour first, by the hour; then what is open, by importance; what is done last. */
export function byDayOrder<T extends Planned>(a: T, b: T): number {
  if (a.time !== null || b.time !== null) {
    if (a.time === null) return 1
    if (b.time === null) return -1
    return compare(a.time, b.time) || byPriority(a, b)
  }
  const doneA = a.doneDate !== null ? 1 : 0
  const doneB = b.doneDate !== null ? 1 : 0
  return doneA - doneB || byPriority(a, b)
}

/** The day a task belongs to: the day it was done on, or the day it is planned for. */
const taskDay = (item: Planned): LocalDate | null => item.doneDate ?? item.date

/** What is on each day between `from` and `to`: tasks planned for the day or done on it, and events that fall on it. */
export function planBetween<T extends Planned>(items: readonly T[], from: LocalDate, to: LocalDate): Map<LocalDate, Occurrence<T>[]> {
  const days = new Map<LocalDate, Occurrence<T>[]>()
  const put = (date: LocalDate, item: T, repeated: boolean) => {
    const day = days.get(date)
    if (day) day.push({ item, date, repeated })
    else days.set(date, [{ item, date, repeated }])
  }
  for (const item of items) {
    if (item.kind === 'task') {
      const date = taskDay(item)
      if (date !== null && date >= from && date <= to) put(date, item, false)
    } else if (item.date !== null) {
      for (const date of occurrencesBetween(item.date, item.repeat, from, to)) put(date, item, date !== item.date)
    }
  }
  for (const day of days.values()) day.sort((a, b) => byDayOrder(a.item, b.item))
  return days
}

/** What is on one day, in the order of the day. */
export function dayPlan<T extends Planned>(items: readonly T[], date: LocalDate): Occurrence<T>[] {
  return planBetween(items, date, date).get(date) ?? []
}

/** Open tasks planned for a day before `today`, the oldest first. */
export function earlierTasks<T extends Planned>(items: readonly T[], today: LocalDate): T[] {
  return items.filter((item) => isOpenTask(item) && item.date !== null && item.date < today).sort((a, b) => compare(a.date!, b.date!) || byDayOrder(a, b))
}

/** Open tasks not yet put on a day. */
export function inboxTasks<T extends Planned>(items: readonly T[]): T[] {
  return items.filter((item) => isOpenTask(item) && item.date === null).sort(byPriority)
}

/** `HH:MM` as minutes from midnight. */
export function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

/** The hour something that starts at `time` and takes `durationMin` ends at; past midnight it wraps. */
export function endTime(time: string, durationMin: number): string {
  const minutes = (minutesOf(time) + durationMin) % 1440
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
