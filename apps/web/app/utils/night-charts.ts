import { type LocalDate, type Night, STAGES, type Stage, type Tracker, WEEKS_FROM_DAYS, addDays, awakeMinOf, clockMinutes, diffDays, weeklyMeans } from '@baseline/shared'
import type { Axis } from './chart'
import { shownUnder } from './nights'

/**
 * What the charts of nights are drawn from: the rows of one night's timeline, and the bars of many
 * nights. The stages have an order, from awake to deep, and are always shown in it; each has its step
 * of one hue (--stage-* in main.css) and, on the timeline, a row of its own.
 */
export const STAGE_KEYS = ['awake', 'rem', 'light', 'deep'] as const
export type StageKey = (typeof STAGE_KEYS)[number]

export const stageColor = (key: StageKey): string => `var(--stage-${key})`

/** What a row of the timeline is called: a stage, or sleep that was not told apart into stages. */
export type StageName = StageKey | 'asleep'

export interface StageRow {
  letter: Stage
  name: StageName
  color: string
}

/**
 * The rows of a timeline, from the top: awake, REM, light, deep. One that tells only sleep from being
 * awake has those two. Where sleep without a stage stands among stages it gets a row of its own in
 * grey, because every step of the hue already means a stage.
 */
export function stageRows(stages: string): StageRow[] {
  const has = (letter: Stage) => stages.includes(letter)
  const told = has(STAGES.rem) || has(STAGES.light) || has(STAGES.deep)
  const row = (key: StageKey): StageRow => ({ letter: STAGES[key], name: key, color: stageColor(key) })
  return [
    row('awake'),
    ...(has(STAGES.asleep) ? [{ letter: STAGES.asleep, name: 'asleep' as const, color: told ? 'var(--ui-border-accented)' : stageColor('light') }] : []),
    ...(told ? [row('rem'), row('light'), row('deep')] : [])
  ]
}

/** The minutes of every stage of a night, being awake among them. null unless the tracker told all three stages of sleep. */
export function stageMinutes(night: Night): Record<StageKey, number> | null {
  const { deepMin, remMin, lightMin } = night
  return deepMin === null || remMin === null || lightMin === null ? null : { awake: awakeMinOf(night), rem: remMin, light: lightMin, deep: deepMin }
}

/** The mean pulse of a night, from the pieces it was measured in. */
export function meanPulse(beats: readonly (number | null)[]): number | null {
  const measured = beats.filter(value => value !== null)
  return measured.length === 0 ? null : Math.round(measured.reduce((sum, value) => sum + value, 0) / measured.length)
}

/**
 * The whole hours of the person's clock between two moments, as moments, and no more of them than
 * `most`: every hour, or every second, third, fourth, sixth or twelfth one counted from midnight.
 */
export function hourMarks(start: number, end: number, timeZone: string, most: number): number[] {
  // Clocks are whole quarters of an hour apart from UTC.
  const QUARTER = 15 * 60_000
  const hours: { at: number, hour: number }[] = []
  for (let at = Math.ceil(start / QUARTER) * QUARTER; at <= end; at += QUARTER) {
    const sinceNoon = clockMinutes(new Date(at), timeZone)
    if (sinceNoon % 60 === 0) hours.push({ at, hour: (sinceNoon / 60 + 12) % 24 })
  }
  for (const every of [1, 2, 3, 4, 6, 12]) {
    const marks = hours.filter(({ hour }) => hour % every === 0)
    if (marks.length <= Math.max(1, most)) return marks.map(({ at }) => at)
  }
  return []
}

// ---- many nights ------------------------------------------------------------------------------

/** The nights of one line: those of a tracker and of the ones shown under the same one. Never of another device. */
export const lineOf = (nights: readonly Night[], trackers: readonly Tracker[], tracker: string): Night[] =>
  nights.filter(item => shownUnder(trackers, item.tracker) === shownUnder(trackers, tracker))

/** How many days the bars of single nights go back, the day they end on among them. */
export const BARS_DAYS = 30

const lately = <T extends { date: LocalDate }>(days: readonly T[], until: LocalDate): T[] => days.filter(({ date }) => date > addDays(until, -BARS_DAYS) && date <= until)

export interface StageColumn {
  date: LocalDate
  minutes: Record<StageKey, number>
}

/**
 * The stages of the nights of one line as columns, oldest first: the nights of the thirty days that
 * end on a day, or the means of weeks when the nights go back further than single ones can be told
 * apart (the same rule as for the lines of nightLines).
 */
export function stageColumns(nights: readonly Night[], until: LocalDate): { weekly: boolean, columns: StageColumn[] } {
  const told = nights.flatMap((night) => {
    const minutes = stageMinutes(night)
    return minutes ? [{ date: night.date, minutes }] : []
  }).sort((a, b) => (a.date < b.date ? -1 : 1))
  const single = { weekly: false, columns: lately(told, until) }
  if (told.length === 0 || diffDays(told[0]!.date, told.at(-1)!.date) <= WEEKS_FROM_DAYS) return single

  // Every stage is known on the same nights, so the weeks of all four are the same.
  const means = STAGE_KEYS.map(key => weeklyMeans(told.map(({ date, minutes }) => ({ date, value: minutes[key] }))))
  const weeks = means[0]!.map(({ date }, week) => ({ date, minutes: Object.fromEntries(STAGE_KEYS.map((key, index) => [key, means[index]![week]!.value])) as Record<StageKey, number> }))
  return weeks.length < 2 ? single : { weekly: true, columns: weeks }
}

export interface HoursBar {
  date: LocalDate
  /** When the person fell asleep and woke up, in minutes of their clock since noon. A night that ends after the next noon goes on past 1440. */
  from: number
  to: number
}

/** From when to when the person slept on the thirty days that end on a day, oldest first. */
export function hoursBars(nights: readonly Night[], until: LocalDate, timeZone: string): HoursBar[] {
  return lately(nights, until)
    .map((night) => {
      const [from, to] = [clockMinutes(new Date(night.startedAt), timeZone), clockMinutes(new Date(night.endedAt), timeZone)]
      return { date: night.date, from, to: to > from ? to : to + 1440 }
    })
    .sort((a, b) => (a.date < b.date ? -1 : 1))
}

/** An axis of whole hours for minutes since noon: a tick every hour, or every second, third, fourth or sixth, whichever gives about `count`. */
export function clockAxis(min: number, max: number, count = 5): Axis {
  const step = [60, 120, 180, 240, 360].find(minutes => (max - min) / minutes <= count) ?? 720
  const low = Math.floor(min / step) * step
  const high = Math.max(low + step, Math.ceil(max / step) * step)
  return { domain: [low, high], ticks: Array.from({ length: (high - low) / step + 1 }, (_, index) => low + index * step) }
}

/** An axis of whole hours from nothing, for lengths in hours. */
export function hoursAxis(most: number): Axis {
  const step = most <= 5 ? 1 : most <= 10 ? 2 : 4
  const high = Math.max(step, Math.ceil(most / step) * step)
  return { domain: [0, high], ticks: Array.from({ length: high / step + 1 }, (_, index) => index * step) }
}
