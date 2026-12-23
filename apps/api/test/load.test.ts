/** The load of a day and of a workout: what it is worked out from, and what is told when that is not known. */
import { type LoadReport, MAX_SIGNAL_DAYS, PIECES, type SignalsSaved, type WorkoutHeart, addDays, newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { EDGE, type Person, as, createPerson, nightOn, sendNights, validProfile } from './helpers'

// Days that are surely in the past. The people live in Warsaw, two hours ahead of UTC, and sleep from half past eleven to half past seven.
const DAY = '2026-06-10'
const day = (by: number) => addDays(DAY, by)

const STRAP = { id: 'baseline.strap.5AB', name: 'WHOOP 5.0' }

const read = async <T>(response: Response | Promise<Response>): Promise<T> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
  return (await answer.json()) as T
}

/** As many pieces at one pulse, from one on. */
const span = (from: number, count: number, beats: number) => Object.fromEntries(Array.from({ length: count }, (_, index) => [from + index, beats]))
const heartDay = (date: string, beats: Record<number, number>) => ({ date, beats: Array.from({ length: PIECES }, (_, piece) => beats[piece] ?? null), stillBeats: Array<null>(PIECES).fill(null), hrv: Array<null>(PIECES).fill(null) })
const sendHeart = (person: Person, tracker: typeof STRAP, ...days: ReturnType<typeof heartDay>[]) => read<SignalsSaved>(as(person).put('/api/v1/heart', { tracker, days }))
const loadOf = (person: Person, from = DAY, to = from) => read<LoadReport>(as(person).get(`/api/v1/load?from=${from}&to=${to}`))

/** With a resting pulse of 50 and a highest one of 150, a pulse of 120 is 0.70 of the reserve. */
const OWN = { ...validProfile, sex: 'male', maxHeartRate: 150 }
const profiled = (person: Person, profile: object = OWN) => read(as(person).put('/api/v1/me/profile', profile))
const slept = (person: Person, from: number, to = 0) => read(sendNights(person, Array.from({ length: to - from + 1 }, (_, index) => nightOn(day(from + index), { restingHr: 50 }))))

/** Twelve hours from eight in the morning at a pulse of 60. */
const AWAKE = span(96, 144, 60)
const NO_ZONE = { light: 0, moderate: 0, vigorous: 0, nearMax: 0 }

describe('the load of a day', () => {
  it('grows with the time spent near the highest pulse', async () => {
    const person = await createPerson()
    await profiled(person)
    await slept(person, -2)
    // Asleep until half past seven, half an hour at 0.70 of the reserve, an hour at 0.45 and a quarter at 0.35.
    await sendHeart(person, STRAP, heartDay(DAY, { ...span(0, 90, 50), ...AWAKE, ...span(100, 6, 120), ...span(150, 3, 85), ...span(200, 12, 95) }))
    expect(await loadOf(person)).toEqual({
      items: [{ date: DAY, load: 144.6, strain: 11.2, strainBand: 'moderate', zoneMin: { light: 15, moderate: 60, vigorous: 30, nearMax: 0 }, measuredMin: 720, whole: true }],
      basis: { resting: 50, highest: 150, highestFrom: 'own', sex: 'male' },
      missing: [],
      usual: null,
      usualStrain: null,
      usualDays: 0,
      recent: null,
      before: null
    })
  })

  it('goes by the age of a person who gave no highest pulse, and by men where the sex is not known', async () => {
    const person = await createPerson()
    await profiled(person, { ...validProfile, birthDate: '1986-06-11' })
    await slept(person, -2)
    await sendHeart(person, STRAP, heartDay(DAY, { ...AWAKE, ...span(100, 6, 120), ...span(200, 12, 95) }))
    const report = await loadOf(person)
    // Thirty-nine on that day: 211 − 0.64 × 39.
    expect(report.basis).toEqual({ resting: 50, highest: 186, highestFrom: 'age', sex: null })
    expect(report.items).toEqual([{ date: DAY, load: 41.5, strain: 4.1, strainBand: 'light', zoneMin: { ...NO_ZONE, light: 60, moderate: 30 }, measuredMin: 720, whole: true }])
  })

  it('has no number while its basis is not known, and says what is missing', async () => {
    const person = await createPerson()
    await sendHeart(person, STRAP, heartDay(day(-2), AWAKE), heartDay(DAY, { ...AWAKE, ...span(100, 6, 120) }))
    const unknown = { date: DAY, load: null, strain: null, strainBand: null, zoneMin: null, measuredMin: 720, whole: true }
    expect(await loadOf(person)).toEqual({ items: [unknown], basis: null, missing: ['resting', 'highest'], usual: null, usualStrain: null, usualDays: 0, recent: null, before: null })

    await profiled(person)
    await slept(person, -1)
    expect(await loadOf(person)).toMatchObject({ items: [unknown], basis: null, missing: ['resting'] })
    await profiled(person, { ...validProfile, maxHeartRate: null })
    await slept(person, -2)
    expect(await loadOf(person)).toMatchObject({ items: [unknown], basis: null, missing: ['highest'] })

    // The resting pulse is that of each day: two days earlier there was one night, not three.
    await profiled(person)
    const report = await loadOf(person, day(-2), DAY)
    expect(report.items).toEqual([{ ...unknown, date: day(-2) }, { ...unknown, load: 80.5, strain: 7.3, strainBand: 'light', zoneMin: { ...NO_ZONE, vigorous: 30 } }])
    expect(report.missing).toEqual([])
    expect(await loadOf(person, day(-2), day(-2))).toMatchObject({ basis: null, missing: ['resting'] })
  })

  it('of a part of a day is its number as it is, and the night is no part of the day', async () => {
    const person = await createPerson()
    await profiled(person)
    await slept(person, -2, 1)
    // The strap was on from midnight to five in the afternoon, and again late at night.
    await sendHeart(person, STRAP, heartDay(DAY, { ...span(0, 204, 60), ...span(100, 6, 120), ...span(280, 8, 60) }))
    // Nine and a half hours awake, and ten minutes before falling asleep again.
    expect((await loadOf(person)).items).toEqual([{ date: DAY, load: 80.5, strain: 7.3, strainBand: 'light', zoneMin: { ...NO_ZONE, vigorous: 30 }, measuredMin: 580, whole: false }])
  })

  it('takes at most a month at a time', async () => {
    const person = await createPerson()
    expect((await as(person).get(`/api/v1/load?from=${DAY}&to=${day(-1)}`)).status).toBe(422)
    expect((await as(person).get(`/api/v1/load?from=${day(-MAX_SIGNAL_DAYS)}&to=${DAY}`)).status).toBe(422)
    expect((await as(person).get(`/api/v1/load?from=${DAY}`)).status).toBe(422)
    expect(await loadOf(person, day(1 - MAX_SIGNAL_DAYS), DAY)).toEqual({ items: [], basis: null, missing: ['resting', 'highest'], usual: null, usualStrain: null, usualDays: 0, recent: null, before: null })
  })
})

