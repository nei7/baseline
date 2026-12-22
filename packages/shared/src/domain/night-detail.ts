/**
 * One night looked at closely: what every half a minute of it was, how much of it passed awake, and
 * where on the clock it began and ended. None of it is a score: these are numbers to show next to
 * what is usual for the same person (usualRange in nights.ts).
 */
import { type LocalDate, addDays } from '../dates'
import { MAX_NIGHT_MINUTES, type NightValue, USUAL_MIN_NIGHTS, USUAL_WINDOW_DAYS } from './nights'

/** The timeline of a night says what the person was in every stretch this long, in seconds. */
export const STAGE_SEC = 30

/** What such a stretch can be, by its letter in the timeline. */
export const STAGES = { awake: 'a', light: 'l', deep: 'd', rem: 'r', asleep: 's', missing: '-' } as const
export type Stage = (typeof STAGES)[keyof typeof STAGES]

/** The longest timeline, in letters: that of the longest night. */
export const MAX_STAGES = (MAX_NIGHT_MINUTES * 60) / STAGE_SEC

/** Being awake for less than this, in minutes, is not counted as waking up in the night. */
export const AWAKENING_MIN = 5

/** One stage in a row, from a half minute of the night up to another (not included). */
export interface StageRun {
  stage: Stage
  from: number
  to: number
}

/** The stretches a timeline is made of, in order. */
export function stageRuns(stages: string): StageRun[] {
  const runs: StageRun[] = []
  for (let at = 0; at < stages.length; at++) {
    const last = runs.at(-1)
    if (last && last.stage === stages[at]) last.to = at + 1
    else runs.push({ stage: stages[at] as Stage, from: at, to: at + 1 })
  }
  return runs
}

/**
 * How many times the person woke up in the night for long enough to count. Lying awake before the
 * first sleep and after the last is not waking up in the night, whatever is missing around it.
 */
export function awakenings(stages: string): number {
  const runs = stageRuns(stages)
  const asleep = ({ stage }: StageRun) => stage !== STAGES.awake && stage !== STAGES.missing
  const [first, last] = [runs.findIndex(asleep), runs.findLastIndex(asleep)]
  return runs.filter((run, index) => run.stage === STAGES.awake && index > first && index < last && (run.to - run.from) * STAGE_SEC >= AWAKENING_MIN * 60).length
}

/**
 * The minutes of a night its timeline says nothing about. Nobody knows whether they were sleep, so
 * the time awake and the share of sleep of such a night are less sure, and the screen says so.
 */
export function missingMinOf(stages: string): number {
  const missing = stageRuns(stages).reduce((sum, run) => sum + (run.stage === STAGES.missing ? run.to - run.from : 0), 0)
  return Math.round((missing * STAGE_SEC) / 60)
}

/** What it takes of a night to say how much of it was sleep. */
export interface NightSpan {
  startedAt: string
  endedAt: string
  asleepMin: number
}

const spanMin = (night: NightSpan): number => Math.round((Date.parse(night.endedAt) - Date.parse(night.startedAt)) / 60_000)

/** The minutes between falling asleep and waking up that were not sleep. */
export function awakeMinOf(night: NightSpan): number {
  return Math.max(0, spanMin(night) - night.asleepMin)
}

/** Sleep as a share of the time between falling asleep and waking up, from 0 to 1. */
export function asleepShareOf(night: NightSpan): number {
  const span = spanMin(night)
  return span > 0 ? Math.min(1, night.asleepMin / span) : 0
}

const DAY_MIN = 24 * 60

/**
 * What the clock of the person showed at a moment, in minutes counted from noon: 0 at 12:00, 690 at
 * 23:30, 750 at 0:30, 1140 at 7:00. Counted from midnight, the evenings of somebody who falls asleep
 * around it would lie at both ends of the day, and nothing between them could be called usual.
 */
export function clockMinutes(moment: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(moment)
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((entry) => entry.type === type)?.value ?? 0)
  return (part('hour') * 60 + part('minute') + DAY_MIN / 2) % DAY_MIN
}

// ---- the last nights next to those before them ------------------------------------------------

/** The last nights are those of this many days, the night that is looked at among them, and at least this many of them. */
export const LATELY_DAYS = 7
export const LATELY_MIN_NIGHTS = 5

/** A mean, and how many nights it is of. */
export interface NightsMean {
  mean: number
  nights: number
}

export interface LatelyAndBefore {
  /** The week that ends on the night. */
  lately: NightsMean
  /** The four weeks before that week. */
  before: NightsMean
}

/**
 * The mean of one number of the nights in the week that ends on a night, next to its mean in the four
 * weeks before that week. Two numbers to read side by side, and no verdict about the difference. As
 * in usualRange, only the nights of the same tracker count. null when either has too few nights.
 *
 * How many are too few is our own choice and no finding: five of the seven, since a week is rarely
 * whole, and of the four weeks as many as a usual range needs. Leota 2026 (content/night-sources.ts)
 * found the mean sleep of a person sound from seven nights, so one of five is a little less so.
 */
export function latelyAndBefore(nights: readonly NightValue[], { date, tracker }: { date: LocalDate; tracker: string }): LatelyAndBefore | null {
  const week = addDays(date, -LATELY_DAYS)
  const from = addDays(week, -USUAL_WINDOW_DAYS)
  const meanOf = (after: LocalDate, until: LocalDate): NightsMean => {
    const values = nights.flatMap((night) => (night.tracker === tracker && night.date > after && night.date <= until && night.value !== null ? [night.value] : []))
    return { mean: values.reduce((sum, value) => sum + value, 0) / values.length, nights: values.length }
  }
  const [lately, before] = [meanOf(week, date), meanOf(from, week)]
  return lately.nights < LATELY_MIN_NIGHTS || before.nights < USUAL_MIN_NIGHTS ? null : { lately, before }
}
