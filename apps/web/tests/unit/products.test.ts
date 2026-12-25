import type { FoodScore, Offer, Price, ReadyRecipe, Recipe, ShopProduct, Twin, WordCounts } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { type ShelfCard, alikeCards, byFood, byUse, cardAt, cardsOf, chosenCards, delivererOf, elsewhere, isNameAlone, isOfOpenFoodFacts, isPictureBorrowed, isSameOffer, isToCookFrom, isUnconfirmed, knownPrices, leftOf, likeQuestionOf, nameSaysSize, noFilters, otherNameOf, pickOf, plainNameOf, picturesOf, productPath, proteinOfCard, savedThere, withOwn, wordsIn } from '../../app/utils/products'
import { recipeRows } from '../../app/utils/recipes'

const TODAY = '2026-12-21'

const values = (kcal: number, proteinG: number): NonNullable<ShopProduct['per100']> => ({ kcal, proteinG, fatG: 1, carbsG: 4, fiberG: null, sugarsG: 4, satFatG: null, saltG: 0.1 })

const score = (value: number, basis: FoodScore['basis'] = 'counted'): FoodScore => ({ value, raises: [], lowers: [], industrial: [], basis })

const product = (name: string, extra: Partial<ShopProduct> = {}): ShopProduct => ({
  id: `lidl-${name}`, sameAs: [], chain: 'Lidl', shop: null, name, brand: null, url: `https://shop.test/${name}`, category: 'dairy_eggs', aisle: 'dairy', amount: null, unit: null, loose: false, barcode: null, chains: 1,
  priceGr: null, priceFrom: null, priceTo: null, listedBy: 'site', photographedOn: null, pricedBy: null, pricedOn: null, readOn: '2026-12-20', hasPicture: false, pictureFrom: extra.hasPicture ? 'shop' : null, foodId: null, liquid: false, per100: null, per100From: extra.per100 ? 'label' : null, per100Page: null, ingredients: null, ingredientsFrom: null, ingredientsPage: null, score: null, ...extra
})

const offer = (name: string, extra: Partial<Offer> = {}): Offer => ({
  id: `offer-${name}`, chain: 'Lidl', name, product: name.toLowerCase(), category: 'dairy_eggs', amount: null, unit: null, priceGr: 500, regularPriceGr: null, condition: null,
  validFrom: '2026-12-20', validTo: '2026-12-24', leafletUrl: null, productUrl: null, hasPicture: false, matched: null, known: null, createdAt: '2026-12-20T10:00:00Z', ...extra
})

/** The same product under another number of its shop. */
const twin = (name: string, extra: Partial<Twin> = {}): Twin => ({ id: 'lidl-7', name, brand: null, url: 'https://shop.test/7', foodId: null, ...extra })

const paid = (name: string, priceGr: number, seenOn: string, extra: Partial<Price> = {}): Price => ({ id: `paid-${priceGr}`, chain: 'Lidl', name, product: null, foodId: null, priceGr, amount: null, unit: null, loose: false, source: 'paid', seenOn, shopId: null, ...extra })

