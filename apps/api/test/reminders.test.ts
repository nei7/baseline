import { newId } from '@baseline/shared'
import { and, eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { habitLogs, remindersSent } from '../src/db/schema'
import { type Outcome, isPushService, replaceSender } from '../src/reminders/push'
import { type Letter, replaceMailer } from '../src/reminders/mail'
import { answerReminder, sendDueReminders } from '../src/reminders/service'
import { type Person, as, createPerson, validProfile } from './helpers'

interface Taken {
  endpoint: string
  title: string
  body: string
  url: string
  tag: string
  actions: { action: string, title: string }[]
  data: { kind: string, date: string, habitId?: string } | null
}
let taken: Taken[] = []
let outcome: Outcome = 'sent'

beforeEach(() => {
  taken = []
  outcome = 'sent'
  replaceSender(async ({ endpoint }, payload) => {
    if (outcome === 'sent') taken.push({ endpoint, ...(JSON.parse(payload) as Omit<Taken, 'endpoint'>) })
    return outcome
  })
})
afterEach(() => replaceSender(null))

const DAY = '2026-06-10'
/** 8:05 in Warsaw, in summer. */
const MORNING = new Date('2026-06-10T06:05:00Z')
const EVENING = new Date('2026-06-10T19:10:00Z')
const NONE = { plan: null, workout: null, checkin: null }
const MINUTE = 60_000
const after = (minutes: number, from = MORNING) => new Date(from.getTime() + minutes * MINUTE)
const LATER = [{ action: 'later', title: 'Za godzinę' }, { action: 'quiet', title: 'Nie dziś' }]

const subscription = (name: string = newId()) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, keys: { p256dh: 'key', auth: 'auth' } })
async function personWith(settings: Record<string, string | null>, timeZone = 'Europe/Warsaw') {
  const person = await createPerson()
  const device = subscription()
  await as(person).put('/api/v1/me/profile', { ...validProfile, timeZone })
  expect((await as(person).put('/api/v1/reminders/devices', device)).status).toBe(200)
  expect((await as(person).put('/api/v1/reminders/settings', { ...NONE, ...settings })).status).toBe(200)
  return { person, ...device, mine: () => taken.filter((one) => one.endpoint === device.endpoint) }
}
const planTask = (person: Person, extra: Record<string, unknown> = {}) =>
  as(person).put(`/api/v1/planner/items/${newId()}`, { kind: 'task', title: 'Coś prywatnego', notes: '', date: DAY, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null, ...extra })

const checkinOn = (person: Person, date = DAY) => as(person).put(`/api/v1/checkins/${date}`, { mood: 3, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null })
const habitWith = async (person: Person, extra: Record<string, unknown> = {}) => {
  const id = newId()
  const habit = { name: 'Tajny nawyk', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: { type: 'daily' }, templateId: null, effectiveFrom: '2026-06-08', time: '08:00', ...extra }
  expect((await as(person).put(`/api/v1/habits/${id}`, habit)).status).toBe(200)
  return id
}

