import { newId } from '@baseline/shared'
import { sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { withOlder } from '../scripts/from-older-set'
import { db } from '../src/db/client'
import { catalogFoodId, foodCatalog, seedFoodCatalog } from '../src/nutrition/catalog'
import { saidInPart, weightOf } from '../src/nutrition/dish'
import { catalogRecipeId, recipeCatalog, seedRecipeCatalog } from '../src/nutrition/recipe-catalog'
import { type Person, as, createPerson } from './helpers'

const catalog = foodCatalog()
const inCatalog = (ndb: string) => {
  const food = catalog.foods.find((entry) => entry.ndb === ndb)
  if (!food) throw new Error(`no food ${ndb} in the catalogue`)
  return { ...food, id: catalogFoodId(food) }
}
const CHICKEN = inCatalog('100304')
const RICE = inCatalog('20445')

// Days that are surely in the past; nothing here depends on the clock.
const DAY = '2026-06-10'
const NEXT_DAY = '2026-06-11'

type FoodBody = { id: string, name: string, namePl: string | null, custom: boolean, lastGrams: number | null, kcal: number }
const search = async (who: Person, q: string) => ((await (await as(who).get(`/api/v1/foods?q=${encodeURIComponent(q)}`)).json()) as { items: FoodBody[] }).items
const names = (foods: FoodBody[]) => foods.map((food) => food.namePl ?? food.name)

type DayBody = { entries: { id: string, name: string, grams: number | null, kcal: number, proteinG: number }[], totals: Record<string, number>, targets: Record<string, unknown> | null }
const dayOf = async (who: Person, date = DAY) => (await (await as(who).get(`/api/v1/nutrition/days/${date}`)).json()) as DayBody
const nutritionXp = async (who: Person) => ((await (await as(who).get('/api/v1/progress')).json()) as { areas: { nutrition: { xp: number } } }).areas.nutrition.xp

const ownFood = (extra: Record<string, unknown> = {}) => ({
  name: 'Skyr naturalny',
  brand: 'Mleczarnia',
  kcal: 63,
  proteinG: 11,
  fatG: 0.2,
  carbsG: 4,
  fiberG: null,
  sugarsG: 4,
  satFatG: 0.1,
  saltG: 0.1,
  servingLabel: 'kubek',
  servingG: 150,
  ...extra
})

describe('the food catalogue', () => {
  it('comes from the two USDA sets, with Polish names for the common foods', () => {
    expect(catalog.meta.license).toBe('CC0-1.0')
    expect(catalog.foods.length).toBeGreaterThan(6000)
    expect(catalog.foods.filter((food) => food.namePl !== null).length).toBeGreaterThan(400)
    expect(CHICKEN).toMatchObject({ namePl: 'Pierś z kurczaka bez skóry, surowa', kcal: 112, proteinG: 22.5 })
    // Every food says what 100 g of it has, and nothing impossible.
    const impossible = catalog.foods.filter((food) => food.kcal > 905 || food.proteinG + food.fatG + food.carbsG > 101.5 || food.kcal < 0)
    expect(impossible.map((food) => food.name)).toEqual([])
    expect(new Set(catalog.foods.map(catalogFoodId)).size).toBe(catalog.foods.length)
  })

  it('has what one of the sets lacks from the other', () => {
    // The newer analysis of carrots has no vitamin A, and that of half of the foods no sugars, fibre or kinds of fat.
    expect(inCatalog('11124')).toMatchObject({ namePl: 'Marchew, surowa', nutrients: { vit_a: expect.closeTo(878, 0) as number } })
    const lacking = (key: 'fiberG' | 'sugarsG' | 'satFatG' | 'saltG') => catalog.foods.filter((food) => food.namePl !== null && food[key] === null).length
    expect([lacking('saltG'), lacking('satFatG'), lacking('fiberG'), lacking('sugarsG')].map((some) => some <= 12)).toEqual([true, true, true, true])
    // The starch of raw potatoes is not fibre once they are boiled, and tinned tomatoes have no more vitamin B1 than fresh ones.
    for (const ndb of ['100283', '100284', '100285']) expect(inCatalog(ndb).fiberG).toBeLessThan(2.5)
    for (const ndb of ['100193', '100341']) expect(inCatalog(ndb).nutrients.b1).toBeLessThan(0.1)
  })

  it('takes it by how much water, fat and carbohydrate there is, and changes nothing that was measured', () => {
    const [WATER, FAT, CARBS, SATURATED, SUGARS, FIBRE, IRON, CALCIUM] = ['255', '204', '205', '606', '269', '291', '303', '301']
    const older = new Map([[WATER!, 80], [FAT!, 2], [CARBS!, 10], [SATURATED!, 1], [SUGARS!, 4], [FIBRE!, 3], [IRON!, 1], [CALCIUM!, 100]])
    const newer = new Map([[WATER!, 90], [FAT!, 1], [CARBS!, 20], [CALCIUM!, 70]])
    const filled = withOlder('1', newer, (ndb) => (ndb === '1' ? older : undefined))
    // Half of the dry matter, half of the fat, twice the carbohydrate.
    expect(Object.fromEntries(filled)).toEqual({ [WATER!]: 90, [FAT!]: 1, [CARBS!]: 20, [CALCIUM!]: 70, [IRON!]: 0.5, [SATURATED!]: 0.5, [SUGARS!]: 8, [FIBRE!]: 6 })
    // No more sugars than carbohydrate, and none where there is no carbohydrate.
    expect(withOlder('1', newer, () => new Map([[CARBS!, 1], [SUGARS!, 1.2]])).get(SUGARS!)).toBe(20)
    expect(withOlder('1', new Map([[FAT!, 5], [CARBS!, 0]]), () => undefined).get(SUGARS!)).toBe(0)
    expect(withOlder('1', newer, () => undefined)).toEqual(newer)
  })

  it('can be loaded again without changing a row', async () => {
    const state = async () => (await db.execute<{ n: number, latest: string }>(sql`select count(*)::int as n, max(updated_at)::text as latest from foods where user_id is null and source <> 'recipe'`)).rows[0]
    const before = await state()
    expect(before?.n).toBe(catalog.foods.length)
    await db.transaction((tx) => seedFoodCatalog(tx))
    expect(await state()).toEqual(before)
  })

  it('is found in Polish, with or without diacritics, in other endings, and in English', async () => {
    const person = await createPerson()
    expect(names(await search(person, 'pierś z kurczaka'))[0]).toMatch(/^Pierś z kurczaka/)
    // Typed without Polish letters, and in another case of the noun.
    expect(names(await search(person, 'piersi kurczaka')).slice(0, 5)).toContain('Pierś z kurczaka bez skóry, surowa')
    expect(names(await search(person, 'ryz bialy')).slice(0, 3)).toContain('Ryż biały, gotowany')
    // Both everyday words for an egg.
    expect(names(await search(person, 'jajko'))[0]).toMatch(/^Jajko/)
    expect(names(await search(person, 'jajo')).slice(0, 5).some((name) => name.startsWith('Jajko'))).toBe(true)
    expect(names(await search(person, 'chicken breast boneless skinless raw'))).toContain('Pierś z kurczaka bez skóry, surowa')
    expect((await search(person, 'kasza gryczana')).length).toBeGreaterThanOrEqual(3)
  })

  it('has nothing for nonsense, and treats the wildcards of the database as plain characters', async () => {
    const person = await createPerson()
    expect(await search(person, 'qqqxyzzy')).toEqual([])
    expect(await search(person, '%')).toEqual([])
    expect((await search(person, '%%%%%%')).length).toBe(0)
  })

  it('cannot be changed or removed by anybody', async () => {
    const person = await createPerson()
    expect((await as(person).put(`/api/v1/foods/${CHICKEN.id}`, ownFood())).status).toBe(404)
    expect((await as(person).delete(`/api/v1/foods/${CHICKEN.id}`)).status).toBe(200)
    expect(await (await as(person).get(`/api/v1/foods/${CHICKEN.id}`)).json()).toMatchObject({ name: CHICKEN.name, custom: false, archived: false, nutrients: { k: 330 } })
  })
})

describe("a person's own products", () => {
  it('are created from a label, found first, changed and removed', async () => {
    const person = await createPerson()
    const id = newId()
    const created = await as(person).put(`/api/v1/foods/${id}`, ownFood())
    expect(created.status).toBe(200)
    expect(await created.json()).toMatchObject({ id, source: 'custom', name: 'Skyr naturalny', brand: 'Mleczarnia', kcal: 63, custom: true, archived: false, servingLabel: 'kubek', servingG: 150 })

    // Found by its name and by its brand, ahead of the catalogue.
    expect((await search(person, 'skyr'))[0]).toMatchObject({ id })
    expect((await search(person, 'mleczarnia'))[0]).toMatchObject({ id })

    expect(await (await as(person).put(`/api/v1/foods/${id}`, ownFood({ kcal: 65 }))).json()).toMatchObject({ kcal: 65 })
    expect((await as(person).delete(`/api/v1/foods/${id}`)).status).toBe(200)
    expect((await search(person, 'skyr')).some((food) => food.id === id)).toBe(false)
    expect(await (await as(person).get(`/api/v1/foods/${id}`)).json()).toMatchObject({ archived: true })
    // Saving it again brings it back.
    await as(person).put(`/api/v1/foods/${id}`, ownFood())
    expect((await search(person, 'skyr'))[0]).toMatchObject({ id })
  })

  it('refuse a label that cannot be right', async () => {
    const person = await createPerson()
    expect((await as(person).put(`/api/v1/foods/${newId()}`, ownFood({ proteinG: 50, fatG: 40, carbsG: 30 }))).status).toBe(422)
    expect((await as(person).put(`/api/v1/foods/${newId()}`, ownFood({ kcal: 1200 }))).status).toBe(422)
    expect((await as(person).put(`/api/v1/foods/${newId()}`, ownFood({ servingG: null }))).status).toBe(422)
    expect((await as(person).put(`/api/v1/foods/${newId()}`, ownFood({ name: '  ' }))).status).toBe(422)
  })
})

describe('the meal diary', () => {
  it('works out what a portion contains and adds up the day', async () => {
    const person = await createPerson()
    const id = newId()
    const saved = await as(person).put(`/api/v1/diary/${id}`, { kind: 'food', date: DAY, meal: 'lunch', foodId: CHICKEN.id, grams: 150 })
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({
      entry: { id, date: DAY, meal: 'lunch', kind: 'food', foodId: CHICKEN.id, name: 'Pierś z kurczaka bez skóry, surowa', grams: 150, kcal: 168, proteinG: 33.75, fatG: 2.9, carbsG: 0, fiberG: 0 },
      day: { date: DAY, totals: { kcal: 168, proteinG: 33.8 } },
      xpGained: 10
    })

    await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'food', date: DAY, meal: 'lunch', foodId: RICE.id, grams: 200 })
    const day = await dayOf(person)
    expect(day.entries.map((entry) => entry.name)).toEqual(['Pierś z kurczaka bez skóry, surowa', 'Ryż biały, gotowany'])
    expect(day.totals).toMatchObject({ kcal: 428, proteinG: 39.1, fatG: 3.5, carbsG: 56.4 })
    // One reward a day, however much is logged.
    expect(await nutritionXp(person)).toBe(10)
  })

  it('remembers what was eaten and how much, to offer it again', async () => {
    const person = await createPerson()
    expect(await search(person, '')).toEqual([])
    const id = newId()
    await as(person).put(`/api/v1/diary/${id}`, { kind: 'food', date: DAY, meal: 'dinner', foodId: RICE.id, grams: 180 })
    await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'food', date: DAY, meal: 'dinner', foodId: CHICKEN.id, grams: 120 })
    // The amount corrected: the same entry, the new amount.
    await as(person).put(`/api/v1/diary/${id}`, { kind: 'food', date: DAY, meal: 'dinner', foodId: RICE.id, grams: 200 })

    const recent = await search(person, '')
    expect(recent.map((food) => [food.id, food.lastGrams])).toEqual([
      [RICE.id, 200],
      [CHICKEN.id, 120]
    ])
    // A food eaten before comes first in a search, with the last amount.
    expect((await search(person, 'ryż'))[0]).toMatchObject({ id: RICE.id, lastGrams: 200 })
    expect((await dayOf(person)).entries).toHaveLength(2)
  })

  it('takes numbers typed in directly', async () => {
    const person = await createPerson()
    const saved = await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'quick', date: DAY, meal: 'snack', name: 'Obiad na mieście', kcal: 750, proteinG: 35, fatG: null, carbsG: null })
    expect(await saved.json()).toMatchObject({ entry: { kind: 'quick', foodId: null, name: 'Obiad na mieście', grams: null, kcal: 750, proteinG: 35, fatG: 0, carbsG: 0 } })
    expect((await dayOf(person)).totals).toMatchObject({ kcal: 750, proteinG: 35 })
  })

  it('keeps the numbers of an entry when the product changes or goes', async () => {
    const person = await createPerson()
    const foodId = newId()
    await as(person).put(`/api/v1/foods/${foodId}`, ownFood())
    await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'food', date: DAY, meal: 'breakfast', foodId, grams: 150 })

    await as(person).put(`/api/v1/foods/${foodId}`, ownFood({ kcal: 100, name: 'Skyr po zmianie receptury' }))
    await as(person).delete(`/api/v1/foods/${foodId}`)
    expect((await dayOf(person)).entries).toMatchObject([{ name: 'Skyr naturalny', kcal: 94.5, proteinG: 16.5 }])
  })

  it('gives the points back when a day is left empty, and moves them with an entry', async () => {
    const person = await createPerson()
    const id = newId()
    const entry = { kind: 'food', date: DAY, meal: 'lunch', foodId: CHICKEN.id, grams: 100 }
    await as(person).put(`/api/v1/diary/${id}`, entry)
    await as(person).put(`/api/v1/diary/${id}`, { ...entry, date: NEXT_DAY })
    expect((await dayOf(person)).entries).toEqual([])
    expect((await dayOf(person, NEXT_DAY)).entries).toHaveLength(1)
    expect(await nutritionXp(person)).toBe(10)

    expect((await as(person).delete(`/api/v1/diary/${id}`)).status).toBe(200)
    expect(await nutritionXp(person)).toBe(0)
    expect((await dayOf(person, NEXT_DAY)).totals.kcal).toBe(0)
    // A device that did not hear about the removal cannot bring the entry back.
    expect((await as(person).put(`/api/v1/diary/${id}`, entry)).status).toBe(409)
    expect((await as(person).delete(`/api/v1/diary/${id}`)).status).toBe(200)
  })

  it('refuses what cannot be right', async () => {
    const person = await createPerson()
    const other = await createPerson()
    const theirs = newId()
    await as(other).put(`/api/v1/foods/${theirs}`, ownFood())
    const entry = { kind: 'food', date: DAY, meal: 'lunch', foodId: CHICKEN.id, grams: 100 }
    expect((await as(person).put(`/api/v1/diary/${newId()}`, { ...entry, foodId: newId() })).status).toBe(422)
    expect((await as(person).put(`/api/v1/diary/${newId()}`, { ...entry, foodId: theirs })).status).toBe(422)
    expect((await as(person).put(`/api/v1/diary/${newId()}`, { ...entry, grams: 0 })).status).toBe(422)
    expect((await as(person).put(`/api/v1/diary/${newId()}`, { ...entry, meal: 'brunch' })).status).toBe(422)
    expect((await as(person).put(`/api/v1/diary/${newId()}`, { ...entry, date: '2999-01-01' })).status).toBe(422)
    expect((await dayOf(person)).entries).toEqual([])
  })
})

