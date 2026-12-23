/**
 * Local dates. A habit tick, a meal or a check-in belongs to a day as the person lived it, not to
 * an instant, so those rows are keyed by a `YYYY-MM-DD` string in the person's own time zone. The
 * client decides which day it is and sends it; the server never guesses a day from a timestamp.
 *
 * Arithmetic on these strings goes through UTC midnight, where every day has 24 hours, so it is
 * not affected by daylight saving time.
 */

export type LocalDate = string

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

export function isLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== 'string') return false
  const match = LOCAL_DATE.exec(value)
  if (!match) return false
  // Reject 2026-02-31 and the like: the date must survive a round trip.
  return formatUtc(new Date(toUtcMs(value))) === value
}

function toUtcMs(date: LocalDate): number {
  const match = LOCAL_DATE.exec(date)
  if (!match) throw new RangeError(`Not a local date: ${date}`)
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

function formatUtc(date: Date): LocalDate {
  const year = String(date.getUTCFullYear()).padStart(4, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const day = String(date.getUTCDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return formatUtc(new Date(toUtcMs(date) + days * DAY_MS))
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function diffDays(from: LocalDate, to: LocalDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS)
}

/** ISO weekday: 1 = Monday ... 7 = Sunday. */
export function isoWeekday(date: LocalDate): number {
  const day = new Date(toUtcMs(date)).getUTCDay()
  return day === 0 ? 7 : day
}

/** The Monday of the week the date falls in. */
export function startOfIsoWeek(date: LocalDate): LocalDate {
  return addDays(date, 1 - isoWeekday(date))
}

/** Every date from `from` to `to`, both included. Empty when `to` is before `from`. */
export function dateRange(from: LocalDate, to: LocalDate): LocalDate[] {
  const length = diffDays(from, to) + 1
  return length <= 0 ? [] : Array.from({ length }, (_, index) => addDays(from, index))
}

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || value === '') return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

/**
 * The day a moment belongs to for a person in `timeZone` whose day starts at `dayStartHour`.
 * With a start of 3, a snack logged at 01:30 still counts towards the day before.
 */
export function localDateAt(instant: Date, timeZone: string, dayStartHour = 0): LocalDate {
  const shifted = new Date(instant.getTime() - dayStartHour * 3_600_000)
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(shifted)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

/** The hour on the clock of somebody in `timeZone` at a moment, as `HH:MM`. */
export function clockAt(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(instant)
}
