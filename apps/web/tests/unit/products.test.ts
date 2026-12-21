import type { FoodScore, Offer, Price, ShopProduct } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { type ShelfCard, cardsOf, chosenCards, nameSaysSize, noFilters, pickOf, picturesOf, proteinOfCard } from '../../app/utils/products'

const TODAY = '2026-12-21'

const values = (kcal: number, proteinG: number): NonNullable<ShopProduct['per100']> => ({ kcal, proteinG, fatG: 1, carbsG: 4, fiberG: null, sugarsG: 4, satFatG: null, saltG: 0.1 })

const score = (value: number, basis: FoodScore['basis'] = 'counted'): FoodScore => ({ value, raises: [], lowers: [], industrial: [], basis })

const product = (name: string, extra: Partial<ShopProduct> = {}): ShopProduct => ({
  id: `lidl-${name}`, chain: 'Lidl', name, brand: null, url: `https://shop.test/${name}`, category: 'dairy_eggs', aisle: 'dairy', amount: null, unit: null, loose: false,
  priceGr: null, readOn: '2026-12-20', hasPicture: false, foodId: null, liquid: false, per100: null, per100From: extra.per100 ? 'label' : null, ingredients: null, ingredientsFrom: null, score: null, ...extra
})

const offer = (name: string, extra: Partial<Offer> = {}): Offer => ({
  id: `offer-${name}`, chain: 'Lidl', name, product: name.toLowerCase(), category: 'dairy_eggs', amount: null, unit: null, priceGr: 500, regularPriceGr: null, condition: null,
  validFrom: '2026-12-20', validTo: '2026-12-24', leafletUrl: null, hasPicture: false, matched: null, known: null, createdAt: '2026-12-20T10:00:00Z', ...extra
})

const paid = (name: string, priceGr: number, seenOn: string, extra: Partial<Price> = {}): Price => ({ id: `paid-${priceGr}`, chain: 'Lidl', name, foodId: null, priceGr, amount: null, unit: null, loose: false, source: 'paid', seenOn, shopId: null, ...extra })

const matched = (by: 'chain' | 'model' | 'person', kcal: number, proteinG: number): NonNullable<Offer['matched']> => ({ barcode: '5900000000015', foodId: null, name: 'Twaróg', brand: null, quantity: null, hasPicture: false, liquid: false, per100: values(kcal, proteinG), score: score(80), by })