describe('daily targets', () => {
  const targets = { kcal: 2300, proteinG: 144, fatG: 70, carbsG: 270, fiberG: 32, method: null }
  const method = { sex: 'male', ageYears: 30, heightCm: 180, weightKg: 80, activity: 'moderate', goal: 'lose', ratePercent: 0.5, proteinPerKg: 1.8 }

  it('apply from the day they were set, and earlier days keep theirs', async () => {
    const person = await createPerson()
    expect(await (await as(person).get(`/api/v1/nutrition/targets?date=${DAY}`)).json()).toEqual({ targets: null })

    const saved = await as(person).put('/api/v1/nutrition/targets', { ...targets, method, effectiveFrom: DAY })
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ ...targets, method, effectiveFrom: DAY })
    await as(person).put('/api/v1/nutrition/targets', { ...targets, kcal: 2500, effectiveFrom: NEXT_DAY })

    const on = async (date: string) => ((await (await as(person).get(`/api/v1/nutrition/targets?date=${date}`)).json()) as { targets: { kcal: number } | null }).targets?.kcal ?? null
    expect(await on('2026-06-09')).toBeNull()
    expect(await on(DAY)).toBe(2300)
    expect(await on(NEXT_DAY)).toBe(2500)
    expect(await on('2026-07-01')).toBe(2500)
    // A day of the diary comes with the targets it was lived under.
    expect((await dayOf(person)).targets).toMatchObject({ kcal: 2300, effectiveFrom: DAY })
    expect((await dayOf(person, '2026-06-09')).targets).toBeNull()

    // Set again for the same day: replaced.
    await as(person).put('/api/v1/nutrition/targets', { ...targets, kcal: 2400, effectiveFrom: DAY })
    expect(await on(DAY)).toBe(2400)
  })

  it('refuse numbers nobody should be given, and days to come', async () => {
    const person = await createPerson()
    expect((await as(person).put('/api/v1/nutrition/targets', { ...targets, kcal: 600, effectiveFrom: DAY })).status).toBe(422)
    expect((await as(person).put('/api/v1/nutrition/targets', { ...targets, effectiveFrom: '2999-01-01' })).status).toBe(422)
    expect((await as(person).put('/api/v1/nutrition/targets', { ...targets, method: { ...method, ratePercent: 2 }, effectiveFrom: DAY })).status).toBe(422)
  })
})

