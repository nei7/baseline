/**
 * The load of a day and of a workout, from the pulse alone: one number that grows with time and with
 * how near the pulse came to the highest one, and the minutes in each zone of effort. It counts
 * whatever raised the pulse and cannot tell what did. By itself it has no unit and no upper end, so
 * since 2026-12-23 the screen shows it on a scale from 0 to 21 (strainOf below), next to what is usual
 * for the same person. It has no target and earns no points. Only the server works it out, when it is
 * read, so nothing of it is kept.
 *
 * Where the numbers are from:
 *  - What a minute weighs, x·e^(b·x), where x is the share of the heart-rate reserve and b is 1.92 for
 *    men and 1.67 for women: Banister, Morton and Fitz-Clarke (1992), Ann Physiol Anthropol
 *    11(3):345–356, doi:10.2114/ahs1983.11.345, in the appendix. They made it for one training session
 *    and after the way lactate rises with effort; a whole day is our use of it. The multipliers 0.64
 *    and 0.86 often quoted with it are not in the paper and are left out on purpose.
 *  - The zones: Garber et al. (2011), the position stand of the ACSM, Med Sci Sports Exerc
 *    43(7):1334–1359, doi:10.1249/MSS.0b013e318213fefb, table 5.
 *  - The highest pulse from age: Nes et al. (2013), Scand J Med Sci Sports 23(6):697–704,
 *    doi:10.1111/j.1600-0838.2012.01445.x. 3320 healthy adults, with a standard error of 10.8 beats.
 *  - The pulse of the night as the resting one, and ten hours awake for a whole day: Schumann et al.
 *    (2025), the recommendations of INTERLIVE, Sports Med 55(2):275–300,
 *    doi:10.1007/s40279-024-02159-1. Theirs is the lowest mean of two hours of a night; what a tracker
 *    calls the resting pulse of a night may be a little lower.
 */
import { type LocalDate, addDays } from '../dates'
import { USUAL_MIN_NIGHTS, USUAL_WINDOW_DAYS, type UsualRange, quantile } from './nights'
import { ageOn } from './nutrition'
import { type Measured, PIECES, PIECE_MIN, PULSE_RANGE, WORKOUT_PIECE_SEC } from './signals'

const tenth = (value: number): number => Math.round(value * 10) / 10

// ---- what it is worked out from ---------------------------------------------------------------

/** The resting pulse of a day is the median of the nights of this many days up to it, and of no fewer nights than this. */
export const RESTING_WINDOW_DAYS = 28
export const RESTING_MIN_NIGHTS = 3

/** A highest pulse a person may give of themselves: what a wrist can measure, and no less than this. */
export const OWN_HIGHEST_RANGE = { min: 100, max: PULSE_RANGE.max } as const

/** Whether the highest pulse is what the person said of themselves, or worked out from their age. */
export const HIGHEST_FROM = ['own', 'age'] as const

export interface LoadBasis {
  /** Beats a minute, as the highest. */
  resting: number
  highest: number
  highestFrom: (typeof HIGHEST_FROM)[number]
  /** null: not known, and a minute weighs what it does for men. */
  sex: 'female' | 'male' | null
}

/** What is not known: nights with a pulse, or either a date of birth or the person's own highest pulse. */
export const LOAD_MISSING = ['resting', 'highest'] as const
export type LoadMissing = (typeof LOAD_MISSING)[number]

/** null when too few of the nights have a pulse. */
export function restingPulse(nights: readonly { date: LocalDate, restingHr: number | null }[], date: LocalDate): number | null {
  const from = addDays(date, 1 - RESTING_WINDOW_DAYS)
  const found = nights.flatMap((night) => (night.restingHr !== null && night.date >= from && night.date <= date ? [night.restingHr] : [])).sort((a, b) => a - b)
  return found.length < RESTING_MIN_NIGHTS ? null : quantile(found, 0.5)
}

/** The person's own, or else from their age on that day, by the equation of Nes et al. null without either. */
export function highestPulse({ maxHeartRate, birthDate }: { maxHeartRate: number | null, birthDate: LocalDate | null }, date: LocalDate): Pick<LoadBasis, 'highest' | 'highestFrom'> | null {
  if (maxHeartRate !== null) return { highest: maxHeartRate, highestFrom: 'own' }
  return birthDate === null ? null : { highest: Math.round(211 - 0.64 * ageOn(birthDate, date)), highestFrom: 'age' }
}

/** What the load of a day is worked out from, from the nights that count. Without it, what is missing. */
export function loadBasis(
  person: { sex: LoadBasis['sex'], birthDate: LocalDate | null, maxHeartRate: number | null },
  nights: readonly { date: LocalDate, restingHr: number | null }[],
  date: LocalDate
): { basis: LoadBasis | null, missing: LoadMissing[] } {
  const resting = restingPulse(nights, date)
  const highest = highestPulse(person, date)
  const missing: LoadMissing[] = []
  if (resting === null) missing.push('resting')
  if (highest === null) missing.push('highest')
  return { basis: resting !== null && highest !== null ? { resting, ...highest, sex: person.sex } : null, missing }
}

