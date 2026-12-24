/**
 * The connections of other assistants as the settings of the app see them: their keys and
 * switches, the list of what each did, and putting back what was there before a change.
 */
import { createHash } from 'node:crypto'
import { type Connection, type ConnectionChange, type ConnectionKey, DEFAULT_CONNECTION_ALLOW, type PlannerItem, type Program, type Recipe, addDays, newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { assistantConnections, connectionActions } from '../src/db/schema'
import { EVERYTHING, type Person, as, assistantWith, connected, connectionOf, createPerson } from './helpers'

const json = async <T>(response: Response | Promise<Response>): Promise<T> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
  return (await answer.json()) as T
}

const listed = async (person: Person) => (await json<{ items: Connection[] }>(as(person).get('/api/v1/connections'))).items
const changesOf = async (person: Person, connectionId: string) => (await json<{ items: ConnectionChange[] }>(as(person).get(`/api/v1/connections/${connectionId}/changes`))).items
const restore = (person: Person, connectionId: string, changeId: string) => as(person).post(`/api/v1/connections/${connectionId}/changes/${changeId}/restore`)
const itemOf = async (person: Person, id: string) => (await json<{ items: PlannerItem[] }>(as(person).get('/api/v1/planner/items?from=2026-06-01&to=2026-06-30&open=true'))).items.find((item) => item.id === id)!
const programOf = async (person: Person, id: string) => (await json<{ items: Program[] }>(as(person).get('/api/v1/programs'))).items.find((program) => program.id === id)!
const recipeOf = (person: Person, id: string) => json<Recipe>(as(person).get(`/api/v1/recipes/${id}`))
const foodNamed = async (person: Person, name: string) => (await json<{ items: { id: string }[] }>(as(person).get(`/api/v1/foods?q=${encodeURIComponent(name)}`))).items[0]!.id

const DAY = '2026-06-10'
const task = { kind: 'task', title: 'Oddać książki', notes: '', date: DAY, time: '17:00', durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null }

