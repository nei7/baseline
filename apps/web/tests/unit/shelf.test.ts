import { BAND_FROM, type FoodScore, type Offer, type Price, type ShopProduct, claimsOf, fitOf, normaliseText, proteinPerZloty, sortNameOf, typedWords } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { SHELF_ORDERS, type Served, type ShelfCard, type ShelfFilters, cardsOf, chosenCards, isOwn, noFilters, putAmong, questionOf } from '../../app/utils/products'

/** The cards of a person among the products the server has put in order: the page shows both as one list. */

const TODAY = '2026-12-21'

const score = (value: number): FoodScore => ({ value, raises: [], lowers: [], industrial: [], basis: 'counted' })
const values = (kcal: number, proteinG: number): NonNullable<ShopProduct['per100']> => ({ kcal, proteinG, fatG: 1, carbsG: 4, fiberG: null, sugarsG: 4, satFatG: null, saltG: 0.1 })

const product = (name: string, extra: Partial<ShopProduct> = {}): ShopProduct => ({
  id: `lidl-${name}`, sameAs: [], chain: 'Lidl', shop: null, name, brand: null, url: `https://shop.test/${extra.chain}/${name}`, category: 'dairy_eggs', aisle: 'dairy', amount: null, unit: null, loose: false, barcode: null, chains: 1,
  priceGr: null, priceFrom: null, priceTo: null, listedBy: 'site', photographedOn: null, pricedBy: null, pricedOn: null, readOn: '2026-12-20', hasPicture: false, pictureFrom: null, foodId: null, liquid: false,
  per100: null, per100From: extra.per100 ? 'label' : null, per100Page: null, ingredients: null, ingredientsFrom: extra.ingredients ? 'label' : null, ingredientsPage: null, score: null, ...extra
})
const offer = (name: string, extra: Partial<Offer> = {}): Offer => ({
  id: `offer-${name}`, chain: 'Lidl', name, product: name.toLowerCase(), category: 'dairy_eggs', amount: null, unit: null, priceGr: 500, regularPriceGr: null, condition: null,
  validFrom: '2026-12-20', validTo: '2026-12-24', leafletUrl: null, productUrl: null, hasPicture: false, matched: null, known: null, createdAt: '2026-12-20T10:00:00Z', ...extra
})
const paid = (name: string, priceGr: number, extra: Partial<Price> = {}): Price => ({ id: `paid-${name}`, chain: 'Lidl', name, product: null, foodId: null, priceGr, amount: null, unit: null, loose: false, source: 'paid', seenOn: TODAY, shopId: null, ...extra })

const OVER = { validFrom: '2026-12-08', validTo: '2026-12-14' }
const LATER = { validFrom: '2026-12-23', validTo: '2026-12-30' }

// ---- a server of a few lines ------------------------------------------------------------------

type Key = (number | string)[]
const compare = (a: Key, b: Key): number => {
  const at = a.findIndex((part, index) => part !== b[index])
  return at < 0 ? 0 : a[at]! < b[at]! ? -1 : 1
}

/** What apps/api/src/products/service.ts does in SQL, written down a second time, so that the two can be held against each other. */
function server(products: readonly ShopProduct[], filters: ShelfFilters): ShopProduct[] {
  const { q, chains, aisle, claims, priced, confirmed, rated, withList, order } = questionOf(filters, TODAY)
  const words = typedWords(q ?? '')
  const textOf = ({ name, brand, chain }: ShopProduct) => normaliseText([name, brand, chain].filter(Boolean).join(' '))
  const holds = ({ priceGr, priceFrom, priceTo }: ShopProduct) => priceGr !== null && (priceFrom === null || priceFrom <= TODAY) && (priceTo === null || priceTo >= TODAY)
  const claimed = ({ per100, per100From, liquid }: ShopProduct) => (per100 && per100From !== 'alike' ? claimsOf(per100, liquid) : [])
  const last = Infinity
  const first: Record<typeof order, (product: ShopProduct) => Key> = {
    shelf: its => [fitOf(textOf(its), words), holds(its) ? 0 : its.listedBy === 'brand' ? 2 : 1, -its.chains],
    score: its => [its.score ? -its.score.value : last],
    price: its => [holds(its) ? its.priceGr! : last],
    name: () => [],
    protein: its => [holds(its) && its.per100 ? -(proteinPerZloty(its, its.per100.proteinG) ?? -last) : last]
  }
  return products
    .filter(its => words.every(word => textOf(its).includes(word))
      && (!chains || chains.split(',').includes(its.chain))
      && (!aisle || its.aisle === aisle)
      && (!claims || claims.split(',').every(claim => (claimed(its) as string[]).includes(claim)))
      && (!priced || holds(its))
      && (!confirmed || its.listedBy !== 'brand')
      && (!rated || (its.score !== null && its.score.value >= BAND_FROM.often))
      && (!withList || its.ingredients !== null))
    .map(its => ({ its, key: [...first[order](its), sortNameOf(its.name), its.id] }))
    .sort((a, b) => compare(a.key, b.key))
    .map(({ its }) => its)
}