// ---- effort -----------------------------------------------------------------------------------

/** How far a pulse is on the way from the resting one to the highest, from 0 to 1. */
export function reserveShare(beats: number, { resting, highest }: Pick<LoadBasis, 'resting' | 'highest'>): number {
  // A highest pulse that is not above the resting one leaves no reserve, and nothing to call effort.
  if (highest <= resting) return 0
  return Math.min(1, Math.max(0, (beats - resting) / (highest - resting)))
}

export const EFFORT_ZONES = ['light', 'moderate', 'vigorous', 'nearMax'] as const
export type EffortZone = (typeof EFFORT_ZONES)[number]

/** The share of the reserve each zone begins at, as the ACSM has them. Below the first there is no zone. */
export const ZONE_FROM: Record<EffortZone, number> = { light: 0.3, moderate: 0.4, vigorous: 0.6, nearMax: 0.9 }

export function zoneOf(share: number): EffortZone | null {
  return EFFORT_ZONES.findLast((zone) => share >= ZONE_FROM[zone]) ?? null
}

/**
 * Time below this share of the reserve adds nothing to the load. The floor is a rule of this app and
 * not of the paper: a resting pulse from the night and a highest one from age both make low shares
 * come out too high, and most of the number of a day would be sitting and walking about the house.
 */
export const LOAD_FROM = ZONE_FROM.moderate

/** How much more a minute weighs as the pulse nears the highest one: b in e^(b·x) of Banister et al. */
export const LOAD_STEEPNESS = { male: 1.92, female: 1.67 } as const

/** What minutes at one share of the reserve add to the load. */
export function loadOf(minutes: number, share: number, sex: LoadBasis['sex']): number {
  return share < LOAD_FROM ? 0 : minutes * share * Math.exp(LOAD_STEEPNESS[sex ?? 'male'] * share)
}

/** The load and the minutes in each zone, to one decimal place. */
export interface Effort {
  load: number
  zoneMin: Record<EffortZone, number>
}

/** Seconds at one pulse. */
interface Stretch {
  beats: number
  sec: number
}

function effortIn(stretches: readonly Stretch[], basis: LoadBasis): Effort {
  const sec: Record<EffortZone, number> = { light: 0, moderate: 0, vigorous: 0, nearMax: 0 }
  let load = 0
  for (const stretch of stretches) {
    const share = reserveShare(stretch.beats, basis)
    const zone = zoneOf(share)
    if (zone) sec[zone] += stretch.sec
    load += loadOf(stretch.sec / 60, share, basis.sex)
  }
  return { load: tenth(load), zoneMin: { light: tenth(sec.light / 60), moderate: tenth(sec.moderate / 60), vigorous: tenth(sec.vigorous / 60), nearMax: tenth(sec.nearMax / 60) } }
}

// ---- the scale --------------------------------------------------------------------------------

/**
 * The load on a scale that has an end, since a bare number told the owner nothing. It rises fast at
 * first and ever more slowly after, so that the top is never quite reached: 21 × (1 − e^(−load / k)).
 *
 * All of it is a choice of this app and no finding: the ends of the scale are those people know from
 * the Strain of WHOOP, whose own formula is not published, so the numbers are not WHOOP's and the
 * screen says so. k is set so that an hour at 70% of the reserve of a man (a load of 161) reads 12.
 */
export const STRAIN_MOST = 21
export const STRAIN_SCALE = 190

/** To one decimal place. A load that could not be worked out has no place on the scale either. */
export function strainOf(load: number): number
export function strainOf(load: number | null): number | null
export function strainOf(load: number | null): number | null {
  return load === null ? null : tenth(STRAIN_MOST * (1 - Math.exp(-Math.max(0, load) / STRAIN_SCALE)))
}

/** The words that stand next to the number, and where on the scale each begins. A choice of ours too. */
export const STRAIN_BANDS = ['light', 'moderate', 'high', 'veryHigh'] as const
export type StrainBand = (typeof STRAIN_BANDS)[number]
export const STRAIN_FROM: Record<StrainBand, number> = { light: 0, moderate: 10, high: 14, veryHigh: 18 }

export const strainBand = (strain: number): StrainBand => STRAIN_BANDS.findLast((band) => strain >= STRAIN_FROM[band]) ?? 'light'

const measured = (beats: Measured, sec: number): Stretch[] => beats.flatMap((value) => (value === null ? [] : [{ beats: value, sec }]))

/** The effort of a workout, from its own pulse. */
export const workoutEffort = (beats: Measured, basis: LoadBasis): Effort => effortIn(measured(beats, WORKOUT_PIECE_SEC), basis)

// ---- a day ------------------------------------------------------------------------------------

