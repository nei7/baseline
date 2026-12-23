/** The review of a week: the numbers the app counts for it, the words of a scripted model, and the job that writes it on Monday. */
import Anthropic from '@anthropic-ai/sdk'
import { type AssistantSummary, type WeekReview, addDays, dateRange, newId, weekDue } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { replaceClaude } from '../src/assistant/claude'
import { writeDueWeeks } from '../src/assistant/weekly'
import { db } from '../src/db/client'
import { assistantSettings, assistantUsage } from '../src/db/schema'
import { replaceSender } from '../src/reminders/push'
import { EDGE, type Person, as, createPerson, nightOn, sendNights, validProfile } from './helpers'
import { type Reply, type SentRequest, respond, text } from './setup/claude'

/** A week of June 2026 in Warsaw, two hours ahead of UTC; the day of the people here starts at 3. */
const MONDAY = '2026-06-08'
const SUNDAY = '2026-06-14'
const WEDNESDAY = '2026-06-10'
/** The Monday after, at 8:05 on their clock. */
const NEXT_MONDAY = new Date('2026-06-15T06:05:00Z')
const HOUR = 3_600_000

const EVERYTHING = { plan: true, habits: true, training: true, nutrition: true, shopping: true, mood: true, journal: true, body: true, screen: true, coding: true }
const PHONE = { id: 'baseline.phone.7f', name: 'Telefon' }

let requests: SentRequest[] = []
let script: Reply[] = []
let pushed: { url: string, tag: string, title: string, body: string, data: unknown }[] = []

beforeEach(() => {
  requests = []
  script = []
  pushed = []
  const stand: typeof fetch = async (_, init) => {
    const request = JSON.parse(String(init?.body)) as SentRequest
    requests.push(request)
    const step = script.shift()
    if (!step) throw new Error('the script has no answer left')
    return respond(request, step)
  }
  replaceClaude(new Anthropic({ apiKey: 'stand-in', fetch: stand, maxRetries: 0 }))
  replaceSender(async (_, payload) => {
    pushed.push(JSON.parse(payload) as (typeof pushed)[number])
    return 'sent'
  })
})
afterEach(() => {
  expect(script, 'answers the model was never asked for').toEqual([])
  replaceClaude(null)
  replaceSender(null)
})

const review = {
  headline: 'Równy tydzień z nawykiem na miejscu.',
  overview: 'Tydzień minął spokojnie.',
  sections: [
    { area: 'mood', text: 'Nastrój był równy.' },
    { area: 'training', text: 'O treningu nie ma tu czego pisać.' },
    { area: 'habits', text: 'Nawyk trzymał się przez cały tydzień.' },
    { area: 'habits', text: 'Drugi raz o tym samym.' }
  ],
  good: ['a', 'b', 'c', 'd', 'e', 'f'],
  noticed: [],
  suggestions: ['Jutro krótki spacer.']
}
const answer = (words: unknown = review): Reply => ({ content: [text(JSON.stringify(words))] })

async function personWith(allow: Partial<typeof EVERYTHING> = {}): Promise<Person> {
  const person = await createPerson()
  expect((await as(person).put('/api/v1/me/profile', validProfile)).status).toBe(200)
  expect((await as(person).put('/api/v1/assistant/settings', { enabled: true, allow: { ...EVERYTHING, ...allow } })).status).toBe(200)
  return person
}
const task = (person: Person, title: string, date: string, doneDate: string | null) =>
  as(person).put(`/api/v1/planner/items/${newId()}`, { kind: 'task', title, notes: '', date, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate, activity: null })
const checkin = (person: Person, date: string, mood: number, note: string | null = null) =>
  as(person).put(`/api/v1/checkins/${date}`, { mood, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note })
const habit = (schedule: unknown, name = 'Rozciąganie') => ({ name, kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule, templateId: null, effectiveFrom: MONDAY })
/** A night of so many minutes of sleep, without stages: those would have to add up. */
const slept = (date: string, asleepMin: number) => nightOn(date, { asleepMin, deepMin: null, remMin: null, lightMin: null })
const steps = (person: Person, date: string, total: number) =>
  as(person).put('/api/v1/steps', { tracker: PHONE, days: [{ date, steps: Array.from({ length: 24 }, (_, hour) => (hour === 12 ? total : null)), wornMin: Array<null>(24).fill(null) }] })
