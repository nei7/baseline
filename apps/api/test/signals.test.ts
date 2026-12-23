/** Steps and the pulse from several trackers: what is kept, which of them counts, and what is told about a day. */
import { type HeartDay, PIECES, type SignalsSaved, type StepDay, type WorkoutHeart, addDays, newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { EDGE, type Person, as, createPerson, nightOn, nightsOf, sendNights, trackersOf } from './helpers'

// Days that are surely in the past; nothing here depends on the clock. The people live in Warsaw, two hours ahead of UTC.
const DAY = '2026-06-10'
const day = (by: number) => addDays(DAY, by)

const STRAP = { id: 'baseline.strap.5AB', name: 'WHOOP 5.0' }
const PHONE = { id: 'baseline.phone.7f', name: 'Telefon' }

const nothing = (length: number) => Array<number | null>(length).fill(null)
/** Nothing but the values given, by their place. */
const only = (length: number, values: Record<number, number | null>) => nothing(length).map((_, index) => values[index] ?? null)

const read = async <T>(response: Response | Promise<Response>): Promise<T> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
  return (await answer.json()) as T
}

const sendSteps = (person: Person, tracker: typeof PHONE, date: string, steps: Record<number, number>, worn: Record<number, number> = {}) =>
  read<SignalsSaved>(as(person).put('/api/v1/steps', { tracker, days: [{ date, steps: only(24, steps), wornMin: only(24, worn) }] }))
const stepsOf = async (person: Person, from = DAY, to = from) => (await read<{ items: StepDay[] }>(as(person).get(`/api/v1/steps?from=${from}&to=${to}`))).items
const choose = (person: Person, id: string, signal?: string) => as(person).put('/api/v1/trackers/main', { id, signal })

describe('steps', () => {
  it('of a strap and a phone are never added up', async () => {
    const person = await createPerson()
    expect(await sendSteps(person, STRAP, DAY, { 8: 1000, 9: 40, 10: 0 }, { 8: 60, 9: 10, 10: 60 })).toEqual({ saved: 1 })
    expect(await sendSteps(person, PHONE, DAY, { 8: 900, 9: 700, 12: 300 })).toEqual({ saved: 1 })
    const [counted] = await stepsOf(person)
    // On the charger for most of the second hour, the strap leaves it to the phone.
    expect(counted).toMatchObject({ date: DAY, total: 1000 + 700 + 300, steps: only(24, { 8: 1000, 9: 700, 10: 0, 12: 300 }) })
    expect(counted!.trackers.slice(8, 13)).toEqual([STRAP.id, PHONE.id, STRAP.id, null, PHONE.id])
    expect(counted!.sources).toEqual([{ tracker: STRAP.id, total: 1040 }, { tracker: PHONE.id, total: 1900 }])
  })

  it('sent again change nothing, and a part of a day does not take the rest away', async () => {
    const person = await createPerson()
    await sendSteps(person, STRAP, DAY, { 8: 1000, 9: 500 }, { 8: 60, 9: 60 })
    expect(await sendSteps(person, STRAP, DAY, { 8: 1000, 9: 500 }, { 8: 60, 9: 60 })).toEqual({ saved: 0 })
    expect(await sendSteps(person, STRAP, DAY, { 9: 20, 10: 5 }, { 9: 5, 10: 60 })).toEqual({ saved: 1 })
    expect((await stepsOf(person))[0]!.steps).toEqual(only(24, { 8: 1000, 9: 500, 10: 5 }))
    // A day on which nothing was measured is no day.
    expect(await sendSteps(person, STRAP, day(1), {})).toEqual({ saved: 0 })
    expect((await stepsOf(person, day(-5), day(5))).map(({ date }) => date)).toEqual([DAY])
  })

  it('reject what nobody could have walked', async () => {
    const person = await createPerson()
    const problems = async (days: unknown[]) => (await as(person).put('/api/v1/steps', { tracker: PHONE, days })).status
    const whole = { date: DAY, steps: nothing(24), wornMin: nothing(24) }
    expect(await problems([{ ...whole, steps: nothing(23) }])).toBe(422)
    expect(await problems([{ ...whole, steps: only(24, { 3: 90_000 }) }])).toBe(422)
    expect(await problems([{ ...whole, wornMin: only(24, { 3: 61 }) }])).toBe(422)
    expect(await problems([whole, whole])).toBe(422)
    expect(await problems([{ ...whole, date: addDays(new Date().toISOString().slice(0, 10), 2) }])).toBe(422)
    expect((await as(person).get(`/api/v1/steps?from=${DAY}&to=${day(-1)}`)).status).toBe(422)
    expect(await trackersOf(person)).toEqual([])
  })
})

