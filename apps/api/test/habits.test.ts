import { addDays, newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { habitSchedules } from '../src/db/schema'
import { type Person, as, createPerson } from './helpers'

// Any day that is surely in the past; nothing here depends on the clock.
const DAY = '2026-06-10' // a Wednesday
const NEXT_DAY = addDays(DAY, 1)

const waterHabit = {
  name: 'Woda',
  kind: 'quantity',
  area: 'nutrition',
  unit: 'l',
  target: 2,
  minimalTarget: 1,
  cue: 'Po przebudzeniu, przy łóżku',
  minimalLabel: 'Jedna szklanka',
  schedule: { type: 'daily' },
  templateId: null,
  effectiveFrom: DAY
}

const stretchHabit = { ...waterHabit, name: 'Rozciąganie', kind: 'boolean', area: 'strength', unit: null, target: null, minimalTarget: null }

let person: Person

beforeAll(async () => {
  person = await createPerson()
})

type TodayBody = {
  date: string
  mode: string
  habits: { habit: { id: string, name: string, target: number | null }, due: boolean, log: { status: string, value: number | null } | null, stats: Record<string, unknown> }[]
  checkin: Record<string, unknown> | null
  progress: { overall: { xp: number }, areas: Record<string, { xp: number }> }
}

const today = async (who: Person, date: string) => (await (await as(who).get(`/api/v1/today?date=${date}`)).json()) as TodayBody

describe('saving a habit', () => {
  it('creates it with the id the client chose and returns it', async () => {
    const id = newId()
    const response = await as(person).put(`/api/v1/habits/${id}`, waterHabit)
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({
      id,
      name: 'Woda',
      kind: 'quantity',
      area: 'nutrition',
      unit: 'l',
      target: 2,
      minimalTarget: 1,
      cue: 'Po przebudzeniu, przy łóżku',
      schedule: { type: 'daily' },
      startDate: DAY,
      archivedAt: null
    })
  })

  it('writes one habit when the same request is sent twice', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, waterHabit)
    await as(who).put(`/api/v1/habits/${id}`, waterHabit)
    const list = (await (await as(who).get('/api/v1/habits')).json()) as { items: unknown[] }
    expect(list.items).toHaveLength(1)
  })

  it('keeps new habits in the order they were added, unless told otherwise', async () => {
    const who = await createPerson()
    const [first, second, third] = [newId(), newId(), newId()]
    await as(who).put(`/api/v1/habits/${first}`, { ...waterHabit, name: 'Pierwszy' })
    await as(who).put(`/api/v1/habits/${second}`, { ...waterHabit, name: 'Drugi' })
    await as(who).put(`/api/v1/habits/${third}`, { ...waterHabit, name: 'Trzeci', position: 0 })
    await as(who).put(`/api/v1/habits/${first}`, { ...waterHabit, name: 'Pierwszy', position: 5 })
    const list = (await (await as(who).get('/api/v1/habits')).json()) as { items: { name: string }[] }
    expect(list.items.map((item) => item.name)).toEqual(['Trzeci', 'Drugi', 'Pierwszy'])
  })

  it('keeps the hour to be reminded at, and forgets it when it is taken away', async () => {
    const who = await createPerson()
    const id = newId()
    const save = async (input: object) => as(who).put(`/api/v1/habits/${id}`, input)
    // A client that does not know the hour yet leaves it out.
    expect(await (await save(stretchHabit)).json()).toMatchObject({ time: null })
    expect(await (await save({ ...stretchHabit, time: '18:30' })).json()).toMatchObject({ time: '18:30' })
    expect((await today(who, DAY)).habits[0]?.habit).toMatchObject({ time: '18:30' })
    expect(await (await save({ ...stretchHabit, time: null })).json()).toMatchObject({ time: null })
    expect((await save({ ...stretchHabit, time: '24:00' })).status).toBe(422)
  })

  it('does not grade earlier days anew when only the hour changes', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, stretchHabit)
    await as(who).put(`/api/v1/habits/${id}`, { ...stretchHabit, time: '07:00', effectiveFrom: NEXT_DAY })
    expect(await db.select().from(habitSchedules).where(eq(habitSchedules.habitId, id))).toHaveLength(1)
  })

  it('rejects numbers that make no sense for the kind', async () => {
    const response = await as(person).put(`/api/v1/habits/${newId()}`, { ...waterHabit, minimalTarget: 5 })
    expect(response.status).toBe(422)
    expect(((await response.json()) as { issues: { path: string }[] }).issues.map((issue) => issue.path)).toEqual(['minimalTarget'])
  })

  it('does not let the kind change once the habit exists', async () => {
    const id = newId()
    await as(person).put(`/api/v1/habits/${id}`, waterHabit)
    const response = await as(person).put(`/api/v1/habits/${id}`, { ...stretchHabit })
    expect(response.status).toBe(409)
  })

  it('archives and brings back', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, waterHabit)
    const archived = (await (await as(who).put(`/api/v1/habits/${id}`, { ...waterHabit, archived: true })).json()) as { archivedAt: string | null }
    expect(archived.archivedAt).not.toBeNull()
    expect((await today(who, DAY)).habits).toEqual([])
    // Still in the full list, so it can be found and restored.
    expect(((await (await as(who).get('/api/v1/habits')).json()) as { items: unknown[] }).items).toHaveLength(1)

    await as(who).put(`/api/v1/habits/${id}`, waterHabit)
    expect((await today(who, DAY)).habits).toHaveLength(1)
  })

  it('removes for good, answering the same for a repeat', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, waterHabit)
    expect((await as(who).delete(`/api/v1/habits/${id}`)).status).toBe(200)
    expect((await as(who).delete(`/api/v1/habits/${id}`)).status).toBe(200)
    expect(((await (await as(who).get('/api/v1/habits')).json()) as { items: unknown[] }).items).toEqual([])
    // A late replay of the creation does not bring it back.
    expect((await as(who).put(`/api/v1/habits/${id}`, waterHabit)).status).toBe(409)
  })
})

