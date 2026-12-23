/**
 * The aims a person sets for their days and weeks: where each stands, and the points of those that
 * are met. The points follow what is recorded: given once, and taken back when it no longer holds.
 */
import { AIM_KINDS, type Aim, type Aims, addDays, localDateAt, newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { listAims } from '../src/aims/service'
import { exerciseCatalog } from '../src/training/catalog'
import { EDGE, type Person, as, createPerson, nightOn, sendNights } from './helpers'

const SQUAT = exerciseCatalog().exercises.find((exercise) => exercise.key === 'Barbell_Squat')!.id

// A Wednesday that is surely in the past. The people live in Warsaw, two hours ahead of UTC.
const DAY = '2026-06-10'
const MONDAY = '2026-06-08'
const day = (by: number) => addDays(DAY, by)

const read = async <T>(response: Response | Promise<Response>): Promise<T> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
  return (await answer.json()) as T
}

const aimsOn = (person: Person, date = DAY) => read<Aims>(as(person).get(`/api/v1/aims?date=${date}`))
const aimOn = async (person: Person, kind: Aim['kind'], date = DAY) => (await aimsOn(person, date)).items.find((aim) => aim.kind === kind)!
const setAim = (person: Person, kind: Aim['kind'], amount: number | null, date = DAY, active = true) => read<Aims>(as(person).put(`/api/v1/aims/${kind}`, { date, active, amount }))

/** What the ledger holds of aims: the fact, the day it belongs to, and its points. */
async function earned(person: Person): Promise<string[]> {
  const { tables } = await read<{ tables: Record<string, { type: string, subject: string, localDate: string, area: string, xp: number }[]> }>(as(person).get('/api/v1/me/export'))
  return tables.activity_events!.filter(({ type }) => type.startsWith('aim_')).map(({ type, subject, area, xp }) => `${type} ${subject} ${area} ${xp}`).sort()
}

/** So many steps in a day, over three hours of it: nobody walks them all in one. */
const walked = (person: Person, date: string, steps: number, tracker = EDGE) => {
  const third = Math.floor(steps / 3)
  const hours: Record<number, number> = { 10: third, 11: third, 12: steps - 2 * third }
  return read(as(person).put('/api/v1/steps', { tracker, days: [{ date, steps: Array.from({ length: 24 }, (_, hour) => hours[hour] ?? null), wornMin: Array<null>(24).fill(null) }] }))
}

const workoutOn = (date: string) => ({
  rev: 1,
  date,
  name: 'Trening',
  startedAt: `${date}T17:00:00Z`,
  finishedAt: `${date}T18:00:00Z`,
  programId: null,
  programDayId: null,
  bodyweightKg: null,
  note: null,
  exercises: [
    { id: newId(), exerciseId: SQUAT, supersetGroup: null, note: null, prescription: null, sets: [{ id: newId(), type: 'working', weightKg: 60, reps: 8, rir: null, durationSec: null, completedAt: `${date}T17:10:00Z` }] }
  ]
})
const trained = async (person: Person, date: string) => {
  const id = newId()
  await read(as(person).put(`/api/v1/workouts/${id}`, workoutOn(date)))
  return id
}

const ate = async (person: Person, date: string, kcal: number, proteinG: number) => {
  const id = newId()
  await read(as(person).put(`/api/v1/diary/${id}`, { kind: 'quick', date, meal: 'lunch', name: 'Obiad', kcal, proteinG, fatG: null, carbsG: null }))
  return id
}
const targets = (person: Person, effectiveFrom: string, kcal = 2000, proteinG = 100) =>
  read(as(person).put('/api/v1/nutrition/targets', { kcal, proteinG, fatG: 70, carbsG: 240, fiberG: 30, method: null, effectiveFrom }))

