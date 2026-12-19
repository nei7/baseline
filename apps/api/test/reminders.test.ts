import { newId } from '@baseline/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { type Outcome, isPushService, replaceSender } from '../src/reminders/push'
import { type Letter, replaceMailer } from '../src/reminders/mail'
import { sendDueReminders } from '../src/reminders/service'
import { type Person, as, createPerson, validProfile } from './helpers'

let taken: { endpoint: string, title: string, body: string, url: string, tag: string }[] = []
let outcome: Outcome = 'sent'

beforeEach(() => {
  taken = []
  outcome = 'sent'
  replaceSender(async ({ endpoint }, payload) => {
    if (outcome === 'sent') taken.push({ endpoint, ...(JSON.parse(payload) as { title: string, body: string, url: string, tag: string }) })
    return outcome
  })
})
afterEach(() => replaceSender(null))

const DAY = '2026-06-10'
/** 8:05 in Warsaw, in summer. */
const MORNING = new Date('2026-06-10T06:05:00Z')
const EVENING = new Date('2026-06-10T19:10:00Z')
const NONE = { plan: null, workout: null, checkin: null }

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

describe('reminders', () => {
  it('are off until asked for, and offered only where the server can send them', async () => {
    const person = await createPerson()
    expect(await (await as(person).get('/api/v1/reminders')).json()).toEqual({ publicKey: 'c3RhbmQtaW4', settings: NONE, devices: 0, mail: null })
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