describe('vitamins and minerals', () => {
  type Report = { days: number, coverage: number, nutrients: { key: string, average: number, reference: number, from: { name: string, amount: number }[], richIn: { name: string }[] }[] }
  const report = async (who: Person, date: string, days = '7') => (await (await as(who).get(`/api/v1/nutrition/nutrients?date=${date}&days=${days}`)).json()) as Report

  it('are averaged over the days with a diary, and said to be partial when part of the food is unknown', async () => {
    const person = await createPerson()
    expect(await report(person, '2026-06-10')).toMatchObject({ days: 0, coverage: 0, nutrients: [] })

    const { items } = (await (await as(person).get(`/api/v1/foods?q=${encodeURIComponent('papryka czerwona')}`)).json()) as { items: { id: string, namePl: string | null, nutrients: Record<string, number>, kcal: number }[] }
    const pepper = items.find((food) => food.nutrients.vit_c)!
    const eat = (date: string, grams: number) => as(person).put(`/api/v1/diary/${newId()}`, { kind: 'food', date, meal: 'lunch', foodId: pepper.id, grams })
    await eat('2026-06-09', 100)
    await eat('2026-06-10', 300)
    // Outside the week: not counted.
    await eat('2026-06-01', 500)
    const week = await report(person, '2026-06-10')
    const vitaminC = week.nutrients.find((nutrient) => nutrient.key === 'vit_c')!
    expect(week).toMatchObject({ days: 2, coverage: 1 })
    expect(vitaminC.average).toBeCloseTo(pepper.nutrients.vit_c! * 2, 0)
    expect(vitaminC.from).toMatchObject([{ name: pepper.namePl }])
    // Plenty of it: no ideas needed. B12 is not in any pepper: the ideas are foods people eat by the plate.
    expect(vitaminC.richIn).toEqual([])
    const b12 = week.nutrients.find((nutrient) => nutrient.key === 'b12')!
    expect(b12).toMatchObject({ average: 0, reference: 4, from: [] })
    expect(b12.richIn).toHaveLength(4)
    // Compared by the helping: seeds and nuts by the handful, nothing dry or ground.
    const ideas = week.nutrients.flatMap((nutrient) => nutrient.richIn as { name: string, grams: number }[])
    expect(ideas.filter((food) => /orzech|nasion|chia/i.test(food.name) && food.grams !== 30)).toEqual([])
    expect(ideas.filter((food) => /^mąka|such[ay]|koncentrat/i.test(food.name))).toEqual([])

    await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'quick', date: '2026-06-10', meal: 'dinner', name: 'Obiad u mamy', kcal: 900, proteinG: null, fatG: null, carbsG: null })
    expect((await report(person, '2026-06-10')).coverage).toBeLessThan(0.2)
    expect((await report(person, '2026-06-10', '28')).days).toBe(3)
  })

  it('follow the person where the reference does', async () => {
    const person = await createPerson()
    await as(person).put('/api/v1/me/profile', { displayName: 'A', locale: 'pl', timeZone: 'Europe/Warsaw', dayStartHour: 3, sex: 'male', birthDate: '1990-01-01', heightCm: 180 })
    await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'quick', date: '2026-06-10', meal: 'dinner', name: 'Obiad', kcal: 2000, proteinG: null, fatG: null, carbsG: null })
    const { nutrients } = await report(person, '2026-06-10')
    expect(Object.fromEntries(nutrients.map((nutrient) => [nutrient.key, nutrient.reference]))).toMatchObject({ fe: 11, vit_c: 110, zn: 11.7, b1: 0.84 })
  })
})

