/**
 * Nights measured by a strap or a watch. The app does not score them: it shows what was measured
 * next to what is usual for the same person, because these numbers differ a lot between people.
 */
import { type LocalDate, addDays, diffDays, startOfIsoWeek } from '../dates'

/** What a wrist can plausibly measure. Anything outside is a slip of the sensor and is left out. */
export const NIGHT_RANGES = {
  restingHr: { min: 20, max: 200 },
  hrvMs: { min: 1, max: 400 },
  breathsPerMin: { min: 4, max: 60 }
} as const

/** A night is never longer than this, in minutes. */
export const MAX_NIGHT_MINUTES = 24 * 60

/** Less than this from falling asleep to waking up is a nap, and naps are not nights. */
export const SHORTEST_NIGHT_MIN = 3 * 60

/** The nights a usual range is worked out from: those of the last four weeks, and at least this many. */
export const USUAL_WINDOW_DAYS = 28
export const USUAL_MIN_NIGHTS = 10

/**
 * The nights of a strap the Android app reads by itself, over Bluetooth, are worked out by the app
 * too. The ids of such trackers begin with this, so that a screen can say whose work the numbers are.
 */
export const COUNTED_HERE = 'baseline.strap.'
export const countedHere = (tracker: string): boolean => tracker.startsWith(COUNTED_HERE)

/**
 * Sleep in hours with one decimal place, the way it is shown and typed in the check-in. Habits
 * kept by sleep go by the same number, so "7 h" on the screen is never too little for "at least 7".
 */
export function sleepHoursOf(night: { asleepMin: number }): number {
  return Math.round(night.asleepMin / 6) / 10
}

export interface UsualRange {
  low: number
  high: number
}

/** The value below which the given share of the sorted values lies, between two of them when need be. */
export function quantile(sorted: readonly number[], share: number): number {
  const position = (sorted.length - 1) * share
  const below = Math.floor(position)
  const low = sorted[below]!
  const high = sorted[Math.min(below + 1, sorted.length - 1)]!
  return low + (high - low) * (position - below)
}

/** One number of a night: the day it belongs to, and the tracker that measured it. */
export interface NightValue {
  date: LocalDate
  tracker: string
  value: number | null
}

/**
 * Between which values most nights lay (eight in ten) in the four weeks before a night. The night
 * itself is not among them: it is what the range is compared with. Nor are nights of another tracker:
 * every device measures in its own way, and the difference would pass for a change in the person.
 * null when there are too few nights to call anything usual.
 */
export function usualRange(nights: readonly NightValue[], { date, tracker }: { date: LocalDate; tracker: string }): UsualRange | null {
  const from = addDays(date, -USUAL_WINDOW_DAYS)
  const values = nights.flatMap((night) => (night.tracker === tracker && night.date >= from && night.date < date && night.value !== null ? [night.value] : []))
  if (values.length < USUAL_MIN_NIGHTS) return null
  values.sort((a, b) => a - b)
  return { low: quantile(values, 0.1), high: quantile(values, 0.9) }
}

// ---- many nights on a chart -------------------------------------------------------------------

/** A chart of more days than this shows weeks: that many single nights are only a tangle. */
export const WEEKS_FROM_DAYS = 120

/** A week with fewer nights than this has no mean: one short night would pass for a short week. */
export const WEEK_MIN_NIGHTS = 3

export interface DayValue {
  date: LocalDate
  value: number
}

/** The mean of each week, on its Monday, from the values of single days in any order. */
export function weeklyMeans(days: readonly DayValue[]): DayValue[] {
  const weeks = new Map<LocalDate, number[]>()
  for (const { date, value } of days) {
    const monday = startOfIsoWeek(date)
    weeks.set(monday, [...(weeks.get(monday) ?? []), value])
  }
  return [...weeks]
    .filter(([, values]) => values.length >= WEEK_MIN_NIGHTS)
    .map(([date, values]) => ({ date, value: values.reduce((sum, value) => sum + value, 0) / values.length }))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
}

export interface NightLines {
  /** Whether a point is the mean of the week that begins on its day, and not one night. */
  weekly: boolean
  /** One for each tracker that measured anything, in the order they first did. */
  lines: { tracker: string, points: DayValue[] }[]
}

/**
 * The lines of a chart of one number of the nights, oldest first. Each tracker has its own: every
 * device measures in its own way, and in a single line a new strap would pass for a change in the person.
 */
export function nightLines(nights: readonly NightValue[]): NightLines {
  const byTracker = new Map<string, DayValue[]>()
  for (const { date, tracker, value } of nights) {
    if (value !== null) byTracker.set(tracker, [...(byTracker.get(tracker) ?? []), { date, value }])
  }
  const lines = [...byTracker].map(([tracker, points]) => ({ tracker, points }))
  const days = nights.flatMap((night) => (night.value === null ? [] : [night.date])).sort()
  if (days.length === 0 || diffDays(days[0]!, days.at(-1)!) <= WEEKS_FROM_DAYS) return { weekly: false, lines }

  const weeks = lines.map(({ tracker, points }) => ({ tracker, points: weeklyMeans(points) })).filter(({ points }) => points.length > 0)
  // Nights so far apart that hardly any week has a mean are few enough to be shown one by one.
  return weeks.reduce((count, { points }) => count + points.length, 0) < 2 ? { weekly: false, lines } : { weekly: true, lines: weeks }
}
