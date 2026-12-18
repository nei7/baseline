import { type Night, type UsualRange, usualRange } from '@baseline/shared'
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

/** What was usual for the person before a night, by one of its numbers and the same tracker. */
export const usualOf = (nights: readonly Night[], night: Night, metric: NightMetric): UsualRange | null =>
  usualRange(nights.map(item => ({ date: item.date, tracker: item.tracker, value: nightValue(item, metric) })), night)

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

const unbroken = (text: string): string => text.replaceAll(' ', '\u00A0')
