/**
 * Another assistant, connected by the person over MCP: who is let in, what it is shown, and what
 * it may read, add and change. A real MCP client talks to the app here, without a network.
 */
import { CONNECTION_DATA, DEFAULT_ALLOW, HOUR_S, PIECES, type PlannerItem, type Program, type Recipe, type RecipeStep, addDays, newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { runTool } from '../src/assistant/tools'
import { nextSteps } from '../src/connections/edits'
import { CALLS_PER_MINUTE } from '../src/connections/mcp'
import { callerWith } from '../src/connections/service'
import { CONNECTION_TOOLS, callOf, callTool } from '../src/connections/tools'
import { db } from '../src/db/client'
import { connectionActions } from '../src/db/schema'
import { EVERYTHING, MCP_URL, type Person, app, as, assistantWith, connected, connectionOf, createPerson, nightOn, sendNights, validProfile } from './helpers'
import { at, coded, hours, phoneDay, sendScreen, train } from './time-days'

const json = async <T>(response: Response | Promise<Response>): Promise<T> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
  return (await answer.json()) as T
}

/** A raw request, the way a client that is no SDK of ours would send one. */
const post = (headers: Record<string, string>, body: unknown = { jsonrpc: '2.0', id: 1, method: 'ping' }) =>
  app.request(MCP_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify(body) })
const bearer = (key: string) => ({ Authorization: `Bearer ${key}` })

/** The answer of a request, whether it came as JSON or as one event of a stream. */
async function rpc(response: Response): Promise<{ result?: Record<string, unknown>, error?: { code: number, message: string } }> {
  const text = await response.text()
  if (!response.headers.get('content-type')?.includes('text/event-stream')) return JSON.parse(text)
  return JSON.parse(text.split('\n').find((line) => line.startsWith('data: '))!.slice(6))
}

const itemsOf = async (person: Person, from: string, to = from) => (await json<{ items: PlannerItem[] }>(as(person).get(`/api/v1/planner/items?from=${from}&to=${to}&open=true`))).items
const programsOf = async (person: Person) => (await json<{ items: Program[] }>(as(person).get('/api/v1/programs'))).items
const recipeOf = (person: Person, id: string) => json<Recipe>(as(person).get(`/api/v1/recipes/${id}`))
const recordOf = (connectionId: string) => db.select().from(connectionActions).where(eq(connectionActions.connectionId, connectionId))
/** A food of the catalogue, under the name the app shows. */
const foodNamed = async (person: Person, name: string) => {
  const [found] = (await json<{ items: { id: string, name: string, namePl: string | null }[] }>(as(person).get(`/api/v1/foods?q=${encodeURIComponent(name)}`))).items
  return { id: found!.id, name: found!.namePl ?? found!.name }
}

const task = { kind: 'task', title: 'Zadzwonić do mamy', notes: 'po pracy', date: null as string | null, time: null as string | null, durationMin: 15, priority: 'normal', energy: 'low', repeat: null, doneDate: null, activity: null }
const habit = { name: 'Spacer', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: 'Wyjść przed dom', schedule: { type: 'daily' }, templateId: null }

describe('the door', () => {
  it('opens to the key of a connection and to nothing else', async () => {
    const person = await createPerson()
    const { key } = await connectionOf(person)

    const nobody = await post({})
    expect(nobody.status).toBe(401)
    expect(nobody.headers.get('content-type')).toContain('application/problem+json')
    expect(nobody.headers.get('www-authenticate')).toBe('Bearer')
    expect(await nobody.json()).toMatchObject({ status: 401, code: 'unauthorized' })

    expect((await post(bearer('baseline_mcp_made-up'))).status).toBe(401)
    expect((await post(bearer(key.slice(0, -1)))).status).toBe(401)
    // Neither a session nor the key of a tracker is a way in.
    expect((await post({ Cookie: person.cookie })).status).toBe(401)
    const signedIn = await app.request('/api/auth/sign-in/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: person.email, password: 'correct horse battery staple' }) })
    expect((await post(bearer(signedIn.headers.get('set-auth-token')!))).status).toBe(401)
    const tracker = await json<{ key: string }>(as(person).post('/api/v1/trackers', { id: newId(), name: 'Skrypt' }))
    expect((await post(bearer(tracker.key))).status).toBe(401)

    expect((await post(bearer(key))).status).toBe(200)
    // A page somewhere else cannot use a key it got hold of from a browser.
    expect((await post({ ...bearer(key), Origin: 'https://evil.example' })).status).toBe(403)
  })

  it('opens nothing else with that key', async () => {
    const person = await createPerson()
    const { key, id } = await connectionOf(person, { mayWrite: true, mayEdit: true })
    for (const [method, path] of [['GET', '/api/v1/me'], ['GET', '/api/v1/connections'], ['GET', '/api/v1/me/export'], ['DELETE', `/api/v1/connections/${id}`], ['POST', `/api/v1/connections/${id}/key`]] as const) {
      const response = await app.request(path, { method, headers: bearer(key) })
      expect(response.status, `${method} ${path}`).toBe(401)
    }
    // Not even the one route that takes a key: it takes the key of a tracker.
    const nights = await app.request('/api/v1/nights', { method: 'PUT', headers: { ...bearer(key), 'Content-Type': 'application/json' }, body: JSON.stringify({ nights: [nightOn('2026-06-10')] }) })
    expect(nights.status).toBe(401)
    expect((await json<{ items: unknown[] }>(as(person).get('/api/v1/connections'))).items).toHaveLength(1)
  })

  it('answers a client of the protocol before 2026 too', async () => {
    const { key } = await connectionOf(await createPerson())
    const hello = await post(bearer(key), { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'older', version: '1' } } })
    expect(hello.status).toBe(200)
    const { result } = await rpc(hello)
    expect(result).toMatchObject({ protocolVersion: '2025-06-18', serverInfo: { name: 'baseline' } })
    expect(result!.instructions).toContain('get_now')

    const listed = await rpc(await post({ ...bearer(key), 'MCP-Protocol-Version': '2025-06-18' }, { jsonrpc: '2.0', id: 2, method: 'tools/list' }))
    expect((listed.result!.tools as { name: string }[]).map((tool) => tool.name)).toContain('get_day')
    // Nothing is kept between requests, so there is no stream to open and no session to end.
    expect((await app.request(MCP_URL, { method: 'GET', headers: { ...bearer(key), Accept: 'text/event-stream' } })).status).toBe(405)
  })

  it('closes to a key that was replaced, and to one whose connection is gone', async () => {
    const person = await createPerson()
    const { id, key } = await connectionOf(person)
    expect((await post(bearer(key))).status).toBe(200)

    const renewed = await json<{ key: string }>(as(person).post(`/api/v1/connections/${id}/key`))
    expect(renewed.key).not.toBe(key)
    expect((await post(bearer(key))).status).toBe(401)
    expect((await post(bearer(renewed.key))).status).toBe(200)

    expect((await as(person).delete(`/api/v1/connections/${id}`)).status).toBe(200)
    expect((await post(bearer(renewed.key))).status).toBe(401)
  })

  it('asks a connection that calls too often to wait, and no other', async () => {
    const person = await createPerson()
    const [busy, calm] = [await connectionOf(person), await connectionOf(person)]
    const statuses: number[] = []
    for (let request = 0; request < CALLS_PER_MINUTE + 1; request++) statuses.push((await post(bearer(busy.key))).status)
    expect(statuses.slice(0, CALLS_PER_MINUTE).every((status) => status === 200)).toBe(true)
    expect(statuses.at(-1)).toBe(429)
    const refused = await post(bearer(busy.key))
    expect(await refused.json()).toMatchObject({ status: 429, code: 'rate_limited' })
    expect((await post(bearer(calm.key))).status).toBe(200)
  })
})