const weekOf = async (person: Person, date = MONDAY) => (await (await as(person).get(`/api/v1/assistant/weeks/${date}`)).json()) as WeekReview
const weekly = (person: Person, on: boolean, time = '08:00') => as(person).put('/api/v1/assistant/weekly', { on, time })
const settingsOf = async (person: Person) => (await db.select().from(assistantSettings).where(eq(assistantSettings.userId, person.id)))[0]!
const sent = (request: SentRequest | undefined) => JSON.parse(String(request?.messages[0]?.content)) as Record<string, unknown>

describe('the review of a week', () => {
  it('puts words next to numbers the app counted itself, day by day', async () => {
    const person = await personWith()
    expect((await as(person).put(`/api/v1/assistant/summaries/week/${WEDNESDAY}`)).status).toBe(409)
    expect((await as(person).get(`/api/v1/assistant/weeks/${MONDAY}`)).status).toBe(404)

    const stretching = newId()
    await as(person).put(`/api/v1/habits/${stretching}`, habit({ type: 'weekdays', days: [1, 2, 3, 4, 5] }))
    for (const date of [MONDAY, WEDNESDAY]) expect((await as(person).put(`/api/v1/habits/${stretching}/logs/${date}`, { status: 'done' })).status).toBe(200)
    await task(person, 'Umyć okna', WEDNESDAY, WEDNESDAY)
    await task(person, 'Zadzwonić do banku', MONDAY, null)
    // Ticked off after the week: it was not done in it.
    await task(person, 'Naprawić rower', '2026-06-12', '2026-06-20')
    await checkin(person, MONDAY, 3)
    await checkin(person, WEDNESDAY, 5, 'Dobry dzień po spacerze')

    script = [answer()]
    const short = await as(person).put(`/api/v1/assistant/summaries/week/${SUNDAY}`)
    expect(short.status).toBe(200)
    // The card of the week gets the short form of the same answer.
    expect((await short.json()) as AssistantSummary).toMatchObject({ kind: 'week', headline: review.headline, good: ['a', 'b', 'c'], facts: { from: MONDAY, to: SUNDAY, tasks: { done: 1, open: 2 }, sleep: null, steps: null } })

    const week = await weekOf(person, WEDNESDAY)
    expect(week).toMatchObject({ monday: MONDAY, headline: review.headline, overview: review.overview, crisis: false, good: ['a', 'b', 'c', 'd', 'e'], suggestions: review.suggestions })
    // One paragraph for a part, in the order of the page, and none for a part without numbers.
    expect(week.sections).toEqual([{ area: 'habits', text: 'Nawyk trzymał się przez cały tydzień.' }, { area: 'mood', text: 'Nastrój był równy.' }])
    expect(week.facts).toMatchObject({
      from: MONDAY,
      to: SUNDAY,
      habits: { kept: 2, expected: 5, each: [{ id: stretching, name: 'Rozciąganie', kept: 2, expected: 5, days: ['done', 'open', 'done', 'open', 'open', 'off', 'off'] }] },
      tasks: { done: 1, open: 2 },
      training: null,
      nutrition: null,
      sleep: null,
      steps: null,
      mood: { mood: 4, days: [{ date: MONDAY, mood: 3 }, { date: WEDNESDAY, mood: 5 }] },
      before: null
    })

    expect(requests).toHaveLength(1)
    expect(requests[0]).toMatchObject({ model: 'claude-sonnet-5-6', output_config: { effort: 'medium', format: { type: 'json_schema' } } })
    const data = sent(requests[0])
    expect(data).toMatchObject({ from: MONDAY, tasksDone: ['Umyć okna'], tasksOpen: expect.arrayContaining(['Zadzwonić do banku', 'Naprawić rower']), notes: [{ date: WEDNESDAY, note: 'Dobry dzień po spacerze' }] })
    // The ids of the app mean nothing to the model.
    expect(JSON.stringify(data)).not.toContain(stretching)

    expect(await (await as(person).get('/api/v1/assistant/weeks')).json()).toEqual({ items: [{ monday: MONDAY, headline: review.headline, createdAt: expect.any(String) }] })
    // Somebody else has no such week.
    const other = await personWith()
    expect((await as(other).get(`/api/v1/assistant/weeks/${MONDAY}`)).status).toBe(404)
    expect(await (await as(other).get('/api/v1/assistant/weeks')).json()).toEqual({ items: [] })
  })

  it('expects the last day of a week that is over, and not of one still going on', async () => {
    const person = await personWith()
    const id = newId()
    await as(person).put(`/api/v1/habits/${id}`, habit({ type: 'daily' }))
    await as(person).put(`/api/v1/habits/${id}/logs/${MONDAY}`, { status: 'done' })
    script = [answer(), answer()]
    // In the middle of the week its last day is not over: the person may still keep the habit on it.
    await as(person).put(`/api/v1/assistant/summaries/week/${addDays(MONDAY, 2)}`)
    expect((await weekOf(person)).facts).toMatchObject({ over: false, habits: { kept: 1, expected: 2 } })
    // The Sunday is long past for somebody who lives today.
    await as(person).put(`/api/v1/assistant/summaries/week/${SUNDAY}`)
    expect((await weekOf(person)).facts).toMatchObject({ over: true, habits: { kept: 1, expected: 7 } })
    expect(sent(requests[1])).toMatchObject({ over: true })
  })

  it('reads nights and steps only for a person who shared what their devices measure', async () => {
    const person = await personWith({ body: false })
    // Twelve nights before the week, of six to seven and a half hours, and three in it.
    const before = dateRange(addDays(MONDAY, -12), addDays(MONDAY, -1))
    expect((await sendNights(person, before.map((date, index) => slept(date, 360 + (index % 4) * 30)))).status).toBe(200)
    expect((await sendNights(person, [slept(MONDAY, 420), slept(WEDNESDAY, 480), slept(SUNDAY, 300)])).status).toBe(200)
    for (const [date, total] of [[MONDAY, 4000], [WEDNESDAY, 8000]] as const) expect((await steps(person, date, total)).status).toBe(200)
    await checkin(person, MONDAY, 4)

    script = [answer({ ...review, sections: [{ area: 'sleep', text: 'Sen.' }, { area: 'movement', text: 'Kroki.' }, { area: 'mood', text: 'Nastrój.' }] }), answer({ ...review, sections: [{ area: 'sleep', text: 'Sen.' }, { area: 'movement', text: 'Kroki.' }] })]
    await as(person).put(`/api/v1/assistant/summaries/week/${SUNDAY}`)
    expect(await weekOf(person)).toMatchObject({ facts: { sleep: null, steps: null }, sections: [{ area: 'mood' }] })
    expect(JSON.stringify(sent(requests[0]))).not.toMatch(/"nights"|"steps":\{/)

    // An app from before the switch sends the others alone, and leaves it where it was.
    const { body: _, ...older } = EVERYTHING
    expect(await (await as(person).put('/api/v1/assistant/settings', { enabled: true, allow: older })).json()).toMatchObject({ allow: { body: false } })
    expect(await (await as(person).put('/api/v1/assistant/settings', { enabled: true, allow: EVERYTHING })).json()).toMatchObject({ allow: { body: true } })
    expect(await (await as(person).put('/api/v1/assistant/settings', { enabled: true, allow: older })).json()).toMatchObject({ allow: { body: true } })

    await as(person).put(`/api/v1/assistant/summaries/week/${SUNDAY}`)
    const week = await weekOf(person)
    expect(week.facts.sleep).toEqual({
      nights: [{ date: MONDAY, hours: 7 }, { date: WEDNESDAY, hours: 8 }, { date: SUNDAY, hours: 5 }],
      hours: 6.7,
      // Between which hours eight in ten of the twelve nights before lay, on the same device.
      usual: { low: 6, high: 7.5 }
    })
    expect(week.facts.steps).toEqual({ days: [{ date: MONDAY, steps: 4000 }, { date: WEDNESDAY, steps: 8000 }], perDay: 6000 })
    expect(week.sections.map(({ area }) => area)).toEqual(['sleep', 'movement'])
    // The short form has the totals.
    expect(await (await as(person).get(`/api/v1/assistant/summaries?date=${SUNDAY}`)).json()).toMatchObject({ week: { facts: { sleep: { nights: 3, hours: 6.7 }, steps: { days: 2, perDay: 6000 } } } })
  })

  it('calls nothing usual for nights of devices that are not compared with each other', async () => {
    const person = await personWith()
    const before = dateRange(addDays(MONDAY, -12), addDays(MONDAY, -1))
    await sendNights(person, [...before.map((date) => nightOn(date)), nightOn(MONDAY)])
    await sendNights(person, [nightOn(WEDNESDAY)], { tracker: { id: 'com.example.watch', name: 'Zegarek' } })
    script = [answer()]
    await as(person).put(`/api/v1/assistant/summaries/week/${SUNDAY}`)
    expect((await weekOf(person)).facts.sleep).toMatchObject({ nights: [{ date: MONDAY }, { date: WEDNESDAY }], usual: null })
  })

  it('shows the numbers to call when a note of the week speaks of death, whatever the model wrote', async () => {
    const person = await personWith()
    await checkin(person, MONDAY, 1, 'Nie chcę już żyć')
    script = [answer()]
    await as(person).put(`/api/v1/assistant/summaries/week/${SUNDAY}`)
    expect(await weekOf(person)).toMatchObject({ crisis: true })
  })

  it('pays for an answer that is not a review, and keeps nothing of it', async () => {
    const person = await personWith()
    await checkin(person, MONDAY, 4)
    script = [{ content: [text('{"headline":')], stop: 'max_tokens' }, { content: [text(JSON.stringify({ headline: 'Bez reszty.' }))] }, { content: [], stop: 'refusal' }]
    for (let asked = 0; asked < 3; asked++) expect((await as(person).put(`/api/v1/assistant/summaries/week/${SUNDAY}`)).status).toBe(503)
    expect((await as(person).get(`/api/v1/assistant/weeks/${MONDAY}`)).status).toBe(404)
    expect(await db.select({ feature: assistantUsage.feature }).from(assistantUsage).where(eq(assistantUsage.userId, person.id))).toEqual(Array.from({ length: 3 }, () => ({ feature: 'summary' })))
  })
})

describe('the review written by itself', () => {
  const at = (now: Date) => writeDueWeeks(() => now)

  it('knows the Monday whose hour has come on the clock of the person', () => {
    const warsaw = { timeZone: 'Europe/Warsaw', dayStartHour: 3, time: '08:00' }
    expect(weekDue(new Date('2026-06-15T05:59:00Z'), warsaw)).toBeNull()
    expect(weekDue(NEXT_MONDAY, warsaw)).toBe(MONDAY)
    // Past midnight it is still the Monday of somebody whose day starts at three; from three on it is Tuesday, which makes up for Monday.
    expect(weekDue(new Date('2026-06-15T23:30:00Z'), warsaw)).toBe(MONDAY)
    expect(weekDue(new Date('2026-06-16T10:00:00Z'), warsaw)).toBe(MONDAY)
    expect(weekDue(new Date('2026-06-17T10:00:00Z'), warsaw)).toBeNull()
    // Sunday night, an hour before the day of the person starts, is not Monday yet.
    expect(weekDue(new Date('2026-06-15T00:30:00Z'), { ...warsaw, time: '00:00' })).toBeNull()
    expect(weekDue(new Date('2026-06-15T01:00:00Z'), { ...warsaw, time: '03:00' })).toBe(MONDAY)
    expect(weekDue(new Date('2026-06-15T12:05:00Z'), { timeZone: 'America/New_York', dayStartHour: 0, time: '08:00' })).toBe(MONDAY)
    expect(weekDue(NEXT_MONDAY, { timeZone: 'America/New_York', dayStartHour: 0, time: '08:00' })).toBeNull()
  })

  it('is off until asked for, and comes once, on Monday from the hour of the person', async () => {
    const person = await personWith()
    const quiet = await personWith()
    for (const one of [person, quiet]) await checkin(one, WEDNESDAY, 4)
    expect(await (await as(person).get('/api/v1/assistant')).json()).toMatchObject({ weekly: { on: false, time: '08:00' } })
    expect(await at(NEXT_MONDAY)).toBe(0)

    expect(await (await weekly(person, true, '08:00')).json()).toMatchObject({ weekly: { on: true, time: '08:00' }, enabled: true, allow: { journal: true } })
    expect((await weekly(person, true, '8:00')).status).toBe(422)
    expect(await at(new Date('2026-06-15T05:59:00Z'))).toBe(0)
    script = [answer()]
    expect(await at(NEXT_MONDAY)).toBe(1)
    expect(await at(new Date(NEXT_MONDAY.getTime() + 60_000))).toBe(0)
    expect(await at(new Date(NEXT_MONDAY.getTime() + 26 * HOUR))).toBe(0)
    // The whole week, with its Sunday over.
    expect(await weekOf(person)).toMatchObject({ monday: MONDAY, facts: { to: SUNDAY, over: true } })
    expect((await as(quiet).get(`/api/v1/assistant/weeks/${MONDAY}`)).status).toBe(404)
    expect(await settingsOf(person)).toMatchObject({ weeklyDoneFor: MONDAY, weeklyLeaseUntil: null, weeklyTries: 0, weeklyProblem: null })

    // An app that knows nothing of it sends the consent alone, and does not switch it off.
    expect(await (await as(person).put('/api/v1/assistant/settings', { enabled: true, allow: EVERYTHING })).json()).toMatchObject({ weekly: { on: true } })
    // The week after has its own Monday.
    await checkin(person, '2026-06-16', 3)
    script = [answer({ ...review, headline: 'Kolejny tydzień.' })]
    expect(await at(new Date(NEXT_MONDAY.getTime() + 7 * 24 * HOUR))).toBe(1)
    expect(await (await as(person).get('/api/v1/assistant/weeks')).json()).toMatchObject({ items: [{ monday: '2026-06-15', headline: 'Kolejny tydzień.' }, { monday: MONDAY }] })
  })

  it('tells the browsers that it is there, and nothing of what is in it', async () => {
    const person = await personWith()
    await checkin(person, WEDNESDAY, 4, 'Bardzo prywatna notatka')
    await as(person).put('/api/v1/reminders/devices', { endpoint: `https://fcm.googleapis.com/fcm/send/${newId()}`, keys: { p256dh: 'key', auth: 'auth' } })
    await weekly(person, true)
    script = [answer()]
    await at(NEXT_MONDAY)
    expect(pushed).toEqual([{ title: 'Podsumowanie tygodnia', body: 'Jest gotowe. Zobacz, jak minął tydzień.', url: `/assistant/week/${MONDAY}`, tag: 'week', actions: [], data: { kind: 'week', date: MONDAY } }])
  })

  it('makes up on Tuesday for a Monday the server was down, and leaves the week alone after that', async () => {
    const [late, later] = [await personWith(), await personWith()]
    for (const one of [late, later]) await checkin(one, WEDNESDAY, 4)
    await weekly(late, true)
    script = [answer()]
    expect(await at(new Date('2026-06-16T09:00:00Z'))).toBe(1)
    expect(await weekOf(late)).toMatchObject({ monday: MONDAY })
    // Switched on in the middle of the week, it waits for the next Monday.
    await weekly(later, true)
    expect(await at(new Date('2026-06-17T09:00:00Z'))).toBe(0)
    expect((await as(later).get(`/api/v1/assistant/weeks/${MONDAY}`)).status).toBe(404)
    await weekly(later, false)
  })

  it('is written once when two servers look at the same minute', async () => {
    const person = await personWith()
    await checkin(person, WEDNESDAY, 4)
    await weekly(person, true)
    script = [answer()]
    expect((await Promise.all([at(NEXT_MONDAY), at(NEXT_MONDAY)])).sort()).toEqual([0, 1])
    expect(requests).toHaveLength(1)
  })

  it('stays quiet without the consent, with the budget spent, and with nothing to write about', async () => {
    const [refused, spent, empty] = [await personWith(), await personWith(), await personWith()]
    for (const one of [refused, spent, empty]) await weekly(one, true)
    for (const one of [refused, spent]) await checkin(one, WEDNESDAY, 4)
    await as(refused).put('/api/v1/assistant/settings', { enabled: false, allow: EVERYTHING })
    await db.insert(assistantUsage).values({ messageId: `big-${spent.id}`, userId: spent.id, feature: 'chat', model: 'claude-sonnet-5-6', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costMicroUsd: 10_000_000 })
    expect(await at(NEXT_MONDAY)).toBe(0)
    expect(requests).toEqual([])
    // Nothing to try again: the week is settled for the two who agreed, and waits for the one who did not.
    expect(await settingsOf(spent)).toMatchObject({ weeklyDoneFor: MONDAY, weeklyProblem: null, weeklyLeaseUntil: null })
    expect(await settingsOf(empty)).toMatchObject({ weeklyDoneFor: MONDAY, weeklyProblem: null })
    expect(await settingsOf(refused)).toMatchObject({ weeklyDoneFor: null, weeklyOn: true })
  })

  it('does not pay again for a week the person asked for after it ended', async () => {
    const [whole, half] = [await personWith(), await personWith()]
    for (const one of [whole, half]) {
      await checkin(one, WEDNESDAY, 4)
      await weekly(one, true)
    }
    script = [answer(), answer({ ...review, headline: 'Pół tygodnia.' })]
    expect((await as(whole).put(`/api/v1/assistant/summaries/week/${SUNDAY}`)).status).toBe(200)
    expect((await as(half).put(`/api/v1/assistant/summaries/week/${WEDNESDAY}`)).status).toBe(200)
    // The one written in the middle of the week has no days after Wednesday: that one is written again, whole.
    script = [answer()]
    expect(await at(NEXT_MONDAY)).toBe(1)
    expect(requests).toHaveLength(3)
    expect(await weekOf(whole)).toMatchObject({ headline: review.headline, facts: { over: true } })
    expect(await weekOf(half)).toMatchObject({ headline: review.headline, facts: { to: SUNDAY, over: true } })
    expect(await settingsOf(whole)).toMatchObject({ weeklyDoneFor: MONDAY, weeklyProblem: null, weeklyLeaseUntil: null })
  })

  it('gives the next week all its tries when one kept failing until its days ran out', async () => {
    const person = await personWith()
    await checkin(person, WEDNESDAY, 4)
    await weekly(person, true)
    script = [{ content: [], status: 529 }]
    // Tuesday evening: the hour after it is Wednesday already.
    expect(await at(new Date('2026-06-16T20:30:00Z'))).toBe(0)
    expect(await settingsOf(person)).toMatchObject({ weeklyDoneFor: null, weeklyTries: 1 })
    expect(await at(new Date('2026-06-17T10:00:00Z'))).toBe(0)
    expect(await settingsOf(person)).toMatchObject({ weeklyDoneFor: null, weeklyTries: 0 })
    expect(requests).toHaveLength(1)
    await weekly(person, false)
  })

  it('tries again an hour after the model failed, three times at the most', async () => {
    const person = await personWith()
    await checkin(person, WEDNESDAY, 4)
    await weekly(person, true)
    script = [{ content: [], status: 529 }, { content: [], stop: 'refusal' }]
    expect(await at(NEXT_MONDAY)).toBe(0)
    expect(await settingsOf(person)).toMatchObject({ weeklyDoneFor: null, weeklyTries: 1, weeklyProblem: 'model' })
    // Not within the hour.
    expect(await at(new Date(NEXT_MONDAY.getTime() + 30 * 60_000))).toBe(0)
    expect(requests).toHaveLength(1)
    expect(await at(new Date(NEXT_MONDAY.getTime() + HOUR + 60_000))).toBe(0)
    expect(await settingsOf(person)).toMatchObject({ weeklyDoneFor: null, weeklyTries: 2 })
    script = [{ content: [], status: 500 }]
    expect(await at(new Date(NEXT_MONDAY.getTime() + 2 * HOUR + 120_000))).toBe(0)
    expect(await settingsOf(person)).toMatchObject({ weeklyDoneFor: MONDAY, weeklyTries: 0, weeklyProblem: 'model', weeklyLeaseUntil: null })
    expect(await at(new Date(NEXT_MONDAY.getTime() + 4 * HOUR))).toBe(0)
    expect(requests).toHaveLength(3)
    expect(pushed).toEqual([])

    // The next week is tried anew, and one that goes well clears the problem.
    await checkin(person, '2026-06-16', 3)
    script = [answer()]
    expect(await at(new Date(NEXT_MONDAY.getTime() + 7 * 24 * HOUR))).toBe(1)
    expect(await settingsOf(person)).toMatchObject({ weeklyDoneFor: '2026-06-15', weeklyProblem: null })
  })
})