const matched = (by: 'chain' | 'model' | 'person', kcal: number, proteinG: number): NonNullable<Offer['matched']> => ({ barcode: '5900000000015', foodId: null, name: 'Twaróg', brand: null, quantity: null, hasPicture: false, liquid: false, per100: values(kcal, proteinG), score: score(80), by, ingredients: 'mleko' })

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

  it('show the photo of the shop, the place of their offer, the place of another offer for the same thing, the product they are about, then the photo people took', () => {
    const read = (id: string, extra: Partial<Offer>) => offer('Pilos Masło ekstra', { id, leafletUrl: 'https://leaflet.test/1', ...extra })
    const offers = [read('front', { leafletUrl: null }), read('placed', { priceGr: 599, hasPicture: true }), read('matched', { priceGr: 699, matched: { ...matched('model', 740, 1), hasPicture: true } })]
    const picturesFor = (products: ShopProduct[]) => picturesOf(cardsOf(products, offers, [], TODAY)[0]!)
    expect(picturesFor([product('Masło ekstra', { brand: 'Pilos', hasPicture: true })])).toEqual(['/api/v1/shop-products/lidl-Masło ekstra/picture?of=shop', '/api/v1/offers/placed/picture', '/api/v1/products/5900000000015/picture'])
    expect(picturesFor([])).toEqual(['/api/v1/offers/placed/picture', '/api/v1/products/5900000000015/picture'])
    // The shop has none, so that is one of Open Food Facts.
    expect(picturesFor([product('Masło ekstra', { brand: 'Pilos', hasPicture: true, pictureFrom: 'same' })])).toEqual(['/api/v1/offers/placed/picture', '/api/v1/products/5900000000015/picture', '/api/v1/shop-products/lidl-Masło ekstra/picture?of=same'])
    expect(picturesOf(cardsOf([product('Kefir', { hasPicture: true, pictureFrom: 'barcode' })], [], [], TODAY)[0]!)).toEqual(['/api/v1/shop-products/lidl-Kefir/picture?of=barcode'])
    // The device may still have a copy that does not say whose it is.
    expect(picturesOf(cardsOf([product('Kefir', { hasPicture: true, pictureFrom: undefined })], [], [], TODAY)[0]!)).toEqual(['/api/v1/shop-products/lidl-Kefir/picture'])
    const placed = [read('front', { leafletUrl: null, hasPicture: true }), offers[1]!]
    expect(picturesOf(cardsOf([product('Masło ekstra', { brand: 'Pilos', hasPicture: true })], placed, [], TODAY)[0]!)).toEqual(['/api/v1/shop-products/lidl-Masło ekstra/picture?of=shop', '/api/v1/offers/front/picture', '/api/v1/offers/placed/picture'])
    expect(picturesOf(cardsOf([], [read('front', { hasPicture: true })], [], TODAY)[0]!)).toEqual(['/api/v1/offers/front/picture'])
    // The place of an offer that is over shows what the thing looks like just as well.
    expect(picturesOf(cardsOf([], [read('front', { leafletUrl: null }), read('over', { validFrom: '2026-12-08', validTo: '2026-12-14', hasPicture: true })], [], TODAY)[0]!)).toEqual(['/api/v1/offers/over/picture'])
  })

  it('say when the photo shown is one people took, and credit whatever is of Open Food Facts', () => {
    const cardFor = (products: ShopProduct[], offers: Offer[] = []) => cardsOf(products, offers, [], TODAY)[0]!
    const about = (cards: ShelfCard[]) => cards.map(card => [isPictureBorrowed(card), isOfOpenFoodFacts(card)])
    const taken = product('Masło ekstra', { hasPicture: true, pictureFrom: 'same' })
    const placed = offer('Masło ekstra', { hasPicture: true })
    const found = offer('Masło ekstra', { matched: { ...matched('model', 740, 1), hasPicture: true } })
    expect(about([cardFor([taken]), cardFor([{ ...taken, pictureFrom: 'barcode' }]), cardFor([], [found])])).toEqual([[true, true], [true, true], [true, true]])
    // The place on the leaflet is shown first, and the other is there for when it does not load.
    expect(about([cardFor([taken], [placed])])).toEqual([[false, true]])
    expect(about([cardFor([product('Masło ekstra', { hasPicture: true })]), cardFor([], [placed]), cardFor([product('Masło ekstra')])])).toEqual([[false, false], [false, false], [false, false]])
    // A copy kept by an earlier version does not say whose the photo is, and had only those of the shops.
    expect(about([cardFor([product('Masło ekstra', { hasPicture: true, pictureFrom: undefined })])])).toEqual([[false, false]])
    // Their values, a list of theirs, and an estimate made of their products. What has no barcode is of the app's own catalogue.
    const known = (extra: Partial<ShopProduct>) => cardFor([product('Masło ekstra', { per100: values(740, 1), ...extra })])
    expect(about([known({ per100From: 'barcode' }), known({ per100From: 'alike' }), known({ ingredients: 'masło', ingredientsFrom: 'same' }), known({ score: score(30, 'alike') })]).map(([, theirs]) => theirs)).toEqual([true, true, true, true])
    expect(about([known({ ingredients: 'masło', ingredientsFrom: 'label', score: score(30) }), known({ per100From: 'table' }), cardFor([], [offer('Masło', { matched: { ...matched('person', 740, 1), barcode: null } })])]).map(([, theirs]) => theirs)).toEqual([false, false, false])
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
    // A price in the book is of this very butter: "Masło" there, from the shopping list, may be of any other.
    expect(priceOf([], [offer('Pilos Masło ekstra', { ...over, product: 'masło' })], [paid('pilos masło ekstra', 649, '2026-12-19'), paid('Masło', 100, '2026-12-20')], TODAY)).toMatchObject({ priceGr: 649, source: 'paid', seenOn: '2026-12-19' })
    expect(priceOf([], [offer('Masło', over)], [], TODAY)).toEqual({ priceGr: 599, amount: null, unit: null, source: 'before', seenOn: '2026-12-14', until: null, shop: null })
    expect(priceOf([], [offer('Masło', { ...over, regularPriceGr: null })], [paid('Masło', 649, '2026-12-19', { chain: 'Dino' })], TODAY)).toBeNull()
    // While it holds, the price is that of the offer, as ever.
    expect(priceOf([], [offer('Masło', { ...over, validTo: TODAY })], [paid('Masło', 649, '2026-12-19')], TODAY)).toMatchObject({ priceGr: 399, source: 'offer' })
  })

  it('let the price the person paid stand until the site has a newer one', () => {
    const butter = product('Masło', { brand: 'Pilos', priceGr: 699 })
    const cardOf = (seenOn: string) => cardsOf([butter], [], [paid('masło (pilos)', 650, seenOn), paid('Masło', 100, '2026-12-21')], TODAY)[0]!
    expect(cardOf('2026-12-20')).toMatchObject({ price: { priceGr: 650, source: 'paid' }, paid: { id: 'paid-650' } })
    expect(cardOf('2026-12-19')).toMatchObject({ price: { priceGr: 699, source: 'site' }, paid: { id: 'paid-650' } })
    // Typed in while the shop had it under another number, and another name.
    const again = { ...butter, sameAs: [twin('Masło ekstra 82%', { brand: 'Pilos' })] }
    expect(cardsOf([again], [], [paid('Masło ekstra 82% (Pilos)', 640, TODAY)], TODAY)[0]).toMatchObject({ price: { priceGr: 640, source: 'paid' }, priced: 'Masło (Pilos)' })
    // The same thing in another shop is another price.
    expect(cardsOf([product('Masło')], [], [paid('Masło', 650, TODAY, { chain: 'Dino' })], TODAY)[0]!.price).toBeNull()
    // On the map, and so in the price book, a shop may be called otherwise than its chain.
    expect(cardsOf([product('Masło', { chain: 'Carrefour' })], [], [paid('Masło', 650, TODAY, { chain: 'Carrefour Express' })], TODAY)[0]!.price).toMatchObject({ priceGr: 650, source: 'paid' })
  })

  it('say which shop asks for it, where each shop of the chain has prices of its own', () => {
    const inWarsaw = product('Masło', { priceGr: 699, shop: 'Warszawa, Bielany' })
    const shopOf = (offers: Offer[], prices: Price[] = []) => cardsOf([inWarsaw], offers, prices, TODAY)[0]!.price!.shop
    expect([shopOf([]), shopOf([offer('Masło')]), shopOf([], [paid('Masło', 650, TODAY)])]).toEqual(['Warszawa, Bielany', null, null])
    // A copy kept by an earlier version does not know of any.
    expect(cardsOf([{ ...inWarsaw, shop: undefined as unknown as null }], [], [], TODAY)[0]!.price!.shop).toBeNull()
  })

  it('know the last price the person typed in, whichever price they show', () => {
    const paidOf = (offers: Offer[], prices: Price[]) => cardsOf([product('Masło ekstra', { brand: 'Pilos', priceGr: 699 })], offers, prices, TODAY)[0]!.paid?.id
    const [old, next] = [paid('Pilos masło ekstra', 599, '2026-12-01'), paid('Masło ekstra (Pilos)', 649, TODAY)]
    expect(paidOf([offer('Pilos Masło ekstra')], [old, next])).toBe('paid-649')
    expect(paidOf([offer('Pilos Masło ekstra')], [next, old])).toBe('paid-649')
    expect(paidOf([], [])).toBeUndefined()
  })

  it('take the price of the site until its last day, and none after that', () => {
    const until = (priceTo: string | null | undefined, prices: Price[] = []) => cardsOf([product('Masło', { priceGr: 699, priceTo: priceTo as null })], [], prices, TODAY)[0]!.price
    expect(until(TODAY)).toMatchObject({ priceGr: 699, source: 'site', until: TODAY })
    expect(until('2026-12-20')).toBeNull()
    expect(until('2026-12-20', [paid('Masło', 649, '2026-12-01')])).toMatchObject({ priceGr: 649, source: 'paid' })
    // Most have no last day, and a copy kept by an earlier version does not say.
    expect([until(null), until(undefined)]).toEqual([expect.objectContaining({ priceGr: 699, until: null }), expect.objectContaining({ priceGr: 699, until: null })])
  })

  it('take the price of the site from its first day on, and none before that', () => {
    const from = (priceFrom: string | null | undefined) => cardsOf([product('Masło', { priceGr: 699, priceFrom: priceFrom as null, priceTo: '2026-12-31' })], [], [], TODAY)[0]!.price?.priceGr ?? null
    expect([from('2026-12-28'), from('2026-12-22'), from(TODAY), from('2026-12-18'), from(null), from(undefined)]).toEqual([null, null, 699, 699, 699, 699])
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

describe('what a thing on a card is made of', () => {
  const listOf = (products: ShopProduct[], extra: Partial<Offer> = {}) => {
    const { ingredients, ingredientsFrom } = cardsOf(products, [offer('Twaróg', extra)], [], TODAY)[0]!
    return [ingredients, ingredientsFrom]
  }
  const known: NonNullable<Offer['known']> = { liquid: false, per100: null, per100From: null, ingredients: 'mleko, sól', ingredientsFrom: 'same', score: null }

  it('is what the shop says, then the product it was matched with, then one of the same name', () => {
    const cheese = product('Twaróg', { per100: values(100, 20), ingredients: 'mleko pasteryzowane', ingredientsFrom: 'label' })
    expect(listOf([cheese], { matched: matched('model', 130, 18) })).toEqual(['mleko pasteryzowane', 'label'])
    // A list from there is that of the product named next to it.
    expect(listOf([], { matched: matched('model', 130, 18) })).toEqual(['mleko', null])
    expect(listOf([], { known })).toEqual(['mleko, sól', 'same'])
    expect(listOf([product('Twaróg')], { known })).toEqual(['mleko, sól', 'same'])
    expect(listOf([])).toEqual([null, null])
  })

  it('goes with the page it is from, as the values do', () => {
    const [maker, shop] = [{ name: 'Mleczarnia', url: 'https://mleczarnia.test/twarog' }, { name: 'Sklep', url: 'https://sklep.test/twarog' }]
    const pagesOf = (products: ShopProduct[], extra: Partial<Offer> = {}) => {
      const { ingredientsPage, factsPage } = cardsOf(products, [offer('Twaróg', extra)], [], TODAY)[0]!
      return [ingredientsPage, factsPage]
    }
    const said = { per100: values(100, 20), per100From: 'elsewhere', per100Page: shop, ingredients: 'mleko, sól', ingredientsFrom: 'maker', ingredientsPage: maker } as const
    expect(pagesOf([product('Twaróg', said)])).toEqual([maker, shop])
    expect(pagesOf([], { known: { ...said, liquid: false, score: null } })).toEqual([maker, shop])
    // Of the product the person named, nothing is from there. A copy kept by an earlier version does not know the pages.
    expect(pagesOf([product('Twaróg', said)], { matched: matched('person', 130, 18) })).toEqual([null, null])
    expect(pagesOf([product('Twaróg', { ...said, per100Page: undefined, ingredientsPage: undefined })])).toEqual([null, null])
  })

  it('is not that of the shop when the person said the offer is about something else', () => {
    expect(listOf([product('Twaróg', { ingredients: 'mleko pasteryzowane' })], { matched: matched('person', 130, 18) })).toEqual(['mleko', null])
    expect(listOf([product('Twaróg', { ingredients: 'mleko pasteryzowane' })], { matched: { ...matched('person', 130, 18), ingredients: null } })).toEqual([null, null])
  })

  it('is of one of them, when the offer is about several: then it says of which', () => {
    const at = 'https://shop.test/jogurt'
    const strawberry = product('Jogurt truskawkowy', { brand: 'Pilos', url: at })
    const nameOf = (products: ShopProduct[], offers: Offer[] = []) => otherNameOf(cardsOf(products, offers, [], TODAY)[0]!)
    expect(nameOf([strawberry], [offer('Pilos Jogurt owocowy, różne smaki', { productUrl: at })])).toBe('Jogurt truskawkowy (Pilos)')
    // The same words in another order, and a word on how it is sold, are no other name. Nor is that of the same product listed again.
    expect(nameOf([strawberry], [offer('Jogurt Pilos truskawkowy, opak.', { productUrl: at })])).toBeNull()
    expect(nameOf([{ ...strawberry, sameAs: [twin('Jogurt z truskawkami', { brand: 'Pilos' })] }], [offer('Pilos Jogurt z truskawkami')])).toBeNull()
    expect([nameOf([strawberry]), nameOf([], [offer('Pilos Jogurt owocowy')])]).toEqual([null, null])
  })

  it('may be missing from a copy an earlier version kept on the device', () => {
    expect(listOf([product('Twaróg', { ingredients: 'mleko', ingredientsFrom: undefined })])).toEqual(['mleko', 'label'])
    expect(listOf([], { matched: { ...matched('model', 130, 18), ingredients: undefined as unknown as null } })).toEqual([null, null])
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
    // The catalogue has the same typical values, and the vitamins.
    expect(pickOf(cardsOf([{ ...cheese, per100From: 'table' }], [], [], TODAY)[0]!).foodId).toBeNull()
    const foodOf = (by: 'model' | 'person') => pickOf(cardsOf([cheese], [offer('Twaróg', { matched: { ...matched(by, 130, 18), foodId: matchedFood } })], [], TODAY)[0]!).foodId
    expect(foodOf('model')).toBe(ownFood)
    expect(foodOf('person')).toBe(matchedFood)
  })
})

describe('the page of a product', () => {
  const butter = product('Masło ekstra', { brand: 'Pilos' })
  const read = (id: string, extra: Partial<Offer> = {}) => offer('Pilos Masło ekstra', { id, ...extra })
  const [now, next] = [read('now'), read('next', { validFrom: '2026-12-23' })]

  it('is at the address of the product of the shop, else at that of the offer in front', () => {
    const pathOf = (products: ShopProduct[]) => productPath(cardsOf(products, [next, now], [], TODAY)[0]!)
    expect(pathOf([butter])).toBe('/nutrition/products/lidl-Mas%C5%82o%20ekstra')
    expect(pathOf([])).toBe('/nutrition/products/now')
    expect(productPath({ id: 'a/b c', product: null })).toBe('/nutrition/products/a%2Fb%20c')
  })

  it('is found by any of them, and by the same product listed again: another offer may be in front by now', () => {
    const cards = cardsOf([{ ...butter, sameAs: [twin('Masło ekstra')] }, product('Chleb')], [now, next, offer('Ser')], [], TODAY)
    expect(['lidl-Masło ekstra', 'lidl-7', 'now', 'next', 'lidl-Chleb', 'offer-Ser'].map(id => cardAt(cards, id)?.name)).toEqual([...Array(4).fill('Pilos Masło ekstra'), 'Chleb', 'Ser'])
    expect(cardAt(cards, 'gone')).toBeNull()
    // The device may still have a copy that does not know the other ones, or has nothing but their numbers.
    for (const sameAs of [undefined, ['lidl-7']] as unknown as Twin[][]) {
      const old = cardsOf([{ ...butter, sameAs }], [now], [paid('Masło ekstra (Pilos)', 650, TODAY)], TODAY)
      expect([cardAt(old, 'lidl-7'), cardAt(old, 'now')?.name]).toEqual([null, 'Pilos Masło ekstra'])
    }
  })

  it('is found by an older offer that is not on it any more, through the last one', () => {
    const cards = cardsOf([], [next, offer('Ser')], [], TODAY)
    const earlier = [{ last: 'offer-Ser', ids: ['ser-1'] }, { last: 'next', ids: ['autumn', 'summer'] }]
    expect(['summer', 'autumn', 'ser-1'].map(id => cardAt(cards, id, earlier)?.id)).toEqual(['next', 'next', 'offer-Ser'])
    expect([cardAt(cards, 'summer'), cardAt(cards, 'winter', earlier)]).toEqual([null, null])
    // The last one was removed a moment ago, and the thing with it.
    expect(cardAt(cardsOf([], [offer('Ser')], [], TODAY), 'summer', earlier)).toBeNull()
  })

  it('says once what a leaflet and the site of the chain both say', () => {
    const [app, two] = [{ condition: 'z aplikacją' }, { condition: 'przy zakupie 2' }]
    expect(isSameOffer(now, next)).toBe(true)
    expect(isSameOffer(now, read('app', app))).toBe(true)
    expect(isSameOffer(now, read('dearer', { priceGr: 599 }))).toBe(false)
    expect(isSameOffer(now, read('bigger', { amount: 300, unit: 'g' }))).toBe(false)
    expect(isSameOffer(now, read('after', { validFrom: '2026-12-25', validTo: '2026-12-31' }))).toBe(false)
    // Without a price what one has to do is the whole offer.
    expect(isSameOffer(read('a', { priceGr: null, ...two }), read('b', { priceGr: null, ...two }))).toBe(true)
    expect(isSameOffer(read('a', { priceGr: null, ...two }), read('b', { priceGr: null, ...app }))).toBe(false)
    expect(isSameOffer(read('a', { priceGr: null }), now)).toBe(false)
  })

  it('leads to what is left of the thing when an offer went, and nowhere when nothing is', () => {
    const leftPath = (products: ShopProduct[], offers: Offer[], gone: Offer) => {
      const left = leftOf(cardAt(cardsOf(products, offers, [], TODAY), gone.id)!, cardsOf(products, offers.filter(other => other !== gone), [], TODAY))
      return left && productPath(left)
    }
    expect(leftPath([], [now, next], now)).toBe('/nutrition/products/next')
    expect(leftPath([], [now, next], next)).toBe('/nutrition/products/now')
    expect(leftPath([butter], [now], now)).toBe('/nutrition/products/lidl-Mas%C5%82o%20ekstra')
    expect(leftPath([product('Chleb')], [now, offer('Ser')], now)).toBeNull()
  })
})

describe('looking for a product', () => {
  const cards = cardsOf(
    [product('Twaróg chudy', { chain: 'Biedronka', id: 'b1', per100: values(90, 18), amount: 250, unit: 'g', score: score(69) }), product('Kefir', { priceGr: 299, amount: 1000, unit: 'g', per100: values(50, 3.4), score: score(70) }), product('Chleb', { aisle: 'bakery', category: 'baked', score: score(35), ingredients: 'mąka żytnia, woda, sól' })],
    [offer('Ser gouda', { priceGr: 1200 }), offer('Banany', { chain: 'Dino', category: 'fruits', validFrom: '2026-12-23' })],
    [],
    TODAY
  )
  const found = (filters: Partial<ReturnType<typeof noFilters>>) => chosenCards(cards, { ...noFilters(), ...filters }).map(({ name }) => name)

  it('starts with what is on offer, then what has a price, and of those with what many chains have', () => {
    expect(found({})).toEqual(['Ser gouda', 'Banany', 'Kefir', 'Chleb', 'Twaróg chudy'])
    const known = cardsOf([product('Ayran', { priceGr: 399 }), product('Kefir', { priceGr: 299, chains: 4 }), product('Bułka', { chains: 9 }), product('Woda', { priceGr: 199, chains: 12 })], [offer('Ser gouda')], [], TODAY)
    expect(chosenCards(known, noFilters()).map(({ name }) => name)).toEqual(['Ser gouda', 'Woda', 'Kefir', 'Ayran', 'Bułka'])
  })

  it('puts last what only its brand says a shop has, until a leaflet or the person has seen it there', () => {
    const own = (name: string) => product(name, { chain: 'Biedronka', id: name, listedBy: 'brand', photographedOn: '2025-03-14' })
    const over = offer('Kasza', { chain: 'Biedronka', validFrom: '2026-12-08', validTo: '2026-12-14' })
    const withOwn = cardsOf([own('Banany suszone'), own('Dżem'), own('Kasza'), product('Żurek', { chain: 'Biedronka' }), product('Syrop', { chain: 'Biedronka', listedBy: 'glovo', priceGr: 799, pricedBy: 'glovo', pricedOn: '2026-12-20' })], [over], [paid('Dżem', 499, '2026-12-19', { chain: 'Biedronka' })], TODAY)
    const among = (filters: Partial<ReturnType<typeof noFilters>>) => chosenCards(withOwn, { ...noFilters(), ...filters }).map(({ name }) => name)
    expect(among({})).toEqual(['Dżem', 'Syrop', 'Kasza', 'Żurek', 'Banany suszone'])
    expect(among({ order: 'name' })[0]).toBe('Banany suszone')
    expect(among({ confirmed: true })).toEqual(['Dżem', 'Syrop', 'Kasza', 'Żurek'])
    expect(withOwn.filter(isUnconfirmed).map(({ name }) => name)).toEqual(['Banany suszone'])
    expect(withOwn.find(({ name }) => name === 'Syrop')!.price).toMatchObject({ source: 'glovo', seenOn: '2026-12-20' })
    // Whatever else is known of it, that it is there at all is from Open Food Facts.
    expect(withOwn.filter(isOfOpenFoodFacts).map(({ name }) => name).sort()).toEqual(['Banany suszone', 'Dżem', 'Kasza'])
    // A copy kept by an earlier version does not say who listed it, and had only what the sites did.
    expect(cardsOf([product('Kefir', { listedBy: undefined })], [], [], TODAY).some(isUnconfirmed)).toBe(false)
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
    expect(found({ withList: true })).toEqual(['Chleb'])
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

describe('products by the food they are', () => {
  it('are found under every number of their shop', () => {
    const butter = product('Masło', { foodId: 'food-1', sameAs: [{ id: 'lidl-2', name: 'Masło', brand: null, url: '', foodId: 'food-2' }, { id: 'lidl-3', name: 'Masło', brand: null, url: '', foodId: null }] })
    expect(byFood([butter, product('Mleko')])).toEqual([['food-1', butter], ['food-2', butter]])
  })
})

describe('one thing in several chains', () => {
  it('is that of a chain the person goes to, then with a price, then of the chain itself, then the cheapest', () => {
    const at = (chain: string, priceGr: number | null, extra: Partial<ShopProduct> = {}) => product('Mleko', { id: chain, chain, priceGr, ...extra })
    const chains = (near: string[], ...products: ShopProduct[]) => products.sort(byUse(new Set(near), TODAY)).map(({ chain }) => chain)
    expect(chains(['Dino'], at('Frisco', 499), at('Dino', null), at('Lidl', 399))).toEqual(['Dino', 'Lidl', 'Frisco'])
    expect(chains([], at('Kaufland', 299, { listedBy: 'glovo' }), at('Auchan', null), at('Frisco', 499), at('Lidl', 399, { priceTo: '2026-12-20' }))).toEqual(['Frisco', 'Kaufland', 'Auchan', 'Lidl'])
    expect(chains([], at('Lidl', 399), at('Dino', 399))).toEqual(['Dino', 'Lidl'])
  })
})

describe('what a chain says of its products', () => {
  it('may be no more than the name', () => {
    const nameAlone = (extra: Partial<ShopProduct>, offers: Offer[] = []) => isNameAlone(cardsOf([product('Herbata', extra)], offers, [], TODAY)[0]!)
    expect([nameAlone({}), nameAlone({ hasPicture: true, pictureFrom: 'same', per100: values(1, 0), per100From: 'same' })]).toEqual([true, true])
    const more: Partial<ShopProduct>[] = [{ priceGr: 599 }, { hasPicture: true }, { barcode: '5900000000015' }, { per100: values(1, 0) }, { ingredients: 'herbata', ingredientsFrom: 'label' }, { listedBy: 'brand' }]
    expect(more.map(extra => nameAlone(extra))).toEqual(Array(more.length).fill(false))
    expect(nameAlone({}, [offer('Herbata')])).toBe(false)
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

describe('what the device knows a thing has cost', () => {
  const known = (products: ShopProduct[], offers: Offer[], prices: Price[]) =>
    knownPrices(cardsOf(products, offers, prices, TODAY)[0]!, prices, TODAY).map(({ source, priceGr, from, to }) => [source, priceGr, from, to])

  it('is in its offers, next to them, on the site and in the book of the person', () => {
    const butter = product('Masło ekstra', { brand: 'Pilos', priceGr: 649 })
    const lastWeek = { validFrom: '2026-12-14', validTo: '2026-12-19' }
    const offers = [offer('Pilos Masło ekstra', { regularPriceGr: 699 }), offer('Pilos Masło ekstra', { id: 'last-week', priceGr: 450, ...lastWeek }), offer('Pilos Masło ekstra', { id: 'next-week', priceGr: 100, validFrom: '2026-12-27', validTo: '2026-12-31' })]
    // Typed in from the page of the product, and from the card while there was only a leaflet.
    const prices = [paid('Masło ekstra (Pilos)', 719, '2026-12-10'), paid('Pilos masło ekstra', 599, '2026-12-01'), paid('Masło', 499, '2026-12-21'), paid('Masło ekstra (Pilos)', 199, '2026-12-21', { chain: 'Dino' })]
    expect(known([butter], offers, prices)).toEqual([
      ['offer', 500, '2026-12-20', '2026-12-24'],
      ['leaflet', 699, '2026-12-20', '2026-12-20'],
      ['offer', 450, '2026-12-14', '2026-12-19'],
      ['site', 649, '2026-12-20', '2026-12-20'],
      ['paid', 719, '2026-12-10', '2026-12-10'],
      ['paid', 599, '2026-12-01', '2026-12-01']
    ])
    expect(known([], [offer('Ser gouda')], [])).toEqual([['offer', 500, '2026-12-20', '2026-12-24']])
    expect(known([product('Kasza')], [], [])).toEqual([])
  })

  it('has a price of the site with a last day as an offer until then, from its first day or from the day it was read', () => {
    expect(known([product('Masło', { priceGr: 699, priceTo: '2026-12-24' })], [], [])).toEqual([['offer', 699, '2026-12-20', '2026-12-24']])
    expect(known([product('Masło', { priceGr: 699, priceFrom: '2026-12-18', priceTo: '2026-12-24' })], [], [])).toEqual([['offer', 699, '2026-12-18', '2026-12-24']])
  })

  it('is noted down with its plain name, by which the shopping list finds it, unless that is all there is', () => {
    const plain = (...args: Parameters<typeof cardsOf>) => plainNameOf(cardsOf(...args)[0]!)
    expect(plain([product('Masło ekstra', { brand: 'Pilos' })], [offer('Pilos Masło ekstra', { product: 'masło' })], [], TODAY)).toBe('Masło')
    expect(plain([product('Masło ekstra', { brand: 'Pilos' })], [], [], TODAY)).toBeNull()
    expect(plain([], [offer('Marchew', { product: 'marchew' })], [], TODAY)).toBeNull()
  })

  it('is noted down under the name the shop has for it, else under that of the leaflet', () => {
    const pricedAs = (...args: Parameters<typeof cardsOf>) => cardsOf(...args)[0]!.priced
    expect(pricedAs([product('Masło ekstra', { brand: 'Pilos' })], [offer('Pilos Masło ekstra', { product: 'masło' })], [], TODAY)).toBe('Masło ekstra (Pilos)')
    expect(pricedAs([], [offer('Pilos Masło ekstra', { product: 'masło' })], [], TODAY)).toBe('Pilos Masło ekstra')
  })
})

describe('what stands around a product on its page', () => {
  const names = (cards: ShelfCard[]) => cards.map(({ name }) => name)
  /** The rest of a shop: where there is nothing but butter, the word butter says nothing. */
  const rest = 'Kisiel Budyń Galaretka Płatki Kakao Herbata Kawa Ryż Kasza Makaron Woda Krakersy Żelki Wafle Miód Dżem Musztarda Ketchup Oliwa Fasola'.split(' ').map(name => product(name))
  /** The one named first, and all of them. */
  const shown = (products: ShopProduct[], offers: Offer[] = []): [ShelfCard, ShelfCard[]] => {
    const cards = cardsOf([...products, ...rest], offers, [], TODAY)
    return [cardAt(cards, (products[0] ?? offers[0]!).id)!, cards]
  }
  const alikeTo = (...args: Parameters<typeof shown>) => {
    const [card, cards] = shown(...args)
    return names(alikeCards(card, cards, wordsIn(cards)))
  }
  /** The very same thing in other chains, and what only has its name. */
  const there = (...args: Parameters<typeof shown>) => {
    const { same, namesakes } = elsewhere(...shown(...args))
    return [same, namesakes].map(cards => cards.map(({ chain, name }) => `${chain}: ${name}`))
  }
  const chainsOfThem = (...args: Parameters<typeof shown>) => there(...args).map(cards => cards.map(card => card.split(':')[0]))

  it('names what other chains sell under the same name, in the order of the chains where none has a price', () => {
    expect(there([
      product('Ogórki konserwowe 920 g', { chain: 'Biedronka', brand: 'Krakus' }),
      product('Ogórki konserwowe Krakus 450g', { chain: 'Lidl' }),
      product('Krakus ogórki konserwowe', { chain: 'Dino' }),
      // Of another brand, and another size in the same chain: no word on where else to go.
      product('Ogórki konserwowe Rolnik', { chain: 'Dino' }),
      product('Ogórki konserwowe Krakus 300 g', { chain: 'Biedronka' })
    ])).toEqual([[], ['Dino: Krakus ogórki konserwowe', 'Lidl: Ogórki konserwowe Krakus 450g']])
    expect(there([product('Śmietana 18%', { chain: 'Dino' }), product('Śmietana 12%', { chain: 'Lidl' })])).toEqual([[], []])
    // Once, although both the shop and its leaflet call it so.
    expect(there([product('Masło ekstra', { id: 'dino-1', chain: 'Dino' }), product('Masło ekstra')], [offer('Masło ekstra')])).toEqual([[], ['Lidl: Masło ekstra']])
  })

  it('takes just such a pack for the same thing, and has the cheapest first, then what cannot be compared, then what has no price', () => {
    const at = (chain: string, priceGr: number | null, extra: Partial<ShopProduct> = {}) => product('Marchew', { chain, id: chain, priceGr, amount: 1000, unit: 'g', ...extra })
    const shops = [at('Aldi', null), at('Auchan', 150, { amount: 1, unit: 'piece' }), at('Kaufland', 598, { amount: 2000 }), at('Netto', 199, { amount: 500 }), at('Żabka', 449), at('Spar', 299)]
    // The bag of two kilograms costs as much for a kilogram as the one in Spar, but is another pack.
    expect(chainsOfThem([at('Lidl', 399), ...shops])).toEqual([['Spar', 'Żabka', 'Aldi'], ['Kaufland', 'Netto', 'Auchan']])
    // So it is where this one has no price, and where nobody says how much is in it nothing is the same for sure.
    expect(chainsOfThem([at('Lidl', null), ...shops])).toEqual([['Spar', 'Żabka', 'Aldi'], ['Kaufland', 'Netto', 'Auchan']])
    expect(chainsOfThem([at('Lidl', null, { amount: null, unit: null }), ...shops])).toEqual([[], ['Kaufland', 'Spar', 'Netto', 'Żabka', 'Auchan', 'Aldi']])
    // What is sold by weight has no pack.
    expect(chainsOfThem([at('Lidl', 399, { loose: true }), at('Spar', 299), at('Dino', 299, { loose: true }), at('Netto', 349, { amount: 1300, loose: true })])).toEqual([['Netto', 'Dino'], ['Spar']])
    // What is organic is another thing, although the rules of names pass over the word.
    expect(chainsOfThem([at('Lidl', 399), at('Spar', 499, { name: 'BIO Marchew' })])).toEqual([[], ['Spar']])
    // A shop of this very chain, as the map calls it, is not elsewhere.
    expect(chainsOfThem([at('Carrefour', 399), at('Dino', 299)], [offer('Marchew', { chain: 'Carrefour Express', amount: 500, unit: 'g' })])).toEqual([['Dino'], []])
  })

  it('has what the server knows to be the same thing, whatever it is called there', () => {
    const [skyr, icelandic, own] = [product('Skyr naturalny', { id: 'lidl-1' }), product('Jogurt typu islandzkiego', { id: 'dino-1', chain: 'Dino' }), product('Jogurt islandzki', { id: 'lidl-2' })]
    const cards = cardsOf([skyr!, icelandic!, own!], [], [], TODAY)
    const here = cardAt(cards, 'lidl-1')!
    expect(elsewhere(here, cards)).toEqual({ same: [], namesakes: [] })
    // One of its own chain is not elsewhere, even if it is the same.
    expect(names(elsewhere(here, cards, { same: [icelandic!, own!], namesakes: [] }).same)).toEqual(['Jogurt typu islandzkiego'])
  })

  it('believes the server that a can and a bottle of one size are two things, and judges by itself what the server does not know', () => {
    const at = (chain: string) => product('Cola', { chain, id: chain, amount: 330, unit: 'ml' })
    const [can, bottle] = [at('Spar'), at('Netto')]
    const leaflet = offer('Cola', { chain: 'Dino', amount: 330, unit: 'ml' })
    const cards = cardsOf([can, bottle], [leaflet], [], TODAY)
    const inChains = ({ same, namesakes }: ReturnType<typeof elsewhere>) => [same, namesakes].map(others => others.map(({ chain }) => chain))
    const said = { same: [], namesakes: [bottle] }
    expect(inChains(elsewhere(cardAt(cards, 'Spar')!, cards, said))).toEqual([['Dino'], ['Netto']])
    // Of an offer the server only knows the name, so for that all are namesakes.
    expect(inChains(elsewhere(cardAt(cards, leaflet.id)!, cards, { same: [], namesakes: [can, bottle] }))).toEqual([['Netto', 'Spar'], []])
  })

  it('has the cards of the person and what the server sends, each thing once', () => {
    const own = cardsOf([product('Twaróg', { id: 'lidl-1', sameAs: [twin('Twaróg chudy', { id: 'lidl-9' })] })], [offer('Twaróg'), offer('Sok')], [], TODAY)
    const sent = [product('Twaróg', { id: 'lidl-1' }), product('Twaróg chudy', { id: 'lidl-9' }), product('Masło', { id: 'lidl-2' }), product('Masło', { id: 'lidl-2' })]
    expect(names(withOwn(own, sent, TODAY))).toEqual([...names(own), 'Masło'])
    expect(withOwn(own, sent, TODAY)[0]!.offer?.name).toBe('Twaróg')
  })

  it('says how much less a kilogram or a litre costs elsewhere, and only when the two can be compared', () => {
    const at = (chain: string, priceGr: number | null, extra: Partial<ShopProduct> = {}) => product('Marchew', { chain, id: chain, priceGr, amount: 1000, unit: 'g', ...extra })
    const compared = (isSame: boolean) => (here: ShopProduct, there: ShopProduct, offers: Offer[] = []) => {
      const cards = cardsOf([here, there], offers, [], TODAY)
      return savedThere(cardAt(cards, here.id)!, cardAt(cards, there.id)!, isSame)
    }
    const saved = compared(false)
    expect(saved(at('Lidl', 399), at('Dino', 299))).toEqual({ gr: 100, per: 'kg' })
    // A larger pack for more money may still be the cheaper one.
    expect(saved(at('Lidl', 399), at('Dino', 598, { amount: 2000 }))).toEqual({ gr: 100, per: 'kg' })
    expect(saved(at('Lidl', 299), at('Dino', 399))).toBeNull()
    expect(saved(at('Lidl', 299), at('Dino', 299))).toBeNull()
    expect(saved(at('Lidl', 399), at('Dino', null))).toBeNull()
    expect(saved(at('Lidl', 399), at('Dino', 299, { unit: 'ml' }))).toBeNull()
    // A piece weighs what it weighs, and what is organic costs more for a reason.
    expect(saved(at('Lidl', 399, { amount: 1, unit: 'piece' }), at('Dino', 299, { amount: 1, unit: 'piece' }))).toBeNull()
    expect(saved(at('Lidl', 399, { name: 'BIO Marchew' }), at('Dino', 299))).toBeNull()
    expect(saved(at('Lidl', 399, { name: 'Bio marchew' }), at('Dino', 299, { name: 'Marchew ekologiczna' }))).toEqual({ gr: 100, per: 'kg' })
    // Tomorrow it will be cheaper there. Today it is not.
    const tomorrow = offer('Marchew', { chain: 'Dino', priceGr: 199, amount: 1000, unit: 'g', validFrom: '2026-12-22' })
    expect(saved(at('Lidl', 399), at('Dino', 399), [tomorrow])).toBeNull()
    expect(saved(at('Lidl', 399), at('Dino', 399), [{ ...tomorrow, validFrom: TODAY }])).toEqual({ gr: 200, per: 'kg' })
    // What it costs in the shop itself nobody says, where only who delivers from it has a price. There it may be less still.
    const delivered = { pricedBy: 'wolt', listedBy: 'wolt' } as const
    expect(saved(at('Lewiatan', 399, delivered), at('Dino', 299))).toBeNull()
    expect(saved(at('Lidl', 399), at('Lewiatan', 299, delivered))).toEqual({ gr: 100, per: 'kg' })
    // The shops do not agree on what is in a pack of the same thing, so there a pack is compared with a pack.
    const packs = compared(true)
    expect(packs(at('Lidl', 599, { amount: 400 }), at('Dino', 499, { amount: 100 }))).toEqual({ gr: 100, per: 'pack' })
    expect(packs(at('Lidl', 499, { amount: 100 }), at('Dino', 599, { amount: 400 }))).toBeNull()
    expect(packs(at('Lidl', 399, { amount: 1, unit: 'piece' }), at('Dino', 299, { amount: null, unit: null }))).toEqual({ gr: 100, per: 'pack' })
    // But not what is sold by weight.
    expect(packs(at('Lidl', 399, { loose: true }), at('Dino', 299, { loose: true }))).toEqual({ gr: 100, per: 'kg' })
    expect(packs(at('Lidl', 399, { loose: true }), at('Dino', 299))).toBeNull()
  })

  it('knows whose price is not that of the shop', () => {
    const asks = (chain: string, pricedBy: ShopProduct['pricedBy'], offers: Offer[] = []) => delivererOf(cardsOf([product('Marchew', { chain, priceGr: 399, pricedBy })], offers, [], TODAY)[0]!)
    expect([asks('Circle K', 'glovo'), asks('Groszek', 'wolt'), asks('Auchan', 'pyszne'), asks('Lewiatan', 'bolt')]).toEqual(['glovo', 'wolt', 'pyszne', 'bolt'])
    // Of some chains they ask what the shop does, and an offer is an offer of the shop.
    expect([asks('Biedronka', 'glovo'), asks('Żabka', 'pyszne'), asks('Lidl', 'site'), asks('Auchan', 'pyszne', [offer('Marchew', { chain: 'Auchan' })])]).toEqual([null, null, null, null])
  })

  it('asks the server about a thing by its name with the brand, and in plain words', () => {
    const [skyr] = cardsOf([product('Skyr naturalny', { brand: 'Pilos', chain: 'Carrefour' })], [offer('Pilos Skyr naturalny 150 g', { chain: 'Carrefour Express', product: 'skyr' })], [], TODAY)
    expect(likeQuestionOf(skyr!)).toEqual({ name: 'Pilos Skyr naturalny', plain: 'Skyr naturalny', chain: 'Carrefour', category: 'dairy_eggs', id: skyr!.product!.id })
    const [read] = cardsOf([], [offer('Pyszna Dolina Poranek', { product: 'jogurt naturalny', category: null })], [], TODAY)
    expect(likeQuestionOf(read!)).toEqual({ name: 'Pyszna Dolina Poranek', plain: 'jogurt naturalny', chain: 'Lidl', category: undefined })
  })

  it('shows things of the same kind, the most alike in name first, then the better rated', () => {
    expect(alikeTo([
      product('Serek wiejski wysokobiałkowy', { brand: 'Pilos' }),
      product('Serek homogenizowany waniliowy', { chain: 'Dino' }),
      product('Serek wiejski lekki', { chain: 'Biedronka', score: score(40) }),
      product('Serek wiejski śmietankowy', { chain: 'Dino', score: score(60) }),
      product('Serek wiejski wysokobiałkowy Mlekovita', { chain: 'Dino', score: score(20) }),
      product('Ser gouda'),
      product('Jogurt naturalny')
      // Next to other cottage cheeses a sweet one is not alike. Without them it is what comes closest.
    ])).toEqual(['Serek wiejski wysokobiałkowy Mlekovita', 'Serek wiejski śmietankowy', 'Serek wiejski lekki'])
    expect(alikeTo([product('Serek wiejski wysokobiałkowy'), product('Serek homogenizowany waniliowy'), product('Ser gouda')])).toEqual(['Serek homogenizowany waniliowy'])
  })

  it('is about butter, not about what has butter in it', () => {
    const others = [product('Herbatniki z masłem'), product('Rogalik na maśle'), product('Chleb, masło i czosnek')]
    // The brand may come first: what most of the names begin with tells the kind. Milk of the same brand is no butter.
    const milks = [product('Łaciate mleko'), product('Mleko kozie'), product('Mleko owcze'), product('Mleko zsiadłe')]
    expect(alikeTo([product('Łaciate masło ekstra', { chain: 'Dino' }), product('Masło irlandzkie'), product('Masło klarowane'), product('Masło solone'), product('Zott masło'), ...milks, ...others]))
      .toEqual(['Masło irlandzkie', 'Masło klarowane', 'Masło solone', 'Zott masło'])
    expect(alikeTo([product('Herbatniki z masłem'), product('Herbatniki kakaowe'), product('Masło irlandzkie')])).toEqual(['Herbatniki kakaowe'])
  })

  it('takes a percentage for a word of the name', () => {
    const creams = (first: string) => alikeTo([product(first), product('Śmietana 12% Piątnica', { score: score(60) }), product('Śmietana 18 % Piątnica', { score: score(30) })])
    expect([creams('Śmietana 18% Krasula')[0], creams('Śmietana 12% Krasula')[0]]).toEqual(['Śmietana 18 % Piątnica', 'Śmietana 12% Piątnica'])
  })

  it('leaves out what is called alike and is something else', () => {
    // Condensed milk has far more energy; of what nobody knows the values of, the name is all there is.
    expect(alikeTo([product('Mleko świeże', { per100: values(60, 3) }), product('Mleko skondensowane', { per100: values(326, 8) }), product('Mleko wiejskie', { per100: values(64, 3) }), product('Mleko zsiadłe')])).toEqual(['Mleko wiejskie', 'Mleko zsiadłe'])
    // On another aisle it is another thing, unless it is called much the same. Fresh is never like tinned.
    expect(alikeTo([product('Bułka grahamka', { aisle: 'bakery' }), product('Bułka tarta wrocławska', { aisle: 'dry' }), product('Bułka orkiszowa', { aisle: 'bakery' })])).toEqual(['Bułka orkiszowa'])
    expect(alikeTo([product('Pesto alla Genovese', { aisle: 'canned' }), product('Pesto alla Genovese z bazylią', { aisle: 'seasoning', chain: 'Biedronka' })])).toEqual(['Pesto alla Genovese z bazylią'])
    expect(alikeTo([product('Pomidory krojone', { aisle: 'canned' }), product('Pomidory krojone świeże', { aisle: 'produce' }), product('Pomidory całe', { aisle: 'canned' })])).toEqual(['Pomidory całe'])
    // The same thing elsewhere stands with the shops.
    expect(alikeTo([product('Masło ekstra', { id: 'dino-1', chain: 'Dino' }), product('Masło ekstra'), product('Masło klarowane')])).toEqual(['Masło klarowane'])
  })

  it('never shows the thing itself, also when the server sends it and its card has the address of an offer', () => {
    const sent = [product('Masło ekstra', { id: 'lidl-1' }), product('Masło klarowane', { id: 'lidl-2' })]
    const here = cardsOf(sent, [offer('Masło ekstra')], [], TODAY).find(({ offer: its }) => its !== null)!
    const around = [...cardsOf(sent, [], [], TODAY), ...rest.map(one => cardsOf([one], [], [], TODAY)[0]!)]
    expect(names(alikeCards({ ...here, id: 'offer-1' }, around, wordsIn(around)))).toEqual(['Masło klarowane'])
  })

  it('shows nothing where it cannot tell', () => {
    expect(alikeTo([product('Szampon', { category: null }), product('Szampon do włosów', { category: null })])).toEqual([])
    expect(alikeTo([product('Ser gouda'), product('Ser edamski', { category: 'meals' }), product('Jogurt')])).toEqual([])
    // Nothing but numbers and short words is left of its name.
    expect(alikeTo([product('7up 330 ml'), product('Woda 330 ml')])).toEqual([])
  })

  it('goes by the counts of the server, which has far more names than are here', () => {
    const cards = cardsOf([product('Łaciate masło ekstra'), product('Masło klarowane'), product('Łaciate mleko')], [], [], TODAY)
    const alikeBy = (words: WordCounts) => names(alikeCards(cards.find(({ name }) => name === 'Łaciate masło ekstra')!, cards, words))
    // Two of these three begin with the brand, which so looks like what they are.
    expect(alikeBy(wordsIn(cards))).toContain('Łaciate mleko')
    expect(alikeBy({ of: 1000, holders: { masl: 60, mlek: 90, laciat: 8 }, firsts: { 'dairy_eggs masl': 50, 'dairy_eggs mlek': 80, 'dairy_eggs laciat': 8 } })).toEqual(['Masło klarowane'])
  })

  it('goes by the plain words of an offer nobody has found the product of', () => {
    expect(alikeTo([], [offer('Pyszna Dolina Poranek', { product: 'jogurt naturalny' }), offer('Jogobella', { product: 'jogurt owocowy' }), offer('Poranek na działce', { product: 'kawa mielona', category: 'beverages' })])).toEqual(['Jogobella'])
  })

  it('looks for recipes for what is cooked from', () => {
    const cooked = (name: string, extra: Partial<ShopProduct> = {}) => isToCookFrom(shown([product(name, extra)])[0])
    expect(cooked('Masło ekstra')).toBe(true)
    // Salt and pepper go into everything.
    expect([cooked('Sól morska gruboziarnista'), cooked('Pieprz czarny ziarnisty')]).toEqual([false, false])
    // A salad that is ready, though its name begins with the egg in it, and a jar for a baby.
    expect([cooked('Jajko sałatka warzywna', { category: 'meals' }), cooked('Jabłka z twarożkiem po 6. miesiącu', { category: null })]).toEqual([false, false])
    // Nobody has said what the offer is about: that is no reason to say nothing.
    expect(isToCookFrom(shown([], [offer('Masło', { category: null })])[0])).toBe(true)
  })

  it('shows a recipe of the person and one of the app in the same way, by the portion', () => {
    const own = { id: 'own', name: 'Zupa', minutes: null, ingredients: [{ name: 'Marchew, surowa' }], food: { ...values(50, 2), servingG: 400 } } as unknown as Recipe
    const score = { value: 90, raises: ['legumes' as const], lowers: [], industrial: [], basis: 'counted' as const, raisedBy: ['Ciecierzyca z puszki, odsączona'], loweredBy: [], leftOut: [] }
    const ready: ReadyRecipe = { id: 'ready', name: 'Hummus', minutes: 10, servings: 4, meals: ['snack'], meatless: true, ingredients: ['Ciecierzyca z puszki, odsączona'], portionG: 100, kcal: 220, proteinG: 8, fatG: 12, carbsG: 18, score }
    // The copy of a recipe kept on the device before dishes had a score has none: that is no score, not an error.
    expect(recipeRows([own], [ready])).toEqual([
      { id: 'own', name: 'Zupa', minutes: null, own: true, ingredients: ['Marchew, surowa'], kcal: 200, proteinG: 8, score: null },
      { id: 'ready', name: 'Hummus', minutes: 10, own: false, ingredients: ['Ciecierzyca z puszki, odsączona'], kcal: 220, proteinG: 8, score }
    ])
    expect(recipeRows(null, null)).toEqual([])
  })
})
