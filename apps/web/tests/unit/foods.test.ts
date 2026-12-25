import type { Food, Offer, ShopProduct } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { cardsFor, findFood, foodIdOf, foodOfProduct, foundBy as foundIn, startOf } from '../../app/utils/foods'
import { type ShelfCard, cardsOf } from '../../app/utils/products'

const TODAY = '2026-12-21'
const per100 = { kcal: 60, proteinG: 3, fatG: 2, carbsG: 5, fiberG: null, sugarsG: 5, satFatG: null, saltG: 0.1 }

const product = (name: string, extra: Partial<ShopProduct> = {}): ShopProduct => ({
  id: `lidl-${name}`, sameAs: [], chain: 'Lidl', name, brand: null, url: `https://shop.test/${name}`, category: 'dairy_eggs', aisle: 'dairy', amount: null, unit: null, loose: false, barcode: null, chains: 1,
  priceGr: null, priceFrom: null, priceTo: null, readOn: '2026-12-20', hasPicture: false, pictureFrom: null, foodId: null, liquid: false, per100: null, per100From: extra.per100 ? 'label' : null, ingredients: null, ingredientsFrom: null, score: null, ...extra
})
const offer = (name: string, extra: Partial<Offer> = {}): Offer => ({
  id: `offer-${name}`, chain: 'Dino', name, product: name.toLowerCase(), category: 'dairy_eggs', amount: null, unit: null, priceGr: 500, regularPriceGr: null, condition: null,
  validFrom: '2026-12-20', validTo: '2026-12-24', leafletUrl: null, productUrl: null, hasPicture: false, matched: null, known: null, createdAt: '2026-12-20T10:00:00Z', ...extra
})
const chosen = (foodId: string | null, by: 'model' | 'person' = 'person'): NonNullable<Offer['matched']> => ({ barcode: '5900000000015', foodId, name: 'Skyr', brand: null, quantity: null, hasPicture: false, liquid: false, per100, score: null, by, ingredients: null })
const food = (name: string, extra: Partial<Food> = {}): Food => ({ id: `food-${name}`, source: 'usda_sr', name, namePl: null, brand: null, category: null, ...per100, nutrients: {}, servingLabel: null, servingG: null, barcode: null, custom: false, archived: false, lastGrams: null, ...extra })

const cards = (products: ShopProduct[], offers: Offer[] = []) => cardsOf(products, offers, [], TODAY)
const names = (found: { name: string }[]) => found.map(({ name }) => name)
const foundBy = (words: string, foods: Food[], cards: ShelfCard[]) => foundIn({ words, foods }, cards)

describe('things from the shops in the search for food', () => {
  it('have every word typed, and what is called so comes first', () => {
    const all = cards([product('Baton z jogurtem'), product('Jogurt pitny truskawkowy'), product('Jogurt naturalny', { per100 }), product('Płyn do naczyń jogurt', { category: null }), product('Ser')], [offer('Jogurt grecki')])
    expect(names(cardsFor('jogurt', all))).toEqual(['Jogurt naturalny', 'Jogurt grecki', 'Jogurt pitny truskawkowy', 'Baton z jogurtem'])
    expect(names(cardsFor('JOGURT nat', all))).toEqual(['Jogurt naturalny'])
    expect(names(cardsFor('dino jogurt', all))).toEqual(['Jogurt grecki'])
    // What many chains have is what people mostly mean, however long its name is.
    const milks = cards([product('Mleko kozie'), product('Mleko łaciate 3,2%', { chains: 12 }), product('Kakao i mleko', { chains: 20 })])
    expect(names(cardsFor('mleko', milks))).toEqual(['Mleko łaciate 3,2%', 'Mleko kozie', 'Kakao i mleko'])
    // Another ending of the word.
    expect(names(cardsFor('jogurty', all))).toContain('Jogurt naturalny')
    for (const nothing of ['', ' ', 'j', 'kawa']) expect(cardsFor(nothing, all)).toEqual([])
  })

  it('stand apart from the foods of the app, and nothing is there twice', () => {
    const all = cards([product('Skyr naturalny', { foodId: 'skyr', per100 }), product('Skyr waniliowy')], [offer('Skyr pitny', { matched: chosen('mine') })])
    const answer = [food('Yogurt', { namePl: 'Skyr' }), food('Skyr z Dino', { id: 'mine', custom: true, source: 'custom' }), food('Skyr naturalny', { id: 'skyr' })]
    const found = foundBy('skyr', answer, all)
    // The offer the person has chosen their own product for is that product.
    expect(found.foods.map(({ food: { id }, card }) => [id, card?.name])).toEqual([['mine', 'Skyr pitny'], ['food-Yogurt', undefined]])
    expect([names(found.shops), found.shopsFirst]).toEqual([['Skyr naturalny', 'Skyr waniliowy'], false])

    // Eaten before, it is one of the foods of the person, with the picture of the shop.
    const eaten = foundBy('skyr', [food('Skyr naturalny', { id: 'skyr', lastGrams: 150 })], all)
    expect(eaten.foods.map(({ food: { id }, card }) => [id, card?.name])).toEqual([['skyr', 'Skyr naturalny']])
    expect(names(eaten.shops)).toEqual(['Skyr pitny', 'Skyr waniliowy'])
  })

  it('are not repeated next to the product the person made of them, and lead when they fit best', () => {
    const all = cards([product('Skyr waniliowy', { brand: 'Pilos' }), product('Skyr malinowy', { brand: 'Pilos', foodId: 'malinowy', per100 })])
    expect(names(foundBy('skyr', [food('Skyr waniliowy', { brand: 'PILOS', custom: true })], all).shops)).toEqual(['Skyr malinowy'])
    // Found by the server alone, which forgives a mistake.
    const loose = foundBy('skyrr malinwy', [food('Skyr malinowy', { id: 'malinowy' }), food('Maliny')], all)
    expect([names(loose.shops), loose.foods.map(one => one.food.name), loose.shopsFirst]).toEqual([['Skyr malinowy'], ['Maliny'], true])
    expect(foundBy('skyr', [], all).shopsFirst).toBe(true)
    expect(foundBy('xyz', [], all)).toEqual({ foods: [], shops: [], shopsFirst: false })
  })

  it('knows the product under another number of its shop', () => {
    const all = cards([product('Kefir', { foodId: 'kefir', sameAs: [{ id: 'lidl-7', name: 'Kefir', brand: null, url: 'https://shop.test/7', foodId: 'kefir-7' }] })])
    const found = foundBy('kefir', [food('Kefir', { id: 'kefir' }), food('Kefir', { id: 'kefir-7' })], all)
    expect([found.foods, names(found.shops)]).toEqual([[], ['Kefir']])
  })
})

