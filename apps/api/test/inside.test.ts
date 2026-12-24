/** The vitamins and minerals in a product and in a dish, worked out from what they are made of (src/nutrition/inside.ts). */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { KEYS_INSIDE, type Macros, type NutrientsInside, type ReferenceKey, newId, referenceFor } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { foods, offers } from '../src/db/schema'
import { type CatalogFood, catalogFoodId, foodCatalog } from '../src/nutrition/catalog'
import { type DishIngredient, partOf } from '../src/nutrition/dish-parts'
import { USUAL_KCAL, addedIn, heldByKnown, heldIn, heldInCatalogue, heldInDish, toldTo } from '../src/nutrition/inside'
import { type ProductFile, type ProductRow, replaceProductCatalog } from '../src/nutrition/product-catalog'
import { shopFoodId } from '../src/nutrition/shop-foods'
import { keyOf, useShopProductsIn, writeShopProducts } from '../src/products/file'
import { knownOf } from '../src/products/known'
import { as, createPerson, validProfile } from './helpers'
import { PRODUCTS } from './setup/products'
import { shopProduct } from './setup/shop-products'

type FoodRow = typeof foods.$inferSelect

const label = (kcal: number, proteinG: number, fatG: number, carbsG: number, rest: Partial<Macros> = {}): Macros => ({ kcal, proteinG, fatG, carbsG, fiberG: null, sugarsG: null, satFatG: null, saltG: null, ...rest })

/** Müsli of four makers, alike in all but one: only the last has vitamins added. */
const MUESLI: [ProductRow, string][] = [
  [['5900000002019', 'Musli tradycyjne', 'Młyn', '500 g', 361, 10.1, 6.2, 62, 9, 14, 1.1, 0.02, null], 'płatki owsiane 70 %, rodzynki 20 %, pestki słonecznika 10 %'],
  [['5900000002026', 'Musli z rodzynkami', 'Zbożowy', '400 g', 358, 10, 6, 61.5, 8.8, 15, 1, 0.02, null], 'płatki owsiane 68 %, rodzynki 22 %, pestki słonecznika 10 %'],
  [['5900000002033', 'Musli owsiane', 'Kłosek', '500 g', 364, 10.3, 6.4, 62.4, 9.1, 13, 1.1, 0.02, null], 'płatki owsiane 72 %, rodzynki 18 %, pestki słonecznika 10 %'],
  [['5900000002040', 'Musli z witaminami', 'Poranek', '350 g', 360, 10.1, 6.1, 62.2, 9, 14, 1, 0.02, null], 'płatki owsiane 70 %, rodzynki 20 %, pestki słonecznika 10 %, witaminy: B1, E']
]
const COPY: ProductFile & { lists: [string, string][] } = { ...PRODUCTS, products: [...PRODUCTS.products, ...MUESLI.map(([row]) => row)], lists: [...PRODUCTS.lists, ...MUESLI.map(([[barcode], list]): [string, string] => [barcode, list])] }

const PASTA = shopProduct({ id: '31000001', name: 'Makaron pełnoziarnisty świderki', category: 'grains', aisle: 'dry', amount: 500, unit: 'g', per100: label(340, 13, 2.5, 62, { fiberG: 9 }), ingredients: 'mąka pełnoziarnista z pszenicy durum 100 %' })
const MUESLI_UNLISTED = shopProduct({ id: '31000002', name: 'Musli chrupkie', category: 'grains', aisle: 'dry', amount: 350, unit: 'g', per100: label(360, 10, 6.1, 62, { fiberG: 9, sugarsG: 14, satFatG: 1, saltG: 0.02 }) })
const COFFEE = shopProduct({ id: '31000003', name: 'Kawa mielona', category: 'beverages', aisle: 'drinks', amount: 250, unit: 'g' })
const SHELF = [PASTA, MUESLI_UNLISTED, COFFEE]

let folder: string
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'inside-'))
  useShopProductsIn(folder)
  replaceProductCatalog(COPY)
  writeShopProducts({ asOf: '2026-12-23', busyUntil: null, products: SHELF })
})
afterAll(() => {
  useShopProductsIn(null)
  replaceProductCatalog(null)
  rmSync(folder, { recursive: true, force: true })
})