/** A day is a whole one when this many minutes of it were measured outside the night, as INTERLIVE asks of a valid day. */
export const WHOLE_DAY_MIN = 10 * 60

export interface DayPulse {
  /** The mean pulse of every piece of the day. */
  beats: Measured
  /** The pulse of workouts, by the piece of the day it fell in: one value for every few seconds of the piece. */
  workouts: ReadonlyMap<number, Measured>
  /** The pieces of the night. */
  night: ReadonlySet<number>
}

export interface MeasuredDay {
  /** null when what it is worked out from is not known. */
  effort: Effort | null
  /** Minutes with a pulse outside the night, to one decimal place. */
  measuredMin: number
  whole: boolean
}

/**
 * The load of a day. A piece of which workouts measured at least half is worked out from their pulse
 * and not from its mean, never from both: a mean of five minutes hides a short effort. A day measured
 * for less than a whole one still gets its number, and nothing is scaled up. null when nothing of the
 * day was measured.
 */
export function dayLoad(day: DayPulse, basis: LoadBasis | null): MeasuredDay | null {
  const stretches: Stretch[] = []
  let awake = 0
  for (let piece = 0; piece < PIECES; piece++) {
    const inWorkout = measured(day.workouts.get(piece) ?? [], WORKOUT_PIECE_SEC)
    const mean = day.beats[piece] ?? null
    const found = inWorkout.length * WORKOUT_PIECE_SEC * 2 >= PIECE_MIN * 60 ? inWorkout : mean === null ? [] : [{ beats: mean, sec: PIECE_MIN * 60 }]
    stretches.push(...found)
    if (!day.night.has(piece)) awake += found.reduce((sum, stretch) => sum + stretch.sec, 0)
  }
  if (stretches.length === 0) return null
  return { effort: basis && effortIn(stretches, basis), measuredMin: tenth(awake / 60), whole: awake >= WHOLE_DAY_MIN * 60 }
}

/** A day as the usual range sees it. */
export interface PastLoad {
  date: LocalDate
  /** What measured most of its pulse. Trackers joined together are one. */
  line: string | null
  load: number | null
  whole: boolean
}

/**
 * Between which values the loads of the whole days of the four weeks before a day lay (eight in ten),
 * by one line. A day measured for less would pass for a quiet one, so it is left out. null when there
 * are too few such days. `days` says how many there are.
 */
export function usualLoad(past: readonly PastLoad[], { date, line }: Pick<PastLoad, 'date' | 'line'>): { usual: UsualRange | null, days: number } {
  const from = addDays(date, -USUAL_WINDOW_DAYS)
  const loads = past.flatMap((day) => (day.whole && day.load !== null && day.line !== null && day.line === line && day.date >= from && day.date < date ? [day.load] : [])).sort((a, b) => a - b)
  if (loads.length < USUAL_MIN_NIGHTS) return { usual: null, days: loads.length }
  return { usual: { low: tenth(quantile(loads, 0.1)), high: tenth(quantile(loads, 0.9)) }, days: loads.length }
}

/**
 * The last days and the weeks before them, and of how many whole days each must have at least. Both
 * the lengths and the least numbers of days are choices of this app and not from a paper.
 */
export const RECENT_DAYS = 7
export const RECENT_MIN_DAYS = 5
export const BEFORE_DAYS = 21
export const BEFORE_MIN_DAYS = 10

/** The mean load of some whole days, to one decimal place, and how many days it is of. */
export interface MeanLoad {
  load: number
  /** The mean of what those days were on the scale of 0 to 21: of the numbers a person sees, which is less than the mean load put on the scale. */
  strain: number
  days: number
}

/**
 * The mean load of the whole days among the seven that end on a day, and of those in the three weeks
 * before these seven, by one line. A mean of the whole days and not a sum: a week with a day missing
 * would otherwise pass for a quieter one, and nothing is scaled up. They stand next to each other as
 * they are: no ratio is made of them. null where there are too few whole days.
 */
export function recentLoad(past: readonly PastLoad[], { date, line }: Pick<PastLoad, 'date' | 'line'>): { recent: MeanLoad | null, before: MeanLoad | null } {
  const from = addDays(date, 1 - RECENT_DAYS)
  const mean = (first: LocalDate, last: LocalDate, least: number): MeanLoad | null => {
    const loads = past.flatMap((day) => (day.whole && day.load !== null && day.line !== null && day.line === line && day.date >= first && day.date <= last ? [day.load] : []))
    const meanOf = (values: readonly number[]) => tenth(values.reduce((sum, value) => sum + value, 0) / values.length)
    return loads.length < least ? null : { load: meanOf(loads), strain: meanOf(loads.map((load) => strainOf(load))), days: loads.length }
  }
  return { recent: mean(from, date, RECENT_MIN_DAYS), before: mean(addDays(from, -BEFORE_DAYS), addDays(from, -1), BEFORE_MIN_DAYS) }
}
