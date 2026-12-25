import { type MealPlan, type MealPlanDayInput, type MealPlanIngredients, type MealPlanProposal, type MealPlanRating, type MealSlot, type ReadyRecipe, type Recipe, newId } from '@baseline/shared'
import { beforeAll, describe, expect, it } from 'vitest'
import { catalogFoodId, foodCatalog } from '../src/nutrition/catalog'
import { type Candidate, fillDays } from '../src/nutrition/plan-proposal'
import { planScore } from '../src/nutrition/plan-score'
import { type Person, as, createPerson } from './helpers'

const DAY = '2026-06-10'
const foodId = (ndb: string) => catalogFoodId(foodCatalog().foods.find((food) => food.ndb === ndb)!)
const [RICE, BROCCOLI] = [foodId('20445'), foodId('11090')]

const dish = (id: string, meal: MealSlot = 'lunch', portions = 1) => ({ id: newId(), meal, foodId: id, portions, grams: null })
const food = (id: string, grams: number, meal: MealSlot = 'lunch') => ({ id: newId(), meal, foodId: id, portions: null, grams })
const day = (...items: MealPlanDayInput['items']): MealPlanDayInput => ({ id: newId(), items })

const put = (who: Person, id: string, days: MealPlanDayInput[], rev = 1, name = 'Tydzień') => as(who).put(`/api/v1/meal-plans/${id}`, { rev, name, days })
const plansOf = async (who: Person) => ((await (await as(who).get('/api/v1/meal-plans')).json()) as { items: MealPlan[] }).items
const rate = async (who: Person, days: MealPlanDayInput[]) => (await (await as(who).post('/api/v1/meal-plans/rating', { date: DAY, days })).json()) as MealPlanRating
const propose = async (who: Person, days: MealPlanDayInput[], more: { meatless?: boolean, seed?: number } = {}) =>
  (await (await as(who).post('/api/v1/meal-plans/proposal', { date: DAY, days, meatless: false, seed: 1, ...more })).json()) as MealPlanProposal

let ready: ReadyRecipe[]
beforeAll(async () => {
  ready = ((await (await as(await createPerson()).get('/api/v1/recipes/ready')).json()) as { items: ReadyRecipe[] }).items
})

describe('the score of a plan', () => {
  const part = (id: string, kcal: number, value: number | null, estimated = false) => ({ foodId: id, name: id, kcal, score: value === null ? null : { value, estimated } })

  it('is the middle of the scores of what is in it, by energy', () => {
    expect(planScore([part('zupa', 300, 90), part('ciasto', 100, 10)])).toEqual({ value: 70, raisedBy: ['zupa'], loweredBy: ['ciasto'], leftOut: [], estimated: false })
    // Water weighs nothing, whatever it scores.
    expect(planScore([part('zupa', 300, 90), part('woda', 0, 10)])!.value).toBe(90)
  })

  it('is the same for the same days once more', () => {
    const days = [part('zupa', 300, 90), part('ciasto', 100, 10), part('chleb', 200, 45, true)]
    expect(planScore([...days, ...days, ...days])).toEqual(planScore(days))
  })

  it('leaves out what nobody knows enough of, and is none when that is much', () => {
    expect(planScore([part('zupa', 900, 80), part('coś', 100, null)])).toMatchObject({ value: 80, leftOut: ['coś'], estimated: true })
    // Less than a hundredth of the energy goes without a word.
    expect(planScore([part('zupa', 995, 80), part('szczypta', 5, null)])).toMatchObject({ leftOut: [], estimated: false })
    expect(planScore([part('zupa', 700, 80), part('coś', 300, null)])).toBeNull()
    expect(planScore([])).toBeNull()
  })
})

