import { describe, expect, it } from 'vitest'
import { NUTRIENT_KEYS, REFERENCE_KEYS, referenceFor } from '../src'

const woman = { sex: 'female' as const, ageYears: 35, kcal: 2000 }
const man = { sex: 'male' as const, ageYears: 35, kcal: 2500 }

describe('referenceFor', () => {
  it('has a value for every nutrient the report shows, all of them tracked by the app', () => {
    for (const key of REFERENCE_KEYS) {
      expect(NUTRIENT_KEYS).toContain(key)
      expect(referenceFor(key, woman), key).toBeGreaterThan(0)
    }
    expect(new Set(REFERENCE_KEYS).size).toBe(REFERENCE_KEYS.length)
  })

  it('gives the values of the EFSA tables', () => {
    expect((['vit_a', 'vit_c', 'vit_e', 'mg', 'zn', 'cu', 'fe', 'ca'] as const).map((key) => referenceFor(key, woman))).toEqual([650, 95, 11, 300, 9.3, 1.3, 16, 950])
    expect((['vit_a', 'vit_c', 'vit_e', 'mg', 'zn', 'cu', 'fe', 'ca'] as const).map((key) => referenceFor(key, man))).toEqual([750, 110, 13, 350, 11.7, 1.6, 11, 950])
  })

  it('follows age where it matters, and energy for thiamin', () => {
    expect(referenceFor('fe', { ...woman, ageYears: 60 })).toBe(11)
    expect(referenceFor('ca', { ...man, ageYears: 20 })).toBe(1000)
    expect(referenceFor('b1', woman)).toBeCloseTo(0.84)
    expect(referenceFor('b1', { ...man, kcal: 3000 })).toBeCloseTo(1.26)
  })

  it('takes the higher value when the sex is not known', () => {
    expect(referenceFor('fe', { sex: null, ageYears: null, kcal: 2000 })).toBe(16)
    expect(referenceFor('vit_c', { sex: null, ageYears: null, kcal: 2000 })).toBe(110)
  })
})
