/** The time a phone was in use, as phones send it: what is kept of a day, what takes its place, and how it goes away. */
import { DAY_S, HOUR_S, type SignalsSaved, addDays, newId } from '@baseline/shared'
import { and, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { checkins } from '../src/db/schema'
import { EDGE, type Person, as, createPerson, nightOn, sendNights, trackersOf } from './helpers'

// Days that are surely in the past; nothing here depends on the clock.
const DAY = '2026-06-10'
const day = (by: number) => addDays(DAY, by)

const PHONE = { id: 'baseline.phone.7f', name: 'Telefon' }
const TABLET = { id: 'baseline.phone.a1', name: 'Tablet' }

/** A stretch written with hours and minutes: at(9, 30, 45) begins at 9:30 and lasts 45 minutes. */
const at = (hour: number, minute: number, minutes: number) => ({ at: hour * HOUR_S + minute * 60, seconds: minutes * 60 })
/** Nothing in any hour but those given. */
const hours = (values: Record<number, number> = {}) => Array.from({ length: 24 }, (_, hour) => values[hour] ?? 0)

const FIREFOX = { id: 'org.mozilla.firefox', name: 'Firefox', seconds: hours({ 8: 2000, 21: 3000 }) }
const MAIL = { id: 'com.example.mail', name: 'Poczta', seconds: hours({ 8: 300 }) }

/** A whole day: forty minutes in the morning and an hour in the evening. */
const dayOf = (date: string, extra: Record<string, unknown> = {}) => ({
  date,
  until: DAY_S,
  unlocks: hours({ 8: 2, 21: 1 }),
  sessions: [at(8, 0, 30), at(8, 45, 10), at(21, 0, 60)],
  apps: [FIREFOX, MAIL],
  ...extra
})

const read = async <T>(response: Response | Promise<Response>): Promise<T> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
  return (await answer.json()) as T
}

const send = (person: Person, tracker: typeof PHONE, ...days: unknown[]) => read<SignalsSaved>(as(person).put('/api/v1/screen', { tracker, days }))
const forget = (person: Person) => read<{ days: number }>(as(person).delete('/api/v1/screen'))

type Kept = { localDate: string, trackerId: string, until: number, totalS: number, unlocks: number[], sessions: [number, number][], apps: { id: string, name: string, seconds: number[] }[], updatedAt: string }
/** What is kept, as the export of the account shows it: day by day, and phone by phone. */
const keptOf = async (person: Person): Promise<Kept[]> => {
  const { tables } = await read<{ tables: { screen_days: Kept[] } }>(as(person).get('/api/v1/me/export'))
  return tables.screen_days.sort((a, b) => (a.localDate + a.trackerId < b.localDate + b.trackerId ? -1 : 1))
}