describe('reminders', () => {
  it('are off until asked for, and offered only where the server can send them', async () => {
    const person = await createPerson()
    expect(await (await as(person).get('/api/v1/reminders')).json()).toEqual({ publicKey: 'c3RhbmQtaW4', settings: NONE, habits: { on: false, names: false }, devices: 0, mail: null })
    replaceSender(null)
    expect(await (await as(person).get('/api/v1/reminders')).json()).toMatchObject({ publicKey: null })
    expect((await as(person).post('/api/v1/reminders/test')).status).toBe(503)
    expect(await sendDueReminders(MORNING)).toBe(0)
  })

  it('come once, at the hour of the person, and say nothing of what is in the app', async () => {
    const { person, mine } = await personWith({ plan: '08:00' })
    await planTask(person)
    await sendDueReminders(new Date('2026-06-10T05:59:00Z'))
    expect(mine()).toEqual([])
    await sendDueReminders(MORNING)
    await sendDueReminders(new Date(MORNING.getTime() + 60_000))
    expect(mine()).toMatchObject([{ url: '/plan', tag: 'plan' }])
    expect(JSON.stringify(mine())).not.toContain('prywatnego')
    // The next day it comes again.
    await planTask(person, { date: '2026-06-11' })
    await sendDueReminders(new Date(MORNING.getTime() + 86_400_000))
    expect(mine()).toHaveLength(2)
  })

  it('follow the clock of the person, wherever that is', async () => {
    const { mine } = await personWith({ checkin: '08:00' }, 'America/New_York')
    await sendDueReminders(MORNING)
    expect(mine()).toEqual([])
    await sendDueReminders(new Date('2026-06-10T12:05:00Z'))
    expect(mine()).toHaveLength(1)
  })

  it('stay quiet when there is nothing to be reminded of, and when the moment has passed', async () => {
    const empty = await personWith({ plan: '08:00', workout: '08:00' })
    const done = await personWith({ checkin: '21:00', plan: '21:00' })
    await as(done.person).put(`/api/v1/checkins/${DAY}`, { mood: 3, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null })
    await planTask(done.person, { doneDate: DAY })
    const late = await personWith({ checkin: '20:30' })
    await sendDueReminders(MORNING)
    await sendDueReminders(EVENING)
    expect([...empty.mine(), ...done.mine(), ...late.mine()]).toEqual([])
  })

  it('still come for a plan that got something in it a few minutes after the hour', async () => {
    const { person, mine } = await personWith({ plan: '08:00' })
    await sendDueReminders(MORNING)
    expect(mine()).toEqual([])
    await planTask(person)
    await sendDueReminders(after(5))
    await sendDueReminders(after(6))
    expect(mine()).toHaveLength(1)
  })

  it('carry buttons, and say what an answer to them is about', async () => {
    const { person, mine } = await personWith({ plan: '08:00', checkin: '08:00' })
    await planTask(person)
    await sendDueReminders(MORNING)
    expect(mine().sort((a, b) => a.tag.localeCompare(b.tag))).toEqual([
      expect.objectContaining({ tag: 'checkin', url: '/?checkin=1', actions: LATER, data: { kind: 'checkin', date: DAY } }),
      expect.objectContaining({ tag: 'plan', url: '/plan', actions: LATER, data: { kind: 'plan', date: DAY } })
    ])
    // The one sent by hand has none.
    await as(person).post('/api/v1/reminders/test')
    expect(mine().at(-1)).toMatchObject({ tag: 'test', actions: [], data: null })
  })

  it('come back an hour after being put off, once, and only while there is something to be reminded of', async () => {
    const put = async () => {
      const one = await personWith({ checkin: '08:00' })
      await sendDueReminders(MORNING)
      expect(one.mine()).toHaveLength(1)
      return one
    }
    const answer = (person: Person, kind: string, how: 'later' | 'quiet', now: Date) => answerReminder(person.id, { kind: kind as 'checkin', date: DAY, habitId: null, answer: how }, now)
    const [back, done, quiet] = [await put(), await put(), await put()]
    for (const { person } of [back, done, quiet]) expect(await answer(person, 'checkin', 'later', after(1))).toEqual(after(61))
    // Asked for twice, the first hour stays.
    expect(await answer(back.person, 'checkin', 'later', after(10))).toEqual(after(61))
    await checkinOn(done.person)
    expect(await answer(quiet.person, 'checkin', 'quiet', after(20))).toBeNull()

    await sendDueReminders(after(40))
    expect(back.mine()).toHaveLength(1)
    await sendDueReminders(after(62))
    await sendDueReminders(after(63))
    expect(back.mine()).toMatchObject([{ tag: 'checkin' }, { tag: 'checkin', actions: LATER, data: { kind: 'checkin', date: DAY } }])
    expect([...done.mine(), ...quiet.mine()]).toHaveLength(2)

    // A server that was down for long does not bring it back late.
    await answer(back.person, 'checkin', 'later', after(70))
    await sendDueReminders(after(70 + 60 + 45))
    expect(back.mine()).toHaveLength(2)
  })

  it('do not come at all after "not today", and do not come back past the end of the day', async () => {
    const early = await personWith({ checkin: '21:00' })
    expect(await answerReminder(early.person.id, { kind: 'checkin', date: DAY, habitId: null, answer: 'quiet' }, MORNING)).toBeNull()
    await sendDueReminders(EVENING)
    expect(early.mine()).toEqual([])

    // 2:30 at night is the last half hour of a day that starts at three.
    const night = new Date('2026-06-11T00:30:00Z')
    const late = await personWith({ checkin: '02:15' })
    await sendDueReminders(night)
    expect(late.mine()).toMatchObject([{ data: { kind: 'checkin', date: DAY } }])
    expect(await answerReminder(late.person.id, { kind: 'checkin', date: DAY, habitId: null, answer: 'later' }, night)).toBeNull()
    // Nor does a reminder of a day that is over: the route goes by the clock of today.
    const answered = await as(late.person).post('/api/v1/reminders/answer', { kind: 'checkin', date: DAY, answer: 'later' })
    expect(answered.status).toBe(200)
    expect(await answered.json()).toEqual({ againAt: null })
    expect((await as(late.person).post('/api/v1/reminders/answer', { kind: 'habit', date: DAY, answer: 'later' })).status).toBe(422)
    expect((await as(late.person).post('/api/v1/reminders/answer', { kind: 'plan', date: DAY, habitId: newId(), answer: 'later' })).status).toBe(422)
    expect((await as(late.person).post('/api/v1/reminders/answer', { kind: 'plan', date: '2999-01-01', answer: 'quiet' })).status).toBe(422)
  })

  it('forget a browser that no longer takes them', async () => {
    const { person } = await personWith({ checkin: '08:00' })
    outcome = 'failed'
    expect(await (await as(person).post('/api/v1/reminders/test')).json()).toEqual({ sent: 0 })
    expect(await (await as(person).get('/api/v1/reminders')).json()).toMatchObject({ devices: 1 })
    outcome = 'gone'
    await as(person).post('/api/v1/reminders/test')
    expect(await (await as(person).get('/api/v1/reminders')).json()).toMatchObject({ devices: 0 })
  })

  it('go to whoever used the browser last', async () => {
    const a = await personWith({})
    const b = await createPerson('B')
    expect(await (await as(b).put('/api/v1/reminders/devices', { endpoint: a.endpoint, keys: a.keys })).json()).toMatchObject({ devices: 1 })
    expect(await (await as(a.person).get('/api/v1/reminders')).json()).toMatchObject({ devices: 0 })
    // Nobody can take somebody else's browser off the list.
    await as(a.person).delete(`/api/v1/reminders/devices?endpoint=${encodeURIComponent(a.endpoint)}`)
    expect(await (await as(b).get('/api/v1/reminders')).json()).toMatchObject({ devices: 1 })
    await as(b).delete(`/api/v1/reminders/devices?endpoint=${encodeURIComponent(a.endpoint)}`)
    expect(await (await as(b).get('/api/v1/reminders')).json()).toMatchObject({ devices: 0 })
  })

  it('never call an address that is not a push service', async () => {
    const person = await createPerson()
    for (const endpoint of ['https://127.0.0.1/x', 'https://postgres:5432/', 'https://fcm.googleapis.com.evil.test/x', 'https://evil.test/fcm.googleapis.com', 'https://fcm.googleapis.com:8443/x', 'http://fcm.googleapis.com/x']) {
      expect(isPushService(endpoint), endpoint).toBe(false)
      expect((await as(person).put('/api/v1/reminders/devices', { ...subscription(), endpoint })).status, endpoint).toBe(422)
    }
    for (const endpoint of ['https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/wpush/v2/a', 'https://web.push.apple.com/a', 'https://wns2-par02p.notify.windows.com/w/?token=a']) expect(isPushService(endpoint), endpoint).toBe(true)
  })
})