describe('the cards of the products page', () => {
  it('show an offer and its product as one, under the name of the leaflet', () => {
    const cards = cardsOf([product('Masło ekstra', { brand: 'Pilos', aisle: 'dairy' }), product('Chleb', { aisle: 'bakery' })], [offer('Pilos Masło ekstra', { product: 'masło', category: null })], [], TODAY)
    expect(cards.map(({ name, brand, aisle, listed }) => [name, brand, aisle, listed])).toEqual([
      ['Pilos Masło ekstra', null, 'dairy', 'Masło'],
      ['Chleb', null, 'bakery', 'Chleb']
    ])
    expect(cardsOf([product('Masło ekstra', { brand: 'Pilos' })], [], [], TODAY)[0]).toMatchObject({ name: 'Masło ekstra', brand: 'Pilos', listed: 'Masło ekstra (Pilos)' })
  })

  it('know an offer that has not begun, and one that is over', () => {
    expect(cardsOf([], [offer('Ser'), offer('Mleko', { validFrom: '2026-12-22' }), offer('Kefir', { validFrom: '2026-12-14', validTo: '2026-12-20' })], [], TODAY).map(({ later, ended }) => [later, ended])).toEqual([[false, false], [true, false], [false, true]])
  })

  it('put in front what holds, then what begins later, then the latest of those over', () => {
    const read = (id: string, extra: Partial<Offer>) => offer('Pilos Masło ekstra', { id, ...extra })
    const longAgo = read('long-ago', { priceGr: 299, validFrom: '2026-12-01', validTo: '2026-12-07' })
    const lastWeek = read('last-week', { priceGr: 349, validFrom: '2026-12-14', validTo: '2026-12-20' })
    const offers = [longAgo, read('later', { priceGr: 399, validFrom: '2026-12-23' }), lastWeek, read('now', { priceGr: 599 })]
    const order = (card: ShelfCard) => [[card.offer!.id, card.later, card.ended], ...card.more.map(({ offer: { id }, later, ended }) => [id, later, ended])]
    expect(order(cardsOf([], offers, [], TODAY)[0]!)).toEqual([['now', false, false], ['later', true, false], ['last-week', false, true], ['long-ago', false, true]])
    expect(order(cardsOf([], [longAgo, lastWeek], [], TODAY)[0]!)).toEqual([['last-week', false, true], ['long-ago', false, true]])
  })

  it('show the offers for one thing on one card: what holds today, then what a person has checked, then the lowest price', () => {
    const read = (id: string, extra: Partial<Offer>) => offer('Pilos Masło ekstra', { id, leafletUrl: 'https://leaflet.test/1', ...extra })
    const offers = [read('later', { priceGr: 299, validFrom: '2026-12-22' }), read('dear', { priceGr: 599 }), read('cheap', { priceGr: 449, condition: 'z aplikacją' }), read('checked', { priceGr: 549, leafletUrl: null })]
    const [card, ...rest] = cardsOf([product('Masło ekstra', { brand: 'Pilos' })], offers, [], TODAY)
    expect(rest).toEqual([])
    expect([card!.offer!.id, card!.price!.priceGr, card!.more.map(({ offer: { id }, later }) => [id, later])]).toEqual(['checked', 549, [['cheap', false], ['dear', false], ['later', true]]])
  })

  it('show the place of their offer, the photo of the shop, the place of another offer for the same thing, then the product they are about', () => {
    const read = (id: string, extra: Partial<Offer>) => offer('Pilos Masło ekstra', { id, leafletUrl: 'https://leaflet.test/1', ...extra })
    const offers = [read('front', { leafletUrl: null }), read('placed', { priceGr: 599, hasPicture: true }), read('matched', { priceGr: 699, matched: { ...matched('model', 740, 1), hasPicture: true } })]
    const picturesFor = (products: ShopProduct[]) => picturesOf(cardsOf(products, offers, [], TODAY)[0]!)
    expect(picturesFor([product('Masło ekstra', { brand: 'Pilos', hasPicture: true })])).toEqual(['/api/v1/shop-products/lidl-Masło ekstra/picture', '/api/v1/offers/placed/picture', '/api/v1/products/5900000000015/picture'])
    expect(picturesFor([])).toEqual(['/api/v1/offers/placed/picture', '/api/v1/products/5900000000015/picture'])
    expect(picturesOf(cardsOf([], [read('front', { hasPicture: true })], [], TODAY)[0]!)).toEqual(['/api/v1/offers/front/picture'])
    // The place of an offer that is over shows what the thing looks like just as well.
    expect(picturesOf(cardsOf([], [read('front', { leafletUrl: null }), read('over', { validFrom: '2026-12-08', validTo: '2026-12-14', hasPicture: true })], [], TODAY)[0]!)).toEqual(['/api/v1/offers/over/picture'])
  })

  it('take the price of the offer, else the one before it, else the last one known outside', () => {
    const butter = product('Masło', { priceGr: 699, amount: 200, unit: 'g' })
    const priceOf = (...args: Parameters<typeof cardsOf>) => cardsOf(...args)[0]!.price
    expect(priceOf([butter], [offer('Masło')], [], TODAY)).toMatchObject({ priceGr: 500, source: 'offer' })
    expect(priceOf([butter], [offer('Masło', { priceGr: null, regularPriceGr: 650, condition: '1 + 1 gratis' })], [], TODAY)).toMatchObject({ priceGr: 650, source: 'before' })
    expect(priceOf([butter], [offer('Masło', { priceGr: null, condition: '1 + 1 gratis' })], [], TODAY)).toMatchObject({ priceGr: 699, source: 'site', seenOn: '2026-12-20' })
    expect(priceOf([], [offer('Masło', { priceGr: null, condition: '1 + 1 gratis' })], [], TODAY)).toBeNull()
  })

  it('of an offer that is over take the price of the product, else one the person typed in, else the one before it, else none', () => {
    const over = { validFrom: '2026-12-14', validTo: '2026-12-20', priceGr: 399, regularPriceGr: 599 }
    const priceOf = (...args: Parameters<typeof cardsOf>) => cardsOf(...args)[0]!.price
    expect(priceOf([product('Masło', { priceGr: 699, amount: 200, unit: 'g' })], [offer('Masło', over)], [paid('Masło', 649, '2026-12-19')], TODAY)).toMatchObject({ priceGr: 699, source: 'site', seenOn: '2026-12-20' })
    // The card goes by what the thing is: that is its name on the list and in the price book.
    expect(priceOf([], [offer('Pilos Masło ekstra', { ...over, product: 'masło' })], [paid('masło', 649, '2026-12-19')], TODAY)).toMatchObject({ priceGr: 649, source: 'paid', seenOn: '2026-12-19', paidId: 'paid-649' })
    expect(priceOf([], [offer('Masło', over)], [], TODAY)).toEqual({ priceGr: 599, amount: null, unit: null, source: 'before', seenOn: '2026-12-14', paidId: null })
    expect(priceOf([], [offer('Masło', { ...over, regularPriceGr: null })], [paid('Masło', 649, '2026-12-19', { chain: 'Dino' })], TODAY)).toBeNull()
    // While it holds, the price is that of the offer, as ever.
    expect(priceOf([], [offer('Masło', { ...over, validTo: TODAY })], [paid('Masło', 649, '2026-12-19')], TODAY)).toMatchObject({ priceGr: 399, source: 'offer' })
  })

  it('let the price the person paid stand until the site has a newer one', () => {
    const butter = product('Masło', { brand: 'Pilos', priceGr: 699 })
    const priceOf = (seenOn: string) => cardsOf([butter], [], [paid('masło (pilos)', 650, seenOn), paid('Masło', 100, '2026-12-21')], TODAY)[0]!.price
    expect(priceOf('2026-12-20')).toMatchObject({ priceGr: 650, source: 'paid', paidId: 'paid-650' })
    expect(priceOf('2026-12-19')).toMatchObject({ priceGr: 699, source: 'site', paidId: null })
    // The same thing in another shop is another price.
    expect(cardsOf([product('Masło')], [], [paid('Masło', 650, TODAY, { chain: 'Dino' })], TODAY)[0]!.price).toBeNull()
  })

  it('take the values the person chose, then those of the label, then what was matched by the name', () => {
    const cheese = product('Twaróg', { per100: values(100, 20) })
    const factsOf = (products: ShopProduct[], by: 'chain' | 'model' | 'person') => cardsOf(products, [offer('Twaróg', { matched: matched(by, 130, 18) })], [], TODAY)[0]!
    expect(factsOf([cheese], 'model')).toMatchObject({ facts: { per100: { kcal: 100 } }, matched: null })
    expect(factsOf([cheese], 'person')).toMatchObject({ facts: { per100: { kcal: 130 } }, matched: { name: 'Twaróg' } })
    expect(factsOf([], 'model')).toMatchObject({ facts: { per100: { kcal: 130 } }, matched: { by: 'model' }, claims: expect.arrayContaining(['high_protein']) })
    // An estimate comes after all of them.
    expect(factsOf([product('Twaróg', { per100: values(100, 20), per100From: 'alike' })], 'model')).toMatchObject({ facts: { per100: { kcal: 130 } }, factsFrom: null, matched: { by: 'model' } })
  })

  it('say where the values are from, and make no claims out of an estimate', () => {
    const cardOf = (extra: Partial<ShopProduct>) => cardsOf([product('Twaróg', { per100: values(100, 20), ...extra })], [], [], TODAY)[0]!
    expect(cardOf({ per100From: 'table' })).toMatchObject({ factsFrom: 'table', claims: expect.arrayContaining(['high_protein']) })
    expect(cardOf({ per100From: 'alike' })).toMatchObject({ factsFrom: 'alike', claims: [] })
    // The device may still have a copy that does not know.
    expect(cardOf({ per100From: undefined, score: undefined })).toMatchObject({ factsFrom: 'label', score: null })
    expect(cardsOf([product('Kawa')], [], [], TODAY)[0]).toMatchObject({ facts: null, factsFrom: null, score: null, claims: [] })
  })

  it('carry the score of the product their values are of, or of the one the shop has', () => {
    const cheese = product('Twaróg', { per100: values(100, 20), score: score(60) })
    const scoreOf = (products: ShopProduct[], by: 'chain' | 'model' | 'person') => cardsOf(products, [offer('Twaróg', { matched: matched(by, 130, 18) })], [], TODAY)[0]!.score?.value
    expect([scoreOf([cheese], 'model'), scoreOf([cheese], 'person'), scoreOf([], 'model')]).toEqual([60, 80, 80])
    expect(cardsOf([cheese], [offer('Twaróg')], [], TODAY)[0]!.score?.value).toBe(60)
  })

  it('of an offer alone say what its name tells, when nothing more is known', () => {
    const known = { liquid: false, per100: values(120, 18), per100From: 'alike', score: score(55) } as const
    const cardOf = (products: ShopProduct[], extra: Partial<Offer>) => cardsOf(products, [offer('Twaróg', { known, ...extra })], [], TODAY)[0]!
    expect(cardOf([], {})).toMatchObject({ facts: { per100: { kcal: 120 } }, factsFrom: 'alike', score: { value: 55 }, claims: [] })
    expect(cardOf([], { known: { ...known, per100From: 'table' } })).toMatchObject({ factsFrom: 'table', claims: expect.arrayContaining(['high_protein']) })
    expect(cardOf([product('Twaróg', { per100: values(100, 20), score: score(60) })], {})).toMatchObject({ facts: { per100: { kcal: 100 } }, score: { value: 60 } })
    expect(cardOf([], { matched: matched('model', 130, 18) })).toMatchObject({ facts: { per100: { kcal: 130 } }, score: { value: 80 } })
    // A copy kept by an earlier version has nothing of it.
    expect(cardOf([], { known: undefined })).toMatchObject({ facts: null, factsFrom: null, score: null })
  })
})