describe('a day of a phone', () => {
  it('is kept as it was sent, and sent again changes nothing', async () => {
    const person = await createPerson()
    const idle = { id: 'com.example.idle', name: 'Nieużywana', seconds: hours() }
    expect(await send(person, PHONE, dayOf(DAY, { apps: [FIREFOX, idle, MAIL] }))).toEqual({ saved: 1 })
    const [kept] = await keptOf(person)
    expect(kept).toMatchObject({
      localDate: DAY,
      trackerId: PHONE.id,
      until: DAY_S,
      // What the sessions add up to: the home screen is in it, so it is more than the apps.
      totalS: 100 * 60,
      unlocks: hours({ 8: 2, 21: 1 }),
      sessions: [[8 * HOUR_S, 1800], [8 * HOUR_S + 2700, 600], [21 * HOUR_S, 3600]],
      // An app that was never in front is not kept.
      apps: [MAIL, FIREFOX]
    })

    // The same reading, and the same with its apps listed the other way round.
    expect(await send(person, PHONE, dayOf(DAY))).toEqual({ saved: 0 })
    expect(await send(person, PHONE, dayOf(DAY, { apps: [MAIL, FIREFOX] }))).toEqual({ saved: 0 })
    expect(await keptOf(person)).toEqual([kept])
    // Nothing sent is nothing changed, and the phone was still heard of.
    expect(await send(person, PHONE)).toEqual({ saved: 0 })

    // A day on which the phone stayed locked is a day read: nothing done is not the same as nothing recorded.
    expect(await send(person, PHONE, { date: day(1), until: DAY_S, unlocks: hours(), sessions: [], apps: [] })).toEqual({ saved: 1 })
    expect((await keptOf(person)).map(({ localDate, totalS }) => [localDate, totalS])).toEqual([[DAY, 6000], [day(1), 0]])

    // It measures none of the things trackers are listed for, so it is not among them.
    expect(await trackersOf(person)).toEqual([])
  })

  it('is replaced only by a reading that goes at least as far into it', async () => {
    const person = await createPerson()
    const morning = { date: DAY, until: 12 * HOUR_S, unlocks: hours({ 8: 2 }), sessions: [at(8, 0, 30), at(8, 45, 10)], apps: [FIREFOX] }
    const afternoon = { ...morning, until: 18 * HOUR_S, unlocks: hours({ 8: 2, 15: 1 }), sessions: [...morning.sessions, at(15, 0, 20)] }
    const untils = async () => (await keptOf(person)).map(({ until, totalS }) => [until, totalS])
    expect(await send(person, PHONE, morning)).toEqual({ saved: 1 })
    expect(await send(person, PHONE, afternoon)).toEqual({ saved: 1 })
    expect(await untils()).toEqual([[18 * HOUR_S, 3600]])
    // An earlier look at the day does not take the afternoon away.
    expect(await send(person, PHONE, morning)).toEqual({ saved: 0 })
    expect(await untils()).toEqual([[18 * HOUR_S, 3600]])

    // Days later the phone remembers less of the day: as far, with fewer seconds, is no better reading.
    expect(await send(person, PHONE, dayOf(DAY))).toEqual({ saved: 1 })
    expect(await send(person, PHONE, dayOf(DAY, { unlocks: hours({ 21: 1 }), sessions: [at(21, 0, 60)] }))).toEqual({ saved: 0 })
    expect(await untils()).toEqual([[DAY_S, 6000]])
    // As far and with as many seconds, it is the later word about the same day.
    expect(await send(person, PHONE, dayOf(DAY, { sessions: [at(8, 0, 40), at(21, 0, 60)] }))).toEqual({ saved: 1 })
    expect((await keptOf(person))[0]!.sessions).toEqual([[8 * HOUR_S, 2400], [21 * HOUR_S, 3600]])
  })

  it('is kept apart for each phone', async () => {
    const person = await createPerson()
    expect(await send(person, PHONE, dayOf(DAY), dayOf(day(1)))).toEqual({ saved: 2 })
    // The tablet saw less of the day, and takes nothing of the phone away.
    expect(await send(person, TABLET, dayOf(DAY, { until: 9 * HOUR_S, unlocks: hours({ 8: 1 }), sessions: [at(8, 10, 5)], apps: [MAIL] }))).toEqual({ saved: 1 })
    expect((await keptOf(person)).map(({ localDate, trackerId, totalS }) => [localDate, trackerId, totalS])).toEqual([
      [DAY, PHONE.id, 6000],
      [DAY, TABLET.id, 300],
      [day(1), PHONE.id, 6000]
    ])
  })

  it('does not put its phone among what measures sleep, steps and the pulse', async () => {
    const person = await createPerson()
    // The phone was here first. It only says how long it was in use, which is none of the three.
    await send(person, PHONE, dayOf(DAY))
    expect(await trackersOf(person)).toEqual([])
    await sendNights(person, [nightOn(DAY)])
    expect((await trackersOf(person)).map(({ id, main, measures, mainFor }) => [id, main, measures, mainFor])).toEqual([[EDGE.id, true, ['sleep'], ['sleep']]])
  })

  it('is refused when no phone could have recorded it', async () => {
    const person = await createPerson()
    const problems = async (...days: unknown[]) => (await as(person).put('/api/v1/screen', { tracker: PHONE, days })).status
    expect(await problems(dayOf(DAY, { sessions: [at(8, 0, 30), at(8, 20, 10)] }))).toBe(422)
    expect(await problems(dayOf(DAY, { until: 21 * HOUR_S + 1800 }))).toBe(422)
    expect(await problems(dayOf(DAY, { apps: [FIREFOX, { ...FIREFOX, name: 'Firefox Nightly' }] }))).toBe(422)
    expect(await problems(dayOf(DAY, { apps: [{ ...MAIL, seconds: hours({ 8: HOUR_S + 1 }) }] }))).toBe(422)
    expect(await problems(dayOf(DAY, { unlocks: hours().slice(1) }))).toBe(422)
    expect(await problems(dayOf(DAY), dayOf(DAY))).toBe(422)
    expect(await problems(dayOf(addDays(new Date().toISOString().slice(0, 10), 2)))).toBe(422)
    expect((await as(person).put('/api/v1/screen', { days: [dayOf(DAY)] })).status).toBe(422)
    // None of it left anything behind.
    expect([await keptOf(person), await trackersOf(person)]).toEqual([[], []])

    expect((await as(null).put('/api/v1/screen', { tracker: PHONE, days: [dayOf(DAY)] })).status).toBe(401)
    expect((await as(null).delete('/api/v1/screen')).status).toBe(401)
  })
})