const wanted = { brand: null, ingredients: null, per100: null, category: null, estimated: false }
const held = (product: Partial<Parameters<typeof heldIn>[0]> & { name: string }) => heldIn({ ...wanted, ...product })

describe('what the maker has put in', () => {
  it('is known by its letters and by the names of its forms', () => {
    expect(addedIn('mleko, witaminy: A, D')).toEqual(['vit_a', 'vit_d'])
    expect(addedIn('woda, cukier, witaminy (niacyna, kwas pantotenowy, witamina B₆, B12)')).toEqual(['b5', 'b6', 'b12'])
    // By what it is, and not by the salt it comes as.
    expect(addedIn('napój sojowy, pantotenian wapnia, węglan wapnia')).toEqual(['b5', 'ca'])
    expect(addedIn('mąka pszenna, składniki mineralne: żelazo, cynk')).toEqual(['fe', 'zn'])
  })

  it('is not what is there for something else, nor what is in an ingredient', () => {
    // Against going brown, for the iodine, and in the flour and the margarine of a cake.
    expect(addedIn('mięso wieprzowe, sól, przeciwutleniacz: kwas askorbinowy')).toEqual([])
    expect(addedIn('sól, jodan potasu')).toEqual([])
    expect(addedIn('mąka pszenna, margaryna (olej palmowy, woda, witaminy: A, D), cukier')).toEqual([])
    expect(addedIn('mleko, kultury bakterii')).toEqual([])
  })
})

