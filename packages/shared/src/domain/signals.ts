/**
 * Steps and the pulse through the day, measured by several devices at once. Their numbers are never
 * added up, averaged or made to agree: each piece of the day is taken from one device, the first one
 * in the order the person chose that measured it, and stays what that device measured.
 */
import { type LocalDate, addDays } from '../dates'
import { USUAL_MIN_NIGHTS, USUAL_WINDOW_DAYS, type UsualRange, quantile } from './nights'

/** What devices measure. Which of them is the main one is chosen for each apart. */
export const SIGNALS = ['sleep', 'steps', 'heart'] as const
export type Signal = (typeof SIGNALS)[number]

/**
 * The steps a phone counted by itself. The ids of such trackers begin with this, so that a screen can
 * say what they are: a phone left on the table counts nothing, and does not know that it was left.
 */
export const PHONE_STEPS = 'baseline.phone.'

export const HOURS = 24
/** The pulse of a day is kept in pieces this long, in minutes. */
export const PIECE_MIN = 5
export const PIECES = (HOURS * 60) / PIECE_MIN
/** That of a workout in shorter ones, in seconds: between sets it falls within a minute. */
export const WORKOUT_PIECE_SEC = 5

/** What a wrist can plausibly measure, in beats a minute, and RMSSD in milliseconds. */
export const PULSE_RANGE = { min: 25, max: 230 } as const
export const CALM_HRV_RANGE = { min: 1, max: 400 } as const
/** More steps than this in an hour are a slip of the counter. */
export const MOST_STEPS_AN_HOUR = 15_000

/** One value for each hour or piece of a day. null: not measured. */
export type Measured = readonly (number | null)[]

// ---- steps ------------------------------------------------------------------------------------

/** An hour counts as measured when the device was worn for this much of it. */
export const WORN_ENOUGH_MIN = 30

export interface StepHours {
  steps: Measured
  /** Minutes the device was on the body in each hour. null where it cannot tell, as a phone cannot. */
  wornMin: Measured
}

export interface CountedSteps {
  total: number
  /** The steps of each hour and the tracker that counted them. null where nothing did. */
  steps: (number | null)[]
  trackers: (string | null)[]
}

/**
 * The steps of a day from all that counted them, the main one first. Hour by hour it is the first one
 * that was worn for at least half of it, so the phone fills in for a strap on its charger. Where none
 * was, it is the one that counted the most: each of them missed something. null when nothing counted.
 */
export function countedSteps(sources: readonly ({ tracker: string } & StepHours)[]): CountedSteps | null {
  const counted: CountedSteps = { total: 0, steps: [], trackers: [] }
  for (let hour = 0; hour < HOURS; hour++) {
    const there = sources.flatMap(({ tracker, steps, wornMin }) => {
      const count = steps[hour] ?? null
      return count === null ? [] : [{ tracker, count, worn: wornMin[hour] ?? null }]
    })
    const chosen = there.find(({ worn }) => worn === null || worn >= WORN_ENOUGH_MIN) ?? there.reduce<(typeof there)[number] | undefined>((most, next) => (most && most.count >= next.count ? most : next), undefined)
    counted.steps.push(chosen?.count ?? null)
    counted.trackers.push(chosen?.tracker ?? null)
    counted.total += chosen?.count ?? 0
  }
  return counted.trackers.some((tracker) => tracker !== null) ? counted : null
}

/**
 * A day sent again. A device may have seen only a part of it this time: an hour it leaves out stays as
 * it was, and so does one it was worn for longer when it counted it before.
 */
export function mergedSteps(known: StepHours, sent: StepHours): { steps: (number | null)[], wornMin: (number | null)[] } {
  const merged = { steps: [...known.steps], wornMin: [...known.wornMin] }
  for (let hour = 0; hour < HOURS; hour++) {
    const steps = sent.steps[hour] ?? null
    if (steps === null) continue
    const [before, now] = [known.wornMin[hour] ?? null, sent.wornMin[hour] ?? null]
    if ((known.steps[hour] ?? null) !== null && before !== null && now !== null && before > now) continue
    merged.steps[hour] = steps
    merged.wornMin[hour] = now
  }
  return merged
}

// ---- the pulse --------------------------------------------------------------------------------

/** The first measured value of each piece, and whose it is. */
export function countedHeart(sources: readonly { tracker: string, beats: Measured }[], pieces: number = PIECES): { beats: (number | null)[], trackers: (string | null)[] } {
  const counted = { beats: [] as (number | null)[], trackers: [] as (string | null)[] }
  for (let piece = 0; piece < pieces; piece++) {
    const chosen = sources.find(({ beats }) => (beats[piece] ?? null) !== null)
    counted.beats.push(chosen?.beats[piece] ?? null)
    counted.trackers.push(chosen?.tracker ?? null)
  }
  return counted
}