describe('the aims of a person', () => {
  it('are all there before any is set, and none of them is one yet', async () => {
    const person = await createPerson()
    const { date, items } = await aimsOn(person)
    expect(date).toBe(DAY)
    expect(items.map(({ kind }) => kind)).toEqual([...AIM_KINDS])
    expect(items.map(({ period, xp }) => [period, xp])).toEqual([['day', 15], ['day', 15], ['day', 15], ['week', 40], ['day', 15], ['day', 15], ['week', 40]])
    expect(items.every(({ active, amount, met }) => !active && amount === null && !met)).toBe(true)

    // What is recorded earns nothing for somebody who set no aim.
    await walked(person, DAY, 20_000)
    await trained(person, DAY)
    expect(await aimOn(person, 'steps')).toMatchObject({ active: false, value: 20_000, target: null, met: false })
    expect(await earned(person)).toEqual([])
  })

  it('give their points once when they are met, and take them back when they no longer are', async () => {
    const person = await createPerson()
    expect((await setAim(person, 'steps', 8000)).items.find(({ kind }) => kind === 'steps')).toEqual({
      kind: 'steps',
      period: 'day',
      area: 'strength',
      active: true,
      amount: 8000,
      value: null,
      target: 8000,
      met: false,
      xp: 15
    })
    await walked(person, DAY, 7999)
    expect(await aimOn(person, 'steps')).toMatchObject({ value: 7999, met: false })
    expect(await earned(person)).toEqual([])

    // The steps arrive, and the points with them. Sent or asked about again, nothing is added.
    await walked(person, DAY, 9000)
    expect(await aimOn(person, 'steps')).toMatchObject({ value: 9000, met: true })
    expect(await earned(person)).toEqual([`aim_day steps:${DAY} strength 15`])
    await walked(person, DAY, 9000)
    await setAim(person, 'steps', 8000)
    await aimsOn(person)
    expect(await earned(person)).toEqual([`aim_day steps:${DAY} strength 15`])
    expect(await read(as(person).get('/api/v1/progress'))).toMatchObject({ areas: { strength: { xp: 15 } } })

    // A phone that counted fewer becomes the one that counts: the day no longer meets the aim.
    const PHONE = { id: 'baseline.phone.7f', name: 'Telefon' }
    await walked(person, DAY, 3000, PHONE)
    await read(as(person).put('/api/v1/trackers/main', { id: PHONE.id, signal: 'steps' }))
    expect(await aimOn(person, 'steps')).toMatchObject({ value: 3000, met: false })
    expect(await earned(person)).toEqual([])
  })

  it('leave the days before a change as they were', async () => {
    const person = await createPerson()
    await setAim(person, 'steps', 8000, day(-1))
    await walked(person, day(-1), 9000)
    await walked(person, DAY, 9000)
    expect(await earned(person)).toEqual([`aim_day steps:${day(-1)} strength 15`, `aim_day steps:${DAY} strength 15`])

    // Raised from today: yesterday was lived under the lower one.
    await setAim(person, 'steps', 10_000)
    expect(await aimOn(person, 'steps', day(-1))).toMatchObject({ amount: 8000, met: true })
    expect(await aimOn(person, 'steps')).toMatchObject({ amount: 10_000, met: false })
    expect(await earned(person)).toEqual([`aim_day steps:${day(-1)} strength 15`])

    // Put away from tomorrow: it keeps its number, earns nothing more, and says nothing.
    await walked(person, day(1), 30_000)
    await setAim(person, 'steps', 10_000, day(1), false)
    expect(await aimOn(person, 'steps', day(1))).toMatchObject({ active: false, amount: 10_000, value: 30_000, met: false })
    expect(await earned(person)).toEqual([`aim_day steps:${day(-1)} strength 15`])
    // A day before the first of them has no aim.
    expect(await aimOn(person, 'steps', day(-2))).toMatchObject({ active: false, amount: null })
  })

  it('of sleep go by the night that counts, and by the check-in before it', async () => {
    const person = await createPerson()
    await setAim(person, 'sleep_hours', 7)
    // By eleven in the evening, in minutes since midnight. Half an hour after it still meets it.
    await setAim(person, 'bedtime', 23 * 60)
    // Asleep at half past eleven, for seven hours and eleven minutes.
    await sendNights(person, [nightOn(DAY)])
    expect(await aimOn(person, 'sleep_hours')).toMatchObject({ value: 7.2, target: 7, met: true })
    // On the clock a night is counted from noon.
    expect(await aimOn(person, 'bedtime')).toMatchObject({ value: 690, target: 660, met: true })
    expect(await earned(person)).toEqual([`aim_day bedtime:${DAY} mind 15`, `aim_day sleep_hours:${DAY} mind 15`])

    // What the person wrote about the night has the last word on its hours, not on when it began.
    await read(as(person).put(`/api/v1/checkins/${DAY}`, { mood: 3, energy: null, stress: null, sleepHours: 6, sleepQuality: null, tags: [], note: null }))
    expect(await aimOn(person, 'sleep_hours')).toMatchObject({ value: 6, met: false })
    expect(await earned(person)).toEqual([`aim_day bedtime:${DAY} mind 15`])

    await setAim(person, 'bedtime', 22 * 60 + 30)
    expect(await aimOn(person, 'bedtime')).toMatchObject({ value: 690, target: 630, met: false })
    expect(await earned(person)).toEqual([])
  })

  it('of a week count its workouts and its days with food, and earn once a week', async () => {
    const person = await createPerson()
    await setAim(person, 'workouts', 2, MONDAY)
    await setAim(person, 'food_days', 2, MONDAY)
    const first = await trained(person, MONDAY)
    await ate(person, MONDAY, 600, 30)
    expect(await aimOn(person, 'workouts')).toMatchObject({ period: 'week', value: 1, target: 2, met: false })
    expect(await earned(person)).toEqual([])

    await trained(person, DAY)
    await ate(person, MONDAY, 500, 20)
    const eaten = await ate(person, DAY, 700, 40)
    expect(await aimOn(person, 'workouts')).toMatchObject({ value: 2, met: true })
    expect(await aimOn(person, 'food_days')).toMatchObject({ value: 2, target: 2, met: true })
    // Asked about on any day of the week, it is the same week.
    expect(await aimOn(person, 'workouts', day(4))).toMatchObject({ value: 2, met: true })
    await trained(person, day(1))
    expect(await earned(person)).toEqual([`aim_week food_days:${MONDAY} nutrition 40`, `aim_week workouts:${MONDAY} strength 40`])
    // The week before and the week after are other weeks.
    expect(await aimOn(person, 'workouts', day(-3))).toMatchObject({ value: 0, met: false })
    expect(await aimOn(person, 'workouts', day(5))).toMatchObject({ value: 0, met: false })

    await read(as(person).delete(`/api/v1/workouts/${first}`))
    await read(as(person).delete(`/api/v1/diary/${eaten}`))
    expect(await aimOn(person, 'workouts')).toMatchObject({ value: 2, met: true })
    expect(await aimOn(person, 'food_days')).toMatchObject({ value: 1, met: false })
    expect(await earned(person)).toEqual([`aim_week workouts:${MONDAY} strength 40`])
  })

  it('of food go by the targets of the diary, and never reward eating less', async () => {
    const person = await createPerson()
    await setAim(person, 'protein', null)
    await setAim(person, 'energy', null)
    await ate(person, DAY, 1900, 110)
    // Without a target there is nothing to measure against.
    expect(await aimOn(person, 'protein')).toMatchObject({ value: 110, target: null, met: false })
    expect(await earned(person)).toEqual([])

    await targets(person, DAY)
    expect(await aimOn(person, 'protein')).toMatchObject({ value: 110, target: 100, met: true })
    expect(await aimOn(person, 'energy')).toMatchObject({ value: 1900, target: 2000, met: true })
    expect(await earned(person)).toEqual([`aim_day energy:${DAY} nutrition 15`, `aim_day protein:${DAY} nutrition 15`])

    // More than a tenth over the target is outside it, and so is more than a tenth under.
    const more = await ate(person, DAY, 400, 0)
    expect(await aimOn(person, 'energy')).toMatchObject({ value: 2300, met: false })
    expect(await earned(person)).toEqual([`aim_day protein:${DAY} nutrition 15`])
    await read(as(person).delete(`/api/v1/diary/${more}`))
    await targets(person, DAY, 2200, 120)
    expect(await aimOn(person, 'energy')).toMatchObject({ value: 1900, target: 2200, met: false })
    expect(await aimOn(person, 'protein')).toMatchObject({ target: 120, met: false })
    expect(await earned(person)).toEqual([])
  })

  it('judge the energy of a day only when it is over', async () => {
    const person = await createPerson()
    const today = localDateAt(new Date(), 'Europe/Warsaw', 0)
    await setAim(person, 'energy', null, today)
    await setAim(person, 'protein', null, today)
    await targets(person, today)
    await ate(person, today, 1900, 110)
    // Protein can only grow, so it is met at once. Energy may still leave its band.
    expect(await aimOn(person, 'protein', today)).toMatchObject({ met: true })
    expect(await aimOn(person, 'energy', today)).toMatchObject({ value: 1900, target: 2000, met: false })
    expect(await earned(person)).toEqual([`aim_day protein:${today} nutrition 15`])

    // The next time the aims are read after midnight, the day is settled.
    const later = new Date(Date.now() + 36 * 3_600_000)
    const tomorrow = await listAims(person.id, addDays(today, 1), later)
    expect(tomorrow.items.find(({ kind }) => kind === 'energy')).toMatchObject({ value: null, met: false })
    expect(await earned(person)).toEqual([`aim_day energy:${today} nutrition 15`, `aim_day protein:${today} nutrition 15`])
  })

  it('take only numbers that make sense for them', async () => {
    const person = await createPerson()
    const problem = async (kind: string, body: unknown) => {
      const response = await as(person).put(`/api/v1/aims/${kind}`, body)
      return response.status === 422 ? ((await response.json()) as { issues: { path: string, message: string }[] }).issues.map(({ path, message }) => `${path}: ${message}`) : response.status
    }
    expect(await problem('steps', { date: DAY, active: true, amount: 500 })).toEqual(['amount: range'])
    expect(await problem('steps', { date: DAY, active: true, amount: 8250 })).toEqual(['amount: step'])
    expect(await problem('steps', { date: DAY, active: true, amount: null })).toEqual(['amount: missing'])
    expect(await problem('sleep_hours', { date: DAY, active: true, amount: 13 })).toEqual(['amount: range'])
    expect(await problem('protein', { date: DAY, active: true, amount: 120 })).toEqual(['amount: needless'])
    expect(await problem('steps', { date: DAY, active: false, amount: null })).toBe(200)
    expect(await problem('weight', { date: DAY, active: true, amount: 80 })).not.toBe(200)
    expect(await problem('steps', { date: '2999-01-01', active: true, amount: 8000 })).not.toBe(200)
    expect((await as(person).get('/api/v1/aims?date=2999-01-01')).status).toBe(422)
    expect((await as(person).get('/api/v1/aims')).status).toBe(422)
    expect(await earned(person)).toEqual([])
  })

  it('are settled for the last days whenever they are read', async () => {
    const person = await createPerson()
    const PHONE = { id: 'baseline.phone.7f', name: 'Telefon' }
    await setAim(person, 'steps', 8000, day(-7))
    for (const by of [-7, -6, -2]) {
      await walked(person, day(by), 9000)
      await walked(person, day(by), 3000, PHONE)
    }
    const all = [-7, -6, -2].map((by) => `aim_day steps:${day(by)} strength 15`)
    expect(await earned(person)).toEqual(all)

    // Choosing another tracker changes what many days count. The six days before the one asked about are brought in line.
    await read(as(person).put('/api/v1/trackers/main', { id: PHONE.id, signal: 'steps' }))
    await aimsOn(person)
    expect(await earned(person)).toEqual(all.slice(0, 1))
    await aimsOn(person, day(-1))
    expect(await earned(person)).toEqual([])
  })
})
