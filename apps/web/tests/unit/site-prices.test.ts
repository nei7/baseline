import type { Price } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { MOST_KEPT, NO_SITE_PRICES, namesToAsk, withPrices } from '../../app/utils/site-prices'

const TODAY = '2026-12-21|Dino|Lidl'
const TOMORROW = '2026-12-22|Dino|Lidl'
const price = (name: string, priceGr: number): Price => ({ id: `site:lidl-${name}`, chain: 'Lidl', name, product: null, foodId: null, priceGr, amount: null, unit: null, loose: false, source: 'site', seenOn: '2026-12-20', shopId: null })
const numbered = (count: number) => Array.from({ length: count }, (_, index) => `rzecz ${index}`)

describe('what the chains ask for things to buy', () => {
  it('is asked for once a day, by name', () => {
    const first = withPrices(NO_SITE_PRICES, TODAY, ['masło', 'mleko'], [price('Masło', 799), price('Mleko', 399)])
    expect(namesToAsk(first, new Set(['mleko', 'masło']), TODAY)).toEqual([])
    expect(namesToAsk(first, new Set(['masło', 'ser']), TODAY)).toEqual(['ser'])
    // A thing may be the best one for two names, and is here once.
    const both = withPrices(first, TODAY, ['mleko 2%'], [price('Mleko', 399)])
    expect([both.names, both.items.map(({ name }) => name)]).toEqual([['masło', 'mleko', 'mleko 2%'], ['Masło', 'Mleko']])
  })

  it('is asked for anew on another day or with another shop, also for a list nobody has opened since', () => {
    const yesterday = withPrices(NO_SITE_PRICES, TODAY, ['masło', 'mleko'], [price('Masło', 799), price('Mleko', 399)])
    expect(namesToAsk(yesterday, new Set(['mleko', 'ser']), TOMORROW)).toEqual(['masło', 'mleko', 'ser'])
    expect(namesToAsk(yesterday, new Set(), `${TODAY}|Netto`)).toEqual(['masło', 'mleko'])
    // What has no price any more has none here either.
    expect(withPrices(yesterday, TOMORROW, ['masło', 'mleko', 'ser'], [price('Masło', 849)]).items).toEqual([price('Masło', 849)])
  })

  it('stays for the latest names, and for whatever is wanted now', () => {
    const many = withPrices(NO_SITE_PRICES, TODAY, numbered(MOST_KEPT), [])
    const again = namesToAsk(many, new Set(['rzecz 0', 'ser']), TOMORROW)
    expect([again.length, again[0], again.slice(-2)]).toEqual([MOST_KEPT, 'rzecz 2', ['rzecz 0', 'ser']])
    // However many there are: a name left out would be asked for without end.
    const all = new Set(numbered(MOST_KEPT + 50))
    expect(namesToAsk(many, all, TOMORROW)).toHaveLength(MOST_KEPT + 50)
    expect(namesToAsk(withPrices(many, TOMORROW, [...all], []), all, TOMORROW)).toEqual([])
  })
})
