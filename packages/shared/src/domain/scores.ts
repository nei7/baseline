/**
 * Scores: of a night, of how the body came out of it, and of how stirred up it was through a day.
 * Until 2026-12-23 the app had none of them, on purpose. The owner asked for what they know from
 * WHOOP, whose formulas are not published, so these are the app's own and their numbers are not
 * WHOOP's. Every one of them is shown with the parts it is made of.
 *
 * What is a finding and what is a choice:
 *  - The parts are measures the sources in content/score-sources.ts speak of: how long sleep was next
 *    to what an adult needs, how alike the nights lie on the clock, how much of a night was sleep, and
 *    the variability and the rate of the heart at night next to the same person's own nights.
 *  - How much each part weighs, where a band begins and every least spread below are choices of this
 *    app. Nobody has tested these scores against anything. The screen says so.
 *
 * Only the server works them out, when they are read, and nothing of them is kept: the phone and the
 * browser show its answer, as they do the load. A score earns no points and is no target.
 */
import { type LocalDate, addDays } from '../dates'
import { USUAL_MIN_NIGHTS, USUAL_WINDOW_DAYS } from './nights'
import { type CalmPiece, PIECE_MIN, type UsualCalm } from './signals'

/** Where on its scale a score is. The words for them differ by score and are never "bad". */
export const LEVEL_BANDS = ['low', 'mid', 'high'] as const
export type LevelBand = (typeof LEVEL_BANDS)[number]

const bandOf = (value: number, from: { mid: number, high: number }): LevelBand => (value >= from.high ? 'high' : value >= from.mid ? 'mid' : 'low')
const within = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value))
const percent = (share: number): number => Math.round(within(share, 0, 1) * 100)

const DAY_MIN = 24 * 60

// ---- the night --------------------------------------------------------------------------------

/** What a night is measured against until the person says how long they mean to sleep: the middle of the 7 to 9 hours advised for adults. */
export const DEFAULT_SLEEP_NEED_MIN = 8 * 60

/** How much of the score each part is. Sleep long enough is most of it: of the three it is the one with the firmest ground. */
export const SLEEP_WEIGHTS = { hours: 0.7, regular: 0.15, steady: 0.15 } as const

/** A night is compared with those of this many days before it, and with no fewer of them than this. */
export const REGULAR_DAYS = 7
export const REGULAR_MIN_NIGHTS = 3

/**
 * The share of the time between falling asleep and waking up that was sleep: nothing of this part
 * below the first, all of it from the second. Not the sleep efficiency of the papers, which counts
 * from going to bed: no device here knows when that was, so the bounds are set higher than theirs.
 */
export const STEADY_FROM = 0.75
export const STEADY_FULL = 0.9

export const SLEEP_BAND_FROM = { mid: 70, high: 85 } as const

/** What it takes of a night to score it. */
export interface ScoredNight {
  date: LocalDate
  /** Where on the clock of the person it began, in minutes counted from noon (clockMinutes of night-detail.ts). */
  startClock: number
  /** Minutes from falling asleep to waking up, and those of them that were sleep. */
  spanMin: number
  asleepMin: number
}

const lengthOf = (night: ScoredNight): number => within(night.spanMin, 0, DAY_MIN)

/** The minutes of a day that lay in both nights, each put where it began on the clock. */
function sharedMin(one: ScoredNight, other: ScoredNight): number {
  const [oneEnd, otherLength] = [one.startClock + lengthOf(one), lengthOf(other)]
  let shared = 0
  // A night that began before noon lies at the other end of the clock: it is tried a day earlier and a day later too.
  for (const shift of [-DAY_MIN, 0, DAY_MIN]) {
    const start = other.startClock + shift
    shared += Math.max(0, Math.min(oneEnd, start + otherLength) - Math.max(one.startClock, start))
  }
  return Math.min(shared, lengthOf(one), otherLength)
}

/**
 * How alike two nights lie on the clock, from 0 to 1. Of the minutes of a day, the share in which
 * both were night or both were not, put on the scale of the Sleep Regularity Index (Phillips 2017):
 * 1 when they lie the same, 0 when they agree no more than by chance. The index compares every half
 * minute of sleep and waking a day apart; this compares only when each night began and ended, since
 * that is all every device gives.
 */
export function alikeOnClock(one: ScoredNight, other: ScoredNight): number {
  const apart = lengthOf(one) + lengthOf(other) - 2 * sharedMin(one, other)
  return within(2 * (1 - apart / DAY_MIN) - 1, 0, 1)
}

/** How alike a night lies to those of the days before it, from 0 to 1. null when there are too few of them. */
export function regularity(night: ScoredNight, earlier: readonly ScoredNight[]): number | null {
  const from = addDays(night.date, -REGULAR_DAYS)
  const before = earlier.filter((other) => other.date >= from && other.date < night.date)
  if (before.length < REGULAR_MIN_NIGHTS) return null
  return before.reduce((sum, other) => sum + alikeOnClock(night, other), 0) / before.length
}