describe('what a connection is shown', () => {
  // get_time is shown too: it looks at the switches of each of its parts by itself, and without them names the parts.
  const READING = ['get_now', 'get_day', 'get_period', 'get_time', 'get_crisis_resources']

  it('are only the tools its switches allow', async () => {
    const nothing = Object.fromEntries(CONNECTION_DATA.map((part) => [part, false]))
    const bare = await connected({ allow: nothing, mayWrite: true, mayEdit: true })
    // With nothing shared there is nothing to add to or to change either.
    expect((await bare.tools()).map((tool) => tool.name).sort()).toEqual([...READING].sort())

    const reader = await connected()
    const shown = await reader.tools()
    expect(shown.map((tool) => tool.name)).toEqual(CONNECTION_TOOLS.filter((tool) => tool.does === 'read').map((tool) => tool.name))
    expect(shown.every((tool) => tool.annotations?.readOnlyHint === true)).toBe(true)

    const writer = await connected({ mayWrite: true })
    expect((await writer.tools()).map((tool) => tool.name)).toEqual(CONNECTION_TOOLS.filter((tool) => tool.does !== 'edit').map((tool) => tool.name))

    const editor = await connected({ allow: { training: false }, mayEdit: true })
    const edits = (await editor.tools()).filter((tool) => tool.annotations?.readOnlyHint === false)
    expect(edits.map((tool) => tool.name)).toEqual(['edit_plan_item', 'edit_recipe'])
    // A client asks the person before a tool that changes what is there.
    expect(edits.every((tool) => tool.annotations?.destructiveHint === true)).toBe(true)
  })

  it('has a name for the person and words for the model, and says what each tool does to the app', async () => {
    const { tools } = await connected({ mayWrite: true, mayEdit: true })
    const shown = await tools()
    expect(shown.map((tool) => tool.name)).toEqual(CONNECTION_TOOLS.map((tool) => tool.name))
    expect(new Set(shown.map((tool) => tool.name)).size).toBe(shown.length)
    for (const tool of shown) {
      expect(tool.title, tool.name).toBeTruthy()
      expect(tool.description!.length, tool.name).toBeGreaterThan(40)
      expect(tool.inputSchema.type, tool.name).toBe('object')
      expect(tool.annotations?.openWorldHint, tool.name).toBe(false)
      // What the app's own assistant proposes on a card, this one does: its words must not speak of cards.
      expect(tool.description, tool.name).not.toMatch(/propose_|card/i)
    }
    for (const tool of shown.filter((candidate) => /^(add_|tick_|complete_|save_)/.test(candidate.name))) expect(tool.annotations, tool.name).toMatchObject({ readOnlyHint: false, destructiveHint: false, idempotentHint: true })
  })

  it('follows the switches from the next request on, also for a tool called by its name', async () => {
    const { person, connection, tools, call } = await connected({ mayWrite: true })
    expect((await call('get_habits')).isError).toBe(false)
    expect((await as(person).put(`/api/v1/connections/${connection.id}`, { name: 'Claude', allow: { ...EVERYTHING, habits: false }, mayWrite: false, mayEdit: false })).status).toBe(200)

    const names = (await tools()).map((tool) => tool.name)
    expect(names).not.toContain('get_habits')
    expect(names).not.toContain('add_plan_items')
    expect(await call('get_habits')).toMatchObject({ isError: true })
    expect(await call('add_plan_items', { items: [{ kind: 'task', title: 'Nie', priority: 'normal' }] })).toMatchObject({ isError: true })
    expect((await call('get_day', { date: '2026-06-10' })).data.notShared).toContain('habits')
    expect(await itemsOf(person, '2026-06-10')).toEqual([])
  })

  it('is checked again when a tool runs, whatever was shown', async () => {
    const person = await createPerson()
    const { key } = await connectionOf(person, { allow: { journal: false } })
    const call = await callOf((await callerWith(key))!)
    for (const [name, input] of [['get_journal', { from: '2026-06-10', to: '2026-06-10' }], ['add_habit', {}], ['edit_recipe', { recipeId: newId() }], ['no_such_tool', {}]] as const) {
      const answer = await callTool(call, name, input)
      expect(answer.isError, name).toBe(true)
    }
    expect(await callTool(call, 'get_habits', {})).toMatchObject({ content: '[]' })
  })
})