describe('a product', () => {
  it('has what its ingredients have, by how much of each there is', () => {
    const oats = held({ name: 'Musli tradycyjne', category: 'grains', ingredients: MUESLI[0]![1], per100: label(361, 10.1, 6.2, 62) })!
    expect(oats).toMatchObject({ from: 'ingredients', added: [], leftOut: [] })
    // Seventy grams of oats have some 290 mg of phosphorus, and the seeds the rest and most of the vitamin E.
    expect(oats.amounts.p).toBeGreaterThan(300)
    expect(oats.amounts.p).toBeLessThan(450)
    expect(oats.amounts.vit_e).toBeGreaterThan(2)
    const without = held({ name: 'Musli tradycyjne', category: 'grains', ingredients: 'płatki owsiane 80 %, rodzynki 20 %', per100: label(361, 10.1, 6.2, 62) })!
    expect(without.amounts.vit_e).toBeLessThan(1)
  })

  it('that is all its name says needs no list', () => {
    const broccoli = held({ name: 'Brokuły', category: 'vegetables' })!
    expect(broccoli.from).toBe('table')
    expect(broccoli.amounts.vit_c).toBeCloseTo(89.2, 0)
    expect(broccoli.amounts.b12).toBe(0)
  })

  it('of milk has as much of the vitamins in its fat as its label has fat', () => {
    const yoghurt = (fatG: number) => held({ name: 'Jogurt naturalny typu greckiego', category: 'dairy_eggs', ingredients: 'mleko, śmietanka, kultury bakterii jogurtowych', per100: label(40 + 9 * fatG, 4, fatG, 5) })!.amounts
    const [thin, thick] = [yoghurt(2), yoghurt(10)]
    expect(thick.vit_a! / thin.vit_a!).toBeCloseTo(5, 1)
    expect(thick.vit_a).toBeGreaterThan(60)
    // Calcium is not in the fat.
    expect(thick.ca).toBe(thin.ca)
  })

  it('with the proteins of milk in its list has their calcium, and of the rest of them nobody knows', () => {
    const skyr = held({ name: 'Napój mleczny wysokobiałkowy', category: 'dairy_eggs', ingredients: 'mleko, białka mleka 6 %', per100: label(62, 8.5, 0.5, 5) })!
    expect(skyr.amounts.ca).toBeGreaterThan(180)
    expect(skyr.amounts.b12).toBeUndefined()
  })

  it('of powder is told as its label is, for the soup and not for the powder', () => {
    const soup = held({ name: 'Zupa pomidorowa w proszku', category: 'soups_sauces', ingredients: 'suszone pomidory 40 %, skrobia, cukier, mąka pszenna, olej słonecznikowy, suszona cebula', per100: label(33, 0.8, 0.4, 6.3) })!
    const powder = held({ name: 'Zupa pomidorowa w proszku', category: 'soups_sauces', ingredients: 'suszone pomidory 40 %, skrobia, cukier, mąka pszenna, olej słonecznikowy, suszona cebula', per100: label(330, 8, 4, 63) })!
    expect(soup.amounts.k! * 8).toBeLessThan(powder.amounts.k! * 1.5)
  })

  it('tells what was added, and says nothing of how much of it there is', () => {
    const drink = held({ name: 'Napój energetyzujący', category: 'beverages', ingredients: 'woda, cukier, dwutlenek węgla, kwas cytrynowy, tauryna, kofeina 0,03 %, witaminy: niacyna, B6, B12', per100: label(46, 0, 0, 11, { sugarsG: 11 }) })!
    expect(drink.added).toEqual(['b6', 'b12'])
    const said = toldTo({ sex: null, ageYears: 30, kcal: 2000 }, drink, 100)
    for (const key of drink.added) {
      expect(said.nutrients.map((one) => one.key)).not.toContain(key)
      expect(said.unknown).not.toContain(key)
    }
    // Without energy, what was added is all there is to say.
    expect(held({ name: 'Napój zero z witaminami', category: 'beverages', ingredients: 'woda, kwas cytrynowy, aromat, witaminy: C, B6', per100: label(1, 0, 0, 0) })).toMatchObject({ added: ['vit_c', 'b6'] })
  })

  it('says nothing for what is not eaten by the 100 g, and for what is not for everybody', () => {
    const not: [string, string | null, string | null][] = [
      ['Woda mineralna gazowana', 'beverages', null],
      ['Herbata czarna', 'beverages', null],
      ['Kawa mielona', 'beverages', null],
      ['Pieprz czarny mielony', 'spices', null],
      ['Przyprawa do gyrosa', 'spices', 'sól, papryka, czosnek, kurkuma, kolendra'],
      ['Napój gazowany zero', 'beverages', 'woda, dwutlenek węgla, kwas cytrynowy, aromat, sukraloza'],
      ['Deserek dla dzieci jabłko', null, 'jabłka'],
      ['Magnez 400 mg', null, 'magnez, cukier, skrobia']
    ]
    for (const [name, category, ingredients] of not) expect(held({ name, category, ingredients }), name).toBeNull()
  })

  it('without a list is told by those like it, and only what they agree on', () => {
    const known = knownOf(keyOf(MUESLI_UNLISTED), MUESLI_UNLISTED)
    expect(known.ingredients).toBeNull()
    const like = heldByKnown(MUESLI_UNLISTED, known)!
    expect(like).toMatchObject({ from: 'alike', added: [], leftOut: [] })
    const [first] = MUESLI
    const listed = held({ name: first![0][1], category: 'grains', ingredients: first![1], per100: label(361, 10.1, 6.2, 62) })!
    for (const key of ['p', 'mg', 'mn'] as const) expect(Math.abs(like.amounts[key]! - listed.amounts[key]!) / listed.amounts[key]!, key).toBeLessThan(0.15)
    // Nothing is like this one.
    expect(held({ name: 'Coś zupełnie innego', per100: label(361, 10, 6, 62) })?.from ?? null).not.toBe('ingredients')
  })
})

// ---- dishes -----------------------------------------------------------------------------------

const catalog = foodCatalog().foods
const AT = new Date('2026-12-24T12:00:00Z')
const rowOf = (food: CatalogFood): FoodRow => ({ ...food, id: catalogFoodId(food), userId: null, sourceId: food.ndb, brand: null, barcode: null, servingLabel: null, servingG: null, searchText: '', deletedAt: null, createdAt: AT, updatedAt: AT })
const named = (name: string): FoodRow => {
  const food = catalog.find((entry) => entry.namePl === name)
  if (!food) throw new Error(`no "${name}" in the catalogue`)
  return rowOf(food)
}
const line = (name: string, grams: number): DishIngredient => ({ name, parts: [partOf(named(name), grams)] })
const inRow = (name: string, key: ReferenceKey) => named(name).nutrients[key]!

