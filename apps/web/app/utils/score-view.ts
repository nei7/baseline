import { AIM_RULES, type Aim, type AimKind, type LevelBand, type LoadDay, type LocalDate, STRAIN_MOST, STRESS_MOST, type Source, type StrainBand, diffDays } from '@baseline/shared'
import { clockText } from './nights'
import { formatDecimal } from './numbers'
import { formatMinutes } from './plan'
import { type ScoreKind, dayClockText, levelColor, strainColor } from './scores'

/**
 * How the screens of the browser write the scores and the aims, on top of what scores.ts has for the
 * browser and the phone alike. Nothing here works a score out or says whether an aim is met: the
 * server does both.
 */

/** The most a score of each kind can be: the end of its ring and of its axis. */
export const SCORE_MOST: Record<ScoreKind, number> = { sleep: 100, recovery: 100, strain: STRAIN_MOST, stress: STRESS_MOST }

/** The numbers on the axis of each: both ends, and what divides the way between them evenly. */
export const SCORE_TICKS: Record<ScoreKind, readonly number[]> = { sleep: [0, 25, 50, 75, 100], recovery: [0, 25, 50, 75, 100], strain: [0, 7, 14, 21], stress: [0, 1, 2, 3] }

/** A score as it is written: whole for the night and the recovery, and always to a tenth for the load and the level of stress, so that 7,0 stands under 11,4 as a number of the same scale. */
export function scoreText(kind: ScoreKind, value: number): string {
  const digits = kind === 'strain' || kind === 'stress' ? 1 : 0
  return formatDecimal(value, digits, digits)
}

/** The colour of a band of a score of one kind. `high` is a band of the load as well as of the others, so the kind has to be said. */
export const bandColor = (kind: ScoreKind, band: LevelBand | StrainBand): string => (kind === 'strain' ? strainColor(band as StrainBand) : levelColor(band as LevelBand))

export interface StrainBar {
  date: LocalDate
  /** Which of the days shown it is, from 0. */
  index: number
  /** The load on its scale, and the word for where on it that is. */
  strain: number
  band: StrainBand
  /** The sum the scale is worked out from. */
  load: number
  measuredMin: number
  whole: boolean
}

/** The days between two that have a load, each on the scale and with its place among them. */
export function strainBars(days: readonly LoadDay[], from: LocalDate, to: LocalDate): StrainBar[] {
  return days.flatMap(({ date, load, strain, strainBand, measuredMin, whole }) =>
    load === null || strain === null || strainBand === null || date < from || date > to ? [] : [{ date, index: diffDays(from, date), strain, band: strainBand, load, measuredMin, whole }]
  )
}

/** Hours as a night is told: `7 h 30 min` for 7.5. */
export const hoursText = (hours: number): string => formatMinutes(Math.round(hours * 60))

/** The number of an aim as it is written: hours of sleep, an hour of the day, or a plain number. */
export function aimAmountText(kind: AimKind, amount: number): string {
  if (kind === 'sleep_hours') return hoursText(amount)
  if (kind === 'bedtime') return dayClockText(amount)
  return formatDecimal(amount, 0)
}

/** Which words say where an aim stands (aims.amount.* in pl.json), and what goes into them. */
export interface AimLine {
  key: 'plain' | 'grams' | 'kcal' | 'week' | 'bedtime' | 'target' | 'targetBedtime' | 'noTarget'
  value?: string
  target?: string
}

/**
 * Where an aim stands, in words: how far it is next to what it is measured against, or the aim alone
 * while nothing is recorded yet. Never what is missing to it. null when there is nothing to say.
 */
export function aimLine(aim: Pick<Aim, 'kind' | 'period' | 'amount' | 'value' | 'target'>): AimLine | null {
  const { kind, value, target } = aim
  if (kind === 'bedtime') {
    // The aim is an hour of the day, and when a night began is counted from noon.
    const by = aim.amount !== null ? dayClockText(aim.amount) : target !== null ? clockText(target) : null
    if (by === null) return null
    return value === null ? { key: 'targetBedtime', target: by } : { key: 'bedtime', value: clockText(value), target: by }
  }
  if (kind === 'protein' || kind === 'energy') {
    // These two go by the target of the food diary, and without one there is nothing to measure against.
    if (target === null) return { key: 'noTarget' }
    const [words, unit] = kind === 'protein' ? (['grams', 'g'] as const) : (['kcal', 'kcal'] as const)
    const goal = formatDecimal(target, 0)
    return value === null ? { key: 'target', target: `${goal} ${unit}` } : { key: words, value: formatDecimal(value, 0), target: goal }
  }
  if (target === null) return null
  const goal = aimAmountText(kind, target)
  if (value === null) return { key: 'target', target: goal }
  return aim.period === 'week' ? { key: 'week', value: formatDecimal(value, 0), target: goal } : { key: 'plain', value: aimAmountText(kind, value), target: goal }
}

/** The number of an aim one step up or down, kept within what the aim allows (AIM_RULES). */
export function steppedAmount(kind: AimKind, amount: number, by: 1 | -1): number {
  const rule = AIM_RULES[kind].amount
  if (!rule) return amount
  const last = Math.round((rule.max - rule.min) / rule.step)
  const step = Math.min(last, Math.max(0, Math.round((amount - rule.min) / rule.step) + by))
  // Counted in whole steps from the least, so a quarter of an hour never comes out as 7.249999.
  return Number((rule.min + step * rule.step).toPrecision(12))
}

/** `23:10` as the number an aim of going to sleep takes: minutes since midnight, on its step. null for what is no hour of a day. */
export function bedtimeAmount(text: string): number | null {
  const found = /^(\d{1,2}):(\d{2})/.exec(text.trim())
  const rule = AIM_RULES.bedtime.amount
  if (!found || !rule) return null
  const minutes = Number(found[1]) * 60 + Number(found[2])
  if (Number(found[2]) > 59 || minutes >= 24 * 60) return null
  return Math.min(rule.max, Math.round(minutes / rule.step) * rule.step)
}

/** Several lists of sources as one, each source once, in the order they first come in. */
export function sourcesOnce(...lists: readonly (readonly Source[])[]): Source[] {
  const seen = new Set<string>()
  return lists.flat().filter(({ url }) => {
    if (seen.has(url)) return false
    seen.add(url)
    return true
  })
}
