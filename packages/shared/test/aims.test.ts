import { describe, expect, it } from 'vitest'
import { ACTIVITY_RULES, AIM_KINDS, AIM_RULES, type AimDayFacts, type AimWeekFacts, BEDTIME_GRACE_MIN, ENERGY_WITHIN, aimAmountProblem, aimStanding, fromNoon } from '../src'

const NOTHING: AimDayFacts = { sleepHours: null, bedClock: null, steps: null, eaten: null, target: null, over: true }
const NO_WEEK: AimWeekFacts = { workouts: 0, foodDays: 0 }
const day = (facts: Partial<AimDayFacts>): AimDayFacts => ({ ...NOTHING, ...facts })

describe('the number of an aim', () => {
  it('is within its bounds and on its step', () => {
    expect([aimAmountProblem('steps', 8000), aimAmountProblem('steps', 8250), aimAmountProblem('steps', 500), aimAmountProblem('steps', 60_000)]).toEqual([null, 'step', 'range', 'range'])
    expect([aimAmountProblem('sleep_hours', 7.75), aimAmountProblem('sleep_hours', 7.8), aimAmountProblem('sleep_hours', 3)]).toEqual([null, 'step', 'range'])
    expect([aimAmountProblem('bedtime', 23 * 60), aimAmountProblem('bedtime', 0), aimAmountProblem('bedtime', 23 * 60 + 3), aimAmountProblem('bedtime', 24 * 60)]).toEqual([null, null, 'step', 'range'])
    expect([aimAmountProblem('workouts', 3), aimAmountProblem('workouts', 2.5), aimAmountProblem('food_days', 8)]).toEqual([null, 'step', 'range'])
    expect(aimAmountProblem('steps', Number.NaN)).toBe('range')
  })

  it('is there for the aims that have one, and only for them', () => {
    expect([aimAmountProblem('steps', null), aimAmountProblem('protein', null), aimAmountProblem('protein', 120), aimAmountProblem('energy', 2000)]).toEqual(['missing', null, 'needless', 'needless'])
  })

  it('begins at a number the aim takes', () => {
    for (const kind of AIM_KINDS) {
      const rule = AIM_RULES[kind].amount
      if (rule) expect(aimAmountProblem(kind, rule.start), kind).toBeNull()
    }
  })
})

describe('the points of an aim', () => {
  it('are more than those of a habit for a day, and more than those of a challenge for a week', () => {
    expect(ACTIVITY_RULES.aim_day.xp).toBeGreaterThan(ACTIVITY_RULES.habit_kept.xp)
    expect(ACTIVITY_RULES.aim_week.xp).toBeGreaterThan(ACTIVITY_RULES.challenge_done.xp)
  })
})

describe('where an aim stands', () => {
  it('for sleep, by the hours of the day', () => {
    expect(aimStanding('sleep_hours', 8, day({ sleepHours: 8 }), NO_WEEK)).toEqual({ value: 8, target: 8, met: true })
    expect(aimStanding('sleep_hours', 8, day({ sleepHours: 7.9 }), NO_WEEK)).toEqual({ value: 7.9, target: 8, met: false })
    expect(aimStanding('sleep_hours', 8, NOTHING, NO_WEEK)).toEqual({ value: null, target: 8, met: false })
  })

  it('for the hour to be asleep by, with half an hour to spare and across midnight', () => {
    const by = (hour: number, bedClock: number | null) => aimStanding('bedtime', hour * 60, day({ bedClock }), NO_WEEK)
    expect(fromNoon(23 * 60)).toBe(660)
    expect(fromNoon(60)).toBe(780)
    expect(by(23, 660)).toEqual({ value: 660, target: 660, met: true })
    expect([by(23, 600).met, by(23, 660 + BEDTIME_GRACE_MIN).met, by(23, 661 + BEDTIME_GRACE_MIN).met, by(23, null).met]).toEqual([true, true, false, false])
    // An aim after midnight is met by falling asleep before it too.
    expect([by(1, fromNoon(23 * 60 + 30)).met, by(1, fromNoon(60)).met, by(1, fromNoon(2 * 60)).met]).toEqual([true, true, false])
  })

  it('for steps, and for the workouts and food days of a week', () => {
    expect([aimStanding('steps', 8000, day({ steps: 8000 }), NO_WEEK).met, aimStanding('steps', 8000, day({ steps: 7999 }), NO_WEEK).met, aimStanding('steps', 8000, NOTHING, NO_WEEK).met]).toEqual([true, false, false])
    expect(aimStanding('workouts', 3, NOTHING, { workouts: 3, foodDays: 0 })).toEqual({ value: 3, target: 3, met: true })
    expect(aimStanding('workouts', 3, NOTHING, { workouts: 2, foodDays: 7 }).met).toBe(false)
    expect(aimStanding('food_days', 5, NOTHING, { workouts: 0, foodDays: 6 })).toEqual({ value: 6, target: 5, met: true })
  })

  it('for protein, by the target of the food diary', () => {
    const target = { kcal: 2000, proteinG: 120 }
    expect(aimStanding('protein', null, day({ eaten: { kcal: 1500, proteinG: 120 }, target }), NO_WEEK)).toEqual({ value: 120, target: 120, met: true })
    expect(aimStanding('protein', null, day({ eaten: { kcal: 2500, proteinG: 119.9 }, target }), NO_WEEK).met).toBe(false)
    expect(aimStanding('protein', null, day({ eaten: { kcal: 2000, proteinG: 200 } }), NO_WEEK)).toEqual({ value: 200, target: null, met: false })
    expect(aimStanding('protein', null, day({ target }), NO_WEEK)).toEqual({ value: null, target: 120, met: false })
  })

  it('for energy, only inside the band around the target, and never for eating less', () => {
    const target = { kcal: 2000, proteinG: 120 }
    const eaten = (kcal: number, over = true) => aimStanding('energy', null, day({ eaten: { kcal, proteinG: 0 }, target, over }), NO_WEEK).met
    expect([eaten(2000 * ENERGY_WITHIN.from), eaten(2000), eaten(2000 * ENERGY_WITHIN.to)]).toEqual([true, true, true])
    expect([eaten(1799), eaten(0), eaten(2201)]).toEqual([false, false, false])
    expect(aimStanding('energy', null, day({ target }), NO_WEEK)).toEqual({ value: null, target: 2000, met: false })
    expect(aimStanding('energy', null, day({ eaten: { kcal: 2000, proteinG: 0 } }), NO_WEEK).met).toBe(false)
  })

  it('for energy, only once the day is over', () => {
    const target = { kcal: 2000, proteinG: 120 }
    expect(aimStanding('energy', null, day({ eaten: { kcal: 1900, proteinG: 0 }, target, over: false }), NO_WEEK)).toEqual({ value: 1900, target: 2000, met: false })
  })

  it('is never met without its number', () => {
    for (const kind of AIM_KINDS) {
      if (AIM_RULES[kind].amount === null) continue
      expect(aimStanding(kind, null, day({ sleepHours: 12, bedClock: 0, steps: 50_000 }), { workouts: 7, foodDays: 7 }).met, kind).toBe(false)
    }
  })
})