describe('a dish', () => {
  it('has what its ingredients have in their rows, together', () => {
    const { amounts, from, leftOut } = heldInDish([line('Soczewica czerwona, sucha', 200), line('Marchew, surowa', 150)])
    expect([from, leftOut]).toEqual(['ingredients', []])
    for (const key of ['fe', 'k', 'folate'] as const) expect(amounts[key], key).toBeCloseTo(2 * inRow('Soczewica czerwona, sucha', key) + 1.5 * inRow('Marchew, surowa', key), 5)
    // Plants have none of it, also where nobody has written that down.
    expect(amounts.b12).toBe(0)
  })

  it('says nothing of a vitamin nobody has measured in what gives much of its energy', () => {
    const lentils = line('Soczewica czerwona, sucha', 100)
    const unmeasured = (kcal: number): DishIngredient => ({ name: 'Coś', parts: [{ grams: 100, kcal, told: null }] })
    const energy = named('Soczewica czerwona, sucha').kcal
    // A tenth of the energy, then a third.
    const [some, much] = [heldInDish([lentils, unmeasured(energy / 9)]), heldInDish([lentils, unmeasured(energy / 2)])]
    expect(some.amounts.fe).toBeCloseTo(inRow('Soczewica czerwona, sucha', 'fe'), 5)
    expect(much.amounts).toEqual({})
    // Both times it is said without what it was counted.
    expect([some.leftOut, much.leftOut]).toEqual([['Coś'], ['Coś']])
  })

  it('with a food that is gone says nothing, and names it', () => {
    const gone: DishIngredient = { name: 'Zniknęło', parts: [{ grams: 5, kcal: null, told: null }] }
    expect(heldInDish([line('Soczewica czerwona, sucha', 100), gone])).toMatchObject({ amounts: {}, leftOut: ['Zniknęło'] })
  })

  it('knows a food of the catalogue by its row, also one whose name does not say what is in it', () => {
    const icecream = named('Lody waniliowe')
    const part = partOf(icecream, 200)
    expect(part.told).toBeNull()
    const { amounts, leftOut } = heldInDish([{ name: 'Lody waniliowe', parts: [part] }])
    expect(amounts.ca).toBeCloseTo(2 * icecream.nutrients.ca!, 5)
    expect(leftOut).toEqual([])
    expect(heldInCatalogue(icecream)).toMatchObject({ from: 'table', amounts: { ca: icecream.nutrients.ca } })
    expect(heldInCatalogue({ ...icecream, source: 'custom', userId: newId() })).toBeNull()
  })
})

describe('to a person', () => {
  const lentils = heldInDish([line('Soczewica czerwona, sucha', 200)])

  it('it is told as much as they get, next to what is enough for them', () => {
    const [her, him] = (['female', 'male'] as const).map((sex) => toldTo({ sex, ageYears: 30, kcal: 2000 }, lentils, 150, 0.5))
    const iron = ({ nutrients }: NutrientsInside) => nutrients.find(({ key }) => key === 'fe')!
    expect(iron(her!).amount).toBe(Number(inRow('Soczewica czerwona, sucha', 'fe').toPrecision(3)))
    expect(iron(her!).reference).toBe(referenceFor('fe', { sex: 'female', ageYears: 30, kcal: 2000 }))
    expect(iron(her!).reference).toBeGreaterThan(iron(him!).reference)
    expect(her!.grams).toBe(150)
  })

  it('each vitamin stands in one place, and selenium in none', () => {
    const { nutrients, added, unknown } = toldTo({ sex: null, ageYears: null, kcal: 2000 }, { from: 'ingredients', amounts: { ca: 1234.5678, se: 40, b12: 1 }, added: ['b12'], leftOut: [] }, 100)
    expect(nutrients).toEqual([{ key: 'ca', amount: 1230, reference: expect.any(Number) }])
    expect([...nutrients.map(({ key }) => key), ...added, ...unknown].toSorted()).toEqual([...KEYS_INSIDE].toSorted())
    expect(KEYS_INSIDE).not.toContain('se')
  })
})

// ---- the routes -------------------------------------------------------------------------------

