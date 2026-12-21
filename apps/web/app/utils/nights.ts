import { type LocalDate, MAX_NIGHTS_AT_ONCE, type Night, type NightInput, type Tracker, type UsualRange, addDays, usualRange } from '@baseline/shared'
import { formatDecimal } from './numbers'
import { formatMinutes } from './plan'

/** What is shown of a night, in this order. */
export const NIGHT_METRICS = ['asleep', 'hrv', 'restingHr', 'breaths'] as const
export type NightMetric = (typeof NIGHT_METRICS)[number]

/** Minutes asleep, RMSSD in milliseconds, beats a minute, breaths a minute. */
export function nightValue(night: Night, metric: NightMetric): number | null {
  if (metric === 'asleep') return night.asleepMin
  if (metric === 'hrv') return night.hrvMs
  return metric === 'restingHr' ? night.restingHr : night.breathsPerMin
}

/** The tracker the nights of another are shown under: the one it is joined to, or itself. */
export const shownUnder = (trackers: readonly Tracker[], id: string): string => trackers.find(tracker => tracker.id === id)?.joinedTo ?? id

/** What was usual for the person before a night, by one of its numbers and the same tracker, with those joined to it. */
export const usualOf = (nights: readonly Night[], night: Night, metric: NightMetric, trackers: readonly Tracker[]): UsualRange | null =>
  usualRange(
    nights.map(item => ({ date: item.date, tracker: shownUnder(trackers, item.tracker), value: nightValue(item, metric) })),
    { date: night.date, tracker: shownUnder(trackers, night.tracker) }
  )

export const nightDigits = (metric: NightMetric): number => (metric === 'breaths' ? 1 : 0)
export const nightUnit = (metric: NightMetric): string => (metric === 'asleep' ? 'h' : metric === 'hrv' ? 'ms' : '/min')

/** `7 h 11 min`, `64 ms`, `52/min`. */
export function nightText(metric: NightMetric, value: number): string {
  if (metric === 'asleep') return formatMinutes(Math.round(value))
  return `${formatDecimal(value, nightDigits(metric))}${metric === 'hrv' ? ' ' : ''}${nightUnit(metric)}`
}

/** `6 h 40 min – 8 h`, `58–71 ms`; a single value when both ends read the same. A line may break at the dash and nowhere else. */
export function usualText(metric: NightMetric, range: UsualRange): string {
  const low = nightText(metric, range.low)
  const high = nightText(metric, range.high)
  const text = metric === 'asleep' ? `${unbroken(low)} – ${unbroken(high)}` : `${formatDecimal(range.low, nightDigits(metric))}–${unbroken(high)}`
  return low === high ? unbroken(low) : text
}

/** For a date in words: the year is said only when it is not this one. */
export const yearSaid = (date: LocalDate, today: LocalDate): 'numeric' | undefined => (date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric')

const unbroken = (text: string): string => text.replaceAll(' ', '\u00A0')

/**
 * The nights of a file, oldest first, in pieces the server takes at once. Each piece also says it has
 * all there is since the one before it: what an older copy had on those days, and this one has not, goes.
 */
export function inPieces(nights: readonly NightInput[]): { nights: NightInput[], complete: { from: LocalDate, to: LocalDate } }[] {
  return Array.from({ length: Math.ceil(nights.length / MAX_NIGHTS_AT_ONCE) }, (_, index) => {
    const start = index * MAX_NIGHTS_AT_ONCE
    const piece = nights.slice(start, start + MAX_NIGHTS_AT_ONCE)
    return { nights: piece, complete: { from: index === 0 ? piece[0]!.date : addDays(nights[start - 1]!.date, 1), to: piece.at(-1)!.date } }
  })
}