export interface NightScore {
  /** From 0 to 100. */
  score: number
  band: LevelBand
  /** The parts, each from 0 to 100. */
  hours: number
  /** null: too few nights before this one to say. The score is then made of the other two. */
  regular: number | null
  steady: number
}

/**
 * The score of a night: how much of the sleep the person needs it had, how alike it lay to the nights
 * before, and how much of it was sleep. The stages of sleep are no part of it: from a wrist they are
 * too often wrong to grade a night by. `needMin` is the person's own aim, or the default above.
 */
export function sleepScore(night: ScoredNight, earlier: readonly ScoredNight[], needMin: number): NightScore {
  const hours = needMin > 0 ? within(night.asleepMin / needMin, 0, 1) : 0
  const share = night.spanMin > 0 ? within(night.asleepMin / night.spanMin, 0, 1) : 0
  const steady = within((share - STEADY_FROM) / (STEADY_FULL - STEADY_FROM), 0, 1)
  const regular = regularity(night, earlier)
  const parts: (readonly [number, number])[] = [
    [hours, SLEEP_WEIGHTS.hours],
    [steady, SLEEP_WEIGHTS.steady],
    ...(regular === null ? [] : [[regular, SLEEP_WEIGHTS.regular] as const])
  ]
  const weight = parts.reduce((sum, [, its]) => sum + its, 0)
  const score = percent(parts.reduce((sum, [part, its]) => sum + part * its, 0) / weight)
  return { score, band: bandOf(score, SLEEP_BAND_FROM), hours: percent(hours), regular: regular === null ? null : percent(regular), steady: percent(steady) }
}

// ---- recovery ---------------------------------------------------------------------------------

/** How much of the score each part is. The variability of the heart is half of it, as in the monitoring of athletes it leads. */
export const RECOVERY_WEIGHTS = { hrv: 0.5, resting: 0.25, sleep: 0.25 } as const

/** 50 is a night like the person's usual one, so the middle band lies around it. */
export const RECOVERY_BAND_FROM = { mid: 34, high: 67 } as const

/** What keeps a night from having a recovery: it has no variability or no resting pulse, or too few nights before it have. */
export const RECOVERY_MISSING = ['hrv', 'resting', 'nights'] as const
export type RecoveryMissing = (typeof RECOVERY_MISSING)[number]

/**
 * Nights very much alike would make any small change look large. The spread of the nights before is
 * taken to be no less than this: 0.05 of the natural logarithm of RMSSD (about 5%), and one beat.
 */
export const LEAST_SPREAD = { hrv: 0.05, resting: 1 } as const

/** What it takes of a night to say how the body came out of it. */
export interface BodyNight {
  date: LocalDate
  /** What measured it. Trackers joined together are one. */
  line: string
  /** RMSSD in milliseconds, and beats a minute. */
  hrvMs: number | null
  restingHr: number | null
}

/** The share of a normal spread that lies below a value so many standard deviations from the mean (Abramowitz and Stegun 7.1.26). */
export function shareBelow(deviations: number): number {
  const x = Math.abs(deviations) / Math.SQRT2
  const t = 1 / (1 + 0.3275911 * x)
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)
  return deviations >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf)
}

/** How many standard deviations a value lies above the mean of others. */
function deviationsFrom(value: number, others: readonly number[], leastSpread: number): number {
  const mean = others.reduce((sum, other) => sum + other, 0) / others.length
  const spread = Math.sqrt(others.reduce((sum, other) => sum + (other - mean) ** 2, 0) / (others.length - 1))
  return (value - mean) / Math.max(spread, leastSpread)
}

export interface NightRecovery {
  /** From 0 to 100. 50: like the person's usual night. */
  score: number
  band: LevelBand
  /** The parts, each from 0 to 100: where the variability and the resting pulse of the night stand among the nights before, and the score of its sleep. */
  hrv: number
  resting: number
  sleep: number
}

/**
 * How the body came out of a night, next to the same person's nights of the four weeks before on the
 * same line of trackers: a higher variability and a lower resting pulse than usual raise it, and so
 * does the score of the sleep. The variability is compared by its logarithm, as it is in the papers.
 * It says where a night stands among the person's own, and nothing of whether they are well.
 *
 * `nights` is how many of the nights before have both numbers. Without a recovery, `missing` says why.
 */
