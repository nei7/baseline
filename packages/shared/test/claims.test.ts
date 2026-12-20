import { describe, expect, it } from 'vitest'
import { claimsOf } from '../src/domain/claims'

const food = (values: Partial<Parameters<typeof claimsOf>[0]>) => ({ kcal: 100, proteinG: 0, fatG: 0, carbsG: 0, fiberG: null, sugarsG: null, saltG: null, ...values })

describe('claims a label could make', () => {
  it('count protein by its share of the energy', () => {
    // Skyr: 11 g of protein in 63 kcal is 70% of the energy. Bread: 9 g in 250 kcal is 14%.
    expect(claimsOf(food({ kcal: 63, proteinG: 11 }), false)).toContain('high_protein')
    expect(claimsOf(food({ kcal: 250, proteinG: 9 }), false)).not.toContain('high_protein')
    expect(claimsOf(food({ kcal: 100, proteinG: 5 }), false)).toContain('high_protein')
    expect(claimsOf(food({ kcal: 100, proteinG: 4.9 }), false)).not.toContain('high_protein')
    expect(claimsOf(food({ kcal: 0, proteinG: 0 }), true)).not.toContain('high_protein')
  })

  it('find fibre per 100 g or per 100 kcal', () => {
    expect(claimsOf(food({ kcal: 350, fiberG: 3 }), false)).toContain('source_of_fibre')
    expect(claimsOf(food({ kcal: 40, fiberG: 0.6 }), false)).toContain('source_of_fibre')
    expect(claimsOf(food({ kcal: 350, fiberG: 2.9 }), false)).not.toContain('source_of_fibre')
  })

  it('have lower limits for drinks', () => {
    expect(claimsOf(food({ kcal: 30, fatG: 2, sugarsG: 4 }), false)).toEqual(['low_sugar', 'low_fat', 'low_energy'])
    expect(claimsOf(food({ kcal: 30, fatG: 2, sugarsG: 4 }), true)).toEqual([])
    expect(claimsOf(food({ kcal: 20, fatG: 1.5, sugarsG: 2.5, saltG: 0.3 }), true)).toEqual(['low_sugar', 'low_fat', 'low_salt', 'low_energy'])
  })

  it('say nothing of what the label does not give', () => {
    expect(claimsOf(food({ kcal: 500, fatG: 30 }), false)).toEqual([])
    expect(claimsOf(food({ kcal: 500, fatG: 30, saltG: 0.31, sugarsG: 5.1 }), false)).toEqual([])
  })
})