describe('the main tracker', () => {
  const mains = async (person: Person) => (await trackersOf(person)).map(({ id, main, measures, mainFor }) => [id, main, measures, mainFor])

  it('is chosen for sleep, steps and the pulse apart', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(DAY)])
    await sendNights(person, [nightOn(DAY)], { tracker: STRAP })
    await sendSteps(person, STRAP, DAY, { 8: 1000 }, { 8: 60 })
    await sendSteps(person, PHONE, DAY, { 8: 900 })
    expect(await mains(person)).toEqual([
      [EDGE.id, true, ['sleep'], ['sleep']],
      [STRAP.id, false, ['sleep', 'steps'], ['steps']],
      [PHONE.id, false, ['steps'], []]
    ])

    expect((await choose(person, PHONE.id, 'steps')).status).toBe(200)
    expect((await stepsOf(person))[0]!.total).toBe(900)
    // Sleep stays where it was, and so it does the other way round.
    expect(await mains(person)).toEqual([[EDGE.id, true, ['sleep'], ['sleep']], [STRAP.id, false, ['sleep', 'steps'], []], [PHONE.id, false, ['steps'], ['steps']]])
    expect((await nightsOf(person, DAY))[0]!.tracker).toBe(EDGE.id)
    // The app from before steps says nothing about the signal: it means sleep.
    expect((await choose(person, STRAP.id)).status).toBe(200)
    expect((await nightsOf(person, DAY))[0]!.tracker).toBe(STRAP.id)
    expect((await stepsOf(person))[0]!.total).toBe(900)

    expect((await choose(person, PHONE.id, 'mood')).status).toBe(422)
    expect((await choose(person, 'nobody', 'heart')).status).toBe(404)
  })

  it('of sleep is not a phone that was here first and only counts steps', async () => {
    const person = await createPerson()
    await sendSteps(person, PHONE, DAY, { 8: 900 })
    expect(await mains(person)).toEqual([[PHONE.id, true, ['steps'], ['sleep', 'steps']]])
    await sendNights(person, [nightOn(DAY)], { tracker: STRAP })
    expect(await mains(person)).toEqual([
      [STRAP.id, true, ['sleep'], ['sleep']],
      [PHONE.id, false, ['steps'], ['steps']]
    ])
  })

  it('brings along those joined to it', async () => {
    const person = await createPerson()
    await sendSteps(person, PHONE, DAY, { 8: 900 })
    await sendNights(person, [nightOn(DAY)])
    await sendSteps(person, STRAP, DAY, { 8: 1000 }, { 8: 60 })
    await as(person).put(`/api/v1/trackers/${STRAP.id}/joined`, { to: EDGE.id })
    expect((await choose(person, STRAP.id, 'steps')).status).toBe(200)
    expect((await stepsOf(person))[0]!.trackers[8]).toBe(STRAP.id)
    expect((await trackersOf(person)).map(({ id, mainFor }) => [id, mainFor])).toEqual([[EDGE.id, ['sleep', 'steps']], [STRAP.id, []], [PHONE.id, []]])
  })
})

// ---- the pulse --------------------------------------------------------------------------------

type Pieces = { beats?: Record<number, number>, stillBeats?: Record<number, number>, hrv?: Record<number, number> }
const heartDay = (date: string, { beats, stillBeats = {}, hrv = {} }: Pieces) => ({ date, beats: only(PIECES, beats ?? stillBeats), stillBeats: only(PIECES, stillBeats), hrv: only(PIECES, hrv) })
const sendHeart = (person: Person, tracker: typeof PHONE, ...days: ReturnType<typeof heartDay>[]) => read<SignalsSaved>(as(person).put('/api/v1/heart', { tracker, days }))
const heartOf = (person: Person, date = DAY) => read<HeartDay>(as(person).get(`/api/v1/heart/${date}`))

/** Sitting still between two hours of the day, at a pulse a little different from one piece to the next. */
function calm(date: string, [from, to]: [number, number], stirred: { from: number, to: number } | null = null) {
  const pieces = Array.from({ length: (to - from) * 12 }, (_, index) => from * 12 + index)
  const there = (piece: number) => stirred !== null && piece >= stirred.from && piece < stirred.to
  const stillBeats = Object.fromEntries(pieces.map((piece) => [piece, there(piece) ? 95 : 60 + (piece % 5)]))
  const hrv = Object.fromEntries(pieces.map((piece) => [piece, there(piece) ? 15 : 50 + (piece % 7)]))
  return heartDay(date, { stillBeats, hrv })
}

