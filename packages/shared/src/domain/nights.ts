/**
 * Nights measured by a strap or a watch. The app does not score them: it shows what was measured
 * next to what is usual for the same person, because these numbers differ a lot between people.
 */
import { type LocalDate, addDays } from '../dates'

/** What a wrist can plausibly measure. Anything outside is a slip of the sensor and is left out. */
export const NIGHT_RANGES = {
  restingHr: { min: 20, max: 200 },
  hrvMs: { min: 1, max: 400 },
  breathsPerMin: { min: 4, max: 60 }
} as const

/** A night is never longer than this, in minutes. */
export const MAX_NIGHT_MINUTES = 24 * 60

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
function quantile(sorted: readonly number[], share: number): number {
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
