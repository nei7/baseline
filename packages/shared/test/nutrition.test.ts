import { describe, expect, it } from 'vitest'
import {
  ACTIVITY_FACTORS,
  type Macros,
  NUTRIENT_KEYS,
  NUTRIENT_UNITS,
  type TargetInput,
  ageOn,
  kcalFromMacros,
  nutrientsOf,
  portionOf,
  restingEnergy,
  suggestTargets,
  sumMacros
} from '../src'

const chicken: Macros = { kcal: 112, proteinG: 22.5, fatG: 1.93, carbsG: 0, fiberG: null, sugarsG: null, satFatG: 0.35, saltG: 0.165 }
const rice: Macros = { kcal: 130, proteinG: 2.69, fatG: 0.28, carbsG: 28.2, fiberG: 0.4, sugarsG: 0.05, satFatG: 0.08, saltG: 0.003 }

describe('portionOf', () => {
  it('scales the values per 100 g to what was eaten', () => {
    expect(portionOf(chicken, 150)).toEqual({ kcal: 168, proteinG: 33.75, fatG: 2.9, carbsG: 0, fiberG: null, sugarsG: null, satFatG: 0.53, saltG: 0.248 })
    expect(portionOf(rice, 100)).toEqual(rice)
  })

  it('keeps what the food does not say as unknown, and treats a negative amount as nothing', () => {
    expect(portionOf(chicken, 200).fiberG).toBeNull()
    expect(portionOf(chicken, -50).kcal).toBe(0)
  })
})

describe('sumMacros', () => {
  it('adds up the entries of a day, counting what an entry does not know as nothing', () => {
    expect(sumMacros([portionOf(chicken, 150), portionOf(rice, 200)])).toEqual({ kcal: 428, proteinG: 39.1, fatG: 3.5, carbsG: 56.4, fiberG: 0.8, sugarsG: 0.1, satFatG: 0.7, saltG: 0.25 })
  })

  it('is all zeros for a day without entries, and has no floating point leftovers', () => {
    expect(sumMacros([])).toEqual({ kcal: 0, proteinG: 0, fatG: 0, carbsG: 0, fiberG: 0, sugarsG: 0, satFatG: 0, saltG: 0 })
    const tenth: Macros = { kcal: 0.1, proteinG: 0.1, fatG: 0.1, carbsG: 0.1, fiberG: 0.1, sugarsG: 0.1, satFatG: 0.1, saltG: 0.01 }
    expect(sumMacros([tenth, tenth, tenth]).proteinG).toBe(0.3)
  })
})

describe('nutrientsOf and kcalFromMacros', () => {
  it('scales vitamins and minerals the same way and drops what is not there', () => {
    expect(nutrientsOf({ ca: 40.4, fe: 0.24, vit_c: 0 }, 250)).toEqual({ ca: 101, fe: 0.6 })
  })

  it('counts 4, 9 and 4 kcal per gram', () => {
    expect(kcalFromMacros(20, 10, 30)).toBe(290)
  })

  it('has a unit for every nutrient the catalogue keeps', () => {
    for (const key of NUTRIENT_KEYS) expect(['g', 'mg', 'µg'], key).toContain(NUTRIENT_UNITS[key])
  })
})

describe('restingEnergy', () => {
  // The equations as printed in the abstract of Mifflin et al. (1990).
  it('is 10 x weight + 6.25 x height - 5 x age + 5 for men', () => {
    expect(restingEnergy({ sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80 })).toBe(10 * 80 + 6.25 * 180 - 5 * 30 + 5)
    expect(restingEnergy({ sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80 })).toBe(1780)
  })

  it('is 10 x weight + 6.25 x height - 5 x age - 161 for women', () => {
    expect(restingEnergy({ sex: 'female', ageYears: 40, heightCm: 165, weightKg: 60 })).toBe(1270.25)
  })
})

describe('suggestTargets', () => {
  const man: TargetInput = { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'maintain', ratePercent: 0, proteinPerKg: 1.8 }

  it('builds maintenance from resting energy and the activity factor', () => {
    const targets = suggestTargets(man)
    expect(targets.restingKcal).toBe(1780)
    expect(targets.maintenanceKcal).toBe(Math.round(1780 * ACTIVITY_FACTORS.moderate))
    expect(targets.kcal).toBe(2760)
    expect(targets.raisedToResting).toBe(false)
  })

  it('puts protein first, then fat, and gives carbohydrate what is left', () => {
    const targets = suggestTargets(man)
    expect(targets.proteinG).toBe(144)
    expect(targets.fatG).toBe(84)
    expect(targets.carbsG).toBe(Math.round((2760 - 4 * 144 - 9 * 84) / 4))
    expect(targets.fiberG).toBe(39)
    // The three add up to the energy, within rounding.
    expect(Math.abs(4 * targets.proteinG + 9 * targets.fatG + 4 * targets.carbsG - targets.kcal)).toBeLessThan(10)
  })

  it('takes away or adds energy for the chosen pace', () => {
    // Half a percent of 80 kg a week is 0.4 kg, 3080 kcal, 440 kcal a day.
    expect(suggestTargets({ ...man, goal: 'lose', ratePercent: 0.5 }).kcal).toBe(2320)
    expect(suggestTargets({ ...man, goal: 'gain', ratePercent: 0.25 }).kcal).toBe(2980)
    // The pace means nothing when the goal is to stay.
    expect(suggestTargets({ ...man, goal: 'maintain', ratePercent: 1 }).kcal).toBe(2760)
  })

  it('never plans a faster loss than one percent a week, or a faster gain than half', () => {
    expect(suggestTargets({ ...man, goal: 'lose', ratePercent: 3 }).kcal).toBe(suggestTargets({ ...man, goal: 'lose', ratePercent: 1 }).kcal)
    expect(suggestTargets({ ...man, goal: 'gain', ratePercent: 2 }).kcal).toBe(suggestTargets({ ...man, goal: 'gain', ratePercent: 0.5 }).kcal)
  })

  it('never goes below resting energy, and says when it stopped there', () => {
    const small: TargetInput = { sex: 'female', ageYears: 45, heightCm: 158, weightKg: 52, activity: 'sedentary', goal: 'lose', ratePercent: 1, proteinPerKg: 1.6 }
    const targets = suggestTargets(small)
    expect(targets.raisedToResting).toBe(true)
    expect(targets.kcal).toBe(Math.round(targets.restingKcal / 10) * 10)
    expect(targets.kcal).toBeGreaterThanOrEqual(1100)
  })

  it('keeps protein within the range the research supports, and fat above its floor', () => {
    expect(suggestTargets({ ...man, proteinPerKg: 4 }).proteinG).toBe(Math.round(2.2 * 80))
    expect(suggestTargets({ ...man, proteinPerKg: 0.5 }).proteinG).toBe(Math.round(1.6 * 80))
    const heavy = suggestTargets({ ...man, weightKg: 140, activity: 'sedentary', goal: 'lose', ratePercent: 1 })
    expect(heavy.fatG).toBeGreaterThanOrEqual(Math.round(0.6 * 140))
    expect(heavy.carbsG).toBeGreaterThanOrEqual(0)
  })
})

describe('ageOn', () => {
  it('counts whole years, turning over on the birthday', () => {
    expect(ageOn('1996-12-17', '2026-12-16')).toBe(29)
    expect(ageOn('1996-12-16', '2026-12-16')).toBe(30)
    expect(ageOn('1996-02-29', '2026-02-28')).toBe(29)
    expect(ageOn('1996-02-29', '2026-03-01')).toBe(30)
  })
})