describe('the pulse of a day', () => {
  it('is filled in by the next tracker where the main one has none', async () => {
    const person = await createPerson()
    expect(await sendHeart(person, STRAP, heartDay(DAY, { beats: { 10: 60, 11: 62 } }))).toEqual({ saved: 1 })
    await sendHeart(person, EDGE, heartDay(DAY, { beats: { 11: 99, 12: 100 } }))
    const heart = await heartOf(person)
    expect(heart.beats).toEqual(only(PIECES, { 10: 60, 11: 62, 12: 100 }))
    expect(heart.trackers.slice(10, 13)).toEqual([STRAP.id, STRAP.id, EDGE.id])
    expect(heart).toMatchObject({ average: 74, highest: 100, usual: null, usualDays: 0, aroused: [] })
    expect((await choose(person, EDGE.id, 'heart')).status).toBe(200)
    expect((await heartOf(person)).beats.slice(10, 13)).toEqual([60, 99, 100])

    expect(await heartOf(person, day(1))).toEqual({ date: day(1), beats: nothing(PIECES), trackers: nothing(PIECES), average: null, highest: null, usual: null, usualDays: 0, aroused: [], levels: nothing(PIECES), stress: null })
  })

  it('sent again changes nothing, and a part of it leaves the rest', async () => {
    const person = await createPerson()
    const first = heartDay(DAY, { beats: { 10: 60, 11: 62 }, stillBeats: { 10: 59, 11: 61 }, hrv: { 10: 40, 11: 41 } })
    await sendHeart(person, STRAP, first)
    expect(await sendHeart(person, STRAP, first)).toEqual({ saved: 0 })
    // The second piece turns out to have been no rest after all: what was said about its stillness goes.
    expect(await sendHeart(person, STRAP, heartDay(DAY, { beats: { 11: 70, 12: 80 } }))).toEqual({ saved: 1 })
    const { tables } = await read<{ tables: Record<string, Record<string, unknown>[]> }>(as(person).get('/api/v1/me/export'))
    expect(tables.heart_days).toMatchObject([{ localDate: DAY, trackerId: STRAP.id, beats: only(PIECES, { 10: 60, 11: 70, 12: 80 }), stillBeats: only(PIECES, { 10: 59 }), hrv: only(PIECES, { 10: 40 }) }])
  })

  it('tells when the body was stirred up, after ten days and only at rest', async () => {
    const person = await createPerson()
    const stirred = { from: 14 * 12, to: 14 * 12 + 4 }
    await sendHeart(person, STRAP, ...Array.from({ length: 9 }, (_, index) => calm(day(-9 + index), [9, 17])), calm(DAY, [9, 17], stirred))
    expect(await heartOf(person)).toMatchObject({ usual: null, usualDays: 9, aroused: [] })

    await sendHeart(person, STRAP, calm(day(-10), [9, 17]))
    expect(await heartOf(person)).toMatchObject({ usual: { low: 60, high: 64 }, usualDays: 10, aroused: [{ fromMin: 14 * 60, toMin: 14 * 60 + 20 }] })

    // Every piece spent still has a level from 0 to 3, and the rest of the day has none: it is not known, and not calm.
    const { levels, stress } = await heartOf(person)
    expect(levels.slice(stirred.from, stirred.to)).toEqual([3, 3, 3, 3])
    // The first ten minutes of sitting down the body is still settling.
    expect(levels.slice(0, 9 * 12 + 2).concat(levels.slice(17 * 12))).toEqual(nothing(PIECES - 8 * 12 + 2))
    // In the middle of what is usual the level is 1: here a pulse of 62 with a variability of 53.
    // At the edge of both it is 1.6 and not 2, because a range this narrow counts as a wider one.
    expect(levels.slice(119, 123)).toEqual([1.6, 0.9, 0.9, 1])
    expect(stress).toEqual({ average: 1.1, band: 'mid', lowMin: 200, midMin: 250, highMin: 20, measuredMin: 470 })
    // Before there was anything usual, the day had no level.
    expect(await heartOf(person, day(-5))).toMatchObject({ levels: nothing(PIECES), stress: null })

    // The same at the end of a workout, at two in the afternoon where the person lives, is nothing to tell.
    const workout = newId()
    const body = { date: DAY, name: 'Trening', startedAt: `${DAY}T10:30:00.000Z`, finishedAt: `${DAY}T11:40:00.000Z`, programId: null, programDayId: null, bodyweightKg: null, note: null, rev: 1, exercises: [] }
    await read(as(person).put(`/api/v1/workouts/${workout}`, body))
    expect((await heartOf(person)).aroused).toEqual([])
    await as(person).delete(`/api/v1/workouts/${workout}`)
    expect((await heartOf(person)).aroused).toHaveLength(1)
    // Nor in sleep.
    await sendNights(person, [nightOn(DAY, { startedAt: `${DAY}T11:30:00.000Z`, endedAt: `${DAY}T19:00:00.000Z`, asleepMin: 400, deepMin: null, remMin: null, lightMin: null })], { tracker: STRAP })
    expect((await heartOf(person)).aroused).toEqual([])
  })

  it('is compared only with what the same tracker measured, or one joined to it', async () => {
    const person = await createPerson()
    await sendHeart(person, EDGE, ...Array.from({ length: 12 }, (_, index) => calm(day(-12 + index), [9, 17])))
    await sendHeart(person, STRAP, calm(DAY, [9, 17], { from: 170, to: 174 }))
    expect(await heartOf(person)).toMatchObject({ usual: null, usualDays: 0, aroused: [] })
    await as(person).put(`/api/v1/trackers/${STRAP.id}/joined`, { to: EDGE.id })
    expect(await heartOf(person)).toMatchObject({ usualDays: 12, aroused: [{ fromMin: 850, toMin: 870 }] })
  })
})