describe('a card picked to cook from', () => {
  const [ownFood, matchedFood] = ['019b0000-0000-7000-8000-000000000001', '019b0000-0000-7000-8000-000000000002']

  it('keeps the name it has on the shopping list, and its shelf', () => {
    const cards = cardsOf([product('Makaron świderki', { brand: 'Kłosek', chain: 'Biedronka', aisle: 'dry', category: 'grains' })], [offer('Papryka Świeża Super Cena', { product: 'papryka czerwona', category: 'vegetables' })], [], TODAY)
    expect(cards.map(pickOf)).toEqual([
      { id: 'offer-Papryka Świeża Super Cena', name: 'Papryka czerwona', chain: 'Lidl', aisle: 'produce', foodId: null },
      { id: 'lidl-Makaron świderki', name: 'Makaron świderki (Kłosek)', chain: 'Biedronka', aisle: 'dry', foodId: null }
    ])
  })

  it('is the food its values are of, when the app has it', () => {
    const cheese = product('Twaróg', { per100: values(100, 20), foodId: ownFood })
    const foodOf = (by: 'model' | 'person') => pickOf(cardsOf([cheese], [offer('Twaróg', { matched: { ...matched(by, 130, 18), foodId: matchedFood } })], [], TODAY)[0]!).foodId
    expect(foodOf('model')).toBe(ownFood)
    expect(foodOf('person')).toBe(matchedFood)
  })
})