const DAY = '2026-06-10'
type Answer = { nutrients: NutrientsInside | null }
const amountOf = (inside: NutrientsInside, key: ReferenceKey) => inside.nutrients.find((one) => one.key === key)?.amount

describe('the routes', () => {
  it('tell of a product of a shop, by its list and by those like it', async () => {
    const person = await createPerson('A')
    const ask = async (product: typeof PASTA) => as(person).get(`/api/v1/shop-products/${keyOf(product)}/nutrients?date=${DAY}`)
    const pasta = (await (await ask(PASTA)).json()) as Answer
    expect(pasta.nutrients).toMatchObject({ from: 'ingredients', grams: 100, leftOut: [] })
    expect(amountOf(pasta.nutrients!, 'mg')).toBeGreaterThan(80)
    expect(((await (await ask(MUESLI_UNLISTED)).json()) as Answer).nutrients).toMatchObject({ from: 'alike' })
    expect(await (await ask(COFFEE)).json()).toEqual({ nutrients: null })
    expect((await as(person).get(`/api/v1/shop-products/lidl-999/nutrients?date=${DAY}`)).status).toBe(404)
    expect((await as(person).get(`/api/v1/shop-products/${keyOf(PASTA)}/nutrients`)).status).toBe(422)
  })

  it('measure them by what is enough for this person', async () => {
    const [him, nobody] = [await createPerson('A'), await createPerson('B')]
    const profile = { ...validProfile, sex: 'male', birthDate: '1990-01-01' }
    expect((await as(him).put('/api/v1/me/profile', profile)).status).toBe(200)
    expect((await as(him).put('/api/v1/nutrition/targets', { kcal: 3000, proteinG: 150, fatG: 100, carbsG: 350, fiberG: 35, method: null, effectiveFrom: DAY })).status).toBe(200)
    const thiamin = async (person: typeof him, date: string) => ((await (await as(person).get(`/api/v1/shop-products/${keyOf(PASTA)}/nutrients?date=${date}`)).json()) as Answer).nutrients!.nutrients.find(({ key }) => key === 'b1')!.reference
    // The need of thiamin goes with the energy: by the target of the day, or an average adult's.
    expect(await thiamin(him, DAY)).toBeCloseTo((await thiamin(nobody, DAY)) * (3000 / USUAL_KCAL), 5)
    expect(await thiamin(him, '2026-06-09')).toBe(await thiamin(nobody, DAY))
  })

  it('tell of an offer by its name, and by its product once there is one', async () => {
    const person = await createPerson('A')
    const put = async (name: string, product: string, category: string | null) => {
      const id = newId()
      expect((await as(person).put('/api/v1/offers', { items: [{ id, offer: { chain: 'Lidl', name, product, category, amount: null, unit: null, priceGr: 499, regularPriceGr: null, condition: null, validFrom: DAY, validTo: DAY } }] })).status).toBe(200)
      return id
    }
    const ask = async (id: string) => ((await (await as(person).get(`/api/v1/offers/${id}/nutrients?date=${DAY}`)).json()) as Answer).nutrients
    const broccoli = await put('Brokuły 500 g', 'brokuły', 'vegetables')
    expect(await ask(broccoli)).toMatchObject({ from: 'table', grams: 100 })
    expect(await ask(await put('Proszek do prania', 'proszek do prania', null))).toBeNull()

    // A product of Open Food Facts with a list, then a food of the catalogue.
    const something = await put('Coś z gazetki', 'coś', 'nuts_seeds')
    expect((await as(person).put(`/api/v1/offers/${something}/product`, { barcode: '5900000000039', foodId: null })).status).toBe(200)
    const butter = (await ask(something))!
    expect(butter.from).toBe('ingredients')
    expect(amountOf(butter, 'mg')).toBeGreaterThan(100)
    const carrot = catalogFoodId(catalog.find(({ namePl }) => namePl === 'Marchew, surowa')!)
    expect((await as(person).put(`/api/v1/offers/${something}/product`, { barcode: null, foodId: carrot })).status).toBe(200)
    const raw = (await ask(something))!
    expect(raw).toMatchObject({ from: 'table', added: [], leftOut: [] })
    expect(amountOf(raw, 'vit_a')).toBe(Number(inRow('Marchew, surowa', 'vit_a').toPrecision(3)))
    await db.delete(offers).where(eq(offers.userId, person.id))
  })

  it('tell of a portion of a dish, which loses water in the pot and none of the rest', async () => {
    const person = await createPerson('A')
    const ids = Object.fromEntries(['Soczewica czerwona, sucha', 'Marchew, surowa', 'Woda z kranu'].map((name) => [name, catalogFoodId(catalog.find(({ namePl }) => namePl === name)!)]))
    const save = async (cookedG: number | null) => {
      const id = newId()
      const recipe = { name: 'Zupa', ingredients: [{ foodId: ids['Soczewica czerwona, sucha'], grams: 200, measure: null }, { foodId: ids['Marchew, surowa'], grams: 100, measure: null }, { foodId: ids['Woda z kranu'], grams: 700, measure: null }], steps: [{ text: 'Gotuj.', timerMin: null }], minutes: null, cookedG, servings: 4 }
      expect((await as(person).put(`/api/v1/recipes/${id}`, recipe)).status).toBe(200)
      return (await (await as(person).get(`/api/v1/recipes/${id}/nutrients?date=${DAY}`)).json()) as NutrientsInside
    }
    const [asItWent, boiledDown] = [await save(null), await save(800)]
    expect([asItWent.grams, boiledDown.grams]).toEqual([250, 200])
    // A quarter of the pot is a quarter of the lentils and the carrots, however much of the water is left.
    const iron = (2 * inRow('Soczewica czerwona, sucha', 'fe') + inRow('Marchew, surowa', 'fe')) / 4
    for (const portion of [asItWent, boiledDown]) expect(Math.abs(amountOf(portion, 'fe')! - iron) / iron).toBeLessThan(0.02)
    expect(boiledDown.nutrients).toEqual(asItWent.nutrients)
    expect((await as(person).get(`/api/v1/recipes/${newId()}/nutrients?date=${DAY}`)).status).toBe(404)
  })

  it('tell of any food that can be logged: of the catalogue, of a shop, typed in, and a dish', async () => {
    const person = await createPerson('A')
    const ask = async (id: string) => ((await (await as(person).get(`/api/v1/foods/${id}/nutrients?date=${DAY}`)).json()) as Answer).nutrients
    const typed = async (name: string, barcode: string | null) => {
      const id = newId()
      const food = { name, brand: null, category: null, kcal: 361, proteinG: 10.1, fatG: 6.2, carbsG: 62, fiberG: 9, sugarsG: 14, satFatG: 1.1, saltG: 0.02, servingLabel: null, servingG: null, barcode }
      expect((await as(person).put(`/api/v1/foods/${id}`, food)).status).toBe(200)
      return id
    }
    const carrot = catalogFoodId(catalog.find(({ namePl }) => namePl === 'Marchew, surowa')!)
    expect(amountOf((await ask(carrot))!, 'vit_a')).toBe(Number(inRow('Marchew, surowa', 'vit_a').toPrecision(3)))
    expect(await ask(await typed('Śniadanie', '5900000002019'))).toMatchObject({ from: 'ingredients', grams: 100 })
    expect(await ask(await typed('Musli chrupkie', null))).toMatchObject({ from: 'alike' })
    expect(await ask(await typed('Kawa mielona', null))).toBeNull()
    const dish = newId()
    expect((await as(person).put(`/api/v1/recipes/${dish}`, { name: 'Sama marchew', ingredients: [{ foodId: carrot, grams: 300, measure: null }], steps: [], minutes: null, cookedG: 150, servings: 1 })).status).toBe(200)
    // Half of the water is gone, and in 100 g there is twice as much of the rest.
    expect(amountOf((await ask(dish))!, 'vit_a')! / inRow('Marchew, surowa', 'vit_a')).toBeCloseTo(2, 1)
    expect((await as(person).get(`/api/v1/foods/${newId()}/nutrients?date=${DAY}`)).status).toBe(404)
  })

  it('never put an estimate among the values of the foods', async () => {
    const [row] = await db.select({ nutrients: foods.nutrients }).from(foods).where(eq(foods.id, shopFoodId(PASTA)))
    expect(row?.nutrients ?? {}).toEqual({})
  })
})