describe('logging a day', () => {
  it('grades an amount against the target, and replaces the log when sent again', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, waterHabit)

    const partial = (await (await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { value: 0.5 })).json()) as { item: TodayBody['habits'][number], xpGained: number }
    expect(partial.item.log).toMatchObject({ status: 'partial', value: 0.5 })
    expect(partial.xpGained).toBe(0)

    const minimal = (await (await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { value: 1 })).json()) as typeof partial
    expect(minimal.item.log).toMatchObject({ status: 'minimal', value: 1 })
    expect(minimal.xpGained).toBe(10)

    const done = (await (await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { value: 2.5 })).json()) as typeof partial
    expect(done.item.log).toMatchObject({ status: 'done', value: 2.5 })
    // The day already earned its points with the minimal version.
    expect(done.xpGained).toBe(0)
    expect(done.item.stats).toMatchObject({ kept: 1, expected: 1, consistency: 1, streak: 1 })
  })

  it('gives the points of a kept day once, to the area of the habit, and takes them back with the log', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, stretchHabit)

    await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { status: 'done' })
    await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { status: 'done' })
    expect((await today(who, DAY)).progress).toMatchObject({ overall: { xp: 10 }, areas: { strength: { xp: 10 }, nutrition: { xp: 0 } } })

    const cleared = (await (await as(who).delete(`/api/v1/habits/${id}/logs/${DAY}`)).json()) as { item: TodayBody['habits'][number], progress: TodayBody['progress'] }
    expect(cleared.item.log).toBeNull()
    expect(cleared.progress.overall.xp).toBe(0)
    // Clearing again is harmless.
    expect((await as(who).delete(`/api/v1/habits/${id}/logs/${DAY}`)).status).toBe(200)
  })

  it('takes the points back when a kept day stops being kept', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, waterHabit)
    await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { value: 2 })
    expect((await today(who, DAY)).progress.overall.xp).toBe(10)
    await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { value: 0.2 })
    expect((await today(who, DAY)).progress.overall.xp).toBe(0)
  })

  it('counts the minimal version in full and a planned day off as neither kept nor missed', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, stretchHabit)
    await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { status: 'minimal' })
    await as(who).put(`/api/v1/habits/${id}/logs/${NEXT_DAY}`, { status: 'skipped' })
    const dayAfter = addDays(DAY, 2)
    await as(who).put(`/api/v1/habits/${id}/logs/${dayAfter}`, { status: 'done' })

    const [item] = (await today(who, dayAfter)).habits
    expect(item?.stats).toMatchObject({ kept: 2, expected: 2, consistency: 1, streak: 2, streakUnit: 'days' })
    expect((await today(who, dayAfter)).progress.overall.xp).toBe(20)
  })

  it('caps the points habits can earn in one day', async () => {
    const who = await createPerson()
    for (let index = 0; index < 12; index++) {
      const id = newId()
      await as(who).put(`/api/v1/habits/${id}`, { ...stretchHabit, name: `Nawyk ${index}` })
      await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { status: 'done' })
    }
    expect((await today(who, DAY)).progress.overall.xp).toBe(100)
  })

  it('moves the first day back when an earlier day is filled in', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, stretchHabit)
    const before = addDays(DAY, -3)
    await as(who).put(`/api/v1/habits/${id}/logs/${before}`, { status: 'done' })
    const list = (await (await as(who).get('/api/v1/habits')).json()) as { items: { startDate: string }[] }
    expect(list.items[0]?.startDate).toBe(before)
  })

  it('refuses a day that has not started and a habit that does not exist', async () => {
    const id = newId()
    await as(person).put(`/api/v1/habits/${id}`, stretchHabit)
    expect((await as(person).put(`/api/v1/habits/${id}/logs/2999-01-01`, { status: 'done' })).status).toBe(422)
    expect((await as(person).put(`/api/v1/habits/${newId()}/logs/${DAY}`, { status: 'done' })).status).toBe(404)
    expect((await as(person).put(`/api/v1/habits/${id}/logs/not-a-date`, { status: 'done' })).status).toBe(422)
    expect((await as(person).put(`/api/v1/habits/${id}/logs/${DAY}`, {})).status).toBe(422)
  })
})