export function recoveryOf(night: BodyNight, past: readonly BodyNight[], sleep: number): { recovery: NightRecovery | null, missing: RecoveryMissing[], nights: number } {
  const from = addDays(night.date, -USUAL_WINDOW_DAYS)
  const before = past.filter((other) => other.line === night.line && other.date >= from && other.date < night.date)
  const variabilities = before.flatMap(({ hrvMs }) => (hrvMs !== null && hrvMs > 0 ? [Math.log(hrvMs)] : []))
  const pulses = before.flatMap(({ restingHr }) => (restingHr !== null ? [restingHr] : []))
  const nights = Math.min(variabilities.length, pulses.length)

  const missing: RecoveryMissing[] = []
  if (night.hrvMs === null || night.hrvMs <= 0) missing.push('hrv')
  if (night.restingHr === null) missing.push('resting')
  if (nights < USUAL_MIN_NIGHTS) missing.push('nights')
  if (night.hrvMs === null || night.hrvMs <= 0 || night.restingHr === null || nights < USUAL_MIN_NIGHTS) return { recovery: null, missing, nights }

  const hrv = shareBelow(deviationsFrom(Math.log(night.hrvMs), variabilities, LEAST_SPREAD.hrv))
  // A lower pulse than usual is the better sign, so it is looked at from the other side.
  const resting = shareBelow(-deviationsFrom(night.restingHr, pulses, LEAST_SPREAD.resting))
  const score = percent(hrv * RECOVERY_WEIGHTS.hrv + resting * RECOVERY_WEIGHTS.resting + (within(sleep, 0, 100) / 100) * RECOVERY_WEIGHTS.sleep)
  return { recovery: { score, band: bandOf(score, RECOVERY_BAND_FROM), hrv: percent(hrv), resting: percent(resting), sleep: Math.round(within(sleep, 0, 100)) }, missing, nights }
}

// ---- stress through a day ---------------------------------------------------------------------

/** The level goes from 0 to this. 1 is what is usual for the person; 2 is the edge of their usual range, with the two numbers taken together. */
export const STRESS_MOST = 3
export const STRESS_BAND_FROM = { mid: 1, high: 2 } as const

/** A day has a level when this many of its pieces have one: an hour of sitting still. */
export const STRESS_MIN_PIECES = 12

/**
 * A usual range narrower than this would turn a beat or two into a high level. The half of the range
 * a level is counted in is taken to be no less than this: beats a minute, and milliseconds of RMSSD.
 */
export const LEAST_HALF_RANGE = { beats: 3, hrv: 5 } as const

/**
 * How stirred up the body was in a piece of a day spent still, from 0 to 3, to one decimal place: how
 * far the pulse was above and its variability below the middle of what is usual for the person, each
 * counted in halves of their usual range. In the middle of both it is 1, at the edge of both 2, so
 * what arousedStretches of signals.ts marks is a level above 2, unless the usual range is narrower
 * than the least half below.
 *
 * It is the body, not the mind: coffee, heat, joy, a meal and an infection raise it like nerves do,
 * and no device can tell which (content/signal-sources.ts). The screen says so next to the number.
 */
export function stressLevel(piece: Pick<CalmPiece, 'beats' | 'hrv'>, usual: UsualCalm): number {
  const up = (piece.beats - usual.mid.beats) / Math.max(usual.beats.high - usual.mid.beats, LEAST_HALF_RANGE.beats)
  const down = (usual.mid.hrv - piece.hrv) / Math.max(usual.mid.hrv - usual.hrv.low, LEAST_HALF_RANGE.hrv)
  return Math.round(within(1 + (up + down) / 2, 0, STRESS_MOST) * 10) / 10
}

/** The level of every piece of a day. null where the body moved or slept, where nothing measured it, and where nothing is usual yet. */
export function stressLevels(pieces: readonly (CalmPiece | null)[], usualOf: (line: string) => UsualCalm | null): (number | null)[] {
  return pieces.map((piece) => {
    const usual = piece && usualOf(piece.line)
    return piece && usual ? stressLevel(piece, usual) : null
  })
}

export interface DayStress {
  /** The mean level of the pieces that have one, to one decimal place. */
  average: number
  band: LevelBand
  /** Minutes at a level below 1, from 1 and from 2. */
  lowMin: number
  midMin: number
  highMin: number
  /** Minutes that have a level: awake and still. The rest of the day is not known, and not calm. */
  measuredMin: number
}

/** A day from the levels of its pieces. null when too few of them have one. */
export function stressDay(levels: readonly (number | null)[]): DayStress | null {
  const found = levels.filter((level) => level !== null)
  if (found.length < STRESS_MIN_PIECES) return null
  const average = Math.round((found.reduce((sum, level) => sum + level, 0) / found.length) * 10) / 10
  const minutes = (band: LevelBand) => found.filter((level) => bandOf(level, STRESS_BAND_FROM) === band).length * PIECE_MIN
  return { average, band: bandOf(average, STRESS_BAND_FROM), lowMin: minutes('low'), midMin: minutes('mid'), highMin: minutes('high'), measuredMin: found.length * PIECE_MIN }
}
