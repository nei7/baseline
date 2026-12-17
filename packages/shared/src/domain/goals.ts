/** Goals with a number: a body weight to reach, or an estimated one-rep max of a lift. */
import { type LocalDate, addDays, diffDays } from '../dates'

export const GOAL_KINDS = ['weight', 'lift'] as const
export type GoalKind = (typeof GOAL_KINDS)[number]

/** How far from the start to the target, 0..1. Moving away from the target shows as 0, not as less. */
export function goalFraction(start: number, target: number, current: number): number {
  if (start === target) return 1
  return Math.min(1, Math.max(0, (current - start) / (target - start)))
}

export const goalReached = (start: number, target: number, current: number): boolean => (target >= start ? current >= target : current <= target)

const MAX_WEEKS_AHEAD = 104

/**
 * The day the target is reached if the pace of the last weeks stays exactly as it is, which it
 * rarely does. null when the pace leads nowhere near: standing still, going the other way, or
 * taking more than two years.
 */
export function forecast(current: number, target: number, perWeek: number, today: LocalDate): LocalDate | null {
  const weeks = (target - current) / perWeek
  if (!Number.isFinite(weeks) || weeks <= 0 || weeks > MAX_WEEKS_AHEAD) return null
  return addDays(today, Math.ceil(weeks * 7))
}

export interface DatedValue {
  date: LocalDate
  value: number
}

const LEAST_POINTS = 4
const LEAST_DAYS = 21

/** The pace of a series per week, as the slope of the line that fits it best. null when there is too little to say. */
export function pacePerWeek(points: readonly DatedValue[]): number | null {
  const [first] = points
  const last = points.at(-1)
  if (!first || !last || points.length < LEAST_POINTS || diffDays(first.date, last.date) < LEAST_DAYS) return null
  const days = points.map((point) => diffDays(first.date, point.date))
  const meanDay = days.reduce((sum, day) => sum + day, 0) / days.length
  const meanValue = points.reduce((sum, point) => sum + point.value, 0) / points.length
  const spread = days.reduce((sum, day) => sum + (day - meanDay) ** 2, 0)
  const together = points.reduce((sum, point, index) => sum + (days[index]! - meanDay) * (point.value - meanValue), 0)
  return (together / spread) * 7
}

/**
 * The lightest target the app takes for a height: a body mass index of 18.5, below which the WHO
 * speaks of underweight (apps.who.int/nutrition/landscape, "Adult BMI", read on 2026-12-17).
 * Going lower is for a doctor to decide, not for an app to count down to.
 */
export const LOWEST_BMI = 18.5
export const lowestWeightFor = (heightCm: number): number => Math.ceil(LOWEST_BMI * (heightCm / 100) ** 2 * 10) / 10
