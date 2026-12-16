import { type LocalDate, type PlannerItem, type PlannerItemInput, type PlannerKind, type Repeat, addDays, endTime, startOfIsoWeek } from '@baseline/shared'
import { weekdayShort } from './habit-text'

type Translate = (key: string, named?: Record<string, unknown>, plural?: number) => string

/** What is sent to the server for an item: the item without what the server works out itself. */
export function planInput(item: PlannerItem): PlannerItemInput {
  const { kind, title, notes, date, time, durationMin, priority, energy, repeat, doneDate, activity } = item
  return { kind, title, notes, date, time, durationMin, priority, energy, repeat, doneDate, activity }
}

/** An empty item to start a form from. */
export function newPlanInput(kind: PlannerKind, date: LocalDate | null): PlannerItemInput {
  return { kind, title: '', notes: '', date, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null }
}

/** `17:00–17:45` for something with an hour and a length, `17:00` with an hour alone, nothing without an hour. */
export function timeRange(item: Pick<PlannerItem, 'time' | 'durationMin'>): string | null {
  if (item.time === null) return null
  return item.durationMin === null ? item.time : `${item.time}–${endTime(item.time, item.durationMin)}`
}

/** `45 min`, `1 h`, `1 h 30 min`. */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** A rule in words: "codziennie", "co 2 tygodnie: pon., śr.". */
export function repeatText(repeat: Repeat, t: Translate): string {
  const rule = t(`plan.repeat.${repeat.every}`, { n: repeat.interval }, repeat.interval)
  if (repeat.every !== 'week' || repeat.weekdays.length === 0) return rule
  return `${rule}: ${[...repeat.weekdays].sort((a, b) => a - b).map(weekdayShort).join(', ')}`
}

/** The lengths offered in the form. Anything else can still come from another device and is kept. */
export const DURATIONS = [15, 30, 45, 60, 90, 120, 180] as const

/** The days of a month as the calendar shows it: whole weeks, Monday first, with the days around the month. */
export function monthGrid(month: LocalDate): LocalDate[][] {
  const first = `${month.slice(0, 7)}-01`
  const year = Number(first.slice(0, 4))
  const monthNumber = Number(first.slice(5, 7))
  const last = `${first.slice(0, 8)}${String(new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()).padStart(2, '0')}`
  const weeks: LocalDate[][] = []
  for (let monday = startOfIsoWeek(first); monday <= last; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, day) => addDays(monday, day)))
  }
  return weeks
}

/** The first day of the month before or after the one `month` lies in. */
export function shiftMonth(month: LocalDate, by: number): LocalDate {
  const index = Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1) + by
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}-01`
}
