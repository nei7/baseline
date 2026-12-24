import { describe, expect, it } from 'vitest'
import { KEYS_INSIDE, NUTRIENT_KEYS, NUTRIENTS_INSIDE_SOURCES, REFERENCE_KEYS, TRACE_SHARE, nutrientGroups, referenceFor } from '../src'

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

describe('nutrientGroups', () => {
  const some = (key: (typeof REFERENCE_KEYS)[number], share: number) => ({ key, amount: 200 * share, reference: 200 })
  const names = (rows: { key: string }[]) => rows.map(({ key }) => key)

  it('has the most of a day first, vitamins and minerals apart', () => {
    const [vitamins, minerals] = nutrientGroups({ nutrients: [some('vit_c', 0.1), some('ca', 0.2), some('b12', 1.4), some('fe', 0.5), some('folate', 0.1)], added: ['vit_d', 'zn'], unknown: ['vit_k', 'cu'] })
    expect(vitamins).toMatchObject({ key: 'vitamins', added: ['vit_d'], unknown: ['vit_k'], traces: [] })
    // As much of two of them: in the order they always have.
    expect(names(vitamins!.rows)).toEqual(['b12', 'vit_c', 'folate'])
    expect(vitamins!.rows[0]).toEqual({ key: 'b12', amount: 280, share: 1.4 })
    expect(minerals).toMatchObject({ key: 'minerals', added: ['zn'], unknown: ['cu'] })
    expect(names(minerals!.rows)).toEqual(['fe', 'ca'])
  })

  it('only names what there is next to nothing of', () => {
    const [vitamins] = nutrientGroups({ nutrients: [some('vit_a', TRACE_SHARE), some('vit_c', TRACE_SHARE - 0.001), some('b12', 0)], added: [], unknown: [] })
    expect([names(vitamins!.rows), vitamins!.traces]).toEqual([['vit_a'], ['vit_c', 'b12']])
  })

  it('shows a few rows at first, and all when that hides next to nothing', () => {
    const first = (rows: number) => nutrientGroups({ nutrients: REFERENCE_KEYS.slice(0, rows).map((key) => some(key, 0.5)), added: [], unknown: [] })[0]!.first
    expect([0, 5, 7, 8, 11].map(first)).toEqual([0, 5, 7, 5, 5])
  })

  it('leaves none of them out', () => {
    const groups = nutrientGroups({ nutrients: KEYS_INSIDE.slice(0, 9).map((key, at) => some(key, at / 20)), added: KEYS_INSIDE.slice(9, 12), unknown: KEYS_INSIDE.slice(12) })
    expect(groups.flatMap(({ rows, traces, added, unknown }) => [...names(rows), ...traces, ...added, ...unknown]).toSorted()).toEqual([...KEYS_INSIDE].toSorted())
  })

  it('names where it is from, each source once', () => {
    expect(new Set(NUTRIENTS_INSIDE_SOURCES.map(({ url }) => url)).size).toBe(NUTRIENTS_INSIDE_SOURCES.length)
    for (const { citation, url } of NUTRIENTS_INSIDE_SOURCES) expect([citation.length > 40, url.startsWith('https://')], citation).toEqual([true, true])
  })
})