describe('a connection', () => {
  it('is made with a key that is shown once and kept only as its hash', async () => {
    const person = await createPerson()
    const id = newId()
    const settings = { name: '  Claude w telefonie ', allow: DEFAULT_CONNECTION_ALLOW, mayWrite: false, mayEdit: false }
    const made = await json<ConnectionKey>(as(person).post('/api/v1/connections', { id, ...settings }))
    expect(made.connection).toMatchObject({ id, name: 'Claude w telefonie', allow: DEFAULT_CONNECTION_ALLOW, mayWrite: false, mayEdit: false, usedAt: null })
    expect(made.key).toMatch(/^baseline_mcp_[\w-]{43}$/)
    // What the assistant of the app does not read is off until the person says otherwise.
    expect(DEFAULT_CONNECTION_ALLOW).toMatchObject({ sleep: false, signals: false, measurements: false })

    // The same request again cannot be answered with the key, so it is refused, and nothing changes.
    expect((await as(person).post('/api/v1/connections', { id, ...settings, name: 'Inna' })).status).toBe(409)
    const items = await listed(person)
    expect(items).toEqual([made.connection])
    expect(JSON.stringify(items)).not.toContain(made.key)

    const [row] = await db.select().from(assistantConnections).where(eq(assistantConnections.id, id))
    expect(row!.keyHash).toBe(createHash('sha256').update(made.key).digest('hex'))
    const exported = await (await as(person).get('/api/v1/me/export')).text()
    expect(exported).toContain('Claude w telefonie')
    expect(exported).not.toContain(row!.keyHash)
    expect(exported).not.toContain(made.key)

    for (const bad of [{ ...settings, name: ' ' }, { ...settings, allow: { ...DEFAULT_CONNECTION_ALLOW, sleep: undefined } }, { ...settings, mayEdit: 'yes' }]) {
      expect((await as(person).post('/api/v1/connections', { id: newId(), ...bad })).status).toBe(422)
    }
    expect(await listed(person)).toHaveLength(1)
  })

  it('says when an assistant last came, and is renamed and switched without a new key', async () => {
    const person = await createPerson()
    const { id, key } = await connectionOf(person)
    const { call } = await assistantWith(key)
    expect((await call('get_now')).data.mayAdd).toBe(false)
    const [used] = await listed(person)
    expect(Date.now() - Date.parse(used!.usedAt!)).toBeLessThan(60_000)

    const changed = await json<Connection>(as(person).put(`/api/v1/connections/${id}`, { name: 'Claude Code', allow: { ...EVERYTHING, journal: false }, mayWrite: true, mayEdit: false }))
    expect(changed).toMatchObject({ id, name: 'Claude Code', mayWrite: true, mayEdit: false, allow: { journal: false, plan: true } })
    expect((await call('get_now')).data).toMatchObject({ mayAdd: true, mayChange: false, notShared: ['journal'] })

    expect((await as(person).put(`/api/v1/connections/${newId()}`, { name: 'Nie ma', allow: EVERYTHING, mayWrite: true, mayEdit: true })).status).toBe(404)
    expect((await as(person).post(`/api/v1/connections/${newId()}/key`)).status).toBe(404)
    expect((await as(person).get(`/api/v1/connections/${newId()}/changes`)).status).toBe(404)
    expect(await listed(person)).toHaveLength(1)
  })

  it('reads a page from before the body had a switch of its own as that page meant it', async () => {
    const person = await createPerson()
    const id = newId()
    // Sleep and steps from devices went by one switch with the weight then.
    const before = Object.fromEntries(Object.entries(EVERYTHING).filter(([part]) => part !== 'measurements'))
    const settings = { name: 'Dawna strona', mayWrite: false, mayEdit: false }
    const made = await json<ConnectionKey>(as(person).post('/api/v1/connections', { id, ...settings, allow: before }))
    expect(made.connection.allow).toMatchObject({ body: true, measurements: true })
    const off = await json<Connection>(as(person).put(`/api/v1/connections/${id}`, { ...settings, allow: { ...before, body: false } }))
    expect(off.allow).toMatchObject({ body: false, measurements: false })

    // A page of today says each by itself.
    const apart = await json<Connection>(as(person).put(`/api/v1/connections/${id}`, { ...settings, allow: { ...EVERYTHING, body: false } }))
    expect(apart.allow).toMatchObject({ body: false, measurements: true })
    expect(await listed(person)).toEqual([apart])
  })

  it('goes away with its key and its list, and leaves in the app what it did', async () => {
    const { person, connection, call } = await connected({ mayWrite: true, mayEdit: true })
    const today: string = (await call('get_now')).data.date
    const added = (await call('add_plan_items', { items: [{ kind: 'task', title: 'Zostaje', priority: 'normal', date: today }] })).data.added[0].itemId as string
    expect((await call('edit_plan_item', { itemId: added, title: 'Zostaje zmienione' })).isError).toBe(false)
    expect(await changesOf(person, connection.id)).toHaveLength(2)

    expect(await json(as(person).delete(`/api/v1/connections/${connection.id}`))).toEqual({ id: connection.id })
    expect(await json(as(person).delete(`/api/v1/connections/${connection.id}`))).toEqual({ id: connection.id })
    expect(await listed(person)).toEqual([])
    expect(await db.select().from(connectionActions).where(eq(connectionActions.connectionId, connection.id))).toEqual([])
    expect((await as(person).get(`/api/v1/connections/${connection.id}/changes`)).status).toBe(404)
    const items = (await json<{ items: PlannerItem[] }>(as(person).get(`/api/v1/planner/items?from=${today}&to=${today}&open=true`))).items
    expect(items.map((item) => item.title)).toEqual(['Zostaje zmienione'])
  })
})