/** The first so many of them. */
const answer = (all: readonly ShopProduct[], upTo = all.length): Served => ({ items: all.slice(0, upTo), total: all.length, whole: upTo >= all.length })

const wanted = (filters: Partial<ShelfFilters>): ShelfFilters => ({ ...noFilters(), ...filters })
const names = (cards: readonly ShelfCard[]) => cards.map(({ name }) => name)

// ---- a shop with a bit of everything ----------------------------------------------------------

/** The same numbers every time, spread as if by chance. */
function* chance(): Generator<number, never> {
  for (let seed = 7; ; seed = (seed * 48271) % 2147483647) yield seed / 2147483647
}
const random = chance()
const oneOf = <Item>(items: readonly Item[]): Item => items[Math.floor(random.next().value * items.length)]!

const NAMES = ['Mleko', 'Mleko świeże 2%', 'Kakao i mleko', 'Łosoś w mleku', 'Żurek', 'Ananas', 'Baton mleczny', 'Śledź', 'Mleko', 'Ser żółty', 'Ciastka „Mleczne”', 'Ćwikła']
const things = Array.from({ length: 90 }, (_, index) => {
  const listedBy = oneOf(['site', 'site', 'site', 'glovo', 'brand'] as const)
  return product(oneOf(NAMES), {
    id: `shop-${String((index * 37) % 90).padStart(3, '0')}`,
    chain: oneOf(['Lidl', 'Dino', 'Carrefour']),
    brand: oneOf([null, 'Pilos', 'Mlekovita']),
    aisle: oneOf(['dairy', 'sweets']),
    // Two of one name are two things as soon as they are of two sizes.
    amount: 100 + index,
    unit: 'g',
    chains: [1, 1, 2, 12][index % 4]!,
    listedBy,
    priceGr: listedBy === 'brand' ? null : oneOf([null, 199, 299, 299, 1299]),
    priceFrom: index % 9 === 0 ? '2026-12-22' : null,
    priceTo: oneOf([null, null, '2026-12-22', '2026-12-20']),
    per100: oneOf([null, values(60, 3), values(90, 18)]),
    per100From: oneOf(['label', 'alike']),
    ingredients: oneOf([null, 'mleko']),
    score: oneOf([null, score(35), score(70), score(88)])
  })
})
const aboutOne = (extra: Partial<Offer> & Pick<Offer, 'id'>, index: number) => {
  const { name, brand, chain, amount, unit } = things[index]!
  return offer(`${brand ?? ''} ${name}`.trim(), { chain, amount, unit, ...extra })
}
const offers = [
  ...[3, 11, 19, 42, 77].map((index, n) => aboutOne({ id: `holds-${n}`, priceGr: 99 + 100 * n }, index)),
  ...[5, 28].map((index, n) => aboutOne({ id: `later-${n}`, ...LATER }, index)),
  ...[8, 31, 64].map((index, n) => aboutOne({ id: `over-${n}`, ...OVER, regularPriceGr: n === 0 ? null : 450 }, index)),
  // Of nothing the server knows.
  offer('Mleko kokosowe', { id: 'alone', chain: 'Topaz', category: null }),
  offer('Mleczna kanapka', { id: 'alone-over', ...OVER }),
  aboutOne({ id: 'as-on-the-map', chain: 'Carrefour Express' }, things.findIndex(({ chain }) => chain === 'Carrefour'))
]
const prices = [14, 50, 71].map((index, n) => {
  const { name, brand, chain } = things[index]!
  return paid(brand ? `${name} (${brand})` : name, 150 + 200 * n, { id: `paid-${n}`, chain })
})
const everything = cardsOf(things, offers, prices, TODAY)
const own = everything.filter(isOwn)