describe('changing the schedule', () => {
  it('applies from the day of the change and leaves earlier days graded by the old rules', async () => {
    const who = await createPerson()
    const id = newId()
    // Daily from DAY (a Wednesday); kept Wed, missed Thu and Fri.
    await as(who).put(`/api/v1/habits/${id}`, stretchHabit)
    await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { status: 'done' })

    // From Saturday on: Mondays only.
    const saturday = addDays(DAY, 3)
    const changed = (await (await as(who).put(`/api/v1/habits/${id}`, { ...stretchHabit, schedule: { type: 'weekdays', days: [1] }, effectiveFrom: saturday })).json()) as {
      schedule: unknown
      startDate: string
    }
    expect(changed).toMatchObject({ schedule: { type: 'weekdays', days: [1] }, startDate: DAY })

    const monday = addDays(DAY, 5)
    await as(who).put(`/api/v1/habits/${id}/logs/${monday}`, { status: 'done' })
    const [item] = (await today(who, monday)).habits
    // Wed kept, Thu and Fri expected and missed under the daily rule; Sat and Sun not expected; Mon kept.
    expect(item?.stats).toMatchObject({ kept: 2, expected: 4, consistency: 0.5 })
    expect(item?.due).toBe(true)
    expect((await today(who, saturday)).habits[0]?.due).toBe(false)
  })

  it('changes the target from that day on without regrading the past', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, waterHabit)
    await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { value: 2 })
    await as(who).put(`/api/v1/habits/${id}`, { ...waterHabit, target: 3, effectiveFrom: NEXT_DAY })

    // The same amount no longer meets the target the day after...
    const next = (await (await as(who).put(`/api/v1/habits/${id}/logs/${NEXT_DAY}`, { value: 2 })).json()) as { item: TodayBody['habits'][number] }
    expect(next.item.log?.status).toBe('minimal')
    expect(next.item.habit.target).toBe(3)
    // ...but the day before stays done.
    const history = (await (await as(who).get(`/api/v1/habits/${id}/history?from=${DAY}&to=${NEXT_DAY}`)).json()) as { logs: { date: string, status: string }[] }
    expect(history.logs).toMatchObject([
      { date: DAY, status: 'done' },
      { date: NEXT_DAY, status: 'minimal' }
    ])
  })

  it('keeps one version per day however many times the habit is edited that day', async () => {
    const who = await createPerson()
    const id = newId()
    await as(who).put(`/api/v1/habits/${id}`, waterHabit)
    await as(who).put(`/api/v1/habits/${id}`, { ...waterHabit, target: 2.5 })
    const saved = (await (await as(who).put(`/api/v1/habits/${id}`, { ...waterHabit, target: 3 })).json()) as { target: number }
    expect(saved.target).toBe(3)
    const logged = (await (await as(who).put(`/api/v1/habits/${id}/logs/${DAY}`, { value: 2.5 })).json()) as { item: TodayBody['habits'][number] }
    expect(logged.item.log?.status).toBe('minimal')
  })
})