describe('recipes', () => {
  type SavedRecipe = { id: string, ready: boolean, servings: number, minutes: number | null, ingredients: { foodId: string, name: string, grams: number, measure: unknown, category: string | null }[], steps: { text: string, timerMin: number | null }[], food: { id: string, source: string, kcal: number, servingG: number, nutrients: Record<string, number> } }
  const find = async (who: Person, name: string) => ((await (await as(who).get(`/api/v1/foods?q=${encodeURIComponent(name)}`)).json()) as { items: { id: string, name: string, namePl: string | null, kcal: number, nutrients: Record<string, number> }[] }).items

  it('become a food with the values of their ingredients, searched and logged like any other', async () => {
    const person = await createPerson()
    const [rice] = await find(person, 'ryż biały gotowany')
    const [egg] = await find(person, 'jajko na twardo')
    const id = newId()
    const recipe = { name: 'Ryż z jajkiem', ingredients: [{ foodId: rice!.id, grams: 200, measure: null }, { foodId: egg!.id, grams: 100, measure: { count: 2, unit: 'piece' } }], steps: [], minutes: null, cookedG: null, servings: 2 }
    const saved = (await (await as(person).put(`/api/v1/recipes/${id}`, recipe)).json()) as SavedRecipe
    expect(saved).toMatchObject({ id, servings: 2, ingredients: [{ name: 'Ryż biały, gotowany' }, { name: 'Jajko na twardo' }], food: { id, source: 'recipe', servingG: 150 } })
    expect(saved.food.kcal).toBeCloseTo((2 * rice!.kcal + egg!.kcal) / 3, 0)
    expect(saved.food.nutrients.b12).toBeGreaterThan(0)

    expect((await find(person, 'ryz z jajkiem'))[0]).toMatchObject({ id })
    const entry = (await (await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'food', date: '2026-06-10', meal: 'lunch', foodId: id, grams: 150 })).json()) as { entry: { kcal: number } }
    expect(entry.entry.kcal).toBeCloseTo(saved.food.kcal * 1.5, 0)

    // Weighed after cooking, the same dish is denser; what was eaten before keeps its numbers.
    const denser = (await (await as(person).put(`/api/v1/recipes/${id}`, { ...recipe, cookedG: 250 })).json()) as SavedRecipe
    expect(denser.food.kcal).toBeGreaterThan(saved.food.kcal)
    expect(await (await as(person).get('/api/v1/nutrition/days/2026-06-10')).json()).toMatchObject({ entries: [{ kcal: entry.entry.kcal }] })

    await as(person).delete(`/api/v1/foods/${id}`)
    expect(await (await as(person).get('/api/v1/recipes')).json()).toEqual({ items: [] })
  })

  it('refuse what cannot be cooked', async () => {
    const person = await createPerson()
    const [rice] = await find(person, 'ryż biały gotowany')
    const id = newId()
    const recipe = (foodId: string) => ({ name: 'Danie', ingredients: [{ foodId, grams: 100, measure: null }], steps: [], minutes: null, cookedG: null, servings: 1 })
    expect((await as(person).put(`/api/v1/recipes/${id}`, recipe(id))).status).toBe(422)
    expect((await as(person).put(`/api/v1/recipes/${id}`, recipe(newId()))).status).toBe(422)
    expect((await as(person).put(`/api/v1/recipes/${rice!.id}`, recipe(rice!.id))).status).toBe(404)
    expect((await as(person).put(`/api/v1/recipes/${id}`, recipe(rice!.id))).status).toBe(200)
    // Its numbers follow from the ingredients and are not typed over.
    const label = { name: 'Danie', brand: null, kcal: 1, proteinG: 0, fatG: 0, carbsG: 0, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingLabel: null, servingG: null }
    expect((await as(person).put(`/api/v1/foods/${id}`, label)).status).toBe(409)
    // Somebody else's product is no ingredient.
    const other = await createPerson()
    expect((await as(other).put(`/api/v1/recipes/${newId()}`, recipe(id))).status).toBe(422)
    expect((await as(other).put(`/api/v1/recipes/${id}`, recipe(rice!.id))).status).toBe(404)
  })
})

