/**
 * The scores of a day: of the night, of how the body came out of it, of the load on its scale and of
 * how stirred up the body was. The rules have their own tests in the shared package; here is what
 * they are fed with, and what is told when something is missing.
 */
import { MAX_SIGNAL_DAYS, PIECES, type ScoreDay, type ScoreReport, addDays } from '@baseline/shared'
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

const scoresOf = async (person: Person, from = DAY, to = from) => (await read<ScoreReport>(as(person).get(`/api/v1/scores?from=${from}&to=${to}`))).items
const scoreOf = async (person: Person, date = DAY): Promise<ScoreDay | undefined> => (await scoresOf(person, date))[0]
/** The same night on so many days before one, and on that day when asked. */
const slept = (person: Person, days: number, until = -1, extra: Parameters<typeof nightOn>[1] = {}, tracker = EDGE) =>
  read(sendNights(person, Array.from({ length: days }, (_, index) => nightOn(day(until - index), extra)), { tracker }))

describe('the score of a night', () => {
  it('is made of its hours and of how much of it was sleep, until there are nights to compare it with', async () => {
    const person = await createPerson()
    expect(await scoresOf(person, day(-3), DAY)).toEqual([])
    await slept(person, 1, 0)
    // Seven hours and eleven minutes of eight in bed, next to eight hours: 0.90 of the hours, and nearly all of it sleep.
    expect(await scoreOf(person)).toEqual({
      date: DAY,
      sleep: { score: 91, band: 'high', hours: 90, regular: null, steady: 99, asleepMin: 431, needMin: 480, needFrom: 'default', tracker: EDGE.id },
      recovery: null,
      recoveryMissing: ['nights'],
      recoveryNights: 0,
      strain: null,
      stress: null
    })

    // Three nights before it at the same hours: it lies as they did.
    await slept(person, 3)
    expect((await scoreOf(person))!.sleep).toMatchObject({ score: 93, hours: 90, regular: 100, steady: 99 })
    // A night that began two hours later shares six of its eight hours with each of them.
    await read(sendNights(person, [nightOn(day(1), { startedAt: `${DAY}T23:30:00.000Z`, endedAt: `${day(1)}T07:30:00.000Z` })]))
    expect((await scoreOf(person, day(1)))!.sleep).toMatchObject({ score: 88, hours: 90, regular: 67, steady: 99 })
  })

  it('is measured against the hours the person aims at, from the day they set them', async () => {
    const person = await createPerson()
    await slept(person, 2, 0)
    await read(as(person).put('/api/v1/aims/sleep_hours', { date: DAY, active: true, amount: 7 }))
    expect((await scoreOf(person))!.sleep).toMatchObject({ score: 100, hours: 100, needMin: 420, needFrom: 'aim' })
    expect((await scoreOf(person, day(-1)))!.sleep).toMatchObject({ score: 91, hours: 90, needMin: 480, needFrom: 'default' })

    // Nine hours are more than this night had; an aim put away is no measure.
    await read(as(person).put('/api/v1/aims/sleep_hours', { date: DAY, active: true, amount: 9 }))
    expect((await scoreOf(person))!.sleep).toMatchObject({ score: 83, band: 'mid', hours: 80, needMin: 540 })
    await read(as(person).put('/api/v1/aims/sleep_hours', { date: DAY, active: false, amount: 9 }))
    expect((await scoreOf(person))!.sleep).toMatchObject({ score: 91, needFrom: 'default' })
  })
})

describe('the recovery after a night', () => {
  it('says where the night stands among ten of the same person, and why not when it cannot', async () => {
    const person = await createPerson()
    await slept(person, 9)
    await slept(person, 1, 0)
    expect(await scoreOf(person)).toMatchObject({ recovery: null, recoveryMissing: ['nights'], recoveryNights: 9 })

    // With a tenth night before it: a night like all the others is in the middle.
    await slept(person, 1, -10)
    const usual = { hrvMs: 64.2, restingHr: 52, usualHrv: { low: 64.2, high: 64.2 }, usualResting: { low: 52, high: 52 }, nights: 10 }
    expect(await scoreOf(person)).toMatchObject({ recovery: { score: 61, band: 'mid', hrv: 50, resting: 50, sleep: 93, ...usual }, recoveryMissing: [], recoveryNights: 10 })

    // A higher variability and a lower resting pulse than usual raise it; the other way round they lower it.
    await slept(person, 1, 0, { hrvMs: 80, restingHr: 48 })
    expect((await scoreOf(person))!.recovery).toMatchObject({ score: 98, band: 'high', hrv: 100, resting: 100, hrvMs: 80, restingHr: 48 })
    await slept(person, 1, 0, { hrvMs: 50, restingHr: 57 })
    expect((await scoreOf(person))!.recovery).toMatchObject({ score: 23, band: 'low', hrv: 0, resting: 0, sleep: 93 })

    // A night that measured neither has a score of its sleep, and no recovery.
    await slept(person, 1, 1, { hrvMs: null, restingHr: null })
    expect(await scoreOf(person, day(1))).toMatchObject({ sleep: { score: 93 }, recovery: null, recoveryMissing: ['hrv', 'resting'], recoveryNights: 11 })
  })

  it('compares a night only with those of the same tracker, or of one joined to it', async () => {
    const person = await createPerson()
    await slept(person, 12)
    await slept(person, 1, 0, {}, STRAP)
    // How regular the night lay is told from every night: a clock is a clock. What the body did is not.
    expect(await scoreOf(person)).toMatchObject({ sleep: { regular: 100, tracker: STRAP.id }, recovery: null, recoveryMissing: ['nights'], recoveryNights: 0 })
    await read(as(person).put(`/api/v1/trackers/${STRAP.id}/joined`, { to: EDGE.id }))
    expect(await scoreOf(person)).toMatchObject({ recovery: { score: 61, nights: 12 }, recoveryMissing: [] })
  })
})

