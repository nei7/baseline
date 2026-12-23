/**
 * Aims: what a person sets for their own days and weeks, such as hours of sleep, steps or workouts.
 * On the screen they are "Cele dnia i tygodnia". In code they are aims, so that they are not taken
 * for the goals with a number to reach once (goals.ts: a body weight, a lift) or for the targets of
 * the food diary, which two of them go by.
 *
 * An aim that is met earns points (xp.ts), by the owner's decision of 2026-12-23. That is the one
 * place where the app rewards more than showing up, so the bounds are firm:
 *  - only what a person does: never a body weight, never a score of the body (recovery, stress);
 *  - never eating less: energy counts only inside a band around the target, judged when the day is
 *    over, and below the band earns nothing;
 *  - an aim that is not met costs nothing, and the screen says nothing of it.
 *
 * Only the server says whether an aim is met, from what is recorded, so nothing here has a version
 * on the phone: it shows the server's answer.
 */
import type { Area } from './xp'

export const AIM_KINDS = ['sleep_hours', 'bedtime', 'steps', 'workouts', 'protein', 'energy', 'food_days'] as const
export type AimKind = (typeof AIM_KINDS)[number]

export const AIM_PERIODS = ['day', 'week'] as const
export type AimPeriod = (typeof AIM_PERIODS)[number]

export interface AimRule {
  period: AimPeriod
  area: Area
  /**
   * What the number of the aim may be, the step it is set in, and what the form begins with.
   * null: the aim has no number of its own and goes by the target of the food diary on that day.
   */
  amount: { min: number, max: number, step: number, start: number } | null
}

export const AIM_RULES: Record<AimKind, AimRule> = {
  /** Hours asleep. What the check-in says comes first, then the night a device measured, as for a habit kept by sleep. */
  sleep_hours: { period: 'day', area: 'mind', amount: { min: 4, max: 12, step: 0.25, start: 8 } },
  /** The hour to be asleep by, in minutes since midnight on the clock of the person. */
  bedtime: { period: 'day', area: 'mind', amount: { min: 0, max: 24 * 60 - 5, step: 5, start: 23 * 60 } },
  steps: { period: 'day', area: 'strength', amount: { min: 1000, max: 50_000, step: 500, start: 8000 } },
  /** Workouts finished with at least one set done, from Monday to Sunday. */
  workouts: { period: 'week', area: 'strength', amount: { min: 1, max: 7, step: 1, start: 3 } },
  protein: { period: 'day', area: 'nutrition', amount: null },
  energy: { period: 'day', area: 'nutrition', amount: null },
  /** Days with something in the food diary, from Monday to Sunday. */
  food_days: { period: 'week', area: 'nutrition', amount: { min: 1, max: 7, step: 1, start: 5 } }
}

/** Why a number will not do for an aim, or null when it will. */
export function aimAmountProblem(kind: AimKind, amount: number | null): 'needless' | 'missing' | 'range' | 'step' | null {
  const rule = AIM_RULES[kind].amount
  if (rule === null) return amount === null ? null : 'needless'
  if (amount === null) return 'missing'
  if (!(amount >= rule.min && amount <= rule.max)) return 'range'
  const steps = (amount - rule.min) / rule.step
  return Math.abs(steps - Math.round(steps)) > 1e-9 ? 'step' : null
}

/** Falling asleep up to this many minutes after the hour of the aim still meets it: nobody falls asleep on the minute. */
export const BEDTIME_GRACE_MIN = 30

/**
 * The band around the energy target that meets the aim, as shares of the target. Below it earns
 * nothing, on purpose: the app never rewards eating less. A choice of ours, wide enough for the
 * error of a food diary.
 */
export const ENERGY_WITHIN = { from: 0.9, to: 1.1 } as const

const DAY_MIN = 24 * 60

/** Minutes since midnight as minutes since noon, the way a night lies on the clock (clockMinutes of night-detail.ts). */
export const fromNoon = (sinceMidnight: number): number => (sinceMidnight + DAY_MIN / 2) % DAY_MIN

/** What is recorded for a day, as far as the aims care. */
export interface AimDayFacts {
  /** Hours of sleep: of the check-in, or else of the night that counts. null: neither. */
  sleepHours: number | null
  /** When the night that counts began, in minutes since noon on the clock of the person. null: no night. */
  bedClock: number | null
  /** null: nothing counted them. */
  steps: number | null
  /** What the food diary of the day adds up to. null: nothing is in it. */
  eaten: { kcal: number, proteinG: number } | null
  /** The target of the food diary on that day. null: none is set. */
  target: { kcal: number, proteinG: number } | null
  /** Whether the day is over. Energy is judged only then: a day that is still going can only come nearer. */
  over: boolean
}

/** What is recorded for a week, from Monday to Sunday. */
export interface AimWeekFacts {
  workouts: number
  foodDays: number
}

export interface AimStanding {
  /** How far it is, in the unit of the aim: hours, minutes since noon, steps, grams, kilocalories, workouts, days. null: nothing to go by yet. */
  value: number | null
  /** What it is measured against, in the same unit. null: the food diary has no target for that day. */
  target: number | null
  met: boolean
}

/** Where an aim stands on a day and in the week of that day. `amount` is its number, or null for the two that have none. */
export function aimStanding(kind: AimKind, amount: number | null, day: AimDayFacts, week: AimWeekFacts): AimStanding {
  switch (kind) {
    case 'sleep_hours':
      return { value: day.sleepHours, target: amount, met: amount !== null && day.sleepHours !== null && day.sleepHours >= amount }
    case 'bedtime': {
      const by = amount === null ? null : fromNoon(amount)
      return { value: day.bedClock, target: by, met: by !== null && day.bedClock !== null && day.bedClock <= by + BEDTIME_GRACE_MIN }
    }
    case 'steps':
      return { value: day.steps, target: amount, met: amount !== null && day.steps !== null && day.steps >= amount }
    case 'workouts':
      return { value: week.workouts, target: amount, met: amount !== null && week.workouts >= amount }
    case 'food_days':
      return { value: week.foodDays, target: amount, met: amount !== null && week.foodDays >= amount }
    case 'protein': {
      const target = day.target?.proteinG ?? null
      const value = day.eaten?.proteinG ?? null
      return { value, target, met: target !== null && target > 0 && value !== null && value >= target }
    }
    case 'energy': {
      const target = day.target?.kcal ?? null
      const value = day.eaten?.kcal ?? null
      const inside = target !== null && target > 0 && value !== null && value >= target * ENERGY_WITHIN.from && value <= target * ENERGY_WITHIN.to
      return { value, target, met: inside && day.over }
    }
  }
}
