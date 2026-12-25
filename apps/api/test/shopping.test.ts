import { newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { type Person, as, createPerson } from './helpers'

type Item = { id: string, name: string, grams: number | null, done: boolean }
const list = async (who: Person) => ((await (await as(who).get('/api/v1/shopping/items')).json()) as { items: Item[] }).items

const paper = { name: 'Papier do pieczenia', foodId: null, category: null, grams: null, measure: null, done: false }
const onions = { name: 'Cebula żółta', foodId: null, category: 'vegetables', grams: 300, measure: { count: 2, unit: 'piece' }, done: false }

describe('the shopping list', () => {
  it('holds what was put on it, in that order, and what is in the basket', async () => {
    const person = await createPerson()
    expect(await list(person)).toEqual([])
    const [first, second] = [newId(), newId()]
    const saved = await as(person).put(`/api/v1/shopping/items/${first}`, { ...onions, name: '  Cebula żółta ' })
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ id: first, ...onions })
    await as(person).put(`/api/v1/shopping/items/${second}`, paper)

    await as(person).put(`/api/v1/shopping/items/${first}`, { ...onions, done: true })
    expect(await list(person)).toMatchObject([{ id: first, done: true, measure: { count: 2, unit: 'piece' } }, { id: second, done: false, grams: null }])
  })

  it('is the same after a request that arrives twice', async () => {
    const person = await createPerson()
    const id = newId()
    // The amount is whole, not "this much more".
    for (let time = 0; time < 2; time++) expect((await as(person).put(`/api/v1/shopping/items/${id}`, onions)).status).toBe(200)
    expect(await list(person)).toMatchObject([{ id, grams: 300 }])
    for (let time = 0; time < 2; time++) expect((await as(person).delete(`/api/v1/shopping/items/${id}`)).status).toBe(200)
    expect(await list(person)).toEqual([])
    // A device that did not hear about the removal cannot bring the item back.
    expect((await as(person).put(`/api/v1/shopping/items/${id}`, onions)).status).toBe(409)
  })

  it('knows the food behind an item, and refuses one that does not exist', async () => {
    const person = await createPerson()
    const { items } = (await (await as(person).get('/api/v1/foods?q=marchew')).json()) as { items: { id: string }[] }
    expect((await as(person).put(`/api/v1/shopping/items/${newId()}`, { ...onions, foodId: items[0]!.id })).status).toBe(200)
    expect((await as(person).put(`/api/v1/shopping/items/${newId()}`, { ...onions, foodId: newId() })).status).toBe(422)
    expect((await as(person).put(`/api/v1/shopping/items/${newId()}`, { ...onions, name: ' ' })).status).toBe(422)
    expect((await as(person).put(`/api/v1/shopping/items/${newId()}`, { ...onions, grams: 0 })).status).toBe(422)
  })
})

type All = { lists: { id: string, name: string }[], items: (Item & { listId: string | null })[] }
const all = async (who: Person) => (await (await as(who).get('/api/v1/shopping')).json()) as All
const putList = (who: Person, id: string, name: string) => as(who).put(`/api/v1/shopping/lists/${id}`, { name })
const putItem = (who: Person, id: string, item: object) => as(who).put(`/api/v1/shopping/items/${id}`, item)

describe('many shopping lists', () => {
  it('begin with the main one, which has no name, and take others', async () => {
    const person = await createPerson()
    expect(await all(person)).toEqual({ lists: [], items: [] })
    const [party, home, dough] = [newId(), newId(), newId()]
    for (let time = 0; time < 2; time++) expect((await putList(person, party, ' Impreza ')).status).toBe(200)
    await putItem(person, home, { ...onions, listId: null })
    expect((await putItem(person, dough, { ...paper, listId: party })).status).toBe(200)
    expect(await all(person)).toMatchObject({ lists: [{ id: party, name: 'Impreza' }], items: [{ id: home, listId: null }, { id: dough, listId: party }] })
    await putList(person, party, 'Urodziny')
    expect((await all(person)).lists).toMatchObject([{ id: party, name: 'Urodziny' }])
    expect((await putList(person, party, ' ')).status).toBe(422)
  })

  it('show an app that knows of one only the main one, and it moves nothing', async () => {
    const person = await createPerson()
    const [party, home, dough] = [newId(), newId(), newId()]
    await putList(person, party, 'Impreza')
    await putItem(person, home, onions)
    await putItem(person, dough, { ...paper, listId: party })
    expect(await list(person)).toMatchObject([{ id: home }])
    expect(await list(person)).toHaveLength(1)
    // Such an app does not say which list a thing is on.
    await putItem(person, dough, { ...paper, done: true })
    expect((await all(person)).items).toMatchObject([{ id: home, listId: null }, { id: dough, listId: party, done: true }])
    // One that knows puts it where it says.
    await putItem(person, dough, { ...paper, listId: null })
    expect(await list(person)).toHaveLength(2)
  })

  it('go with everything on them, and do not come back', async () => {
    const person = await createPerson()
    const [party, home, dough] = [newId(), newId(), newId()]
    await putList(person, party, 'Impreza')
    await putItem(person, home, onions)
    await putItem(person, dough, { ...paper, listId: party })
    for (let time = 0; time < 2; time++) expect((await as(person).delete(`/api/v1/shopping/lists/${party}`)).status).toBe(200)
    expect(await all(person)).toMatchObject({ lists: [], items: [{ id: home }] })
    expect((await all(person)).items).toHaveLength(1)
    expect((await putList(person, party, 'Impreza')).status).toBe(409)
    expect((await putItem(person, dough, { ...paper, listId: party })).status).toBe(409)
    expect((await putItem(person, newId(), { ...paper, listId: party })).status).toBe(409)
    expect((await putItem(person, newId(), { ...paper, listId: newId() })).status).toBe(422)
  })
})
