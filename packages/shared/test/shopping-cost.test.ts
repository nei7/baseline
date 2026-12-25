import { describe, expect, it } from 'vitest'
import { type OfferForPrice, type PriceEntry, TAP_WATER, byStanding, cheapestSplit, listCosts, packCost, priceFinder, recipeCost, shareCost } from '../src'

const offer = (fields: Partial<OfferForPrice> & Pick<OfferForPrice, 'chain' | 'product' | 'priceGr'>): OfferForPrice => ({
  id: `${fields.chain}-${fields.product}`,
  name: fields.product,
  amount: null,
  unit: null,
  validFrom: '2026-12-14',
  validTo: '2026-12-24',
  ...fields
})

const price = (fields: Partial<PriceEntry> & Pick<PriceEntry, 'chain' | 'name' | 'priceGr'>): PriceEntry => ({
  amount: null,
  unit: null,
  source: 'paid',
  seenOn: '2026-12-01',
  shopId: null,
  loose: false,
  ...fields
})

describe('packCost', () => {
  const cheese = { name: 'Twaróg półtłusty', priceGr: 399, amount: 250, unit: 'g' as const }

  it('buys whole packs', () => {
    expect(packCost({ grams: 400, measure: null }, cheese)).toEqual({ gr: 798, approx: false })
    expect(packCost({ grams: 250, measure: null }, cheese)).toEqual({ gr: 399, approx: false })
  })

  it('weighs what is sold loose', () => {
    expect(packCost({ grams: 500, measure: null }, { name: 'Marchew polska luz', priceGr: 249, amount: 1000, unit: 'g' })).toEqual({ gr: 125, approx: false })
    expect(packCost({ grams: 300, measure: null }, { name: 'Jabłka na wagę', priceGr: 399, amount: 1000, unit: 'g' })).toEqual({ gr: 120, approx: false })
  })

  it('counts one pack without an amount, and says so when one was wanted', () => {
    expect(packCost({ grams: null, measure: null }, cheese)).toEqual({ gr: 399, approx: false })
    expect(packCost({ grams: null, measure: null }, { name: 'Marchew luz', priceGr: 249, amount: 1000, unit: 'g' })).toEqual({ gr: 249, approx: true })
    expect(packCost({ grams: 200, measure: null }, { name: 'Chleb', priceGr: 499, amount: null, unit: null })).toEqual({ gr: 499, approx: true })
  })

  it('counts pieces, and one pack when grams meet pieces', () => {
    const eggs = { name: 'Jaja z wolnego wybiegu', priceGr: 999, amount: 10, unit: 'piece' as const }
    expect(packCost({ grams: 150, measure: { count: 3, unit: 'piece' } }, eggs)).toEqual({ gr: 999, approx: false })
    expect(packCost({ grams: 700, measure: { count: 14, unit: 'piece' } }, eggs)).toEqual({ gr: 1998, approx: false })
    expect(packCost({ grams: 150, measure: null }, eggs)).toEqual({ gr: 999, approx: true })
  })

  it('takes packs and tins as they are said', () => {
    expect(packCost({ grams: 800, measure: { count: 2, unit: 'can' } }, { name: 'Pomidory krojone', priceGr: 299, amount: 400, unit: 'g' })).toEqual({ gr: 598, approx: false })
  })

  it('has nothing to say without a price', () => {
    expect(packCost({ grams: 100, measure: null }, { ...cheese, priceGr: null })).toBeNull()
  })
})

describe('shareCost', () => {
  it('counts what goes into the dish', () => {
    expect(shareCost({ grams: 100, measure: null }, { priceGr: 399, amount: 250, unit: 'g' })).toBeCloseTo(159.6)
    expect(shareCost({ grams: 100, measure: { count: 2, unit: 'piece' } }, { priceGr: 999, amount: 10, unit: 'piece' })).toBeCloseTo(199.8)
  })

  it('cannot compare grams with pieces, or anything with an unknown amount', () => {
    expect(shareCost({ grams: 100, measure: null }, { priceGr: 999, amount: 10, unit: 'piece' })).toBeNull()
    expect(shareCost({ grams: 100, measure: null }, { priceGr: 499, amount: null, unit: null })).toBeNull()
  })
})