/** What was measured now, and what was known where nothing was. */
export const filledIn = (known: Measured, sent: Measured): (number | null)[] => Array.from({ length: Math.max(known.length, sent.length) }, (_, piece) => sent[piece] ?? known[piece] ?? null)

/** The mean and the highest of the values there are. null when there are none. */
export function heartSummary(beats: Measured): { average: number, highest: number } | null {
  const found = beats.filter((value) => value !== null)
  if (found.length === 0) return null
  return { average: Math.round(found.reduce((sum, value) => sum + value, 0) / found.length), highest: found.reduce((most, value) => Math.max(most, value)) }
}

// ---- when the body was stirred up -------------------------------------------------------------

/**
 * A quicker pulse with less variability while somebody sits still is the body being stirred up: by
 * nerves as well as by joy, coffee, heat, a meal or an illness. No device can tell which. So it is
 * compared only with what is usual for the same person on the same device, and it is called what it is.
 * Since 2026-12-23, by the owner's decision, it also has a level from 0 to 3 (scores.ts): how far from
 * the usual the body was, never why. What it is worth is told by the sources in content/signal-sources.ts.
 */

/** After moving, the pulse needs a while to settle: this many pieces before one have to be still too. */
export const SETTLING_PIECES = 2
/** After a workout it needs longer, in minutes. A choice of ours, not a number from a study. */
export const AFTER_WORKOUT_MIN = 60
/** A stretch is told from a slip of the sensor by its length, in pieces. */
export const LEAST_AROUSED_PIECES = 2

/** A piece of a day spent awake and still. */
export interface CalmPiece {
  /** What measured it. Trackers joined together are one. */
  line: string
  beats: number
  hrv: number
}

/**
 * The pieces of a day that can be compared: still for long enough, awake, and with both numbers.
 * `left` are those to be left out whatever was measured: the night, and workouts.
 */
export function calmPieces(day: { lines: readonly (string | null)[], stillBeats: Measured, hrv: Measured, left: ReadonlySet<number> }): (CalmPiece | null)[] {
  const still = (piece: number) => (day.stillBeats[piece] ?? null) !== null
  return Array.from({ length: PIECES }, (_, piece) => {
    const [line, beats, hrv] = [day.lines[piece] ?? null, day.stillBeats[piece] ?? null, day.hrv[piece] ?? null]
    if (line === null || beats === null || hrv === null || day.left.has(piece) || piece < SETTLING_PIECES) return null
    for (let before = piece - SETTLING_PIECES; before < piece; before++) if (!still(before)) return null
    return { line, beats, hrv }
  })
}

export interface UsualCalm {
  beats: UsualRange
  hrv: UsualRange
  /** The middle of each: half of the calm pieces lay below it. What a level of stress is counted from (scores.ts). */
  mid: { beats: number, hrv: number }
}

/**
 * Between which values the calm pieces of the four weeks before a day lay (eight in ten), by one line.
 * null when they are from too few days. `days` says from how many.
 */
export function usualCalm(past: readonly { date: LocalDate, pieces: readonly (CalmPiece | null)[] }[], { date, line }: { date: LocalDate, line: string }): { usual: UsualCalm | null, days: number } {
  const from = addDays(date, -USUAL_WINDOW_DAYS)
  const days = past.filter((day) => day.date >= from && day.date < date).map((day) => day.pieces.filter((piece): piece is CalmPiece => piece?.line === line)).filter((pieces) => pieces.length > 0)
  if (days.length < USUAL_MIN_NIGHTS) return { usual: null, days: days.length }
  const range = (value: (piece: CalmPiece) => number): UsualRange & { mid: number } => {
    const sorted = days.flat().map(value).sort((a, b) => a - b)
    return { low: quantile(sorted, 0.1), high: quantile(sorted, 0.9), mid: quantile(sorted, 0.5) }
  }
  const [{ mid: beatsMid, ...beats }, { mid: hrvMid, ...hrv }] = [range((piece) => piece.beats), range((piece) => piece.hrv)]
  return { usual: { beats, hrv, mid: { beats: beatsMid, hrv: hrvMid } }, days: days.length }
}

/** Where the pulse was above and its variability below the usual for long enough: from a piece, up to another (not included). */
export function arousedStretches(pieces: readonly (CalmPiece | null)[], usualOf: (line: string) => UsualCalm | null): { from: number, to: number }[] {
  const stretches: { from: number, to: number }[] = []
  let from: number | null = null
  for (let piece = 0; piece <= pieces.length; piece++) {
    const calm = pieces[piece] ?? null
    const usual = calm && usualOf(calm.line)
    const stirred = calm !== null && usual !== null && calm.beats > usual.beats.high && calm.hrv < usual.hrv.low
    if (stirred) from ??= piece
    else if (from !== null) {
      if (piece - from >= LEAST_AROUSED_PIECES) stretches.push({ from, to: piece })
      from = null
    }
  }
  return stretches
}
