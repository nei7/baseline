import { describe, expect, it } from 'vitest'
import { type OfferAbout, type ProductLike, listName, sameSize, shelf } from '../src'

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

  it('takes of two sizes the one on offer, and shows a product with two offers under both', () => {
    const small = product('Cola', { url: 'small', amount: 330, unit: 'ml' })
    const large = product('Cola', { url: 'large', amount: 1000, unit: 'ml' })
    const found = shelf([small, large], [offer('Cola', { amount: 1000, unit: 'ml' }), offer('cola', { amount: 1000, unit: 'ml' })])
    expect(found.map((on) => on.product?.url)).toEqual(['large', 'large', 'small'])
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
