import { describe, expect, it } from 'vitest'
import { type OfferAbout, type ProductLike, kindOf, listName, sameSize, shelf } from '../src'

const product = (name: string, extra: Partial<ProductLike> = {}): ProductLike => ({ chain: 'Biedronka', name, brand: null, url: `https://shop.test/${name}`, foodId: null, amount: null, unit: null, loose: false, ...extra })
const offer = (name: string, extra: Partial<OfferAbout> = {}): OfferAbout => ({ chain: 'Biedronka', name, leafletUrl: null, matched: null, amount: null, unit: null, ...extra })

const named = (products: ProductLike[], offers: OfferAbout[]) => shelf(products, offers).map((on) => [on.offer?.name ?? null, on.product?.name ?? null])

describe('shelf', () => {
  it('puts an offer and the product it is about together, and leaves the others as they are', () => {
    const products = [product('Masło ekstra 200 g', { brand: 'Mlekovita' }), product('Chleb żytni'), product('Banan')]
    const offers = [offer('Masło Mlekovita ekstra'), offer('Pomarańcze')]
    expect(named(products, offers)).toEqual([
      ['Masło Mlekovita ekstra', 'Masło ekstra 200 g'],
      ['Pomarańcze', null],
      [null, 'Chleb żytni'],
      [null, 'Banan']
    ])
  })

  it('goes by the page an offer was read from, then by the food somebody said it is', () => {
    const milk = product('Mleko UHT 3,2%', { foodId: 'milk', amount: 1000, unit: 'ml' })
    const cocoa = product('Kakao', { url: 'https://shop.test/cocoa' })
    expect(named([milk, cocoa], [offer('Cokolwiek innego', { leafletUrl: 'https://shop.test/cocoa' })])).toEqual([['Cokolwiek innego', 'Kakao'], [null, 'Mleko UHT 3,2%']])
    expect(named([milk, cocoa], [offer('Napój mleczny', { matched: { foodId: 'milk' } })])).toEqual([['Napój mleczny', 'Mleko UHT 3,2%'], [null, 'Kakao']])
    // The food is right, the pack is not: it is not this product that is cheaper.
    expect(named([milk], [offer('Napój mleczny', { matched: { foodId: 'milk' }, amount: 500, unit: 'ml' })])).toEqual([['Napój mleczny', null], [null, 'Mleko UHT 3,2%']])
  })

  it('does not mix shops, sizes or things that only sound alike', () => {
    const cola = product('Cola', { amount: 330, unit: 'ml' })
    expect(named([cola], [offer('Cola', { chain: 'Lidl' })])).toEqual([['Cola', null], [null, 'Cola']])
    expect(named([cola], [offer('Cola', { amount: 1000, unit: 'ml' })])).toEqual([['Cola', null], [null, 'Cola']])
    expect(named([cola], [offer('Cola Zero', { amount: 330, unit: 'ml' })])).toEqual([['Cola Zero', null], [null, 'Cola']])
  })

  it('takes of two sizes the one on offer, and shows a product with two offers once, with both', () => {
    const small = product('Cola', { url: 'small', amount: 330, unit: 'ml' })
    const large = product('Cola', { url: 'large', amount: 1000, unit: 'ml' })
    const found = shelf([small, large], [offer('Cola', { amount: 1000, unit: 'ml' }), offer('cola', { amount: 1000, unit: 'ml' })])
    expect(found.map((on) => [on.product?.url, on.offer?.name ?? null, on.more.map(({ name }) => name)])).toEqual([['large', 'Cola', ['cola']], ['small', null, []]])
  })

  it('puts together offers without a product only of one chain, with the same words and size, the first in front', () => {
    type Priced = OfferAbout & { priceGr: number }
    const carp = (priceGr: number, extra: Partial<OfferAbout> = {}): Priced => ({ ...offer('Płat z karpia Marinero', { amount: 1000, unit: 'g' }), priceGr, ...extra })
    const offers = [carp(249), carp(179, { name: 'Marinero płat z karpia' }), carp(199, { amount: 500 }), carp(189, { chain: 'Lidl' }), carp(169, { name: 'Płat z łososia Marinero' }), carp(159, { name: 'Płat z karpia Marinero 2 sztuki' })]
    const found = shelf<ProductLike, Priced>([], offers, (a, b) => a.priceGr - b.priceGr)
    expect(found.map((on) => [on.offer?.chain, on.offer?.priceGr, on.more.map(({ priceGr }) => priceGr)])).toEqual([
      ['Biedronka', 179, [249]],
      ['Biedronka', 199, []],
      ['Lidl', 189, []],
      ['Biedronka', 169, []],
      ['Biedronka', 159, []]
    ])
    // Without an order they stand as they came.
    expect(shelf([], offers.slice(0, 2)).map((on) => [on.offer?.name, on.more.map(({ name }) => name)])).toEqual([['Płat z karpia Marinero', ['Marinero płat z karpia']]])
  })

  it('puts the same thing on offer in two weeks on one card', () => {
    type Weekly = OfferAbout & { priceGr: number, validTo: string }
    const yoghurt = (priceGr: number, validTo: string, name = 'Jogurt naturalny Pilos 400 g'): Weekly => ({ ...offer(name, { amount: 400, unit: 'g' }), priceGr, validTo })
    const offers = [yoghurt(299, '2026-12-13'), yoghurt(249, '2026-12-20', 'Pilos jogurty naturalne 400 g')]
    const found = shelf<ProductLike, Weekly>([], offers, (a, b) => b.validTo.localeCompare(a.validTo))
    expect(found.map((on) => [on.offer?.priceGr, on.more.map(({ priceGr }) => priceGr)])).toEqual([[249, [299]]])
  })
})