describe('meal plans', () => {
  it('are saved whole, and come back with what is in them', async () => {
    const person = await createPerson()
    const [soup] = ready
    const id = newId()
    const days = [day(dish(soup!.id, 'lunch', 2), food(RICE, 150)), day()]
    const saved = await put(person, id, days, 1, '  Na lato ')
    expect(saved.status).toBe(200)
    const [plan] = await plansOf(person)
    expect(await saved.json()).toEqual(plan)
    expect(plan).toMatchObject({ id, rev: 1, name: 'Na lato', days: [{ id: days[0]!.id, items: [{ name: soup!.name, portions: 2, grams: soup!.portionG * 2 }, { portions: null, grams: 150 }] }, { items: [] }] })
    expect(plan!.days[0]!.items[0]!.macros.kcal).toBeCloseTo(soup!.kcal * 2, 0)
    expect(plan!.score!.value).toBeGreaterThan(0)
  })

  it('take only a newer version, and do not come back once removed', async () => {
    const person = await createPerson()
    const id = newId()
    await put(person, id, [day()], 3, 'Nowsza')
    // A request that arrives late, or twice.
    for (const rev of [2, 3]) expect(await (await put(person, id, [day(), day()], rev, 'Starsza')).json()).toMatchObject({ rev: 3, name: 'Nowsza' })
    expect(await (await put(person, id, [day(), day()], 4, 'Najnowsza')).json()).toMatchObject({ rev: 4, name: 'Najnowsza' })
    for (let time = 0; time < 2; time++) expect((await as(person).delete(`/api/v1/meal-plans/${id}`)).status).toBe(200)
    expect(await plansOf(person)).toEqual([])
    expect((await put(person, id, [day()], 5)).status).toBe(409)
  })

  it('refuse what makes no sense', async () => {
    const person = await createPerson()
    const [item] = [food(RICE, 100)]
    for (const days of [[], Array.from({ length: 15 }, () => day()), [day(food(newId(), 100))], [day({ ...item!, portions: 1 })], [day({ ...item!, grams: null })]]) expect((await put(person, newId(), days)).status).toBe(422)
    expect((await put(person, newId(), [day()], 1, ' ')).status).toBe(422)
  })

  it('count a dish by its recipe as it is now, also once it was removed', async () => {
    const person = await createPerson()
    const [id, recipeId] = [newId(), newId()]
    const recipe = (grams: number) => ({ name: 'Ryż z brokułami', ingredients: [{ foodId: RICE, grams, measure: null }, { foodId: BROCCOLI, grams: 200, measure: null }], steps: [], minutes: null, cookedG: null, servings: 2 })
    await as(person).put(`/api/v1/recipes/${recipeId}`, recipe(200))
    await put(person, id, [day(dish(recipeId))])
    const [before] = await plansOf(person)
    await as(person).put(`/api/v1/recipes/${recipeId}`, recipe(600))
    const [after] = await plansOf(person)
    expect(after!.days[0]!.items[0]).toMatchObject({ portions: 1, grams: 400 })
    expect(after!.days[0]!.items[0]!.macros.kcal).toBeGreaterThan(before!.days[0]!.items[0]!.macros.kcal)
    await as(person).delete(`/api/v1/foods/${recipeId}`)
    expect((await plansOf(person))[0]).toEqual(after)
    expect((await put(person, id, [day(dish(recipeId, 'dinner'))], 2)).status).toBe(200)
  })
})

describe('the rating of days', () => {
  it('of one dish is the score of the dish, and of a product that of the product', async () => {
    const person = await createPerson()
    for (const recipe of ready.filter(({ score }) => score).slice(0, 5)) {
      const rating = await rate(person, [day(dish(recipe.id, 'lunch', 1.5))])
      expect(rating.score!.value, recipe.name).toBe(recipe.score!.value)
      expect(rating.days[0]!.score, recipe.name).toEqual(rating.score)
    }
    const { score } = (await (await as(person).post('/api/v1/recipes/score', { ingredients: [{ foodId: RICE, grams: 100 }] })).json()) as { score: { value: number } }
    expect((await rate(person, [day(food(RICE, 70))])).score!.value).toBe(score.value)
  })

  it('sets the days next to the targets and names the vitamins there are few of', async () => {
    const person = await createPerson()
    const without = await rate(person, [day(food(RICE, 200)), day()])
    expect(without).toMatchObject({ targets: null, days: [{ totals: { kcal: expect.any(Number) } }, { totals: { kcal: 0 }, score: null }] })
    const c = without.nutrients!.low.find(({ key }) => key === 'vit_c')!
    expect(c.amount).toBeLessThan(1)
    expect(c.richIn.length).toBeGreaterThan(0)
    // The average is over the days with something in them.
    expect(await rate(person, [day(food(RICE, 200)), day(food(RICE, 200))])).toMatchObject({ nutrients: without.nutrients })
    const green = (await rate(person, [day(food(RICE, 200), food(BROCCOLI, 300))])).nutrients!
    expect(green.low.map(({ key }) => key)).not.toContain('vit_c')
    expect(green.enough).toBeGreaterThan(without.nutrients!.enough)
    await as(person).put('/api/v1/nutrition/targets', { kcal: 2100, proteinG: 120, fatG: 70, carbsG: 240, fiberG: 30, method: null, effectiveFrom: DAY })
    expect((await rate(person, [day()]))).toMatchObject({ score: null, nutrients: null, targets: { kcal: 2100, proteinG: 120 } })
  })

  it('does not reach the diary: a day somebody has eaten has no score', async () => {
    const person = await createPerson()
    await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'food', date: DAY, meal: 'lunch', foodId: RICE, grams: 200 })
    expect(await (await as(person).get(`/api/v1/nutrition/days/${DAY}`)).text()).not.toContain('"score"')
  })
})