describe('byStanding', () => {
  const first = (name: string, ...prices: PriceEntry[]) => prices.sort(byStanding(name))[0]?.name

  it('takes just the name that is asked for before anything like it, also when that is older', () => {
    expect(first('Masło ekstra', price({ chain: 'Frisco', name: 'Masło', priceGr: 599, seenOn: '2026-12-24', source: 'site' }), price({ chain: 'Frisco', name: 'Masło ekstra', priceGr: 899, seenOn: '2026-12-01', source: 'site' }))).toBe('Masło ekstra')
    // Also under the plain name an offer had.
    expect(first('masło', price({ chain: 'Frisco', name: 'Masło klarowane', priceGr: 599, source: 'leaflet' }), price({ chain: 'Frisco', name: 'Mlekovita Wydojone', product: 'masło', priceGr: 699, source: 'leaflet' }))).toBe('Mlekovita Wydojone')
  })

  it('takes the plainest of a hundred kinds a site has on one day, and then the cheapest', () => {
    const kinds = ['Masło orzechowe z solą i miodem 500 g', 'Masło ekstra 200 g', 'Masło śmietankowe z solą 200 g'].map((name, at) => price({ chain: 'Frisco', name, priceGr: 500 + at, seenOn: '2026-12-24', source: 'site' }))
    expect(first('Masło', ...kinds)).toBe('Masło ekstra 200 g')
    expect(first('Masło', ...[899, 799].map((priceGr) => price({ chain: 'Frisco', name: `Masło ${priceGr === 799 ? 'ekstra' : 'solone'} 200 g`, priceGr, seenOn: '2026-12-24', source: 'site' })))).toBe('Masło ekstra 200 g')
  })

  it('takes the one with as much fat as the name says, and one that does not say before one with another share', () => {
    const cream = (...names: string[]) => names.map((name) => price({ chain: 'Frisco', name, priceGr: name.includes('12') ? 199 : 499, seenOn: '2026-12-24', source: 'site' }))
    expect(first('Śmietana 18%', ...cream('Śmietana 12 % 200 g', 'Śmietana kremowa gęsta 18,0 % 400 g', 'Śmietana 200 g'))).toBe('Śmietana kremowa gęsta 18,0 % 400 g')
    expect(first('Śmietana 18%', ...cream('Śmietana 12 % 200 g', 'Śmietana ukraińska 200 g'))).toBe('Śmietana ukraińska 200 g')
    expect(first('Śmietana', ...cream('Śmietana 12 % 200 g', 'Śmietana 18 % 200 g'))).toBe('Śmietana 12 % 200 g')
    // Also before a newer price, or one from the site of the chain, of another one.
    const milk = [price({ chain: 'Kaufland', name: 'Mleko pełne 4% 1 l', priceGr: 619, seenOn: '2026-12-24', source: 'site' }), price({ chain: 'Kaufland', name: 'Mleko UHT 2% 1 l', priceGr: 429, seenOn: '2026-12-23', source: 'glovo' })]
    expect(first('Mleko 2%', ...milk)).toBe('Mleko UHT 2% 1 l')
    expect(first('Mleko', ...milk)).toBe('Mleko pełne 4% 1 l')
  })
})