describe('how a dish is made', () => {
  const recipe = (extra: Record<string, unknown> = {}) => ({ name: 'Ryż z kurczakiem', ingredients: [{ foodId: RICE.id, grams: 300, measure: null }, { foodId: CHICKEN.id, grams: 200, measure: { count: 1, unit: 'piece' } }], steps: [{ text: ' Pokrój kurczaka. ', timerMin: null }, { text: 'Smaż.', timerMin: 8 }], minutes: 20, cookedG: null, servings: 2, ...extra })

  it('is kept in order, with the waiting times and the measures', async () => {
    const person = await createPerson()
    const id = newId()
    expect((await as(person).put(`/api/v1/recipes/${id}`, recipe())).status).toBe(200)
    const read = await (await as(person).get(`/api/v1/recipes/${id}`)).json()
    expect(read).toMatchObject({
      id,
      ready: false,
      minutes: 20,
      steps: [{ text: 'Pokrój kurczaka.', timerMin: null }, { text: 'Smaż.', timerMin: 8 }],
      ingredients: [{ name: 'Ryż biały, gotowany', category: 'grains', measure: null }, { category: 'poultry', measure: { count: 1, unit: 'piece' } }]
    })
    expect(await (await as(person).get('/api/v1/recipes')).json()).toEqual({ items: [read] })

    // Saved again in another order: what was sent last is what there is.
    await as(person).put(`/api/v1/recipes/${id}`, recipe({ steps: [{ text: 'Smaż.', timerMin: 8 }], minutes: null }))
    expect(await (await as(person).get(`/api/v1/recipes/${id}`)).json()).toMatchObject({ minutes: null, steps: [{ text: 'Smaż.' }] })
    await as(person).delete(`/api/v1/foods/${id}`)
    expect((await as(person).get(`/api/v1/recipes/${id}`)).status).toBe(404)
  })

  it('says of which values it has more than it can count, where an ingredient does not say', async () => {
    const person = await createPerson()
    const sauce = newId()
    expect((await as(person).put(`/api/v1/foods/${sauce}`, ownFood({ name: 'Sos', carbsG: 12, sugarsG: 8, fatG: 5, satFatG: 1, fiberG: null, saltG: null }))).status).toBe(200)
    const partly = async (...ingredients: [foodId: string, grams: number][]) => {
      const saved = await as(person).put(`/api/v1/recipes/${newId()}`, recipe({ ingredients: ingredients.map(([foodId, grams]) => ({ foodId, grams, measure: null })) }))
      return ((await saved.json()) as { atLeast: string[] }).atLeast
    }
    expect(await partly([RICE.id, 300], [sauce, 100])).toEqual(['fiberG', 'saltG'])
    // In a spoon of it there is too little of anything to have much fibre, but nobody knows how salty it is.
    expect(await partly([RICE.id, 300], [sauce, 10])).toEqual(['saltG'])
    // Of what none of them says there is nothing to have more of.
    expect(await partly([sauce, 100])).toEqual([])
    expect(await partly([RICE.id, 300], [CHICKEN.id, 200])).toEqual([])
  })

  it('reads a recipe saved before there were steps and measures', async () => {
    const person = await createPerson()
    const id = newId()
    await as(person).put(`/api/v1/recipes/${id}`, recipe())
    await db.execute(sql`update recipes set ingredients = ${JSON.stringify([{ foodId: RICE.id, name: 'Ryż', grams: 300 }])}::jsonb, steps = default where id = ${id}`)
    expect(await (await as(person).get(`/api/v1/recipes/${id}`)).json()).toMatchObject({ steps: [], ingredients: [{ name: 'Ryż', grams: 300, measure: null }] })
  })

  it('refuses an empty step and a wait of no length', async () => {
    const person = await createPerson()
    for (const step of [{ text: '  ', timerMin: null }, { text: 'Czekaj.', timerMin: 0 }]) expect((await as(person).put(`/api/v1/recipes/${newId()}`, recipe({ steps: [step] }))).status).toBe(422)
    expect((await as(person).put(`/api/v1/recipes/${newId()}`, recipe({ ingredients: [{ foodId: RICE.id, grams: 100, measure: { count: 1, unit: 'wiadro' } }] }))).status).toBe(422)
  })
})