describe('what a connection did', () => {
  it('is listed, the latest first, with what can be put back', async () => {
    const { person, connection, call } = await connected({ mayWrite: true, mayEdit: true })
    const today: string = (await call('get_now')).data.date
    const itemId = newId()
    await as(person).put(`/api/v1/planner/items/${itemId}`, task)
    await call('add_plan_items', { items: [{ kind: 'task', title: 'Nowe', priority: 'normal', date: today }] })
    await call('complete_task', { itemId })
    await call('edit_plan_item', { itemId, title: 'Oddać książki do biblioteki' })
    await call('edit_plan_item', { itemId, time: '18:30' })

    const changes = await changesOf(person, connection.id)
    expect(changes.map(({ kind, tool, label, restoredAt, canRestore }) => [kind, tool, label, restoredAt, canRestore])).toEqual([
      ['edit', 'edit_plan_item', 'Oddać książki do biblioteki', null, true],
      // Only the last change of a thing can be put back: the one before it is under it.
      ['edit', 'edit_plan_item', 'Oddać książki do biblioteki', null, false],
      ['add', 'complete_task', 'Oddać książki', null, false],
      ['add', 'add_plan_items', 'Nowe', null, false]
    ])
    expect(changes.every((change) => Date.now() - Date.parse(change.createdAt) < 60_000)).toBe(true)
    // An addition is not a change of something that was there: there is nothing to put back.
    expect((await restore(person, connection.id, changes[3]!.id)).status).toBe(409)
    expect((await restore(person, connection.id, changes[1]!.id)).status).toBe(409)
    expect((await restore(person, connection.id, newId())).status).toBe(404)
  })

  it('is put back one change at a time, and what the person did besides stays', async () => {
    const { person, connection, call } = await connected({ mayEdit: true })
    const itemId = newId()
    await as(person).put(`/api/v1/planner/items/${itemId}`, task)
    await call('edit_plan_item', { itemId, title: 'Oddać książki do biblioteki', date: addDays(DAY, 2) })
    await call('edit_plan_item', { itemId, time: null, notes: 'wziąć kartę' })
    // Ticking it off is not something a connection changes, so it is not in the way.
    await as(person).put(`/api/v1/planner/items/${itemId}`, { ...(await itemOf(person, itemId)), doneDate: addDays(DAY, 2) })
    const [second, first] = await changesOf(person, connection.id)
    expect([second!.canRestore, first!.canRestore]).toEqual([true, false])

    const back = await json<ConnectionChange>(restore(person, connection.id, second!.id))
    expect(back).toMatchObject({ id: second!.id, canRestore: false })
    expect(Date.parse(back.restoredAt!)).toBeGreaterThan(0)
    expect(await itemOf(person, itemId)).toMatchObject({ title: 'Oddać książki do biblioteki', date: addDays(DAY, 2), time: '17:00', notes: '', doneDate: addDays(DAY, 2) })
    // Asked twice, it is done once.
    expect(await json<ConnectionChange>(restore(person, connection.id, second!.id))).toEqual(back)

    const then = await changesOf(person, connection.id)
    expect(then.map(({ id, canRestore, restoredAt }) => [id, canRestore, restoredAt !== null])).toEqual([[second!.id, false, true], [first!.id, true, false]])
    await json(restore(person, connection.id, first!.id))
    expect(await itemOf(person, itemId)).toMatchObject({ title: 'Oddać książki', date: DAY, time: '17:00', notes: '', doneDate: addDays(DAY, 2) })
    expect((await changesOf(person, connection.id)).some((change) => change.canRestore)).toBe(false)
  })

  it('is never put back over what happened to the thing since', async () => {
    const { person, connection, call } = await connected({ mayEdit: true })
    const [changedId, removedId] = [newId(), newId()]
    await as(person).put(`/api/v1/planner/items/${changedId}`, task)
    await as(person).put(`/api/v1/planner/items/${removedId}`, { ...task, title: 'Do usunięcia' })
    await call('edit_plan_item', { itemId: changedId, title: 'Zmienione przez asystenta' })
    await call('edit_plan_item', { itemId: removedId, title: 'Też zmienione' })
    await as(person).put(`/api/v1/planner/items/${changedId}`, { ...(await itemOf(person, changedId)), title: 'Poprawione przeze mnie' })
    await as(person).delete(`/api/v1/planner/items/${removedId}`)

    const changes = await changesOf(person, connection.id)
    expect(changes.map((change) => change.canRestore)).toEqual([false, false])
    for (const change of changes) {
      const refused = await restore(person, connection.id, change.id)
      expect(refused.status).toBe(409)
      expect(await refused.json()).toMatchObject({ code: 'conflict' })
    }
    expect((await itemOf(person, changedId)).title).toBe('Poprawione przeze mnie')
    expect((await changesOf(person, connection.id)).every((change) => change.restoredAt === null)).toBe(true)

    // A change another connection made later is in the way just the same.
    const other = await connected({ mayEdit: true }, person)
    const sharedId = newId()
    await as(person).put(`/api/v1/planner/items/${sharedId}`, { ...task, title: 'Wspólne' })
    await call('edit_plan_item', { itemId: sharedId, title: 'Pierwsza zmiana' })
    await other.call('edit_plan_item', { itemId: sharedId, title: 'Druga zmiana' })
    expect((await changesOf(person, connection.id))[0]!.canRestore).toBe(false)
    expect((await changesOf(person, other.connection.id))[0]!.canRestore).toBe(true)
  })

  it('puts back a training plan, a recipe and an exercise as they were', async () => {
    const { person, connection, call } = await connected({ mayEdit: true })
    const [squat, press] = ((await call('search_exercises', { name: 'squat', muscle: 'any', equipment: 'barbell' })).data.exercises as { exerciseId: string }[]).map((found) => found.exerciseId)
    const [programId, otherProgramId, recipeId, exerciseId] = [newId(), newId(), newId(), newId()]
    const days = [{ id: newId(), name: 'Nogi', weekdays: [1], exercises: [{ id: newId(), exerciseId: squat!, supersetGroup: null, note: null, sets: 3, repMin: 5, repMax: 8, targetRir: 2, restSec: 180, progression: { type: 'double', incrementKg: 5 } }] }]
    await as(person).put(`/api/v1/programs/${programId}`, { name: 'Siła', note: null, active: true, days })
    const egg = await foodNamed(person, 'jajko')
    const recipe = { name: 'Jajecznica', ingredients: [{ foodId: egg, grams: 180, measure: { count: 3, unit: 'piece' } }], steps: [{ text: 'Rozbij jajka.', timerMin: null }, { text: 'Smaż.', timerMin: 3 }], minutes: 10, cookedG: 160, servings: 1 }
    await as(person).put(`/api/v1/recipes/${recipeId}`, recipe)
    const exercise = { name: 'Wiosłowanie linką', equipment: 'cable', tracking: 'weight_reps', primaryMuscles: ['lats'], secondaryMuscles: ['biceps', 'traps'], muscleParts: ['lower_traps'] }
    await as(person).put(`/api/v1/exercises/${exerciseId}`, exercise)

    expect((await call('edit_training_plan', { programId, name: 'Siła 2', note: 'więcej nóg', days: [{ name: 'Nowy', weekdays: [3], exercises: [{ exerciseId: press, sets: 4, repMin: 6, repMax: 10 }] }] })).isError).toBe(false)
    expect((await call('edit_recipe', { recipeId, name: 'Inna', ingredients: [{ foodId: egg, grams: 60 }], steps: [{ text: 'Zupełnie inaczej.' }], minutes: null, servings: 4 })).isError).toBe(false)
    expect((await call('edit_exercise', { exerciseId, name: 'Inne', equipment: 'machine', primaryMuscles: ['middle_back'], secondaryMuscles: [] })).isError).toBe(false)
    expect(await programOf(person, programId)).toMatchObject({ name: 'Siła 2', days: [{ name: 'Nowy' }] })
    expect(await recipeOf(person, recipeId)).toMatchObject({ name: 'Inna', cookedG: null, servings: 4 })
    // Which plan the person trains by is theirs to say, before a change and after.
    await as(person).put(`/api/v1/programs/${otherProgramId}`, { name: 'Drugi', note: null, active: true, days: [{ ...days[0]!, id: newId(), exercises: [] }] })

    const changes = await changesOf(person, connection.id)
    expect(changes.map(({ tool, label, canRestore }) => [tool, label, canRestore])).toEqual([['edit_exercise', 'Inne', true], ['edit_recipe', 'Inna', true], ['edit_training_plan', 'Siła 2', true]])
    for (const change of changes) expect((await restore(person, connection.id, change.id)).status, change.tool).toBe(200)

    expect(await programOf(person, programId)).toMatchObject({ name: 'Siła', note: null, active: false, days })
    expect(await recipeOf(person, recipeId)).toMatchObject(recipe)
    const exercises = (await json<{ items: ({ id: string } & typeof exercise)[] }>(as(person).get('/api/v1/exercises'))).items
    expect(exercises.find((found) => found.id === exerciseId)).toMatchObject(exercise)
  })
})