describe('reading', () => {
  it('begins with the person\'s day, and names what can be ticked off and changed', async () => {
    const person = await createPerson()
    await as(person).put('/api/v1/me/profile', validProfile)
    const { call } = await connected({ allow: { sleep: false } }, person)
    const now = (await call('get_now')).data
    expect(now).toMatchObject({ timeZone: 'Europe/Warsaw', dayBeginsAtHour: 3, mayAdd: false, mayChange: false, notShared: ['sleep'] })
    expect(now.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(now.time).toMatch(/^\d{2}:\d{2}$/)
    const today: string = now.date

    const [habitId, itemId] = [newId(), newId()]
    expect((await as(person).put(`/api/v1/habits/${habitId}`, { ...habit, effectiveFrom: today })).status).toBe(200)
    expect((await as(person).put(`/api/v1/planner/items/${itemId}`, { ...task, date: today })).status).toBe(200)

    const day = (await call('get_day', { date: today })).data
    expect(day.habits).toMatchObject([{ habitId, name: 'Spacer', status: null }])
    expect(day.plan).toMatchObject([{ itemId, title: 'Zadzwonić do mamy', done: false }])
    expect((await call('get_plan', { from: today, to: today })).data.items).toMatchObject([{ itemId, title: 'Zadzwonić do mamy' }])
    expect((await call('get_habits')).data).toMatchObject([{ habitId, name: 'Spacer', keptBy: 'hand' }])
    // The assistant of the app can tick off and change nothing, so it is told no ids: its answers are as they were.
    const own = { userId: person.id, today, allow: DEFAULT_ALLOW }
    for (const [name, input] of [['get_day', { date: today }], ['get_plan', { from: today, to: today }], ['get_habits', {}]] as const) {
      const told = (await runTool(own, name, input)).content
      expect(told, name).toContain(name === 'get_habits' ? 'Spacer' : 'Zadzwonić do mamy')
      expect(told, name).not.toMatch(/habitId|itemId/)
      expect(told, name).not.toContain(habitId)
      expect(told, name).not.toContain(itemId)
    }

    const numbers = (await call('get_crisis_resources')).data
    expect(numbers).toMatchObject({ danger: '112', lines: [{ phone: '116 123' }, { phone: '800 70 2222' }] })
    expect(numbers).not.toHaveProperty('shown')
  })

  it('reads nights, steps, the pulse and the body, each with its own switch', async () => {
    const person = await createPerson()
    const DAY = '2026-06-10'
    const strap = { id: 'baseline.strap.5AB1234', name: 'Opaska' }
    const nights = Array.from({ length: 12 }, (_, back) => nightOn(addDays(DAY, -back), { asleepMin: 400 + back * 5, restingHr: 50 + back, hrvMs: 60 }))
    expect((await sendNights(person, nights, { tracker: strap })).status).toBe(200)
    const hours = (values: Record<number, number>) => Array.from({ length: 24 }, (_, hour) => values[hour] ?? null)
    const pieces = (values: Record<number, number>) => Array.from({ length: PIECES }, (_, piece) => values[piece] ?? null)
    expect((await as(person).put('/api/v1/steps', { tracker: strap, days: [{ date: DAY, steps: hours({ 8: 1200, 9: 300 }), wornMin: hours({ 8: 60, 9: 60 }) }] })).status).toBe(200)
    expect((await as(person).put('/api/v1/heart', { tracker: strap, days: [{ date: DAY, beats: pieces({ 96: 60, 97: 70, 120: 90 }), stillBeats: pieces({}), hrv: pieces({}) }] })).status).toBe(200)
    expect((await as(person).put(`/api/v1/measurements/weight/${DAY}`, { value: 81.4 })).status).toBe(200)
    expect((await as(person).put(`/api/v1/measurements/waist/${addDays(DAY, -1)}`, { value: 88 })).status).toBe(200)

    const { call } = await connected({}, person)
    const sleep = await call('get_sleep', { from: addDays(DAY, -1), to: DAY })
    expect(sleep.data.nights).toMatchObject([{ date: addDays(DAY, -1), tracker: 'Opaska', asleepMin: 405, restingHr: 51 }, { date: DAY, asleepMin: 400, fellAsleep: '23:30', wokeUp: '07:30' }])
    expect(sleep.data.usual).toMatchObject({ beforeTheNightOf: DAY, hrvMs: { low: 60, high: 60 } })
    expect(sleep.data.usual.asleepMin.low).toBeGreaterThan(400)
    // The serial number of a strap is nothing an assistant somewhere else needs.
    expect(sleep.text).not.toContain('5AB1234')
    expect((await call('get_sleep', { from: addDays(DAY, -40), to: DAY })).isError).toBe(true)

    const steps = (await call('get_steps', { from: DAY, to: DAY })).data
    expect(steps.days).toMatchObject([{ date: DAY, total: 1500 }])
    expect(steps.days[0].hours.slice(8, 10)).toEqual([1200, 300])
    expect((await call('get_steps', { from: addDays(DAY, -20), to: DAY })).data.days[0]).toEqual({ date: DAY, total: 1500 })

    const heart = await call('get_heart', { date: DAY })
    expect(heart.data).toMatchObject({ date: DAY, measured: true, average: 73, highest: 90 })
    expect(heart.data.hours.slice(8, 11)).toEqual([65, null, 90])
    // Measurements, not a verdict: there is no score here, of stress or of anything else.
    expect(heart.text).not.toMatch(/stress|score|aroused/i)
    expect((await call('get_heart', { date: addDays(DAY, 1) })).data).toEqual({ date: addDays(DAY, 1), measured: false })

    expect((await call('get_body', { from: addDays(DAY, -7), to: DAY })).data).toEqual({ weight: [{ date: DAY, value: 81.4 }], waist: [{ date: addDays(DAY, -1), value: 88 }] })

    const closed = await connected({ allow: { sleep: false, signals: false, measurements: false } }, person)
    for (const name of ['get_sleep', 'get_steps', 'get_heart', 'get_body']) expect((await closed.call(name, { from: DAY, to: DAY, date: DAY })).isError, name).toBe(true)

    // Sleep and steps of each day, which the assistant of the app reads too, are another switch than the weight.
    const withoutDevices = await connected({ allow: { body: false } }, person)
    expect((await withoutDevices.call('get_body', { from: DAY, to: DAY })).data).toEqual({ weight: [{ date: DAY, value: 81.4 }] })
    expect((await withoutDevices.call('get_period', { from: DAY, to: DAY })).data).not.toHaveProperty('steps')
    const withoutWeight = await connected({ allow: { measurements: false }, mayWrite: true }, person)
    expect((await withoutWeight.call('get_period', { from: DAY, to: DAY })).data.steps).toEqual([{ date: DAY, steps: 1500 }])
    expect((await withoutWeight.call('get_body', { from: DAY, to: DAY })).isError).toBe(true)
    expect((await withoutWeight.call('add_measurement', { metric: 'weight', value: 80, date: addDays(DAY, 1) })).isError).toBe(true)
  })

  it('reads the time of a day, each part with the switch of this connection', async () => {
    const person = await createPerson()
    const DAY = '2026-06-10'
    // Asleep from 23:30 to 7:30, coding from 9:00 to 10:00, a workout from 18:00 to 19:10 and the phone from 21:00 to 21:30, on the clock of Warsaw.
    await sendNights(person, [nightOn(DAY)])
    await train(person, DAY, '16:00', '17:10')
    await coded(person, DAY, 3600, { spans: [[9 * HOUR_S, 3600, 'baseline']], projects: [{ name: 'baseline', seconds: 3600 }] })
    await sendScreen(person, phoneDay(DAY, [at(21, 0, 30)], { unlocks: { 21: 2 }, apps: [{ id: 'org.mozilla.firefox', name: 'Firefox', seconds: hours({ 21: 1800 }) }] }))

    const { call } = await connected({}, person)
    const whole = await call('get_time', { from: DAY, to: DAY })
    expect(whole.data).toEqual({
      from: DAY,
      to: DAY,
      days: [
        {
          date: DAY,
          sleep: { fellAsleep: '23:30', wokeUp: '07:30', hours: 7.2 },
          workouts: [{ name: 'Nogi', began: '18:00', minutes: 70 }],
          coding: { minutes: 60, byHour: hours({ 9: 60 }), projects: [{ name: 'baseline', minutes: 60 }] },
          phone: { minutes: 30, unlocks: 2, byHour: hours({ 21: 30 }), apps: [{ name: 'Firefox', minutes: 30 }] },
          focus: { minutes: 60, blocks: [{ from: '09:00', to: '10:00', minutes: 60 }] },
          // The phone recorded nothing of the evening before, so only the morning is said: first unlocked 13 and a half hours after waking.
          phoneAroundSleep: { afterWakingMin: 0, firstUnlockMinAfterWaking: 810 }
        }
      ],
      notShared: []
    })
    // Minutes and hours of the clock, not a verdict: no score and no aim, of the app or made up here.
    expect(whole.text).not.toMatch(/score|target|goal|aim|limit|stress|recovery|strain/i)
    expect((await call('get_time', { from: addDays(DAY, -35), to: DAY })).isError).toBe(true)

    const partsWith = async (allow: Partial<typeof EVERYTHING>) => {
      const answer = await (await connected({ allow }, person)).call('get_time', { from: DAY, to: DAY })
      return { parts: Object.keys(answer.data.days[0] ?? {}), notShared: answer.data.notShared, text: answer.text }
    }
    const unseen = await partsWith({ screen: false })
    expect(unseen).toMatchObject({ parts: ['date', 'sleep', 'workouts', 'coding'], notShared: ['phone'] })
    expect(unseen.text).not.toMatch(/Firefox|unlocks|focus/)
    const uncoded = await partsWith({ coding: false })
    expect(uncoded).toMatchObject({ parts: ['date', 'sleep', 'workouts', 'phone', 'phoneAroundSleep'], notShared: ['coding'] })
    expect(uncoded.text).not.toMatch(/baseline|focus/)
    const untrained = await partsWith({ training: false })
    expect(untrained).toMatchObject({ parts: ['date', 'sleep', 'coding', 'phone', 'focus', 'phoneAroundSleep'], notShared: ['workouts'] })
    expect(untrained.text).not.toContain('Nogi')

    // When the person fell asleep and woke up is behind the switch of the nights here, the one get_sleep has, and not behind the one of sleep and steps of each day.
    const sleepless = await partsWith({ sleep: false })
    expect(sleepless).toMatchObject({ parts: ['date', 'workouts', 'coding', 'phone', 'focus'], notShared: ['sleep'] })
    expect(sleepless.text).not.toMatch(/fellAsleep|wokeUp|07:30/)
    expect(await partsWith({ body: false })).toMatchObject({ parts: ['date', 'sleep', 'workouts', 'coding', 'phone', 'focus', 'phoneAroundSleep'], notShared: [] })
    // The same for the hours of each night among the totals of more days.
    const longer = { from: addDays(DAY, -9), to: DAY }
    const totals = async (allow: Partial<typeof EVERYTHING>) => (await (await connected({ allow }, person)).call('get_time', longer)).data.days
    expect(await totals({ body: false })).toEqual([{ date: DAY, sleepHours: 7.2, workouts: 1, workoutMin: 70, codingMin: 60, phoneMin: 30, unlocks: 2, focusMin: 60 }])
    expect(await totals({ sleep: false })).toEqual([{ date: DAY, workouts: 1, workoutMin: 70, codingMin: 60, phoneMin: 30, unlocks: 2, focusMin: 60 }])

    const closed = await connected({ allow: { sleep: false, training: false, screen: false, coding: false } }, person)
    expect((await closed.call('get_time', { from: DAY, to: DAY })).data).toEqual({ from: DAY, to: DAY, days: [], notShared: ['sleep', 'workouts', 'phone', 'coding'] })
  })

  it('reads the plans, a recipe and an exercise whole', async () => {
    const person = await createPerson()
    const { call } = await connected({}, person)
    const [exerciseId, programId, dayId, recipeId] = [newId(), newId(), newId(), newId()]
    await as(person).put(`/api/v1/exercises/${exerciseId}`, { name: 'Wiosłowanie linką', equipment: 'cable', tracking: 'weight_reps', primaryMuscles: ['lats'], secondaryMuscles: ['biceps'] })
    await as(person).put(`/api/v1/programs/${programId}`, { name: 'Góra', note: 'spokojnie', active: true, days: [{ id: dayId, name: 'A', weekdays: [1], exercises: [{ id: newId(), exerciseId, supersetGroup: null, note: 'łokcie nisko', sets: 3, repMin: 8, repMax: 12, targetRir: 2, restSec: 90, progression: { type: 'double', incrementKg: 2.5 } }] }] })
    const egg = await foodNamed(person, 'jajko')
    await as(person).put(`/api/v1/recipes/${recipeId}`, { name: 'Jajecznica', ingredients: [{ foodId: egg.id, grams: 180, measure: { count: 3, unit: 'piece' } }], steps: [{ text: 'Rozbij jajka.', timerMin: null }, { text: 'Smaż, mieszając.', timerMin: 3 }], minutes: 10, cookedG: 160, servings: 1 })

    expect((await call('get_training_plans')).data.plans).toMatchObject([{ programId, name: 'Góra', note: 'spokojnie', active: true, days: [{ dayId, name: 'A', weekdays: [1], exercises: [{ exerciseId, name: 'Wiosłowanie linką', sets: 3, repMin: 8, repMax: 12, targetRir: 2, restSec: 90, incrementKg: 2.5, note: 'łokcie nisko' }] }] }])
    expect((await call('get_exercise', { exerciseId })).data).toMatchObject({ exerciseId, name: 'Wiosłowanie linką', tracking: 'weight_reps', own: true })
    expect((await call('get_exercise', { exerciseId: 'not-an-id' })).isError).toBe(true)

    const found = (await call('search_exercises', { name: 'bench press', muscle: 'any', equipment: 'barbell' })).data.exercises as { exerciseId: string, own?: boolean }[]
    const common = (await call('get_exercise', { exerciseId: found[0]!.exerciseId })).data
    expect(common.own).toBe(false)

    const recipe = (await call('get_recipe', { recipeId })).data
    expect(recipe).toMatchObject({ recipeId, own: true, name: 'Jajecznica', servings: 1, minutes: 10, cookedG: 160, ingredients: [{ foodId: egg.id, grams: 180, measure: { count: 3, unit: 'piece' } }], steps: [{ number: 1, text: 'Rozbij jajka.' }, { number: 2, text: 'Smaż, mieszając.', timerMin: 3 }] })
    expect(recipe.perServing.kcal).toBeGreaterThan(0)
    // The score of a dish is for the screens of the app. Giving it to another assistant is a decision.
    expect(JSON.stringify([recipe, (await call('find_recipes', { query: '' })).data])).not.toContain('"score"')
    expect((await call('get_recipe', { recipeId: newId() })).isError).toBe(true)
  })
})

describe('adding', () => {
  it('needs the switch, and then puts into the app what the app\'s own assistant can only propose', async () => {
    const person = await createPerson()
    const reader = await connected({}, person)
    expect((await reader.call('add_plan_items', { items: [{ kind: 'task', title: 'Bez zgody', priority: 'normal' }] })).isError).toBe(true)

    const { call, connection } = await connected({ mayWrite: true }, person)
    const today: string = (await call('get_now')).data.date
    const added = await call('add_plan_items', { items: [{ kind: 'task', title: 'Kupić buty', priority: 'high', date: today }, { kind: 'event', title: 'Dentysta', priority: 'normal', date: today, time: '16:30', durationMin: 45 }] })
    expect(added.isError).toBe(false)
    expect(added.data.added).toMatchObject([{ kind: 'task', title: 'Kupić buty', date: today }, { kind: 'event', title: 'Dentysta', time: '16:30' }])
    const items = await itemsOf(person, today)
    expect(items.map((item) => [item.id, item.title]).sort()).toEqual(added.data.added.map((item: { itemId: string, title: string }) => [item.itemId, item.title]).sort())
    expect(items.every((item) => !item.title.includes('Bez zgody'))).toBe(true)

    const habits = await call('add_habit', { name: 'Czytanie', kind: 'duration', area: 'mind', unit: 'min', target: 20, minimalTarget: 5, cue: 'Po kolacji', minimalLabel: 'Jedna strona', schedule: 'daily', weekdays: [] })
    expect(habits.data.added).toMatchObject({ name: 'Czytanie' })
    expect((await call('get_habits')).data).toMatchObject([{ habitId: habits.data.added.habitId, name: 'Czytanie', target: 20 }])

    const egg = await foodNamed(person, 'jajko')
    const meal = await call('add_meal', { date: today, meal: 'breakfast', foods: [{ foodId: egg.id, name: 'jajko', grams: 120 }, { name: 'Bułka z piekarni', estimate: { kcal: 180, proteinG: 6, fatG: 2, carbsG: 34 } }] })
    expect(meal.isError).toBe(false)
    expect((await json<{ entries: { name: string, meal: string }[] }>(as(person).get(`/api/v1/nutrition/days/${today}`))).entries.map((entry) => entry.meal)).toEqual(['breakfast', 'breakfast'])
    // What the app refuses on a card, it refuses here, in words about what happened.
    const ahead = await call('add_meal', { date: addDays(today, 3), meal: 'dinner', foods: [{ name: 'Coś', estimate: { kcal: 1, proteinG: 0, fatG: 0, carbsG: 0 } }] })
    expect(ahead).toMatchObject({ isError: true })
    expect(ahead.text).not.toContain('Not shown')
    expect((await call('add_meal', { date: today, meal: 'dinner', foods: [{ foodId: newId(), name: 'Zmyślone', grams: 100 }] })).text).toContain('Nothing was added')

    const recipe = await call('add_recipe', { name: 'Jajka na twardo', ingredients: [{ foodId: egg.id, grams: 120, measure: { count: 2, unit: 'piece' } }], steps: [{ text: 'Gotuj jajka.', timerMin: 9 }], minutes: 12, servings: 1 })
    expect(await recipeOf(person, recipe.data.added.recipeId)).toMatchObject({ name: 'Jajka na twardo', ready: false, steps: [{ text: 'Gotuj jajka.', timerMin: 9 }] })

    const exercise = await call('add_exercise', { name: 'Unoszenie nóg w zwisie na drążku XL', equipment: 'bodyweight', tracking: 'bodyweight_reps', primaryMuscles: ['abdominals'], secondaryMuscles: [] })
    const { exerciseId } = exercise.data.added
    const plan = { name: 'Brzuch', days: [{ name: 'A', weekdays: [2, 5], exercises: [{ exerciseId, sets: 3, repMin: 8, repMax: 15 }] }] }
    const first = await call('add_training_plan', plan)
    expect(first.data).toMatchObject({ active: true, added: { name: 'Brzuch' } })
    // The plan somebody trains by is never replaced for them.
    const second = await call('add_training_plan', { ...plan, name: 'Brzuch B' })
    expect(second.data.active).toBe(false)
    expect((await programsOf(person)).map(({ id, name, active }) => [id, name, active])).toEqual([[first.data.added.programId, 'Brzuch', true], [second.data.added.programId, 'Brzuch B', false]])

    const record = await recordOf(connection.id)
    expect(record.map((row) => [row.kind, row.tool, row.label]).sort()).toEqual(
      [
        ['add', 'add_plan_items', 'Kupić buty, Dentysta'],
        ['add', 'add_habit', 'Czytanie'],
        ['add', 'add_meal', `${egg.name}, Bułka z piekarni`],
        ['add', 'add_recipe', 'Jajka na twardo'],
        ['add', 'add_exercise', 'Unoszenie nóg w zwisie na drążku XL'],
        ['add', 'add_training_plan', 'Brzuch'],
        ['add', 'add_training_plan', 'Brzuch B']
      ].sort()
    )
  })

  it('adds once what arrives twice, and does not double the shopping list', async () => {
    const { person, call, connection } = await connected({ mayWrite: true })
    const today: string = (await call('get_now')).data.date
    const egg = await foodNamed(person, 'jajko')
    const list = { items: [{ name: 'jajka', foodId: egg.id, grams: 600, pieces: 10 }, { name: 'papier do pieczenia', foodId: '', grams: 0, pieces: 1 }] }
    const tasks = { items: [{ kind: 'task', title: 'Podlać kwiaty', priority: 'low', date: today }] }

    expect((await call('add_shopping_items', list)).isError).toBe(false)
    expect((await call('add_plan_items', tasks)).isError).toBe(false)
    const shopping = () => json<{ items: { name: string, grams: number | null }[] }>(as(person).get('/api/v1/shopping/items'))
    const before = await shopping()
    expect(before.items.map((item) => item.grams).sort()).toEqual([600, null].sort())

    for (const [name, input] of [['add_shopping_items', list], ['add_plan_items', tasks]] as const) {
      const again = await call(name, input)
      expect(again.isError, name).toBe(false)
      expect(again.text, name).toContain('Nothing was added now')
    }
    expect(await shopping()).toEqual(before)
    expect(await itemsOf(person, today)).toHaveLength(1)
    expect(await recordOf(connection.id)).toHaveLength(2)

    // Something else is something else, and another connection of the same person is another.
    expect((await call('add_shopping_items', { items: [{ name: 'jajka', foodId: egg.id, grams: 300, pieces: 0 }] })).text).not.toContain('Nothing was added now')
    expect((await shopping()).items.find((item) => item.grams !== null)!.grams).toBe(900)
    const other = await connected({ mayWrite: true }, person)
    expect((await other.call('add_plan_items', tasks)).data.added).toHaveLength(1)
    expect(await itemsOf(person, today)).toHaveLength(2)
  })

  it('ticks off a task and a day of a habit, and unticks nothing', async () => {
    const { person, call } = await connected({ mayWrite: true })
    const today: string = (await call('get_now')).data.date
    const [taskId, eventId, walkId, waterId] = [newId(), newId(), newId(), newId()]
    await as(person).put(`/api/v1/planner/items/${taskId}`, { ...task, date: today, repeat: { every: 'day', interval: 1, weekdays: [], until: null } })
    await as(person).put(`/api/v1/planner/items/${eventId}`, { ...task, kind: 'event', title: 'Kino', date: today, energy: null })
    await as(person).put(`/api/v1/habits/${walkId}`, { ...habit, effectiveFrom: addDays(today, -3) })
    await as(person).put(`/api/v1/habits/${waterId}`, { ...habit, name: 'Woda', kind: 'quantity', unit: 'l', target: 2, minimalTarget: 1, minimalLabel: null, effectiveFrom: addDays(today, -3) })

    const done = await call('complete_task', { itemId: taskId })
    expect(done.data).toMatchObject({ done: 'Zadzwonić do mamy', on: today, nextRound: { date: addDays(today, 1) } })
    expect((await itemsOf(person, today)).find((item) => item.id === taskId)).toMatchObject({ doneDate: today, notes: 'po pracy', durationMin: 15 })
    expect((await call('complete_task', { itemId: taskId })).text).toContain('ticked off already')
    expect((await call('complete_task', { itemId: eventId })).isError).toBe(true)
    expect((await call('complete_task', { itemId: newId() })).isError).toBe(true)
    expect((await call('complete_task', { itemId: taskId, date: addDays(today, 1) })).isError).toBe(true)

    expect((await call('tick_habit', { habitId: walkId })).data).toMatchObject({ habit: 'Spacer', date: today, status: 'done' })
    expect((await call('tick_habit', { habitId: walkId, date: addDays(today, -1), status: 'minimal' })).data).toMatchObject({ date: addDays(today, -1), status: 'minimal' })
    expect((await call('tick_habit', { habitId: waterId, value: 1.5 })).data).toMatchObject({ status: 'minimal', value: 1.5, unit: 'l', target: 2 })
    // The whole amount of the day, which takes the place of what the day had.
    expect((await call('tick_habit', { habitId: waterId, value: 2.5 })).data).toMatchObject({ status: 'done', value: 2.5 })
    expect((await call('tick_habit', { habitId: walkId, date: addDays(today, -30) })).isError).toBe(true)
    expect((await call('tick_habit', { habitId: newId() })).isError).toBe(true)

    const day = (await call('get_day', { date: today })).data
    expect(day.habits.map((kept: { name: string, status: string }) => [kept.name, kept.status]).sort()).toEqual([['Spacer', 'done'], ['Woda', 'done']])
  })

  it('writes down a check-in, a weighing and a journal entry, and never over what is there', async () => {
    const { person, call, connection } = await connected({ mayWrite: true })
    const today: string = (await call('get_now')).data.date
    const yesterday = addDays(today, -1)
    await as(person).put(`/api/v1/checkins/${yesterday}`, { mood: 2, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: 'moje' })
    await as(person).put(`/api/v1/measurements/weight/${yesterday}`, { value: 80 })

    expect((await call('save_checkin', { mood: 4, energy: 3, sleepHours: 7.5, note: ' dobry dzień ' })).data.saved).toMatchObject({ date: today, mood: 4, energy: 3, stress: null, sleepHours: 7.5, note: 'dobry dzień' })
    expect((await call('save_checkin', { mood: 1 })).text).toContain('saved through this connection already')
    expect(await call('save_checkin', { date: yesterday, mood: 5 })).toMatchObject({ isError: true })
    expect((await call('save_checkin', { mood: 9 })).isError).toBe(true)
    const checkins = await json<{ items: { date: string, mood: number, note: string | null }[] }>(as(person).get(`/api/v1/checkins?from=${yesterday}&to=${today}`))
    expect(checkins.items.map(({ date, mood, note }) => [date, mood, note])).toEqual([[yesterday, 2, 'moje'], [today, 4, 'dobry dzień']])

    expect((await call('add_measurement', { metric: 'weight', value: 79.6 })).data.saved).toEqual({ metric: 'weight', date: today, value: 79.6 })
    expect((await call('add_measurement', { metric: 'weight', value: 75 })).text).toContain('79.6')
    expect(await call('add_measurement', { metric: 'weight', value: 70, date: yesterday })).toMatchObject({ isError: true })
    expect((await call('add_measurement', { metric: 'waist', value: 3 })).isError).toBe(true)
    expect((await call('add_measurement', { metric: 'waist', value: 86 })).isError).toBe(false)
    expect((await call('get_body', { from: yesterday, to: today })).data).toEqual({ weight: [{ date: yesterday, value: 80 }, { date: today, value: 79.6 }], waist: [{ date: today, value: 86 }] })

    const entry = { title: 'Wieczór', text: 'Długi spacer nad rzeką. Nikomu o tym nie mówię.' }
    expect((await call('add_journal_entry', entry)).data.added).toEqual({ date: today, title: 'Wieczór' })
    expect((await call('add_journal_entry', entry)).text).toContain('Nothing was added now')
    expect((await call('add_journal_entry', { text: '   ' })).isError).toBe(true)
    const journal = await json<{ items: { kind: string, title: string | null, body: string }[] }>(as(person).get(`/api/v1/journal?from=${today}&to=${today}`))
    expect(journal.items).toMatchObject([{ kind: 'free', title: 'Wieczór', body: entry.text }])

    // The record says that something was written, and keeps none of the words.
    const record = await recordOf(connection.id)
    expect(record.map((row) => [row.tool, row.label]).sort()).toEqual([['add_journal_entry', 'Wieczór'], ['add_measurement', '79,6 kg'], ['add_measurement', '86 cm'], ['save_checkin', '']])
    expect(JSON.stringify(record)).not.toMatch(/rzek|dobry dzień/)
  })
})

describe('changing', () => {
  it('needs a switch of its own', async () => {
    const person = await createPerson()
    const itemId = newId()
    await as(person).put(`/api/v1/planner/items/${itemId}`, { ...task, date: '2026-06-10' })
    const writer = await connected({ mayWrite: true }, person)
    expect((await writer.call('edit_plan_item', { itemId, title: 'Bez zgody' })).isError).toBe(true)
    expect((await itemsOf(person, '2026-06-10'))[0]!.title).toBe('Zadzwonić do mamy')
    // And the one for changing does not let it add.
    const editor = await connected({ mayEdit: true }, person)
    expect((await editor.call('edit_plan_item', { itemId, title: 'Za zgodą' })).isError).toBe(false)
    expect((await editor.call('complete_task', { itemId })).isError).toBe(true)
  })

  it('changes of a task only what was sent, and neither ticks nor unticks', async () => {
    const { person, call, connection } = await connected({ mayEdit: true })
    const DAY = '2026-06-10'
    const [taskId, eventId] = [newId(), newId()]
    await as(person).put(`/api/v1/planner/items/${taskId}`, { ...task, date: DAY, time: '18:00', doneDate: DAY })
    await as(person).put(`/api/v1/planner/items/${eventId}`, { ...task, kind: 'event', title: 'Kino', date: DAY, time: '20:00', energy: null })

    const moved = await call('edit_plan_item', { itemId: taskId, date: addDays(DAY, 1), time: '19:30' })
    expect(moved.data).toMatchObject({ changed: { itemId: taskId, kind: 'task', date: addDays(DAY, 1), time: '19:30' }, was: { date: DAY, time: '18:00' } })
    const [changed] = await itemsOf(person, addDays(DAY, 1))
    expect(changed).toMatchObject({ title: 'Zadzwonić do mamy', notes: 'po pracy', durationMin: 15, priority: 'normal', energy: 'low', date: addDays(DAY, 1), time: '19:30', doneDate: DAY })

    // null clears what can be empty, and a task without a day has no hour either.
    expect((await call('edit_plan_item', { itemId: taskId, date: null, durationMin: null, notes: '' })).data.changed).toMatchObject({ date: null, time: null, durationMin: null, notes: '' })
    expect((await call('edit_plan_item', { itemId: taskId, repeat: { every: 'week', interval: 1, weekdays: [1] } })).isError).toBe(true)
    expect((await call('edit_plan_item', { itemId: eventId, date: null })).isError).toBe(true)
    expect((await call('edit_plan_item', { itemId: eventId, repeat: { every: 'week', interval: 2, weekdays: [3] }, energy: 'high' })).data.changed).toMatchObject({ kind: 'event', energy: null, repeat: { every: 'week', interval: 2, weekdays: [3], until: null } })
    expect((await call('edit_plan_item', { itemId: newId(), title: 'Nic' })).isError).toBe(true)

    // The same again changes nothing, and is not written down as a change.
    const same = await call('edit_plan_item', { itemId: taskId, notes: '' })
    expect(same).toMatchObject({ isError: false })
    expect(same.text).toContain('nothing was changed')
    expect((await recordOf(connection.id)).map((row) => [row.kind, row.tool, row.label])).toEqual([['edit', 'edit_plan_item', 'Zadzwonić do mamy'], ['edit', 'edit_plan_item', 'Zadzwonić do mamy'], ['edit', 'edit_plan_item', 'Kino']])
  })

  it('changes a training plan and leaves its days their ids, and the person their choice of plan', async () => {
    const { person, call } = await connected({ mayEdit: true })
    const [squat, press] = ((await call('search_exercises', { name: 'squat', muscle: 'any', equipment: 'barbell' })).data.exercises as { exerciseId: string }[]).map((found) => found.exerciseId)
    const [activeId, waitingId, dayA, dayB, entryA] = [newId(), newId(), newId(), newId(), newId()]
    const entry = { supersetGroup: null, note: 'wolno w dół', sets: 3, repMin: 5, repMax: 8, targetRir: 2, restSec: 180, progression: { type: 'double', incrementKg: 5 } }
    const days = [{ id: dayA, name: 'Nogi', weekdays: [1], exercises: [{ id: entryA, exerciseId: squat!, ...entry }] }, { id: dayB, name: 'Lekki', weekdays: [4], exercises: [{ id: newId(), exerciseId: squat!, ...entry, sets: 2 }] }]
    await as(person).put(`/api/v1/programs/${activeId}`, { name: 'Mój plan', note: null, active: true, days: [{ ...days[0]!, id: newId(), exercises: [] }] })
    await as(person).put(`/api/v1/programs/${waitingId}`, { name: 'Na później', note: 'od stycznia', active: false, days })
    const waiting = async () => (await programsOf(person)).find((program) => program.id === waitingId)!

    // Only the name: the days are not touched.
    expect((await call('edit_training_plan', { programId: waitingId, name: 'Od stycznia' })).data.changed).toMatchObject({ name: 'Od stycznia', active: false })
    expect(await waiting()).toMatchObject({ name: 'Od stycznia', note: 'od stycznia', active: false, days })

    const wanted = { programId: waitingId, days: [{ dayId: dayB }, { dayId: dayA, name: 'Nogi ciężko', exercises: [{ exerciseId: squat, sets: 4, repMin: 3, repMax: 5 }, { exerciseId: press, sets: 3, repMin: 8, repMax: 10, note: null }] }, { name: 'Nowy', weekdays: [6], exercises: [{ exerciseId: press, sets: 2, repMin: 10, repMax: 12, incrementKg: 1 }] }] }
    const changed = await call('edit_training_plan', wanted)
    expect(changed.data).toMatchObject({ changed: { active: false, days: [{ dayId: dayB, name: 'Lekki', exercises: 1 }, { dayId: dayA, name: 'Nogi ciężko', exercises: 2 }, { name: 'Nowy', exercises: 1 }] }, daysTakenOut: [] })
    const after = await waiting()
    expect(after.days.map((planDay) => planDay.id).slice(0, 2)).toEqual([dayB, dayA])
    expect(after.days[0]).toEqual(days[1])
    // An exercise that stays keeps its id and what was not sent; a new one gets the usual.
    expect(after.days[1]!.exercises).toMatchObject([{ id: entryA, exerciseId: squat, sets: 4, repMin: 3, repMax: 5, note: 'wolno w dół', restSec: 180, targetRir: 2, progression: { type: 'double', incrementKg: 5 } }, { exerciseId: press, note: null, restSec: null, progression: { type: 'double', incrementKg: 2.5 } }])
    expect(after.days[2]).toMatchObject({ name: 'Nowy', weekdays: [6], exercises: [{ exerciseId: press, progression: { incrementKg: 1 } }] })
    expect(new Set(after.days.flatMap((planDay) => [planDay.id, ...planDay.exercises.map((exercise) => exercise.id)])).size).toBe(7)
    expect((await programsOf(person)).map((program) => [program.id, program.active])).toEqual([[activeId, true], [waitingId, false]])

    // The same again asks for the same plan: nothing new is made of it.
    expect((await call('edit_training_plan', { ...wanted, days: [{ dayId: dayB }, { dayId: dayA }, { dayId: after.days[2]!.id }] })).text).toContain('nothing was changed')

    const shorter = await call('edit_training_plan', { programId: waitingId, days: [{ dayId: dayA }] })
    expect(shorter.data.daysTakenOut).toEqual(['Lekki', 'Nowy'])
    for (const bad of [{ days: [{ dayId: newId() }] }, { days: [{ dayId: dayA }, { dayId: dayA }] }, { days: [{ name: 'Bez ćwiczeń' }] }, { days: [] }, { days: [{ dayId: dayA, exercises: [{ exerciseId: newId(), sets: 3, repMin: 5, repMax: 8 }] }] }, { days: [{ dayId: dayA, exercises: [{ exerciseId: squat, sets: 3, repMin: 9, repMax: 8 }] }] }]) {
      expect((await call('edit_training_plan', { programId: waitingId, ...bad })).isError, JSON.stringify(bad)).toBe(true)
    }
    expect((await call('edit_training_plan', { programId: newId(), name: 'Nic' })).isError).toBe(true)
    expect((await waiting()).days.map((planDay) => planDay.id)).toEqual([dayA])
  })

  it('changes a recipe of the person\'s own, and none that came with the app', async () => {
    const { person, call } = await connected({ mayEdit: true })
    const [egg, butter] = [await foodNamed(person, 'jajko'), await foodNamed(person, 'masło')]
    const recipeId = newId()
    const original = { name: 'Jajecznica', ingredients: [{ foodId: egg.id, grams: 180, measure: { count: 3, unit: 'piece' } }], steps: [{ text: 'Rozbij jajka.', timerMin: null }, { text: 'Smaż.', timerMin: 3 }], minutes: 10, cookedG: 160, servings: 1 }
    await as(person).put(`/api/v1/recipes/${recipeId}`, original)

    // The name alone: what goes in is the same, so the weight somebody measured stays.
    expect((await call('edit_recipe', { recipeId, name: 'Jajecznica na maśle', servings: 2 })).data).toMatchObject({ changed: { name: 'Jajecznica na maśle', servings: 2 }, was: { name: 'Jajecznica', servings: 1 } })
    expect(await recipeOf(person, recipeId)).toMatchObject({ ...original, name: 'Jajecznica na maśle', servings: 2, cookedG: 160 })

    const more = await call('edit_recipe', { recipeId, ingredients: [{ foodId: egg.id, grams: 180, measure: { count: 3, unit: 'piece' } }, { foodId: butter.id, grams: 10 }], steps: [{ text: 'Rozpuść masło.' }, { was: 2, text: 'Smaż na małym ogniu.' }, { was: 1, text: 'Wbij jajka.', timerMin: 1 }] })
    expect(more.data.cookedWeightForgotten).toContain('forgotten')
    const changed = await recipeOf(person, recipeId)
    expect(changed).toMatchObject({ cookedG: null, minutes: 10, steps: [{ text: 'Rozpuść masło.', timerMin: null }, { text: 'Smaż na małym ogniu.', timerMin: 3 }, { text: 'Wbij jajka.', timerMin: 1 }] })
    expect(changed.ingredients.map(({ foodId, grams, measure }) => [foodId, grams, measure])).toEqual([[egg.id, 180, { count: 3, unit: 'piece' }], [butter.id, 10, null]])
    expect(more.data.changed.perServing.kcal).toBeGreaterThan(0)

    for (const bad of [{ steps: [{ was: 7, text: 'Nie ma takiego.' }] }, { steps: [{ was: 1, text: 'Raz.' }, { was: 1, text: 'Dwa.' }] }, { ingredients: [] }, { ingredients: [{ foodId: newId(), grams: 10 }] }, { servings: 0 }]) {
      expect((await call('edit_recipe', { recipeId, ...bad })).isError, JSON.stringify(bad)).toBe(true)
    }
    expect(await recipeOf(person, recipeId)).toEqual(changed)

    const ready = (await json<{ items: { id: string, name: string }[] }>(as(person).get('/api/v1/recipes/ready'))).items[0]!
    const refused = await call('edit_recipe', { recipeId: ready.id, name: 'Moje' })
    expect(refused).toMatchObject({ isError: true })
    expect(refused.text).toContain('came with the app')
    expect((await recipeOf(person, ready.id)).name).toBe(ready.name)
  })

  it('never lets a photograph of a step go', () => {
    const steps = [{ text: 'Pokrój.', timerMin: null }, { text: 'Smaż.', timerMin: 5, pictureId: 'a-photograph' }, { text: 'Podaj.', timerMin: null, pictureId: null }] as RecipeStep[]
    // A step that says which one it was keeps everything of it but its words and its timer.
    expect(nextSteps(steps, [{ was: 2, text: 'Smaż krócej.', timerMin: 3 }, { text: 'Nowy krok.' }, { was: 1, text: 'Pokrój drobno.' }])).toEqual([{ text: 'Smaż krócej.', timerMin: 3, pictureId: 'a-photograph' }, { text: 'Nowy krok.', timerMin: null }, { text: 'Pokrój drobno.', timerMin: null }])
    expect(nextSteps(steps, [{ was: 2, text: 'Smaż.', timerMin: null }])).toEqual([{ text: 'Smaż.', timerMin: null, pictureId: 'a-photograph' }])
    // Leaving it out, or writing it anew, would take the photograph away with it.
    expect(nextSteps(steps, [{ was: 1, text: 'Pokrój.' }, { was: 3, text: 'Podaj.' }])).toContain('photograph')
    expect(nextSteps(steps, [{ text: 'Pokrój.' }, { text: 'Smaż.' }, { text: 'Podaj.' }])).toContain('Step 2')
    expect(nextSteps(steps, [])).toContain('photograph')
    expect(nextSteps(steps.slice(0, 1), [])).toEqual([])
  })

  it('changes an exercise of the person\'s own, and none of the catalogue', async () => {
    const { person, call } = await connected({ mayEdit: true })
    const [exerciseId, otherId] = [newId(), newId()]
    await as(person).put(`/api/v1/exercises/${exerciseId}`, { name: 'Wiosłowanie linką', equipment: 'cable', tracking: 'weight_reps', primaryMuscles: ['lats'], secondaryMuscles: ['biceps'] })
    await as(person).put(`/api/v1/exercises/${otherId}`, { name: 'Face pull', equipment: 'cable', tracking: 'weight_reps', primaryMuscles: ['shoulders'], secondaryMuscles: [] })
    const mine = async (id: string) => (await json<{ items: { id: string, name: string, equipment: string, tracking: string, primaryMuscles: string[], secondaryMuscles: string[], archived: boolean }[] }>(as(person).get('/api/v1/exercises'))).items.find((exercise) => exercise.id === id)!

    const changed = await call('edit_exercise', { exerciseId, name: 'Wiosłowanie siedząc', primaryMuscles: ['lats', 'middle_back'], secondaryMuscles: ['biceps', 'lats'] })
    expect(changed.data).toMatchObject({ changed: { name: 'Wiosłowanie siedząc', tracking: 'weight_reps' }, was: { name: 'Wiosłowanie linką', primaryMuscles: ['lats'] } })
    expect(await mine(exerciseId)).toMatchObject({ name: 'Wiosłowanie siedząc', equipment: 'cable', tracking: 'weight_reps', primaryMuscles: ['lats', 'middle_back'], secondaryMuscles: ['biceps'] })
    expect((await call('edit_exercise', { exerciseId, equipment: 'cable' })).text).toContain('nothing was changed')
    expect((await call('edit_exercise', { exerciseId, name: 'face PULL' })).text).toContain('already has')
    expect((await call('edit_exercise', { exerciseId, primaryMuscles: [] })).isError).toBe(true)

    const [common] = (await call('search_exercises', { name: 'squat', muscle: 'any', equipment: 'barbell' })).data.exercises as { exerciseId: string, name: string }[]
    const refused = await call('edit_exercise', { exerciseId: common!.exerciseId, name: 'Mój przysiad' })
    expect(refused.text).toContain('catalogue')
    // One the person removed is not brought back by a change.
    expect((await as(person).delete(`/api/v1/exercises/${otherId}`)).status).toBe(200)
    expect((await call('edit_exercise', { exerciseId: otherId, name: 'Wraca' })).isError).toBe(true)
    expect(await mine(otherId)).toMatchObject({ name: 'Face pull', archived: true })
  })
})
