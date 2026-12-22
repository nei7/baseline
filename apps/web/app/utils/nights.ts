import { type LocalDate, MAX_NIGHTS_AT_ONCE, type Night, type NightInput, type Tracker, type UsualRange, addDays, asleepShareOf, awakeMinOf, clockMinutes, usualRange } from '@baseline/shared'
import { formatDecimal } from './numbers'
import { formatMinutes } from './plan'

/** What is shown of a night wherever there is one, in this order. The phone shows the same four (scripts/export-mobile.ts). */
export const NIGHT_METRICS = ['asleep', 'hrv', 'restingHr', 'breaths'] as const
export type NightMetric = (typeof NIGHT_METRICS)[number]

/** Everything the list of nights can say of one of them in a number. */
export type NightNumber = NightMetric | 'fellAsleep' | 'wokeUp' | 'awake' | 'share' | 'deep' | 'rem' | 'light'

/** What the chart of many nights can show, in this order. */
export const CHART_METRICS = [...NIGHT_METRICS, 'awake', 'deep', 'rem'] as const satisfies readonly NightNumber[]
export type ChartMetric = (typeof CHART_METRICS)[number]

/**
 * Minutes asleep, awake or in a stage, RMSSD in milliseconds, beats and breaths a minute, sleep as a
 * share of the time from falling asleep to waking up (0 to 1), and for the two hours the minutes the
 * person's clock had counted since noon (clockMinutes). Without a time zone the clock is that of the device.
 */
export function nightValue(night: Night, metric: NightNumber, timeZone?: string): number | null {
  const clock = (moment: string) => clockMinutes(new Date(moment), timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone)
  switch (metric) {
    case 'asleep': return night.asleepMin
    case 'hrv': return night.hrvMs
    case 'restingHr': return night.restingHr
    case 'breaths': return night.breathsPerMin
    case 'fellAsleep': return clock(night.startedAt)
    case 'wokeUp': return clock(night.endedAt)
    case 'awake': return awakeMinOf(night)
    case 'share': return asleepShareOf(night)
    case 'deep': return night.deepMin
    case 'rem': return night.remMin
    case 'light': return night.lightMin
  }
}

/** The tracker the nights of another are shown under: the one it is joined to, or itself. */
export const shownUnder = (trackers: readonly Tracker[], id: string): string => trackers.find(tracker => tracker.id === id)?.joinedTo ?? id

/** One number of every night, each under the tracker it is shown under: what the rules for many nights take. */
export const valuesOf = (nights: readonly Night[], metric: NightNumber, trackers: readonly Tracker[], timeZone?: string) =>
  nights.map(item => ({ date: item.date, tracker: shownUnder(trackers, item.tracker), value: nightValue(item, metric, timeZone) }))

/** What was usual for the person before a night, by one of its numbers and the same tracker, with those joined to it. */
export const usualOf = (nights: readonly Night[], night: Night, metric: NightNumber, trackers: readonly Tracker[], timeZone?: string): UsualRange | null =>
  usualRange(valuesOf(nights, metric, trackers, timeZone), { date: night.date, tracker: shownUnder(trackers, night.tracker) })

const LENGTHS: readonly NightNumber[] = ['asleep', 'awake', 'deep', 'rem', 'light']
const CLOCKS: readonly NightNumber[] = ['fellAsleep', 'wokeUp']

export const nightDigits = (metric: NightNumber): number => (metric === 'breaths' ? 1 : 0)
/** On a chart sleep is counted in hours, and what is shorter in minutes. */
export const nightUnit = (metric: NightNumber): string => (metric === 'asleep' ? 'h' : metric === 'hrv' ? 'ms' : LENGTHS.includes(metric) ? 'min' : '/min')

/** `23:40` for 700 minutes since noon. */
export function clockText(sinceNoon: number): string {
  const minute = (((Math.round(sinceNoon) + 720) % 1440) + 1440) % 1440
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
}

const percent = (share: number): number => Math.round(share * 100)

/** `7 h 11 min`, `64 ms`, `52/min`, `23:40`, `93%`. */
export function nightText(metric: NightNumber, value: number): string {
  if (LENGTHS.includes(metric)) return formatMinutes(Math.round(value))
  if (CLOCKS.includes(metric)) return clockText(value)
  if (metric === 'share') return `${percent(value)}%`
  return `${formatDecimal(value, nightDigits(metric))}${metric === 'hrv' ? ' ' : ''}${nightUnit(metric)}`
}

/** `6 h 40 min – 8 h`, `58–71 ms`, `23:10–23:50`; a single value when both ends read the same. A line may break at the dash and nowhere else. */
export function usualText(metric: NightNumber, range: UsualRange): string {
  const low = nightText(metric, range.low)
  const high = nightText(metric, range.high)
  if (low === high) return unbroken(low)
  if (LENGTHS.includes(metric)) return `${unbroken(low)} – ${unbroken(high)}`
  if (CLOCKS.includes(metric)) return `${low}–${high}`
  return `${metric === 'share' ? percent(range.low) : formatDecimal(range.low, nightDigits(metric))}–${unbroken(high)}`
}

/** For a date in words: the year is said only when it is not this one. */
export const yearSaid = (date: LocalDate, today: LocalDate): 'numeric' | undefined => (date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric')

/** The same words with spaces that keep a line from breaking between them. */
export const unbroken = (text: string): string => text.replaceAll(' ', '\u00A0')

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
