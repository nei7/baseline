import { type Aim, LEVEL_BANDS, type LevelBand, type LocalDate, type ScoreDay, type StrainBand, type StressDay, STRESS_BAND_FROM, addDays, diffDays } from '@baseline/shared'

/**
 * How the scores of a day and the aims of a person are shown. Nothing here works a score out: the
 * server does, and the phone has the same helpers in lib/domain/scores.dart, compared with these by
 * the cases in scripts/export-mobile.ts.
 */

/** How many days of scores are shown at once: those that end on the chosen one. */
export const SCORE_DAYS = 30

/** The first of the days shown with a day. */
export const scoresFrom = (to: LocalDate): LocalDate => addDays(to, 1 - SCORE_DAYS)

/**
 * The colour of a band of a score: three steps of one hue (--level-* in assets/css/main.css), checked
 * as an ordered ramp for both backgrounds. It fills marks only, and the word next to the number is
 * always the second sign. No red: a low number is no alarm.
 */
export const levelColor = (band: LevelBand): string => `var(--level-${band})`

/** The bands of the load on its scale share the ramp of the zones of effort, a step each. */
const STRAIN_STEP: Record<StrainBand, string> = { light: 'light', moderate: 'moderate', high: 'vigorous', veryHigh: 'near-max' }
export const strainColor = (band: StrainBand): string => `var(--zone-${STRAIN_STEP[band]})`

/** How much of a ring a number fills, from 0 to 1. Nothing for a number that is not there. */
export function ringShare(value: number | null, most: number): number {
  if (value === null || !(most > 0)) return 0
  return Math.min(1, Math.max(0, value / most))
}

const two = (value: number): string => String(value).padStart(2, '0')
const DAY_MIN = 24 * 60

/** Minutes since midnight as an hour of the day, HH:MM: the hour an aim of going to sleep is set to. The beginning of a night is counted from noon, and clockText of nights.ts tells that. */
export function dayClockText(sinceMidnight: number): string {
  const minutes = ((Math.round(sinceMidnight) % DAY_MIN) + DAY_MIN) % DAY_MIN
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`
}

export interface StressPart {
  band: LevelBand
  minutes: number
  /** Its part of the time that has a level, from 0 to 1. */
  share: number
}

/** The time of a day at each level, from the lowest. */
export function stressParts(day: Pick<StressDay, 'lowMin' | 'midMin' | 'highMin'>): StressPart[] {
  const minutes: Record<LevelBand, number> = { low: day.lowMin, mid: day.midMin, high: day.highMin }
  const all = LEVEL_BANDS.reduce((sum, band) => sum + minutes[band], 0)
  return LEVEL_BANDS.map(band => ({ band, minutes: minutes[band], share: all > 0 ? minutes[band] / all : 0 }))
}

/** The band of the level of one piece of a day, by the same edges as the day has. */
export const stressBand = (level: number): LevelBand => (level >= STRESS_BAND_FROM.high ? 'high' : level >= STRESS_BAND_FROM.mid ? 'mid' : 'low')

export interface LevelBar {
  /** Which five minutes of the day, from 0. */
  piece: number
  level: number
  band: LevelBand
}

/** The pieces of a day that have a level. The rest was movement, sleep or nothing measured, and is drawn as a gap. */
export function levelBars(levels: readonly (number | null)[]): LevelBar[] {
  return levels.flatMap((level, piece) => (level === null ? [] : [{ piece, level, band: stressBand(level) }]))
}

/** Which of the scores of a day a row of bars is about. */
export const SCORE_KINDS = ['sleep', 'recovery', 'strain', 'stress'] as const
export type ScoreKind = (typeof SCORE_KINDS)[number]

export interface ScoreBar {
  date: LocalDate
  /** Which of the days shown it is, from 0. */
  index: number
  value: number
  /** The step of its ramp: a band of a level, or of the load. */
  band: LevelBand | StrainBand
}

const scoreOf = (day: ScoreDay, kind: ScoreKind): Pick<ScoreBar, 'value' | 'band'> | null => {
  if (kind === 'sleep') return day.sleep && { value: day.sleep.score, band: day.sleep.band }
  if (kind === 'recovery') return day.recovery && { value: day.recovery.score, band: day.recovery.band }
  if (kind === 'strain') return day.strain && { value: day.strain.value, band: day.strain.band }
  return day.stress && { value: day.stress.average, band: day.stress.band }
}

/** The days between two that have a score of one kind, each with its place among them. */
export function scoreBars(days: readonly ScoreDay[], kind: ScoreKind, from: LocalDate, to: LocalDate): ScoreBar[] {
  return days.flatMap((day) => {
    const found = day.date < from || day.date > to ? null : scoreOf(day, kind)
    return found ? [{ date: day.date, index: diffDays(from, day.date), ...found }] : []
  })
}

/**
 * How far an aim is, from 0 to 1, for the bar next to it. null where a bar would say nothing: the
 * hour of going to sleep is met or not, and an aim without a target or without anything recorded
 * has nothing to draw.
 */
export function aimShare(aim: Pick<Aim, 'kind' | 'value' | 'target'>): number | null {
  if (aim.kind === 'bedtime' || aim.value === null || aim.target === null || !(aim.target > 0)) return null
  return Math.min(1, Math.max(0, aim.value / aim.target))
}

/** The aims a person has set, in the order the server gives them. */
export const activeAims = <T extends Pick<Aim, 'active'>>(aims: readonly T[]): T[] => aims.filter(aim => aim.active)