describe('kindOf', () => {
  const kind = (name: string, extra: Partial<OfferAbout> = {}) => kindOf(offer(name, { amount: 1000, unit: 'g', ...extra }))

  it('does not mind the order of the words or their endings', () => {
    expect(kind('Marinero płaty z karpia')).toBe(kind('Płat z karpia Marinero'))
    expect(kind('Jogurty naturalne Pilos')).toBe(kind('Pilos jogurt naturalny'))
  })

  it('tells apart other numbers in the name, another size and another chain', () => {
    const carp = kind('Płat z karpia Marinero')
    expect(kind('Płat z karpia Marinero 2 sztuki')).not.toBe(carp)
    expect(kind('Napój Cola 0,5 l')).not.toBe(kind('Napój Cola 1,5 l'))
    expect(kind('Płat z karpia Marinero', { amount: 500 })).not.toBe(carp)
    expect(kind('Płat z karpia Marinero', { amount: 1000, unit: 'ml' })).not.toBe(carp)
    expect(kind('Płat z karpia Marinero', { chain: 'Lidl' })).not.toBe(carp)
  })
})

describe('sameSize', () => {
  it('compares only what is known, and never what is weighed', () => {
    const pack = { amount: 200, unit: 'g' as const, loose: false }
    expect(sameSize({ amount: 200, unit: 'g' }, pack)).toBe(true)
    expect(sameSize({ amount: 200, unit: 'ml' }, pack)).toBe(false)
    expect(sameSize({ amount: 250, unit: 'g' }, pack)).toBe(false)
    expect(sameSize({ amount: null, unit: null }, pack)).toBe(true)
    expect(sameSize({ amount: 1000, unit: 'g' }, { ...pack, loose: true })).toBe(true)
  })
})

describe('listName', () => {
  it('puts the brand in brackets', () => {
    expect(listName({ name: 'Masło ekstra', brand: 'Pilos' })).toBe('Masło ekstra (Pilos)')
    expect(listName({ name: 'Banan', brand: null })).toBe('Banan')
    // The list takes 120 characters.
    expect(listName({ name: 'a'.repeat(118), brand: 'Pilos' })).toBe('a'.repeat(118))
    expect(listName({ name: 'a'.repeat(130), brand: null })).toHaveLength(120)
  })
})
