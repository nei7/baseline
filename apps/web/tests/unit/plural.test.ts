import { describe, expect, it } from 'vitest'
import { polishPlural } from '~/utils/plural'

const form = (count: number) => ['dzień', 'dni (kilka)', 'dni (wiele)'][polishPlural(count, 3)]

describe('polishPlural with three forms', () => {
  it('uses the first form only for exactly one', () => {
    expect(form(1)).toBe('dzień')
    expect(form(21)).toBe('dni (wiele)')
    expect(form(101)).toBe('dni (wiele)')
  })

  it('uses the second form for numbers ending in 2, 3 and 4', () => {
    for (const count of [2, 3, 4, 22, 23, 24, 32, 102, 1004]) expect(form(count), String(count)).toBe('dni (kilka)')
  })

  it('but not for the teens', () => {
    for (const count of [12, 13, 14, 112, 113, 114, 1012]) expect(form(count), String(count)).toBe('dni (wiele)')
  })

  it('uses the third form for zero and everything else', () => {
    for (const count of [0, 5, 6, 9, 10, 11, 15, 19, 20, 25, 30, 100]) expect(form(count), String(count)).toBe('dni (wiele)')
  })

  it('ignores the sign and the fraction', () => {
    expect(form(-1)).toBe('dzień')
    expect(form(-3)).toBe('dni (kilka)')
    expect(form(2.9)).toBe('dni (kilka)')
  })
})

describe('polishPlural with a form for parts', () => {
  const measure = (count: number) => ['ząbek', 'ząbki', 'ząbków', 'ząbka'][polishPlural(count, 4)]

  it('uses it for every number that is not whole, and the usual ones otherwise', () => {
    expect([0.5, 1.5, 2.25].map(measure)).toEqual(['ząbka', 'ząbka', 'ząbka'])
    expect([1, 3, 5, 12].map(measure)).toEqual(['ząbek', 'ząbki', 'ząbków', 'ząbków'])
  })
})

describe('polishPlural with fewer forms', () => {
  it('picks singular or the other form when there are two', () => {
    expect(polishPlural(1, 2)).toBe(0)
    expect(polishPlural(0, 2)).toBe(1)
    expect(polishPlural(5, 2)).toBe(1)
  })

  it('always picks the only form when there is one', () => {
    expect(polishPlural(1, 1)).toBe(0)
    expect(polishPlural(7, 1)).toBe(0)
  })
})