describe('foods and shops together', () => {
  it('have the shops in front when only they know every word', () => {
    const all = cards([product('Skyr naturalny', { brand: 'Pilos' })])
    expect(foundBy('skyr pilos', [food('Yogurt', { namePl: 'Skyr' })], all).shopsFirst).toBe(true)
    expect(foundBy('skyr', [food('Yogurt', { namePl: 'Skyr' })], all).shopsFirst).toBe(false)
    // Another ending is the same word.
    expect(foundBy('skyry', [food('Yogurt', { namePl: 'Skyr' })], all).shopsFirst).toBe(false)
    expect(foundBy('skyr', [food('Yogurt', { namePl: 'Skyr' })], []).shopsFirst).toBe(false)
  })

  it('have the foods with every word, those of the person first, then what is called just so', () => {
    const called = (words: string, foods: Food[]) => foundBy(words, foods, []).foods.map(one => one.food.namePl)
    const egg = (namePl: string, extra: Partial<Food> = {}) => food('Egg', { id: namePl, namePl, ...extra })
    const eggs = [egg('Jajka w proszku'), egg('Białko jajka'), egg('Jajko kurze całe, surowe'), egg('Jajko na twardo', { lastGrams: 60 }), egg('Jajecznica', { custom: true }), egg('Jajko sadzone')]
    expect(called('jajka', eggs)).toEqual(['Jajko na twardo', 'Jajko kurze całe, surowe', 'Jajka w proszku', 'Jajko sadzone', 'Białko jajka'])
    // Cocoa has one word of the two.
    const natural = [egg('Kakao naturalne, proszek'), egg('Jogurt naturalny 0%'), egg('Jogurt grecki naturalny')]
    expect(called('jogurty naturalne', natural)).toEqual(['Jogurt naturalny 0%', 'Jogurt grecki naturalny'])
    // Of two words that nothing has together, each says something.
    expect(called('jogurty kakaowe', natural)).toHaveLength(3)
    expect(called('', eggs)).toHaveLength(6)
  })

  it('leave out what is only written much alike when the shops know the word', () => {
    const all = cards([product('Skyr naturalny', { brand: 'Pilos' })])
    const foods = [food('Skrobia'), food('Suszone morele'), food('Pilos', { custom: true })]
    expect(foundBy('skyr', foods, all).foods).toEqual([])
    // One word of the two is something.
    expect(foundBy('skyr pilos', foods, all).foods.map(one => one.food.name)).toEqual(['Pilos'])
    // Where no shop knows it, it may be what was meant.
    expect(foundBy('skrb', foods, all).foods).toHaveLength(3)
  })

  it('have what several chains sell once, when the person has eaten it before', () => {
    const milk = (chain: string, extra: Partial<ShopProduct> = {}) => product('Mleko 3,2%', { id: chain, chain, foodId: 'milk', per100, ...extra })
    const eaten = food('Mleko 3,2%', { id: 'milk', source: 'custom', lastGrams: 200 })
    const found = foundBy('mleko', [eaten], cards([milk('Dino'), milk('Lidl'), product('Mleko kozie')]))
    expect(found.foods.map(({ card }) => card?.chain)).toEqual(['Dino'])
    expect(names(found.shops)).toEqual(['Mleko kozie'])
  })
})