describe('the usual load', () => {
  /** A whole day with as many pieces at 0.70 of the reserve. */
  const active = (date: string, pieces: number) => heartDay(date, { ...AWAKE, ...span(100, pieces, 120) })

  it('is that of ten whole days of the same trackers', async () => {
    const person = await createPerson()
    await profiled(person)
    await slept(person, -12)
    // Yesterday the strap was taken off after nine hours.
    await sendHeart(person, EDGE, ...Array.from({ length: 9 }, (_, index) => active(day(-10 + index), 10 - index)), heartDay(day(-1), { ...span(96, 108, 60), 100: 120 }))
    await sendHeart(person, STRAP, active(DAY, 6))
    const today = { date: DAY, load: 80.5, zoneMin: { ...NO_ZONE, vigorous: 30 }, measuredMin: 720, whole: true }
    expect(await loadOf(person)).toMatchObject({ items: [today], usual: null, usualDays: 0 })

    await as(person).put(`/api/v1/trackers/${STRAP.id}/joined`, { to: EDGE.id })
    expect(await loadOf(person)).toMatchObject({ items: [today], usual: null, usualDays: 9 })
    const yesterday = await loadOf(person, day(-1), day(-1))
    expect(yesterday.items).toMatchObject([{ load: 13.4, measuredMin: 540, whole: false }])

    await sendHeart(person, EDGE, heartDay(day(-1), span(204, 36, 60)))
    expect(await loadOf(person)).toMatchObject({ items: [today], usual: { low: 25.5, high: 122.1 }, usualStrain: { low: 2.6, high: 10 }, usualDays: 10 })
  })
})