describe('priceFinder', () => {
  const today = '2026-12-20'

  it('takes a price the server found for a name for that name only, whatever the thing is called', () => {
    const tin = price({ chain: 'Lidl', name: 'Pomidory całe 400 g', priceGr: 299, seenOn: today, source: 'site', askedAs: 'Pomidory z puszki' })
    const fresh = price({ chain: 'Lidl', name: 'Pomidory malinowe', priceGr: 1299, seenOn: today, source: 'site', askedAs: 'pomidory' })
    const find = priceFinder([], [tin, fresh, price({ chain: 'Lidl', name: 'Pomidory', priceGr: 899, seenOn: '2026-12-01' })], today, new Set())
    const paidFor = (name: string) => (find(name, 'Lidl') as { price: PriceEntry } | null)?.price.priceGr
    expect(paidFor('Pomidory z puszki')).toBe(299)
    // What the person paid under just this name goes first, as ever.
    expect(paidFor('Pomidory')).toBe(899)
    expect((priceFinder([], [tin, fresh], today)('Pomidory', 'Lidl') as { price: PriceEntry }).price.priceGr).toBe(1299)
    expect(priceFinder([], [tin], today)('Pomidory', 'Lidl')).toBeNull()
  })

  it('takes an offer that holds before any other price, the cheapest one', () => {
    const find = priceFinder(
      [offer({ chain: 'Lidl', product: 'marchew', priceGr: 249, amount: 1000, unit: 'g' }), offer({ chain: 'Lidl', product: 'marchew', priceGr: 199, amount: 1000, unit: 'g' }), offer({ chain: 'Lidl', product: 'cebula', priceGr: 99, validTo: '2026-12-19' })],
      [price({ chain: 'Lidl', name: 'marchew', priceGr: 150 }), price({ chain: 'Lidl', name: 'cebula', priceGr: 179 })],
      today
    )
    expect(find('Marchew, surowa', 'Lidl')).toMatchObject({ kind: 'offer', offer: { priceGr: 199 } })
    // The offer for onions has ended: the price paid is what is known.
    expect(find('Cebula', 'Lidl')).toMatchObject({ kind: 'regular', price: { priceGr: 179 } })
  })

  it('takes the newest price; on the same day the person, then the leaflet, then Open Prices of their own shop', () => {
    const find = priceFinder(
      [],
      [
        price({ chain: 'Kaufland', name: 'Mleko 3,2%', priceGr: 399, seenOn: '2026-11-01', source: 'open_prices', shopId: 'node/2' }),
        price({ chain: 'Kaufland', name: 'Mleko UHT', priceGr: 349, seenOn: '2026-12-10', source: 'open_prices', shopId: 'node/2' }),
        price({ chain: 'Kaufland', name: 'Mleko UHT', priceGr: 339, seenOn: '2026-12-10', source: 'open_prices', shopId: 'node/1' }),
        price({ chain: 'Biedronka', name: 'masło', priceGr: 699, seenOn: '2026-12-05', source: 'open_prices', shopId: null }),
        price({ chain: 'Biedronka', name: 'masło', priceGr: 749, seenOn: '2026-12-05', source: 'leaflet' }),
        price({ chain: 'Biedronka', name: 'masło', priceGr: 729, seenOn: '2026-12-05', source: 'paid' })
      ],
      today,
      new Set(['node/1'])
    )
    expect(find('Mleko', 'Kaufland')).toMatchObject({ kind: 'regular', price: { priceGr: 339 }, inMyShop: true })
    expect(find('Masło', 'Biedronka')).toMatchObject({ kind: 'regular', price: { priceGr: 729, source: 'paid' } })
  })

  it('takes a price under just this name before a newer one of something like it', () => {
    const find = priceFinder(
      [],
      [
        price({ chain: 'Lidl', name: 'Masło klarowane', priceGr: 1299, seenOn: '2026-12-19' }),
        price({ chain: 'Lidl', name: 'Masło ekstra (Pilos)', priceGr: 499, seenOn: '2026-12-10', source: 'site' }),
        price({ chain: 'Lidl', name: 'Masło ekstra', priceGr: 899, seenOn: '2026-12-18' })
      ],
      today
    )
    expect(find('masło ekstra (pilos)', 'Lidl')).toMatchObject({ price: { priceGr: 499 } })
  })

  it('finds a price typed in for one product by its plain name too, which is what its card puts on the list', () => {
    const typed = price({ chain: 'Dino', name: 'Napój Tymbark jabłko-mięta 1 l', product: 'Sok', priceGr: 449, seenOn: '2026-12-19' })
    expect(priceFinder([], [typed], today)('Sok', 'Dino')).toMatchObject({ price: { priceGr: 449 } })
    expect(priceFinder([], [{ ...typed, product: null }], today)('Sok', 'Dino')).toBeNull()
    // Under both it is still one price, and under neither none.
    expect(priceFinder([], [typed], today)('Napój Tymbark jabłko-mięta 1 l', 'Dino')).toMatchObject({ price: { priceGr: 449 } })
    expect(priceFinder([], [typed], today)('Mleko', 'Dino')).toBeNull()
    // It is as good as one under just this name, so the newer one counts.
    const before = price({ chain: 'Dino', name: 'sok', priceGr: 599, seenOn: '2026-12-15', source: 'leaflet' })
    expect(priceFinder([], [before, typed], today)('Sok', 'Dino')).toMatchObject({ price: { priceGr: 449 } })
  })

  it('takes on the same day what the person paid before the site, and the site before a leaflet', () => {
    const of = (...sources: PriceEntry['source'][]) => priceFinder([], sources.map((source, index) => price({ chain: 'Lidl', name: 'masło', priceGr: 100 + index, source })), today)('Masło', 'Lidl')
    expect(of('open_prices', 'leaflet', 'site', 'paid')).toMatchObject({ price: { source: 'paid' } })
    expect(of('open_prices', 'leaflet', 'site')).toMatchObject({ price: { source: 'site' } })
  })

  it('has one price for all the shops of a chain, whatever the map calls each of them', () => {
    const find = priceFinder([offer({ chain: 'Carrefour Market', product: 'masło', priceGr: 499 })], [price({ chain: 'Carrefour', name: 'Kefir', priceGr: 299 })], today)
    expect(find('Kefir', 'Carrefour Express')).toMatchObject({ kind: 'regular', chain: 'Carrefour Express', price: { priceGr: 299 } })
    expect(find('Masło', 'Carrefour Express')).toMatchObject({ kind: 'offer', offer: { priceGr: 499 } })
    expect(find('Kefir', 'Kaufland')).toBeNull()
  })

  it('finds a chain whatever its letters, and nothing for tap water or another chain', () => {
    const find = priceFinder([offer({ chain: 'Lidl', product: 'woda', priceGr: 99 })], [], today)
    expect(find('Woda', 'LIDL')).toMatchObject({ kind: 'offer' })
    expect(find(TAP_WATER, 'Lidl')).toBeNull()
    expect(find('Woda', 'Dino')).toBeNull()
  })
})