describe('the pulse of a workout', () => {
  const START = `${DAY}T16:00:00.000Z`
  const at = (seconds: number) => new Date(Date.parse(START) + seconds * 1000).toISOString()
  const body = { date: DAY, name: 'Trening', startedAt: START, finishedAt: at(40), programId: null, programDayId: null, bodyweightKg: null, note: null, rev: 1, exercises: [] }
  const trained = async (person: Person) => {
    const id = newId()
    await read(as(person).put(`/api/v1/workouts/${id}`, body))
    return id
  }
  const send = (person: Person, id: string, tracker: typeof PHONE, startedAt: string, beats: (number | null)[]) => read<WorkoutHeart>(as(person).put(`/api/v1/workouts/${id}/heart`, { tracker, startedAt, beats }))

  it('is counted from its beginning to its end', async () => {
    const person = await createPerson()
    const id = await trained(person)
    const empty = { beats: [], everySec: 5, average: null, highest: null, trackers: [], load: null, zoneMin: null, strain: null, strainBand: null }
    expect(await read(as(person).get(`/api/v1/workouts/${id}/heart`))).toEqual(empty)
    expect(await send(person, id, STRAP, START, [null, null])).toEqual(empty)

    // It came in two parts, and the second was the earlier one. What was after the workout is left out.
    await send(person, id, STRAP, at(15), [110, 120, 130, null, 150, 160, 170])
    const whole = await send(person, id, STRAP, at(-5), [80, 90, 100, null])
    expect(whole).toEqual({ beats: [90, 100, null, 110, 120, 130, null, 150], everySec: 5, average: 117, highest: 150, trackers: [STRAP.id], load: null, zoneMin: null, strain: null, strainBand: null })
    expect(await send(person, id, STRAP, at(-5), [80, 90, 100, null])).toEqual(whole)

    // Another tracker fills in, whenever it began.
    expect(await send(person, id, EDGE, at(10), [105, 1 + 110])).toMatchObject({ beats: [90, 100, 105, 110, 120, 130, null, 150], trackers: [STRAP.id, EDGE.id] })
    expect((await trackersOf(person)).map(({ measures }) => measures)).toEqual([['heart'], ['heart']])
  })

  it('goes away with it', async () => {
    const person = await createPerson()
    const id = await trained(person)
    await send(person, id, STRAP, START, [100])
    await as(person).delete(`/api/v1/workouts/${id}`)
    expect((await as(person).get(`/api/v1/workouts/${id}/heart`)).status).toBe(404)
    expect((await as(person).put(`/api/v1/workouts/${id}/heart`, { tracker: STRAP, startedAt: START, beats: [100] })).status).toBe(404)
    const { tables } = await read<{ tables: Record<string, unknown[]> }>(as(person).get('/api/v1/me/export'))
    expect(tables.workout_hearts).toEqual([])
  })
})
