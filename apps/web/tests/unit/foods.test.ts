import type { Food, Offer, ShopProduct } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { cardsFor, foodIdOf, foodOfProduct, foundBy, startOf } from '../../app/utils/foods'
import { cardsOf } from '../../app/utils/products'

const TODAY = '2026-12-21'
const per100 = { kcal: 60, proteinG: 3, fatG: 2, carbsG: 5, fiberG: null, sugarsG: 5, satFatG: null, saltG: 0.1 }

const product = (name: string, extra: Partial<ShopProduct> = {}): ShopProduct => ({
  id: `lidl-${name}`, sameAs: [], chain: 'Lidl', name, brand: null, url: `https://shop.test/${name}`, category: 'dairy_eggs', aisle: 'dairy', amount: null, unit: null, loose: false, barcode: null,
  priceGr: null, priceTo: null, readOn: '2026-12-20', hasPicture: false, pictureFrom: null, foodId: null, liquid: false, per100: null, per100From: extra.per100 ? 'label' : null, ingredients: null, ingredientsFrom: null, score: null, ...extra
})
const offer = (name: string, extra: Partial<Offer> = {}): Offer => ({
  id: `offer-${name}`, chain: 'Dino', name, product: name.toLowerCase(), category: 'dairy_eggs', amount: null, unit: null, priceGr: 500, regularPriceGr: null, condition: null,
  validFrom: '2026-12-20', validTo: '2026-12-24', leafletUrl: null, productUrl: null, hasPicture: false, matched: null, known: null, createdAt: '2026-12-20T10:00:00Z', ...extra
})
const chosen = (foodId: string | null, by: 'model' | 'person' = 'person'): NonNullable<Offer['matched']> => ({ barcode: '5900000000015', foodId, name: 'Skyr', brand: null, quantity: null, hasPicture: false, liquid: false, per100, score: null, by, ingredients: null })
const food = (name: string, extra: Partial<Food> = {}): Food => ({ id: `food-${name}`, source: 'usda_sr', name, namePl: null, brand: null, category: null, ...per100, nutrients: {}, servingLabel: null, servingG: null, barcode: null, custom: false, archived: false, lastGrams: null, ...extra })

const cards = (products: ShopProduct[], offers: Offer[] = []) => cardsOf(products, offers, [], TODAY)
const names = (found: { name: string }[]) => found.map(({ name }) => name)

describe('things from the shops in the search for food', () => {
  it('have every word typed, and what is called so comes first', () => {
    const all = cards([product('Baton z jogurtem'), product('Jogurt pitny truskawkowy'), product('Jogurt naturalny', { per100 }), product('Płyn do naczyń jogurt', { category: null }), product('Ser')], [offer('Jogurt grecki')])
    expect(names(cardsFor('jogurt', all))).toEqual(['Jogurt naturalny', 'Jogurt grecki', 'Jogurt pitny truskawkowy', 'Baton z jogurtem'])
    expect(names(cardsFor('JOGURT nat', all))).toEqual(['Jogurt naturalny'])
    expect(names(cardsFor('dino jogurt', all))).toEqual(['Jogurt grecki'])
    // Another ending of the word.
    expect(names(cardsFor('jogurty', all))).toContain('Jogurt naturalny')
    for (const nothing of ['', ' ', 'j', 'kawa']) expect(cardsFor(nothing, all)).toEqual([])
  })

  it('stand apart from the foods of the app, and nothing is there twice', () => {
    const all = cards([product('Skyr naturalny', { foodId: 'skyr', per100 }), product('Skyr waniliowy')], [offer('Skyr pitny', { matched: chosen('mine') })])
    const answer = [food('Yogurt', { namePl: 'Skyr' }), food('Skyr z Dino', { id: 'mine', custom: true, source: 'custom' }), food('Skyr naturalny', { id: 'skyr' })]
    const found = foundBy('skyr', answer, all)
    // The offer the person has chosen their own product for is that product.
    expect(found.foods.map(({ food: { id }, card }) => [id, card?.name])).toEqual([['food-Yogurt', undefined], ['mine', 'Skyr pitny']])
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