describe('reminders of habits', () => {
  const habitsOn = (person: Person, names = false) => as(person).put('/api/v1/reminders/habits', { on: true, names })

  it('are off until asked for, come at the hour of the habit, and do not name it', async () => {
    const off = await personWith({})
    const on = await personWith({})
    await habitWith(off.person)
    expect(await (await habitsOn(on.person)).json()).toMatchObject({ habits: { on: true, names: false }, settings: NONE })
    const waiting = await habitWith(on.person)
    const kept = await habitWith(on.person)
    await as(on.person).put(`/api/v1/habits/${kept}/logs/${DAY}`, { status: 'done' })
    // Not at this hour, without an hour, not on a Wednesday, and put away.
    await habitWith(on.person, { time: '12:00' })
    await habitWith(on.person, { time: null })
    await habitWith(on.person, { schedule: { type: 'weekdays', days: [1] } })
    await habitWith(on.person, { archived: true })

    await sendDueReminders(MORNING)
    await sendDueReminders(after(1))
    expect(off.mine()).toEqual([])
    expect(on.mine()).toEqual([
      {
        endpoint: on.endpoint,
        title: 'Pora na nawyk',
        body: 'Dotknij, żeby go odhaczyć.',
        url: `/?habit=${waiting}`,
        tag: `habit:${waiting}`,
        actions: [{ action: 'done', title: 'Zrobione' }, { action: 'later', title: 'Za godzinę' }, { action: 'skip', title: 'Pomiń dziś' }],
        data: { kind: 'habit', date: DAY, habitId: waiting }
      }
    ])
    expect(JSON.stringify(on.mine())).not.toContain('Tajny')
    // An app that knows nothing of them sends the hours alone, and does not switch them off.
    expect(await (await as(on.person).put('/api/v1/reminders/settings', { ...NONE, plan: '07:00' })).json()).toMatchObject({ habits: { on: true, names: false } })
  })

  it('name the habit for a person who asked for names, and offer its smaller version when it has one', async () => {
    const { person, mine } = await personWith({})
    await habitsOn(person, true)
    const id = await habitWith(person, { name: 'Woda', kind: 'quantity', unit: 'l', target: 2, minimalTarget: 1 })
    await sendDueReminders(MORNING)
    expect(mine()).toMatchObject([{ title: 'Woda', body: 'Pora na ten nawyk.', url: `/?habit=${id}`, actions: [{ action: 'done' }, { action: 'minimal', title: 'Wersja mini' }, { action: 'later' }] }])
  })

  it('are ticked off by a button while they still wait, and no button undoes what was written since', async () => {
    const { person } = await personWith({})
    const button = (habitId: string, answer: string) => as(person).post('/api/v1/reminders/answer', { kind: 'habit', date: DAY, habitId, answer })
    const logOf = async (habitId: string) => (await db.select({ status: habitLogs.status, value: habitLogs.value }).from(habitLogs).where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.localDate, DAY))))[0] ?? null
    const write = (habitId: string, value: number) => as(person).put(`/api/v1/habits/${habitId}/logs/${DAY}`, { value })

    const plain = await habitWith(person)
    expect(await (await button(plain, 'done')).json()).toEqual({ againAt: null })
    expect(await logOf(plain)).toEqual({ status: 'done', value: null })
    // The button of an old notification, pressed after the day was written otherwise.
    await button(plain, 'skip')
    expect(await logOf(plain)).toEqual({ status: 'done', value: null })

    const off = await habitWith(person)
    await button(off, 'skip')
    await button(off, 'done')
    expect(await logOf(off)).toEqual({ status: 'skipped', value: null })

    const water = await habitWith(person, { kind: 'quantity', unit: 'l', target: 2, minimalTarget: 1 })
    await write(water, 1.5)
    for (const answer of ['minimal', 'done', 'skip']) await button(water, answer)
    expect(await logOf(water)).toEqual({ status: 'minimal', value: 1.5 })

    // An amount logged in part still waits: a button raises it, and a day off does not take it away.
    const walk = await habitWith(person, { kind: 'duration', unit: 'min', target: 20, minimalTarget: 15 })
    await write(walk, 5)
    await button(walk, 'skip')
    expect(await logOf(walk)).toEqual({ status: 'partial', value: 5 })
    await button(walk, 'minimal')
    expect(await logOf(walk)).toEqual({ status: 'minimal', value: 15 })

    // No smaller version to record, and nothing but a habit to tick off.
    const whole = await habitWith(person)
    await button(whole, 'minimal')
    expect(await logOf(whole)).toBeNull()
    expect((await as(person).post('/api/v1/reminders/answer', { kind: 'plan', date: DAY, habitId: null, answer: 'done' })).status).toBe(422)

    // A habit put off and then ticked does not come back.
    expect(await answerReminder(person.id, { kind: 'habit', date: DAY, habitId: whole, answer: 'later' }, after(2))).toEqual(after(62))
    expect(await answerReminder(person.id, { kind: 'habit', date: DAY, habitId: whole, answer: 'done' }, after(3))).toBeNull()
    expect(await db.select({ againAt: remindersSent.againAt }).from(remindersSent).where(and(eq(remindersSent.userId, person.id), eq(remindersSent.kind, `habit:${whole}`)))).toEqual([{ againAt: null }])
    expect(await logOf(whole)).toEqual({ status: 'done', value: null })
  })

  it('offer no button that would do nothing: no day off after a part of the amount, no "in an hour" at the end of the day', async () => {
    const { person, mine } = await personWith({ checkin: '02:30' })
    await habitsOn(person)
    const walk = await habitWith(person, { kind: 'duration', unit: 'min', target: 20, minimalTarget: null })
    await as(person).put(`/api/v1/habits/${walk}/logs/${DAY}`, { value: 5 })
    await sendDueReminders(MORNING)
    expect(mine().map(({ actions }) => actions.map(({ action }) => action))).toEqual([['done', 'later']])
    // Half past two at night in Warsaw, of somebody whose day starts at three: an hour later is tomorrow.
    const late = await habitWith(person, { time: '02:30' })
    await sendDueReminders(new Date('2026-06-11T00:31:00Z'))
    expect(mine().slice(1).map(({ tag, actions }) => [tag, actions.map(({ action }) => action)])).toEqual([['checkin', ['quiet']], [`habit:${late}`, ['done', 'skip']]])
  })

  it('come back when put off, unless the habit is kept by then, and never by e-mail', async () => {
    const letters: Letter[] = []
    replaceMailer(async (letter) => void letters.push(letter))
    try {
      const [open, kept] = [await personWith({}), await personWith({})]
      const ids: string[] = []
      for (const { person } of [open, kept]) {
        await habitsOn(person)
        await as(person).put('/api/v1/reminders/mail', { on: true })
        ids.push(await habitWith(person))
      }
      await sendDueReminders(MORNING)
      for (const [index, { person }] of [open, kept].entries()) expect(await answerReminder(person.id, { kind: 'habit', date: DAY, habitId: ids[index]!, answer: 'later' }, after(2))).toEqual(after(62))
      await as(kept.person).put(`/api/v1/habits/${ids[1]}/logs/${DAY}`, { status: 'skipped' })
      await sendDueReminders(after(63))
      expect(open.mine()).toMatchObject([{ tag: `habit:${ids[0]}` }, { tag: `habit:${ids[0]}`, data: { habitId: ids[0] } }])
      expect(kept.mine()).toHaveLength(1)
      expect(letters).toEqual([])

      // Nobody answers for a habit of somebody else.
      expect((await as(kept.person).post('/api/v1/reminders/answer', { kind: 'habit', date: DAY, habitId: ids[0], answer: 'quiet' })).status).toBe(404)
    } finally {
      replaceMailer(null)
    }
  })
})