describe('the proposal', () => {
  const kcalOf = (proposal: MealPlanProposal) => proposal.days.map(({ items }) => items.reduce((sum, { macros }) => sum + macros.kcal, 0))

  it('fills the empty meals near the target, and leaves alone what is there', async () => {
    const person = await createPerson()
    await as(person).put('/api/v1/nutrition/targets', { kcal: 2400, proteinG: 130, fatG: 80, carbsG: 280, fiberG: 30, method: null, effectiveFrom: DAY })
    const lunch = ready.find(({ meals, kcal }) => meals.includes('lunch') && kcal > 500)!
    const days = [day(dish(lunch.id)), day(), day(...(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((meal) => food(RICE, 100, meal)))]
    const proposal = await propose(person, days)
    expect(proposal).toMatchObject({ kcal: 2400, ownTargets: true })
    // The last day is full, so there is nothing to add to it.
    expect(proposal.days.map(({ id }) => id)).toEqual([days[0]!.id, days[1]!.id])
    expect(proposal.days.map(({ items }) => items.map(({ meal }) => meal))).toEqual([['breakfast', 'dinner', 'snack'], ['breakfast', 'lunch', 'dinner', 'snack']])
    const [rest, whole] = kcalOf(proposal)
    expect(Math.abs(rest! + lunch.kcal - 2400) / 2400).toBeLessThan(0.1)
    expect(Math.abs(whole! - 2400) / 2400).toBeLessThan(0.1)
    expect(await plansOf(person)).toEqual([])
  })

  it('is the same for the same number, and another for another', async () => {
    const person = await createPerson()
    const days = [day(), day()]
    const names = async (seed: number) => (await propose(person, days, { seed })).days.flatMap(({ items }) => items.map(({ name, portions }) => `${name} ${portions}`))
    const first = await names(1)
    expect(await names(1)).toEqual(first)
    expect(await names(2)).not.toEqual(first)
    // Nobody set a target: the energy of an average adult, and the screen is told so.
    expect(await propose(person, days)).toMatchObject({ kcal: 2000, ownTargets: false })
  })

  it('keeps meat out when asked, and takes own recipes that are a meal', async () => {
    const person = await createPerson()
    const own = async (name: string, grams: number) => {
      const id = newId()
      await as(person).put(`/api/v1/recipes/${id}`, { name, ingredients: [{ foodId: RICE, grams, measure: null }, { foodId: BROCCOLI, grams, measure: null }], steps: [], minutes: null, cookedG: null, servings: 1 })
      return id
    }
    const [meal, sauce] = [await own('Mój obiad', 300), await own('Mój sos', 40)]
    const proposed = async (meatless: boolean) => {
      const all = await Promise.all(Array.from({ length: 6 }, (_, seed) => propose(person, Array.from({ length: 14 }, () => day()), { meatless, seed })))
      return new Set(all.flatMap(({ days }) => days.flatMap(({ items }) => items.map(({ foodId }) => foodId))))
    }
    const any = await proposed(false)
    expect(any.has(meal)).toBe(true)
    expect(any.has(sauce)).toBe(false)
    const meatless = new Set(ready.filter((recipe) => recipe.meatless).map(({ id }) => id))
    const without = await proposed(true)
    expect([...without].every((id) => meatless.has(id))).toBe(true)
  })

  it('comes near several targets with the recipes there are, day after day with other dishes', () => {
    const dishes = ready.map(({ id, meals, kcal, proteinG, score }): Candidate => ({ id, meals, kcal, proteinG, score: score?.value ?? null }))
    const byId = new Map(dishes.map((one) => [one.id, one]))
    for (const aim of [{ kcal: 1600, proteinG: 90 }, { kcal: 2000, proteinG: 120 }, { kcal: 2800, proteinG: 160 }, { kcal: 3500, proteinG: 180 }]) {
      const days = fillDays(Array.from({ length: 7 }, () => ({ kcal: 0, proteinG: 0, dishes: [], empty: ['breakfast', 'lunch', 'dinner', 'snack'] as const })), dishes, aim, 7)
      const sums = days.map((picked) => picked.reduce((sum, { id, portions }) => sum + byId.get(id)!.kcal * portions, 0))
      for (const kcal of sums) expect(Math.abs(kcal - aim.kcal) / aim.kcal, `${aim.kcal}: ${kcal}`).toBeLessThan(0.1)
      days.forEach((picked, at) => {
        const names = picked.map(({ id }) => id)
        expect(new Set(names).size).toBe(4)
        expect(days[at - 1]?.some(({ id }) => names.includes(id)) ?? false).toBe(false)
      })
    }
  })
})

describe('buying for a plan', () => {
  it('lists what goes into the dishes, with how much of the recipe is needed', async () => {
    const person = await createPerson()
    const id = ready.find(({ servings }) => servings === 2)!.id
    const recipe = (await (await as(person).get(`/api/v1/recipes/${id}`)).json()) as Recipe
    const days = [day(dish(id, 'lunch', 1), food(BROCCOLI, 200)), day(dish(id, 'dinner', 2)), day()]
    const { days: bought } = (await (await as(person).post('/api/v1/meal-plans/ingredients', { date: DAY, days })).json()) as MealPlanIngredients
    const lines = recipe.ingredients.map(({ foodId, name, category, grams, measure }) => ({ foodId, name, category, grams, measure }))
    expect(bought.map(({ id }) => id)).toEqual(days.map(({ id }) => id))
    expect(bought[0]!.lines).toEqual([...lines.map((line) => ({ ...line, factor: 0.5 })), { foodId: BROCCOLI, name: 'Brokuły, surowe', category: 'vegetables', grams: 200, measure: null, factor: 1 }])
    expect(bought[1]!.lines).toEqual(lines.map((line) => ({ ...line, factor: 1 })))
    expect(bought[2]!.lines).toEqual([])
  })
})