describe('the last seven days next to the three weeks before them', () => {
  /** A whole day with as many pieces at 0.70 of the reserve. */
  const active = (date: string, pieces: number) => heartDay(date, { ...AWAKE, ...span(100, pieces, 120) })

  it('are means of their whole days, each with the number of them', async () => {
    const person = await createPerson()
    await profiled(person)
    await slept(person, -30)
    // Of the last seven days one had no pulse, and on a hard one the strap was taken off after nine hours.
    const hard = heartDay(day(-1), { ...span(96, 108, 60), ...span(100, 12, 120) })
    await sendHeart(person, STRAP, active(DAY, 6), hard, active(day(-2), 2), active(day(-3), 4), active(day(-5), 6), active(day(-6), 2))
    // An hour at 0.70 of the reserve is twelve on the scale.
    expect((await loadOf(person, day(-1))).items).toMatchObject([{ load: 161, strain: 12, strainBand: 'moderate', whole: false }])
    // 80.5, 26.8, 53.7, 80.5 and 26.8: their sum would be 268.3.
    expect(await loadOf(person)).toMatchObject({ recent: { load: 53.7, strain: 5.1, days: 5 }, before: null })

    // Nine whole days of the three weeks before are too few, and a day before those weeks is no part of them.
    await sendHeart(person, STRAP, ...Array.from({ length: 9 }, (_, index) => active(day(-7 - index), 2)), active(day(-28), 12))
    expect(await loadOf(person)).toMatchObject({ recent: { load: 53.7, days: 5 }, before: null })
    await sendHeart(person, STRAP, active(day(-27), 4))
    const report = await loadOf(person)
    // On the scale each is the mean of the numbers of its days, a little less than its mean load put on the scale.
    expect(report).toMatchObject({ recent: { load: 53.7, strain: 5.1, days: 5 }, before: { load: 29.5, strain: 3, days: 10 } })
    // However many days are asked for, they are those of the last of them.
    expect(await loadOf(person, day(-29), DAY)).toMatchObject({ recent: report.recent, before: report.before })

    // A day without a pulse has no trackers to go by.
    expect(await loadOf(person, day(-4))).toMatchObject({ items: [], recent: null, before: null })
    // What another tracker measured is no part of them, until the person joins the two.
    await sendHeart(person, EDGE, active(DAY, 6))
    await read(as(person).put('/api/v1/trackers/main', { id: EDGE.id, signal: 'heart' }))
    expect(await loadOf(person)).toMatchObject({ recent: null, before: null })
    await as(person).put(`/api/v1/trackers/${STRAP.id}/joined`, { to: EDGE.id })
    expect(await loadOf(person)).toMatchObject({ recent: report.recent, before: report.before })
  })
})

describe('the load of a workout', () => {
  const START = `${DAY}T16:00:00.000Z`
  const body = { date: DAY, name: 'Trening', startedAt: START, finishedAt: `${DAY}T16:12:00.000Z`, programId: null, programDayId: null, bodyweightKg: null, note: null, rev: 1, exercises: [] }
  const trained = async (person: Person) => {
    const id = newId()
    await read(as(person).put(`/api/v1/workouts/${id}`, body))
    return id
  }
  const send = (person: Person, id: string, beats: (number | null)[]) => read<WorkoutHeart>(as(person).put(`/api/v1/workouts/${id}/heart`, { tracker: STRAP, startedAt: START, beats }))
  /** Twelve minutes at 0.70 of the reserve. */
  const HARD = Array.from({ length: 144 }, () => 120)

  it('is worked out from its own pulse, once the basis is known', async () => {
    const person = await createPerson()
    const id = await trained(person)
    expect(await send(person, id, HARD)).toMatchObject({ average: 120, load: null, zoneMin: null })

    await profiled(person)
    await slept(person, -2)
    const heart = await read<WorkoutHeart>(as(person).get(`/api/v1/workouts/${id}/heart`))
    expect(heart).toMatchObject({ average: 120, load: 32.2, strain: 3.3, strainBand: 'light', zoneMin: { ...NO_ZONE, vigorous: 12 } })
    expect(await send(person, id, HARD)).toEqual(heart)

    // A workout nothing measured has no load, and that is not a load of nothing.
    const other = await trained(person)
    expect(await read(as(person).get(`/api/v1/workouts/${other}/heart`))).toMatchObject({ beats: [], load: null, zoneMin: null })
  })

  it('takes the place of the mean of the pieces of the day it covers, and of no other', async () => {
    const person = await createPerson()
    await profiled(person)
    await slept(person, -2)
    // By the means of five minutes the evening was quiet, save for one piece before the workout.
    await sendHeart(person, STRAP, heartDay(DAY, { ...AWAKE, 215: 120 }))
    const quiet = { date: DAY, load: 13.4, strain: 1.4, strainBand: 'light', zoneMin: { ...NO_ZONE, vigorous: 5 }, measuredMin: 720, whole: true }
    expect((await loadOf(person)).items).toEqual([quiet])

    // From six in the evening: two pieces it covers, and two minutes of a third, which keeps its mean.
    const id = await trained(person)
    await send(person, id, HARD)
    expect((await loadOf(person)).items).toEqual([{ ...quiet, load: 40.3, strain: 4, zoneMin: { ...NO_ZONE, vigorous: 15 } }])

    await as(person).delete(`/api/v1/workouts/${id}`)
    expect((await loadOf(person)).items).toEqual([quiet])
  })

  it('makes a day of a day without any other pulse', async () => {
    const person = await createPerson()
    await profiled(person)
    await slept(person, -2)
    await send(person, await trained(person), HARD)
    expect((await loadOf(person)).items).toEqual([{ date: DAY, load: 26.8, strain: 2.8, strainBand: 'light', zoneMin: { ...NO_ZONE, vigorous: 10 }, measuredMin: 10, whole: false }])
  })
})