describe('forgetting the time on the phone', () => {
  it('removes every day of every phone, and leaves the phones', async () => {
    const person = await createPerson()
    await send(person, PHONE, dayOf(DAY), dayOf(day(1)))
    await send(person, TABLET, dayOf(DAY))
    const steps = { tracker: PHONE, days: [{ date: DAY, steps: hours({ 8: 900 }), wornMin: Array<null>(24).fill(null) }] }
    await read(as(person).put('/api/v1/steps', steps))

    // Two days, though three rows.
    expect(await forget(person)).toEqual({ days: 2 })
    expect(await keptOf(person)).toEqual([])
    // The phone may count steps, and those stay. The tablet sent nothing else: no night is expected of it now.
    expect(Object.fromEntries((await trackersOf(person)).map(({ id, measures }) => [id, measures]))).toEqual({ [PHONE.id]: ['steps'] })
    expect(await read<{ items: { total: number }[] }>(as(person).get(`/api/v1/steps?from=${DAY}&to=${DAY}`))).toMatchObject({ items: [{ total: 900 }] })
    // It answers the same when there is nothing.
    expect(await forget(person)).toEqual({ days: 0 })
    expect(await send(person, PHONE, dayOf(DAY))).toEqual({ saved: 1 })
  })
})

describe('habits kept by themselves', () => {
  const habit = { name: 'Siedem godzin snu', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: { type: 'daily' }, templateId: null, auto: { type: 'sleep', hours: 7 }, effectiveFrom: day(-1) }
  const xpOf = async (person: Person) => (await read<{ overall: { xp: number } }>(as(person).get('/api/v1/progress'))).overall.xp

  it('are counted again for the days whose time on the phone changed, and for no other', async () => {
    const person = await createPerson()
    await read(as(person).put(`/api/v1/habits/${newId()}`, habit))
    // Written past the service, so that nothing has counted these two days yet.
    const slept = { userId: person.id, mood: 3, sleepHours: 8, tags: [] }
    await db.insert(checkins).values([{ ...slept, localDate: day(-1) }, { ...slept, localDate: DAY }])
    expect(await xpOf(person)).toBe(0)

    await send(person, PHONE, dayOf(DAY))
    expect(await xpOf(person)).toBe(10)
    // The same reading again is no change, and the day before stays as it was.
    await send(person, PHONE, dayOf(DAY))
    expect(await xpOf(person)).toBe(10)
    await send(person, PHONE, dayOf(day(-1)))
    expect(await xpOf(person)).toBe(20)

    // Forgetting counts them again too: by now one of the two nights is gone.
    await db.delete(checkins).where(and(eq(checkins.userId, person.id), eq(checkins.localDate, DAY)))
    expect(await forget(person)).toEqual({ days: 2 })
    expect(await xpOf(person)).toBe(10)
  })
})