const questions: [string, Partial<ShelfFilters>][] = [
  ['nothing', {}],
  ['a word', { query: 'mleko' }],
  ['part of a word', { query: 'MLE' }],
  ['two words', { query: 'mleko pilos' }],
  ['a word nobody has', { query: 'kasza' }],
  ['chains', { chains: ['Dino', 'Carrefour'] }],
  ['a chain only an offer names', { chains: ['Topaz'] }],
  ['an aisle', { aisle: 'sweets' }],
  ['a claim', { claims: ['high_protein'] }],
  ['a price', { priced: true }],
  ['what is seen in shops', { confirmed: true }],
  ['a good score', { rated: true }],
  ['a list of ingredients', { withList: true }],
  ['all at once', { query: 'mle', chains: ['Lidl', 'Dino'], priced: true, confirmed: true, aisle: 'dairy' }]
]

describe('own cards among the products of the server', () => {
  it('are of every kind here, or the rest of this would prove little', () => {
    const count = (is: (card: ShelfCard) => boolean) => own.filter(is).length
    expect({ own: own.length, holds: count(card => card.offer !== null && !card.ended && !card.later), later: count(card => card.later), over: count(card => card.ended), paid: count(card => card.paid !== null), withoutProduct: count(card => card.product === null) })
      .toEqual({ own: 17, holds: 7, later: 2, over: 4, paid: 4, withoutProduct: 2 })
  })

  it.each(SHELF_ORDERS.flatMap(order => questions.map(([name, filters]) => [order, name, filters] as const)))('stand by %s, narrowed down by %s, where they would if everything were here', (order, _name, filters) => {
    const asked = wanted({ ...filters, order })
    const whole = names(chosenCards(everything, asked))
    const ids = chosenCards(everything, asked).map(({ id }) => id)
    const theirs = server(things, asked)
    for (const upTo of [0, 1, 7, 20, theirs.length]) {
      const { cards, total } = putAmong(own, answer(theirs, upTo), asked, TODAY)
      // Nothing on the screen moves when more comes: what is here is how the whole list begins, and as long as was said.
      expect(cards.map(({ id }) => id)).toEqual(ids.slice(0, cards.length))
      expect(total).toBe(whole.length)
    }
    expect(putAmong(own, answer(theirs), asked, TODAY).cards).toHaveLength(whole.length)
  })

  it('with offers first are there before the server has said anything', () => {
    const { cards } = putAmong(own, { items: [], total: 0, whole: false }, wanted({}), TODAY)
    expect(cards.map(({ later }) => later)).toEqual([...Array(7).fill(false), true, true])
    // By any other order nobody knows yet what comes before them.
    for (const order of SHELF_ORDERS.filter(other => other !== 'offers')) expect(putAmong(own, { items: [], total: 0, whole: false }, wanted({ order }), TODAY).cards).toEqual([])
  })

  it('wait when they belong after the last product that is here', () => {
    const [bread, tea, ham] = [product('Chleb', { priceGr: 400 }), product('Herbata', { priceGr: 900 }), product('Szynka', { priceGr: 1200 })]
    const mine = cardsOf([], [offer('Kawa', { priceGr: 1000 }), offer('Cukier', { priceGr: 300 })], [], TODAY)
    const among = (upTo: number, total = 3) => putAmong(mine, { items: [bread, tea, ham].slice(0, upTo), total, whole: upTo >= total }, wanted({ order: 'price' }), TODAY)
    expect(names(among(1).cards)).toEqual(['Cukier', 'Chleb'])
    expect(names(among(2).cards)).toEqual(['Cukier', 'Chleb', 'Herbata'])
    expect(names(among(3).cards)).toEqual(['Cukier', 'Chleb', 'Herbata', 'Kawa', 'Szynka'])
    // When there is no more to come, the dearest one is last.
    expect(names(among(2, 2).cards)).toEqual(['Cukier', 'Chleb', 'Herbata', 'Kawa'])
    expect([among(1).total, among(2).total, among(3).total, among(2, 2).total]).toEqual([5, 5, 5, 4])
  })

  it('take the place of their product, also where all that came is of theirs', () => {
    const [butter, milk] = [product('Masło', { priceGr: 700 }), product('Mleko', { priceGr: 300 })]
    const mine = cardsOf([butter, milk], [offer('Masło', { priceGr: 500 })], [paid('Mleko', 280)], TODAY)
    const cheapest = (items: ShopProduct[], total: number) => putAmong(mine, { items, total, whole: items.length === total }, wanted({ order: 'price' }), TODAY)
    // Milk is asked for first: it costs 3 zł on the site. What the person paid is even less, so its card can stand there at once.
    expect([names(cheapest([milk], 9).cards), cheapest([milk], 9).total]).toEqual([['Mleko'], 9])
    expect(cheapest([milk, butter], 2)).toMatchObject({ cards: [{ name: 'Mleko', price: { source: 'paid' } }, { name: 'Masło', price: { source: 'offer' } }], total: 2 })
    // The shop has it under another number by now.
    const renumbered = { ...butter, id: 'lidl-8', sameAs: [{ id: butter.id, name: 'Masło', brand: null, url: butter.url, foodId: null }] }
    expect(names(putAmong(cardsOf([renumbered], [offer('Masło')], [], TODAY), answer([butter]), wanted({}), TODAY).cards)).toEqual(['Masło'])
  })

  it('leave no trace of a product whose own card does not fit', () => {
    // The person said the offer is about something else, with another score.
    const skyr = product('Skyr', { score: score(90) })
    const said = offer('Skyr', { matched: { barcode: null, foodId: null, name: 'Serek', brand: null, quantity: null, hasPicture: false, liquid: false, per100: values(200, 5), score: score(20), by: 'person', ingredients: null } })
    const kefir = product('Kefir', { score: score(80) })
    expect(putAmong(cardsOf([skyr], [said], [], TODAY), { items: [skyr, kefir], total: 30, whole: false }, wanted({ rated: true }), TODAY)).toMatchObject({ cards: [{ name: 'Kefir' }], total: 29 })
  })

  it('of equal names stand always the same way round', () => {
    const four = ['b', 'd', 'a', 'c'].map(id => product('Mleko', { id: `x-${id}`, amount: id.charCodeAt(0), unit: 'g' }))
    const mine = cardsOf(four.slice(0, 2), [], [paid('Mleko', 199)], TODAY).filter(isOwn)
    const asked = wanted({ order: 'name' })
    expect(putAmong(mine, answer(server(four, asked)), asked, TODAY).cards.map(({ id }) => id)).toEqual(['x-a', 'x-b', 'x-c', 'x-d'])
  })

  it('are all there is of what is on offer', () => {
    const { cards, total } = putAmong(own, { items: [], total: 0, whole: true }, wanted({ onOffer: true }), TODAY)
    expect([cards.length, total, cards.every(({ offer: its, ended }) => its !== null && !ended)]).toEqual([9, 9, true])
  })

  it('are not made anew for a longer list, so that what is on the screen is not drawn again', () => {
    const [first, more] = [2, 5].map(upTo => putAmong([], answer(things, upTo), wanted({}), TODAY).cards)
    expect(more!.slice(0, 2).every((card, index) => card === first![index])).toBe(true)
    // Tomorrow another price may count.
    expect(putAmong([], answer(things, 1), wanted({}), '2026-12-22').cards[0]).not.toBe(first![0])
  })
})

describe('what the server is asked', () => {
  it('is what was chosen, and nothing of what was not', () => {
    expect(JSON.parse(JSON.stringify(questionOf(noFilters(), TODAY)))).toEqual({ date: TODAY, order: 'shelf', once: 'true' })
    expect(questionOf({ query: ' mleko ', chains: ['Lidl', 'E.Leclerc'], onOffer: true, priced: true, confirmed: true, rated: true, withList: true, aisle: 'dairy', claims: ['low_sugar', 'high_protein'], order: 'protein' }, TODAY))
      .toEqual({ date: TODAY, q: 'mleko', chains: 'Lidl,E.Leclerc', aisle: 'dairy', claims: 'low_sugar,high_protein', priced: 'true', confirmed: 'true', rated: 'true', withList: 'true', order: 'protein', once: 'true' })
  })
})
