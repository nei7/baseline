/** New recipes out of picked products, composed by a stand-in for the Claude API. */
import Anthropic from '@anthropic-ai/sdk'
import { type FoodInput, type RecipeIdea, type RecipeIdeasInput, newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { replaceClaude } from '../src/assistant/claude'
import { db } from '../src/db/client'
import { assistantUsage, foods } from '../src/db/schema'
import { type Person, as, createPerson } from './helpers'
import { type Block, type Reply, type SentRequest, respond, text } from './setup/claude'

let requests: SentRequest[] = []
/** What the model answers, given the numbers of the foods it was told. */
let script: ((numberOf: (name: string) => number) => Reply)[] = []

const listed = (request: SentRequest) => String((request.system as Block[])[1]!.text)

beforeEach(() => {
  requests = []
  script = []
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  const stand: typeof fetch = async (_, init) => {
    const request = JSON.parse(String(init?.body)) as SentRequest
    requests.push(request)
    const step = script.shift()
    if (!step) throw new Error('the script has no answer left')
    const numbers = new Map([...listed(request).matchAll(/^(\d+)\. (.+)$/gm)].map(([, number, name]) => [name, Number(number)]))
    return respond(request, step((name) => numbers.get(name) ?? expect.fail(`${name} is not on the list`)))
  }
  replaceClaude(new Anthropic({ apiKey: 'stand-in', fetch: stand, maxRetries: 0 }))
})
afterEach(() => {
  expect(script, 'answers the model was never asked for').toEqual([])
  replaceClaude(null)
  vi.restoreAllMocks()
})

const PASTA = 'Makaron świderki 500 g (Lubella)'
const ask = (who: Person, input: Partial<RecipeIdeasInput> = {}) => as(who).post('/api/v1/recipes/ideas', { products: [{ name: PASTA, foodId: null }, { name: 'papryka czerwona', foodId: null }], servings: 2, without: [], ...input })
const ideasOf = async (response: Response) => ((await response.json()) as { items: RecipeIdea[] }).items
const answer = (...recipes: unknown[]): Reply => ({ content: [text(JSON.stringify({ recipes }))] })

const step = (words: string, timerMin: number | null = null) => ({ text: words, timerMin })
const pasta = (numberOf: (name: string) => number, more: Record<string, unknown> = {}) => ({
  name: 'Makaron z papryką',
  minutes: 25,
  ingredients: [
    { food: numberOf('Makaron spaghetti, suchy'), product: 1, grams: 200, measure: null },
    { food: numberOf('Papryka czerwona, surowa'), product: 2, grams: 300, measure: { count: 2, unit: 'piece' } },
    { food: numberOf('Oliwa z oliwek'), product: null, grams: 20, measure: { count: 2, unit: 'tbsp' } }
  ],
  steps: [step('Ugotuj makaron w osolonej wodzie.', 10), step('Podsmaż paprykę na oliwie i wymieszaj z makaronem.')],
  ...more
})
const catalogue = async (name: string) => (await db.select().from(foods).where(eq(foods.namePl, name)))[0]!
const spent = async (who: Person) => (await db.select().from(assistantUsage).where(eq(assistantUsage.userId, who.id))).map(({ feature, costMicroUsd }) => ({ feature, costMicroUsd }))

describe('recipes out of picked products', () => {
  it('are made of foods of the app, with a portion the app worked out, and nothing is saved', async () => {
    const person = await createPerson()
    script = [(numberOf) => answer(pasta(numberOf))]
    const response = await ask(person)
    expect(response.status).toBe(200)
    const [idea, ...others] = await ideasOf(response)
    expect(others).toEqual([])
    const [noodles, pepper, oil] = await Promise.all(['Makaron spaghetti, suchy', 'Papryka czerwona, surowa', 'Oliwa z oliwek'].map(catalogue))
    expect(idea).toMatchObject({
      name: 'Makaron z papryką',
      minutes: 25,
      servings: 2,
      ingredients: [
        { foodId: noodles!.id, name: 'Makaron spaghetti, suchy', category: 'grains', grams: 200, measure: null, product: PASTA },
        { foodId: pepper!.id, grams: 300, measure: { count: 2, unit: 'piece' }, product: 'papryka czerwona' },
        { foodId: oil!.id, grams: 20, product: null }
      ],
      steps: [{ text: 'Ugotuj makaron w osolonej wodzie.', timerMin: 10 }, { timerMin: null }]
    })
    expect(idea!.portion.kcal).toBeCloseTo((noodles!.kcal * 200 + pepper!.kcal * 300 + oil!.kcal * 20) / 100 / 2, -1)
    expect(await (await as(person).get('/api/v1/recipes')).json()).toEqual({ items: [] })
    expect(await spent(person)).toEqual([{ feature: 'recipes', costMicroUsd: 1300 }])
  })

  it('are asked for with names and numbers, and nothing about the person', async () => {
    const person = await createPerson()
    script = [() => answer(), () => answer()]
    expect(await ideasOf(await ask(person, { servings: 3 }))).toEqual([])
    await ask(person, { without: ['Makaron z papryką', 'Leczo'] })
    const [first, second] = requests
    expect(first!.messages).toEqual([{ role: 'user', content: `Picked products:\n1. ${PASTA}\n2. papryka czerwona\n\nPortions: 3` }])
    expect(second!.messages[0]!.content).toContain('Proposed already, so compose others:\n1. Makaron z papryką\n2. Leczo')
    // The list is the same every time, so the second question reads it from the cache.
    expect(second!.system).toEqual(first!.system)
    expect((first!.system as Block[])[1]).toMatchObject({ cache_control: { type: 'ephemeral' } })
    expect(listed(first!).split('\n').length).toBeGreaterThan(400)
    for (const secret of [person.id, person.email, person.name]) expect(JSON.stringify(requests)).not.toContain(secret)
  })

  it('count what the very product has, when the app knows it', async () => {
    const person = await createPerson()
    const food: FoodInput = { name: 'Makaron z soczewicy', brand: null, kcal: 330, proteinG: 25, fatG: 2, carbsG: 50, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingLabel: null, servingG: null }
    const own = newId()
    expect((await as(person).put(`/api/v1/foods/${own}`, food)).status).toBe(200)
    script = [(numberOf) => answer(pasta(numberOf)), (numberOf) => answer(pasta(numberOf))]

    const [mine] = await ideasOf(await ask(person, { products: [{ name: 'Makaron z soczewicy', foodId: own }, { name: 'papryka', foodId: null }] }))
    expect(mine!.ingredients[0]).toMatchObject({ foodId: own, name: 'Makaron z soczewicy', product: 'Makaron z soczewicy' })
    expect(mine!.portion.proteinG).toBeGreaterThan(25)

    // A product that is gone in the meantime counts as what it is called.
    expect((await as(person).delete(`/api/v1/foods/${own}`)).status).toBe(200)
    const [gone] = await ideasOf(await ask(person, { products: [{ name: 'Makaron z soczewicy', foodId: own }, { name: 'papryka', foodId: null }] }))
    expect(gone!.ingredients[0]).toMatchObject({ foodId: (await catalogue('Makaron spaghetti, suchy')).id, name: 'Makaron spaghetti, suchy' })
  })

  it('that name a food nobody knows, or cannot be made as they stand, are left out', async () => {
    const person = await createPerson()
    const one = (food: number, more: Record<string, unknown> = {}) => [{ food, product: null, grams: 100, measure: null, ...more }]
    script = [
      (numberOf) => {
        const pepper = numberOf('Papryka czerwona, surowa')
        return answer(
          pasta(numberOf, { ingredients: one(99_999) }),
          pasta(numberOf, { ingredients: one(0) }),
          pasta(numberOf, { ingredients: one(1.5) }),
          pasta(numberOf, { ingredients: one(pepper, { grams: 0 }) }),
          pasta(numberOf, { ingredients: [] }),
          pasta(numberOf, { steps: [step('  ')] }),
          pasta(numberOf, { name: ' ' }),
          // Only small things are wrong with this one: they are left empty.
          pasta(numberOf, { name: ' Papryka z patelni ', minutes: 0, ingredients: one(pepper, { product: 9, measure: { count: -1, unit: 'piece' } }), steps: [step(' Usmaż paprykę. ', 0), step('')] })
        )
      }
    ]
    expect(await ideasOf(await ask(person))).toMatchObject([{ name: 'Papryka z patelni', minutes: null, ingredients: [{ product: null, measure: null, grams: 100 }], steps: [{ text: 'Usmaż paprykę.', timerMin: null }] }])
  })

  it('that did not come, or were all thrown away, are paid for and can be asked for again', async () => {
    const person = await createPerson()
    script = [() => ({ content: [text('{"recipes":[{"name":"Mak')], stop: 'max_tokens' }), () => ({ content: [], stop: 'refusal' }), (numberOf) => answer(pasta(numberOf, { steps: [] }))]
    for (let time = 0; time < 3; time++) expect(await (await ask(person)).json()).toMatchObject({ status: 503, code: 'unavailable' })
    expect(await spent(person)).toHaveLength(3)
  })

  it('are not asked for when the model is busy, the budget is used up, or there is no key', async () => {
    const person = await createPerson()
    script = [() => ({ content: [], status: 429 })]
    expect(await (await ask(person)).json()).toMatchObject({ status: 429, code: 'rate_limited' })
    expect(await spent(person)).toEqual([])

    await db.insert(assistantUsage).values({ messageId: `big-${person.id}`, userId: person.id, feature: 'leaflet', model: 'claude-opus-5-5', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costMicroUsd: 10_000_000 })
    expect(await (await ask(person)).json()).toMatchObject({ status: 429, code: 'budget_exceeded' })
    replaceClaude(null)
    expect(await (await ask(person)).json()).toMatchObject({ status: 503, code: 'unavailable' })
    expect(requests).toHaveLength(1)
  })

  it('need something to be made of, and somebody signed in', async () => {
    const person = await createPerson()
    for (const input of [{ products: [] }, { products: Array.from({ length: 16 }, () => ({ name: 'ser', foodId: null })) }, { servings: 0 }, { servings: 13 }]) expect((await ask(person, input)).status).toBe(422)
    expect((await as(null).post('/api/v1/recipes/ideas', {})).status).toBe(401)
    expect(requests).toEqual([])
  })
})
