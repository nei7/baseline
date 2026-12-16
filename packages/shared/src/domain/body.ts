/**
 * The trend of a body-weight series. The scale moves by a kilogram or two from day to day with
 * water and food; the trend is an exponentially weighted moving average that shows the direction
 * under that noise (the method popularised by "The Hacker's Diet").
 */
import { type LocalDate, addDays, diffDays } from '../dates'

export interface Weighing {
  date: LocalDate
  value: number
}

export interface TrendPoint extends Weighing {
  trend: number
}

/** How far the trend moves towards a new weighing after one day. */
const DAILY_SMOOTHING = 0.1

/** The weighings in order of day, each with the trend on that day. */
export function weightTrend(entries: readonly Weighing[]): TrendPoint[] {
  const sorted = [...entries].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const points: TrendPoint[] = []
  for (const entry of sorted) {
    const previous = points.at(-1)
    if (!previous) {
      points.push({ ...entry, trend: entry.value })
      continue
    }
    // After a gap the old trend says less: several days of smoothing are applied at once.
    const days = Math.max(1, diffDays(previous.date, entry.date))
    const weight = 1 - (1 - DAILY_SMOOTHING) ** days
    points.push({ ...entry, trend: previous.trend + weight * (entry.value - previous.trend) })
  }
  return points
}

export interface TrendRate {
  /** Change of the trend per week. */
  perWeek: number
  /** The days between the first and the last weighing it was measured over. */
  days: number
}

/**
 * How fast the trend moves, over the weighings of the last `window` days up to `today`.
 * null when there is too little to say: fewer than two weighings a week apart.
 */
export function weeklyRate(points: readonly TrendPoint[], today: LocalDate, window = 28): TrendRate | null {
  const from = addDays(today, -window)
  const recent = points.filter((point) => point.date >= from && point.date <= today)
  const first = recent[0]
  const last = recent.at(-1)
  if (!first || !last) return null
  const days = diffDays(first.date, last.date)
  if (days < 7) return null
  return { perWeek: ((last.trend - first.trend) / days) * 7, days }
}
