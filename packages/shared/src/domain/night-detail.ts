/**
 * One night looked at closely: what every half a minute of it was, how much of it passed awake, and
 * where on the clock it began and ended. None of it is a score: these are numbers to show next to
 * what is usual for the same person (usualRange in nights.ts).
 */
import { MAX_NIGHT_MINUTES } from './nights'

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