describe('reminders by e-mail', () => {
  let letters: Letter[] = []
  beforeEach(() => {
    letters = []
    replaceMailer(async (letter) => void letters.push(letter))
  })
  afterEach(() => replaceMailer(null))
  const to = (person: Person) => letters.filter((letter) => letter.to === person.email)

  async function reader(settings: Record<string, string | null>) {
    const person = await createPerson()
    await as(person).put('/api/v1/me/profile', { ...validProfile, timeZone: 'Europe/Warsaw' })
    await as(person).put('/api/v1/reminders/mail', { on: true })
    await as(person).put('/api/v1/reminders/settings', { ...NONE, ...settings })
    return person
  }

  it('are off until asked for, and the hours are kept apart from them', async () => {
    const person = await createPerson()
    expect(await (await as(person).get('/api/v1/reminders')).json()).toMatchObject({ mail: { address: person.email, on: false } })
    expect(await (await as(person).put('/api/v1/reminders/mail', { on: true })).json()).toMatchObject({ mail: { on: true }, settings: NONE })
    // An app that knows nothing of e-mails sends the hours alone.
    expect(await (await as(person).put('/api/v1/reminders/settings', { ...NONE, plan: '07:00' })).json()).toMatchObject({ mail: { on: true }, settings: { plan: '07:00' } })
    expect(await (await as(person).put('/api/v1/reminders/mail', { on: false })).json()).toMatchObject({ mail: { on: false }, settings: { plan: '07:00' } })
  })

  it('come once, without any device or keys for notifications, and say nothing of what is in the app', async () => {
    replaceSender(null)
    const person = await reader({ plan: '08:00' })
    const silent = await reader({ plan: '08:00' })
    await as(silent).put('/api/v1/reminders/mail', { on: false })
    await planTask(person)
    await planTask(silent)
    await sendDueReminders(MORNING)
    await sendDueReminders(new Date(MORNING.getTime() + 60_000))
    expect(to(person)).toHaveLength(1)
    expect(to(silent)).toEqual([])
    expect(to(person)[0]!.text).toContain('http://localhost:3000/plan')
    expect(to(person)[0]!.text).toContain('http://localhost:3000/settings')
    expect(JSON.stringify(to(person))).not.toContain('prywatnego')
  })

  it('go out next to the notification, and one that fails does not stop the other', async () => {
    const { person, mine } = await personWith({ checkin: '08:00' })
    await as(person).put('/api/v1/reminders/mail', { on: true })
    replaceMailer(async () => Promise.reject(new Error('refused')))
    await sendDueReminders(MORNING)
    expect(mine()).toHaveLength(1)
    const other = await reader({ checkin: '08:00' })
    replaceMailer(async (letter) => void letters.push(letter))
    outcome = 'failed'
    await sendDueReminders(MORNING)
    expect(to(other)).toHaveLength(1)
  })

  it('can be tried out, a few times an hour, where the server has a mailbox', async () => {
    const person = await createPerson()
    const test = () => as(person).post('/api/v1/reminders/mail/test')
    expect(await (await test()).json()).toEqual({ sent: 1 })
    replaceMailer(async () => Promise.reject(new Error('refused')))
    expect(await (await test()).json()).toEqual({ sent: 0 })
    for (let i = 0; i < 3; i++) await test()
    expect((await test()).status).toBe(429)
    replaceMailer(null)
    expect((await test()).status).toBe(503)
    expect(await (await as(person).get('/api/v1/reminders')).json()).toMatchObject({ mail: null })
  })
})