describe('the load and the stress of a day among its scores', () => {
  const span = (from: number, count: number, value: number) => Object.fromEntries(Array.from({ length: count }, (_, index) => [from + index, value]))
  const pieces = (values: Record<number, number>) => Array.from({ length: PIECES }, (_, piece) => values[piece] ?? null)
  const nothing = Array<null>(PIECES).fill(null)

  it('are the load on a scale of 0 to 21, and the level of the hours spent still', async () => {
    const person = await createPerson()
    await read(as(person).put('/api/v1/me/profile', { ...validProfile, sex: 'male', maxHeartRate: 150 }))
    await read(sendNights(person, [-2, -1, 0].map((by) => nightOn(day(by), { restingHr: 50 }))))
    // Twelve hours from eight in the morning at a pulse of 60, half an hour of them at 0.70 of the reserve.
    const beats = pieces({ ...span(96, 144, 60), ...span(100, 6, 120) })
    await read(as(person).put('/api/v1/heart', { tracker: STRAP, days: [{ date: DAY, beats, stillBeats: nothing, hrv: nothing }] }))
    expect(await scoreOf(person)).toMatchObject({ sleep: { score: 91 }, strain: { value: 7.3, band: 'light', whole: true }, stress: null })

    // A day with a pulse and no night has its load, and nothing else.
    await read(as(person).put('/api/v1/heart', { tracker: STRAP, days: [{ date: day(1), beats, stillBeats: nothing, hrv: nothing }] }))
    expect(await scoreOf(person, day(1))).toEqual({ date: day(1), sleep: null, recovery: null, recoveryMissing: [], recoveryNights: 0, strain: { value: 7.3, band: 'light', whole: true }, stress: null })
  })

  it('have a level of stress once ten days say what is usual', async () => {
    const person = await createPerson()
    /** Sitting still from nine to five, at a pulse and a variability a little different from one piece to the next. */
    const calm = (date: string, stirred = false) => {
      const sat = Array.from({ length: 8 * 12 }, (_, index) => 9 * 12 + index)
      const there = (piece: number) => stirred && piece >= 14 * 12 && piece < 15 * 12
      const stillBeats = pieces(Object.fromEntries(sat.map((piece) => [piece, there(piece) ? 95 : 60 + (piece % 5)])))
      return { date, beats: stillBeats, stillBeats, hrv: pieces(Object.fromEntries(sat.map((piece) => [piece, there(piece) ? 15 : 50 + (piece % 7)]))) }
    }
    await read(as(person).put('/api/v1/heart', { tracker: STRAP, days: [...Array.from({ length: 10 }, (_, index) => calm(day(-10 + index))), calm(DAY, true)] }))
    // An hour of the eight far above what is usual, the rest around it.
    expect((await scoreOf(person))!.stress).toEqual({ average: 1.2, band: 'mid', lowMin: 195, midMin: 215, highMin: 60, measuredMin: 470 })
    // The first of the days has nothing usual before it.
    expect(await scoresOf(person, day(-10), day(-10))).toEqual([])
  })
})

describe('the scores', () => {
  it('are told for at most a month at a time, and only for the days that have any', async () => {
    const person = await createPerson()
    await slept(person, 1, 0)
    await slept(person, 1, -3)
    expect((await scoresOf(person, day(-5), day(2))).map(({ date }) => date)).toEqual([day(-3), DAY])
    expect((await as(person).get(`/api/v1/scores?from=${DAY}&to=${day(-1)}`)).status).toBe(422)
    expect((await as(person).get(`/api/v1/scores?from=${day(-MAX_SIGNAL_DAYS)}&to=${DAY}`)).status).toBe(422)
    expect((await as(person).get(`/api/v1/scores?from=${DAY}`)).status).toBe(422)
    expect(await scoresOf(person, day(1 - MAX_SIGNAL_DAYS), DAY)).toHaveLength(2)
    expect((await as(null).get(`/api/v1/scores?from=${DAY}&to=${DAY}`)).status).toBe(401)
  })
})