describe('ready-made recipes', () => {
  type Ready = { id: string, name: string, minutes: number, servings: number, meals: string[], meatless: boolean, ingredients: string[], portionG: number, kcal: number, proteinG: number }
  const ready = async (who: Person) => ((await (await as(who).get('/api/v1/recipes/ready')).json()) as { items: Ready[] }).items
  const byNdb = new Map(catalog.foods.map((food) => [food.ndb, food]))

  it('are written so that somebody could cook them', () => {
    const all = recipeCatalog()
    expect(all.length).toBeGreaterThanOrEqual(40)
    expect(new Set(all.map(catalogRecipeId)).size).toBe(all.length)
    expect(new Set(all.map((entry) => entry.name)).size).toBe(all.length)
    for (const entry of all) {
      const eaten = entry.ingredients.map(({ ndb }) => byNdb.get(ndb))
      // Every ingredient is in the catalogue and has a Polish name.
      expect(eaten.filter((food) => !food?.namePl), entry.name).toEqual([])
      expect(new Set(entry.ingredients.map(({ ndb }) => ndb)).size, entry.name).toBe(entry.ingredients.length)
      // Fibre, sugars, saturated fat and salt are known of all that goes in.
      expect(saidInPart(entry.ingredients.map(({ ndb, grams }) => ({ food: byNdb.get(ndb)!, grams })), weightOf(entry)), entry.name).toEqual([])
      expect(entry.steps.length, entry.name).toBeGreaterThanOrEqual(3)
      expect(entry.meals.length, entry.name).toBeGreaterThan(0)
      // A dish takes at least as long as its longest wait.
      expect(Math.max(0, ...entry.steps.map((step) => step.timerMin ?? 0)), entry.name).toBeLessThanOrEqual(entry.minutes)
      const meat = eaten.some((food) => ['poultry', 'beef', 'pork', 'lamb_game', 'sausages', 'fish'].includes(food?.category ?? '') || food?.namePl?.startsWith('Bulion'))
      expect(entry.meatless, entry.name).toBe(!meat)
      // Amounts follow the number of portions; a number in a step would not.
      for (const { text } of entry.steps) expect(text, entry.name).not.toMatch(/\d+ ?(g|ml|dag|kg|łyż\S*|szklan\S*)(?![\p{L}])/u)
    }
  })

  it('have their numbers from their ingredients, and a portion of a sensible size', async () => {
    const person = await createPerson()
    const items = await ready(person)
    expect(items).toHaveLength(recipeCatalog().length)
    for (const item of items) {
      expect(item.kcal, item.name).toBeGreaterThan(100)
      expect(item.kcal, item.name).toBeLessThan(900)
      expect(item.portionG, item.name).toBeLessThan(700)
    }
    const curry = items.find((item) => item.name === 'Curry z kurczakiem i ryżem')!
    expect(curry).toMatchObject({ servings: 4, meals: ['lunch'], meatless: false })
    const full = (await (await as(person).get(`/api/v1/recipes/${curry.id}`)).json()) as { ready: boolean, ingredients: { grams: number, foodId: string }[], steps: unknown[], food: { custom: boolean } }
    expect(full).toMatchObject({ ready: true, food: { custom: false, source: 'recipe' } })
    const energy = full.ingredients.reduce((sum, { foodId, grams }) => sum + (catalog.foods.find((food) => catalogFoodId(food) === foodId)!.kcal * grams) / 100, 0)
    expect(curry.kcal * 4).toBeCloseTo(energy, -1)
  })

  it('can be loaded again without changing a row', async () => {
    const state = async () => (await db.execute<{ n: number, dishes: string, latest: string }>(sql`select count(*)::int as n, max(f.updated_at)::text as dishes, max(r.updated_at)::text as latest from recipes r join foods f on f.id = r.id where r.user_id is null`)).rows[0]
    const before = await state()
    expect(before?.n).toBe(recipeCatalog().length)
    await db.transaction((tx) => seedRecipeCatalog(tx))
    expect(await state()).toEqual(before)
  })

  it('are found and logged like any food, and copied into one of one\'s own, never changed', async () => {
    const person = await createPerson()
    const [item] = (await ready(person)).filter((entry) => entry.name === 'Szakszuka z fetą')
    expect((await search(person, 'szakszuka'))[0]).toMatchObject({ id: item!.id, custom: false })
    const logged = (await (await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'food', date: DAY, meal: 'breakfast', foodId: item!.id, grams: item!.portionG })).json()) as { entry: { kcal: number } }
    expect(logged.entry.kcal).toBeCloseTo(item!.kcal, 0)

    type Full = { name: string, ingredients: { foodId: string, grams: number, measure: unknown }[], steps: unknown[], minutes: number, cookedG: number, servings: number }
    const full = (await (await as(person).get(`/api/v1/recipes/${item!.id}`)).json()) as Full
    const copy = { name: 'Moja szakszuka', ingredients: full.ingredients.map(({ foodId, grams, measure }) => ({ foodId, grams, measure })), steps: full.steps, minutes: full.minutes, cookedG: full.cookedG, servings: full.servings }
    expect((await as(person).put(`/api/v1/recipes/${item!.id}`, copy)).status).toBe(404)
    expect((await as(person).put(`/api/v1/foods/${item!.id}`, ownFood())).status).toBe(404)
    await as(person).delete(`/api/v1/foods/${item!.id}`)
    expect(await (await as(person).get(`/api/v1/recipes/${item!.id}`)).json()).toEqual(full)

    const own = await (await as(person).put(`/api/v1/recipes/${newId()}`, copy)).json()
    expect(own).toMatchObject({ ready: false, name: 'Moja szakszuka', food: { custom: true } })
    expect(await (await as(person).get('/api/v1/recipes')).json()).toEqual({ items: [own] })
  })

  it('are not part of the data a person takes away', async () => {
    const person = await createPerson()
    const data = (await (await as(person).get('/api/v1/me/export')).json()) as { tables: Record<string, unknown[]> }
    expect(data.tables.recipes).toEqual([])
    expect(data.tables.shopping_items).toEqual([])
  })
})