describe('looking for a product', () => {
  const cards = cardsOf(
    [product('Twaróg chudy', { chain: 'Biedronka', id: 'b1', per100: values(90, 18), amount: 250, unit: 'g', score: score(69) }), product('Kefir', { priceGr: 299, amount: 1000, unit: 'g', per100: values(50, 3.4), score: score(70) }), product('Chleb', { aisle: 'bakery', category: 'baked', score: score(35) })],
    [offer('Ser gouda', { priceGr: 1200 }), offer('Banany', { chain: 'Dino', category: 'fruits', validFrom: '2026-12-23' })],
    [],
    TODAY
  )
  const found = (filters: Partial<ReturnType<typeof noFilters>>) => chosenCards(cards, { ...noFilters(), ...filters }).map(({ name }) => name)

  it('starts with what is on offer, then what has a price', () => {
    expect(found({})).toEqual(['Ser gouda', 'Banany', 'Kefir', 'Chleb', 'Twaróg chudy'])
  })

  it('counts a thing whose offer is over among the products, not among the offers', () => {
    const over = { validFrom: '2026-12-14', validTo: '2026-12-20' }
    const withOver = cardsOf([product('Kefir', { priceGr: 299 })], [offer('Ser gouda', { priceGr: 1200 }), offer('Jogurt', { ...over, regularPriceGr: 199 }), offer('Maślanka', over)], [], TODAY)
    const among = (filters: Partial<ReturnType<typeof noFilters>>) => chosenCards(withOver, { ...noFilters(), ...filters }).map(({ name }) => name)
    expect(among({})).toEqual(['Ser gouda', 'Jogurt', 'Kefir', 'Maślanka'])
    expect(among({ onOffer: true })).toEqual(['Ser gouda'])
    expect(among({ priced: true })).toEqual(['Ser gouda', 'Jogurt', 'Kefir'])
  })

  it('narrows down by words, shops, offers, prices, scores, aisles and claims', () => {
    expect(found({ query: 'TWARÓG biedronka' })).toEqual(['Twaróg chudy'])
    expect(found({ query: 'twarog dino' })).toEqual([])
    expect(found({ chains: ['Biedronka', 'Dino'] })).toEqual(['Banany', 'Twaróg chudy'])
    expect(found({ onOffer: true })).toEqual(['Ser gouda', 'Banany'])
    expect(found({ priced: true })).toEqual(['Ser gouda', 'Banany', 'Kefir'])
    expect(found({ rated: true })).toEqual(['Kefir'])
    expect(found({ aisle: 'bakery' })).toEqual(['Chleb'])
    expect(found({ claims: ['high_protein'] })).toEqual(['Kefir', 'Twaróg chudy'])
  })

  it('puts the cheapest first, or the best score, or the most protein for a złoty, and what is not known last', () => {
    expect(found({ order: 'score' })).toEqual(['Kefir', 'Twaróg chudy', 'Chleb', 'Banany', 'Ser gouda'])
    expect(found({ order: 'price' })).toEqual(['Kefir', 'Banany', 'Ser gouda', 'Chleb', 'Twaróg chudy'])
    expect(found({ order: 'name' })).toEqual(['Banany', 'Chleb', 'Kefir', 'Ser gouda', 'Twaróg chudy'])
    expect(found({ order: 'protein' })[0]).toBe('Kefir')
    expect(proteinOfCard(cards.find(({ name }) => name === 'Kefir')!)).toBeCloseTo(11.4, 1)
  })
})

describe('the size of a pack', () => {
  it('is not said twice', () => {
    expect(nameSaysSize('Masło ekstra 200 g', 200, 'g')).toBe(true)
    expect(nameSaysSize('Woda 1,5 l', 1500, 'ml')).toBe(true)
    expect(nameSaysSize('Woda 1.5L zgrzewka', 1500, 'ml')).toBe(true)
    expect(nameSaysSize('Jaja z wolnego wybiegu 10 szt.', 10, 'piece')).toBe(true)
    expect(nameSaysSize('Masło ekstra', 200, 'g')).toBe(false)
    expect(nameSaysSize('Masło ekstra 1200 g', 200, 'g')).toBe(false)
    expect(nameSaysSize('Szynka 200 gotowana', 200, 'g')).toBe(false)
  })
})