describe('listCosts and cheapestSplit', () => {
  const find = priceFinder(
    [offer({ chain: 'Lidl', product: 'marchew', name: 'Marchew luz', priceGr: 249, amount: 1000, unit: 'g' }), offer({ chain: 'Biedronka', product: 'masło', priceGr: 599, amount: 200, unit: 'g' })],
    [price({ chain: 'Lidl', name: 'masło', priceGr: 699, amount: 200, unit: 'g' }), price({ chain: 'Biedronka', name: 'Marchew luz', priceGr: 299, amount: 1000, unit: 'g' }), price({ chain: 'Lidl', name: 'chleb', priceGr: 450 }), price({ chain: 'Biedronka', name: 'chleb', priceGr: 450 })],
    '2026-12-20'
  )
  const items = [
    { id: 'a', name: 'Marchew, surowa', grams: 500, measure: null },
    { id: 'b', name: 'Masło', grams: 200, measure: null },
    { id: 'c', name: 'Chleb', grams: null, measure: null },
    { id: 'd', name: 'Szafran', grams: 1, measure: null }
  ]

  it('says what the list costs in each chain, with the items it has a price for', () => {
    expect(listCosts(items, ['Lidl', 'Biedronka', 'Dino'], find)).toEqual([
      { chain: 'Lidl', gr: 125 + 699 + 450, priced: ['a', 'b', 'c'], approx: false },
      { chain: 'Biedronka', gr: 150 + 599 + 450, priced: ['a', 'b', 'c'], approx: false },
      { chain: 'Dino', gr: 0, priced: [], approx: false }
    ])
  })

  it('buys each where it costs least, and keeps a tie in the chain with more of the list', () => {
    const split = cheapestSplit(items, ['Lidl', 'Biedronka'], find)
    expect(split.items.get('a')).toMatchObject({ gr: 125, found: { chain: 'Lidl', kind: 'offer' } })
    expect(split.items.get('b')).toMatchObject({ gr: 599, found: { chain: 'Biedronka', kind: 'offer' } })
    expect(split.items.get('c')?.found.chain).toBe('Lidl')
    expect(split.missing).toEqual(['d'])
    expect(split.gr).toBe(125 + 599 + 450)
    expect(split.chains.map(({ chain, priced }) => [chain, priced])).toEqual([
      ['Lidl', ['a', 'c']],
      ['Biedronka', ['b']]
    ])
  })
})

describe('recipeCost', () => {
  it('counts what goes into the dish at the lowest price, without tap water', () => {
    const find = priceFinder(
      [offer({ chain: 'Lidl', product: 'marchew', priceGr: 249, amount: 1000, unit: 'g' })],
      [price({ chain: 'Biedronka', name: 'marchew', priceGr: 299, amount: 1000, unit: 'g' }), price({ chain: 'Biedronka', name: 'masło', priceGr: 699, amount: 200, unit: 'g' })],
      '2026-12-20'
    )
    const cost = recipeCost(
      [
        { name: 'Marchew, surowa', grams: 400, measure: null },
        { name: 'Masło', grams: 20, measure: null },
        { name: 'Imbir', grams: 10, measure: null },
        { name: TAP_WATER, grams: 800, measure: null }
      ],
      4,
      ['Lidl', 'Biedronka'],
      find
    )
    expect(cost).toEqual({ gr: Math.round(99.6 + 69.9), perServingGr: Math.round((99.6 + 69.9) / 4), priced: 2, bought: 3, onOffer: 1 })
  })
})