describe('the day in one answer', () => {
  it('lists active habits that have started, with their log of the day', async () => {
    const who = await createPerson()
    const [water, later] = [newId(), newId()]
    await as(who).put(`/api/v1/habits/${water}`, waterHabit)
    await as(who).put(`/api/v1/habits/${later}`, { ...stretchHabit, effectiveFrom: NEXT_DAY })
    await as(who).put(`/api/v1/habits/${water}/logs/${DAY}`, { value: 2 })

    const first = await today(who, DAY)
    expect(first).toMatchObject({ date: DAY, mode: 'normal', checkin: null })
    expect(first.habits.map((item) => item.habit.name)).toEqual(['Woda'])
    expect(first.habits[0]).toMatchObject({ due: true, log: { status: 'done', value: 2 } })

    const second = await today(who, NEXT_DAY)
    expect(second.habits.map((item) => item.habit.name)).toEqual(['Woda', 'Rozciąganie'])
    expect(second.habits[0]?.log).toBeNull()
  })

  it('needs a day, and not one from the future', async () => {
    expect((await as(person).get('/api/v1/today')).status).toBe(422)
    expect((await as(person).get('/api/v1/today?date=2999-01-01')).status).toBe(422)
  })

  it('remembers a hard day and lets it be taken back', async () => {
    const who = await createPerson()
    const marked = await as(who).put(`/api/v1/days/${DAY}/mode`, { mode: 'hard' })
    expect(await marked.json()).toEqual({ date: DAY, mode: 'hard' })
    expect((await today(who, DAY)).mode).toBe('hard')
    expect((await today(who, NEXT_DAY)).mode).toBe('normal')
    await as(who).put(`/api/v1/days/${DAY}/mode`, { mode: 'normal' })
    expect((await today(who, DAY)).mode).toBe('normal')
    expect((await as(who).put(`/api/v1/days/${DAY}/mode`, { mode: 'lazy' })).status).toBe(422)
  })
})

describe('the check-in', () => {
  const checkin = { mood: 3, energy: 2, stress: 4, sleepHours: 6.5, sleepQuality: 3, tags: ['praca'], note: null }

  it('is saved for the day, earns its points once, and can be changed', async () => {
    const who = await createPerson()
    const first = (await (await as(who).put(`/api/v1/checkins/${DAY}`, checkin)).json()) as { checkin: Record<string, unknown>, xpGained: number, progress: TodayBody['progress'] }
    expect(first.checkin).toMatchObject({ date: DAY, ...checkin })
    expect(first.xpGained).toBe(5)
    expect(first.progress.areas.mind?.xp).toBe(5)

    const second = (await (await as(who).put(`/api/v1/checkins/${DAY}`, { ...checkin, mood: 4, note: 'Lepiej po spacerze' })).json()) as typeof first
    expect(second.checkin).toMatchObject({ mood: 4, note: 'Lepiej po spacerze' })
    expect(second.xpGained).toBe(0)
    expect((await today(who, DAY)).checkin).toMatchObject({ mood: 4 })
  })

  it('needs only the mood', async () => {
    const who = await createPerson()
    const response = await as(who).put(`/api/v1/checkins/${DAY}`, { mood: 5, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null })
    expect(response.status).toBe(200)
  })

  it('rejects values off the scale', async () => {
    const response = await as(person).put(`/api/v1/checkins/${DAY}`, { ...checkin, mood: 6, sleepHours: 30 })
    expect(response.status).toBe(422)
    expect(((await response.json()) as { issues: { path: string }[] }).issues.map((issue) => issue.path).sort()).toEqual(['mood', 'sleepHours'])
  })

  it('lists a range in order of day', async () => {
    const who = await createPerson()
    await as(who).put(`/api/v1/checkins/${NEXT_DAY}`, { ...checkin, mood: 2 })
    await as(who).put(`/api/v1/checkins/${DAY}`, checkin)
    const list = (await (await as(who).get(`/api/v1/checkins?from=${DAY}&to=${NEXT_DAY}`)).json()) as { items: { date: string, mood: number }[] }
    expect(list.items.map((item) => [item.date, item.mood])).toEqual([
      [DAY, 3],
      [NEXT_DAY, 2]
    ])
    expect((await as(who).get(`/api/v1/checkins?from=${NEXT_DAY}&to=${DAY}`)).status).toBe(422)
  })
})