describe('the score of a dish', () => {
  type Score = { value: number, basis: string, raises: string[], lowers: string[], industrial: string[], raisedBy: string[], loweredBy: string[], leftOut: string[] }
  type Scored = { id: string, score: Score | null }
  const BROCCOLI = inCatalog('11090')
  const LINES = [{ foodId: RICE.id, grams: 300 }, { foodId: CHICKEN.id, grams: 200 }, { foodId: BROCCOLI.id, grams: 300 }]
  const recipe = (name: string, ingredients: { foodId: string, grams: number }[], cookedG: number | null = null) => ({ name, ingredients: ingredients.map((line) => ({ ...line, measure: null })), steps: [], minutes: null, cookedG, servings: 2 })
  const save = async (who: Person, body: ReturnType<typeof recipe>, id = newId()) => (await (await as(who).put(`/api/v1/recipes/${id}`, body)).json()) as Scored
  const ask = (who: Person | null, ingredients: unknown) => as(who).post('/api/v1/recipes/score', { ingredients })
  const asked = async (who: Person, ingredients: unknown) => ((await (await ask(who, ingredients)).json()) as { score: Score | null }).score

  it('comes with a recipe wherever it is read, and is the same before the recipe is saved', async () => {
    const person = await createPerson()
    const saved = await save(person, recipe('Ryż z kurczakiem i brokułami', LINES))
    expect(saved.score).toMatchObject({ basis: 'counted', industrial: [], leftOut: [], raisedBy: ['Brokuły, surowe', 'Pierś z kurczaka bez skóry, surowa'], loweredBy: ['Ryż biały, gotowany'] })
    expect(saved.score!.value).toBeGreaterThan(50)
    expect(saved.score!.value).toBeLessThan(100)
    expect(((await (await as(person).get(`/api/v1/recipes/${saved.id}`)).json()) as Scored).score).toEqual(saved.score)
    expect(((await (await as(person).get('/api/v1/recipes')).json()) as { items: Scored[] }).items.map(({ score }) => score)).toEqual([saved.score])

    // The form asks as the ingredients are picked. Asking saves nothing.
    expect(await asked(person, LINES)).toEqual(saved.score)
    expect(((await (await as(person).get('/api/v1/recipes')).json()) as { items: Scored[] }).items).toHaveLength(1)
    // More rice, and it is another dish.
    expect((await asked(person, [{ ...LINES[0], grams: 900 }, ...LINES.slice(1)]))!.value).toBeLessThan(saved.score!.value)
  })

  it('reads a dish that goes into a dish as what that one is made of', async () => {
    const person = await createPerson()
    const base = await save(person, recipe('Ryż z kurczakiem', LINES.slice(0, 2)))
    const inOne = await save(person, recipe('Obiad od zera', LINES))
    // All of it, and half of it with half of the rest.
    const whole = await save(person, recipe('Obiad', [{ foodId: base.id, grams: 500 }, LINES[2]!]))
    expect(whole.score).toMatchObject({ value: inOne.score!.value, raises: inOne.score!.raises, lowers: inOne.score!.lowers, loweredBy: ['Ryż z kurczakiem'] })
    expect((await asked(person, [{ foodId: base.id, grams: 250 }, { ...LINES[2], grams: 150 }]))!.value).toBe(inOne.score!.value)
    // Weighed after cooking, 400 g of it is all of it.
    await save(person, recipe('Ryż z kurczakiem', LINES.slice(0, 2), 400), base.id)
    expect((await asked(person, [{ foodId: base.id, grams: 400 }, LINES[2]]))!.value).toBe(inOne.score!.value)
  })

  it('leaves out a product nobody knows enough of and says which, or has no score', async () => {
    const person = await createPerson()
    const bar = newId()
    expect((await as(person).put(`/api/v1/foods/${bar}`, ownFood({ name: 'Baton Mocy', brand: null, kcal: 450, proteinG: 20, fatG: 18, carbsG: 50, sugarsG: 30 }))).status).toBe(200)
    const whole = await asked(person, LINES)
    expect(await asked(person, [...LINES, { foodId: bar, grams: 30 }])).toMatchObject({ value: whole!.value, basis: 'estimated', leftOut: ['Baton Mocy'] })
    expect(await asked(person, [...LINES, { foodId: bar, grams: 300 }])).toBeNull()
    expect(await asked(person, [{ foodId: bar, grams: 60 }])).toBeNull()
    const saved = await save(person, recipe('Batony', [{ foodId: bar, grams: 60 }]))
    expect(saved.score).toBeNull()
    // A product that is all its name says is known by it.
    const lentils = newId()
    await as(person).put(`/api/v1/foods/${lentils}`, ownFood({ name: 'Soczewica czerwona', brand: null, kcal: 350, proteinG: 24, fatG: 1.5, carbsG: 50, fiberG: 11, sugarsG: 1 }))
    expect(await asked(person, [{ foodId: lentils, grams: 100 }])).toMatchObject({ basis: 'counted', leftOut: [] })
  })

  it('is not counted for a food that is not there, a dish of nothing, or without a session', async () => {
    const person = await createPerson()
    expect((await ask(person, [...LINES, { foodId: newId(), grams: 100 }])).status).toBe(422)
    expect((await ask(person, [])).status).toBe(422)
    expect((await ask(person, [{ foodId: RICE.id, grams: 0 }])).status).toBe(422)
    expect((await ask(null, LINES)).status).toBe(401)
  })

  it('is there for every ready-made recipe, counted from all that goes into it', async () => {
    const person = await createPerson()
    const { items } = (await (await as(person).get('/api/v1/recipes/ready')).json()) as { items: (Scored & { name: string })[] }
    for (const { name, score } of items) {
      expect(score, name).toMatchObject({ basis: 'counted', leftOut: [], industrial: [] })
      expect(score!.value, name).toBeGreaterThanOrEqual(1)
      expect(score!.value, name).toBeLessThanOrEqual(100)
    }
    // They are not all alike, and a second reading gives the same.
    const values = items.map(({ score }) => score!.value)
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(40)
    expect(((await (await as(person).get('/api/v1/recipes/ready')).json()) as { items: Scored[] }).items).toEqual(items)
    const curry = items.find(({ name }) => name === 'Curry z kurczakiem i ryżem')!
    expect(((await (await as(person).get(`/api/v1/recipes/${curry.id}`)).json()) as Scored).score).toEqual(curry.score)
  })
})