describe('asking for food', () => {
  const milk = product('Mleko łaciate')
  /** A server with these answers, by what is asked for. */
  function server({ foods = {}, loose = {}, products = {} }: { foods?: Record<string, Food[]>, loose?: Record<string, Food[]>, products?: Record<string, ShopProduct[]> | null }) {
    const asked: string[] = []
    return {
      asked,
      ask: {
        foods: async (query: string, withShops: boolean) => {
          asked.push(withShops ? `loose ${query}` : `foods ${query}`)
          return { items: (withShops ? loose : foods)[query] ?? [], offline: false }
        },
        products: async (query: string) => {
          asked.push(`shops ${query}`)
          const items = products?.[query] ?? []
          return products && { items, total: items.length === 0 ? 0 : 30 }
        }
      }
    }
  }

  it('asks about foods and shops at once', async () => {
    const { ask, asked } = server({ foods: { 'Mleko ': [], 'Mleko': [food('Milk')] }, products: { Mleko: [milk] } })
    expect(await findFood(' Mleko ', ask, [])).toEqual({ words: 'Mleko', foods: [food('Milk')], products: [milk], isMore: true, offline: false })
    expect(asked).toEqual(['foods Mleko', 'shops Mleko'])
  })

  it('forgives mistakes only where nothing is called so: no thing of a shop, no card of the person and no food', async () => {
    const own = server({})
    expect(await findFood('jogurty', own.ask, cards([], [offer('Jogurt owocowy')]))).toMatchObject({ words: 'jogurty', products: [] })
    expect(own.asked).toEqual(['foods jogurty', 'shops jogurty'])
    const wrong = server({ foods: { 'skyrr malinwy': [food('Maliny')] }, loose: { 'skyrr malinwy': [food('Skyr malinowy'), food('Maliny')] } })
    expect((await findFood('skyrr malinwy', wrong.ask, [])).foods.map(({ name }) => name)).toEqual(['Skyr malinowy', 'Maliny'])
    expect(wrong.asked).toEqual(['foods skyrr malinwy', 'shops skyrr malinwy', 'loose skyrr malinwy'])
    // Nobody sells a boiled egg, and here it is.
    const right = server({ foods: { 'jajka gotowane': [food('Egg', { namePl: 'Jajko gotowane' })] } })
    expect((await findFood('jajka gotowane', right.ask, [])).foods).toHaveLength(1)
    expect(right.asked).not.toContain('loose jajka gotowane')
  })

  it('says when the shops did not answer, and asks them nothing more', async () => {
    const { ask, asked } = server({ foods: { mlekami: [food('Milk')] }, products: null })
    expect(await findFood('mlekami', ask, [])).toMatchObject({ words: 'mlekami', foods: [{ name: 'Milk' }], products: null, isMore: false, offline: true })
    expect(asked).toEqual(['foods mlekami', 'shops mlekami'])
  })

  it('has what was eaten lately while nothing is typed', async () => {
    const { ask, asked } = server({ foods: { '': [food('Milk', { lastGrams: 200 })] } })
    expect(await findFood(' ', ask, [])).toMatchObject({ words: '', foods: [{ name: 'Milk' }], products: [] })
    expect(asked).toEqual(['foods '])
  })
})

describe('a thing from a shop as a food', () => {
  it('is the one its values are of', () => {
    const [sold] = cards([product('Kefir', { foodId: 'kefir', per100 })])
    expect(foodIdOf(sold!)).toBe('kefir')
    expect(foodOfProduct(sold!)).toMatchObject({ id: 'kefir', name: 'Kefir', kcal: 60, custom: false })
    const [said] = cards([], [offer('Skyr', { matched: chosen('mine') })])
    expect([foodIdOf(said!), foodOfProduct(said!)]).toEqual(['mine', null])
    // A product of Open Food Facts is no food of the app until somebody has compared it with the label.
    expect(foodIdOf(cards([], [offer('Skyr', { matched: chosen(null, 'model') })])[0]!)).toBeNull()
    expect(foodIdOf(cards([product('Kefir')])[0]!)).toBeNull()
  })

  it('starts from what is known of it', () => {
    expect(startOf(cards([product('Kefir', { brand: 'Pilos', per100, barcode: '5900000000022' })])[0]!)).toEqual({ ...per100, name: 'Kefir', brand: 'Pilos', barcode: '5900000000022' })
    expect(startOf(cards([], [offer('Skyr', { matched: chosen(null) })])[0]!)).toMatchObject({ kcal: 60, name: 'Skyr', brand: null, barcode: '5900000000015' })
    expect(startOf(cards([], [offer(`Ser ${'x'.repeat(200)}`)])[0]!)).toEqual({ name: `Ser ${'x'.repeat(116)}`, brand: null })
  })
})