describe('the energy a person really uses', () => {
  it('comes from four weeks of the diary and the scale, up to yesterday', async () => {
    const person = await createPerson()
    const TODAY = '2026-06-29'
    const day = (back: number) => new Date(Date.parse(TODAY) - back * 86_400_000).toISOString().slice(0, 10)
    expect(await (await as(person).get(`/api/v1/nutrition/expenditure?date=${TODAY}`)).json()).toEqual({ kcal: null, diaryDays: 0, weighings: 0, eatenKcal: null, perWeekKg: null })
    for (let back = 0; back <= 24; back++) await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'quick', date: day(back), meal: 'lunch', name: 'Dzień', kcal: back === 0 ? 100 : 2000, proteinG: null, fatG: null, carbsG: null })
    for (const back of [25, 21, 17, 13, 9, 5, 1]) await as(person).put(`/api/v1/measurements/weight/${day(back)}`, { value: Math.round((80 + (back / 7) * 0.5) * 100) / 100 })
    // Half a kilogram a week lighter: 550 kcal a day more than was eaten. Today, barely begun, is left out.
    expect(await (await as(person).get(`/api/v1/nutrition/expenditure?date=${TODAY}`)).json()).toEqual({ kcal: 2550, diaryDays: 24, weighings: 7, eatenKcal: 2000, perWeekKg: -0.5 })
  })
})
