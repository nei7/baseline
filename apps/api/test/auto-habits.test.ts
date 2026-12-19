/**
 * Habits kept by themselves: a finished workout or enough sleep, written in the check-in or
 * measured by a strap, keeps them with nothing to tick. What the person logs by hand for a day
 * still has the last word.
 */
import { addDays, newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { exerciseCatalog } from '../src/training/catalog'
import { type Person, as, createPerson, nightOn, sendNights } from './helpers'

const SQUAT = exerciseCatalog().exercises.find((exercise) => exercise.key === 'Barbell_Squat')!.id

// Days that are surely in the past; nothing here depends on the clock.
const DAY = '2026-06-10'
const DAY_BEFORE = '2026-06-09'

const habitOf = (extra: Record<string, unknown> = {}) => ({
  name: 'Trening siłowy',
  kind: 'boolean',
  area: 'strength',
  unit: null,
  target: null,
  minimalTarget: null,
  cue: null,
  minimalLabel: null,
  schedule: { type: 'daily' },
  templateId: null,
  auto: { type: 'workout' },
  effectiveFrom: DAY_BEFORE,
  ...extra
})

const workoutOn = (date: string, extra: Record<string, unknown> = {}) => ({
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
    {
      id: newId(),
      exerciseId: SQUAT,
      supersetGroup: null,
      note: null,
      prescription: null,
      sets: [{ id: newId(), type: 'working', weightKg: 60, reps: 8, rir: null, durationSec: null, completedAt: `${date}T17:10:00Z` }]
    }
  ],
  ...extra
})

/** A night of eight hours in bed, with so many minutes of sleep in it. */
const checkin = (sleepHours: number | null) => ({ mood: 3, energy: null, stress: null, sleepHours, sleepQuality: null, tags: [], note: null })

type Item = { habit: { id: string, auto: unknown }, log: { status: string, auto: boolean } | null, stats: { kept: number } }
const itemOf = async (who: Person, habitId: string, date = DAY) => {
  const body = (await (await as(who).get(`/api/v1/today?date=${date}`)).json()) as { habits: Item[], progress: { overall: { xp: number } } }
  return { item: body.habits.find((entry) => entry.habit.id === habitId)!, xp: body.progress.overall.xp }
}

describe('a habit kept by training', () => {
  it('is kept by a finished workout, with its points, and stops being kept when the workout goes', async () => {
    const person = await createPerson()
    const habitId = newId()
    const created = await as(person).put(`/api/v1/habits/${habitId}`, habitOf())
    expect(created.status).toBe(200)
    expect(await created.json()).toMatchObject({ auto: { type: 'workout' } })
    expect((await itemOf(person, habitId)).item.log).toBeNull()

    const workoutId = newId()
    const saved = await as(person).put(`/api/v1/workouts/${workoutId}`, workoutOn(DAY))
    // 30 for the workout and 10 for the habit it keeps.
    expect(await saved.json()).toMatchObject({ xpGained: 40 })
    const after = await itemOf(person, habitId)
    expect(after.item.log).toMatchObject({ status: 'done', auto: true })
    expect(after.item.stats.kept).toBe(1)
    expect(after.xp).toBe(40)

    // The same request again earns nothing more.
    expect(await (await as(person).put(`/api/v1/workouts/${workoutId}`, workoutOn(DAY))).json()).toMatchObject({ xpGained: 0 })

    // Reopened: not finished, so nothing is kept. Finished again: kept again.
    await as(person).put(`/api/v1/workouts/${workoutId}`, workoutOn(DAY, { rev: 2, finishedAt: null }))
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: null }, xp: 0 })
    await as(person).put(`/api/v1/workouts/${workoutId}`, workoutOn(DAY, { rev: 3 }))
    expect((await itemOf(person, habitId)).xp).toBe(40)

    await as(person).delete(`/api/v1/workouts/${workoutId}`)
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: null, stats: { kept: 0 } }, xp: 0 })
  })

  it('lets what is logged by hand have the last word', async () => {
    const person = await createPerson()
    const habitId = newId()
    await as(person).put(`/api/v1/habits/${habitId}`, habitOf())
    await as(person).put(`/api/v1/workouts/${newId()}`, workoutOn(DAY))

    // A planned day off, said by hand: the workout no longer keeps the habit, and its points go.
    await as(person).put(`/api/v1/habits/${habitId}/logs/${DAY}`, { status: 'skipped' })
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: { status: 'skipped', auto: false } }, xp: 30 })

    // Taken back: the records of the day speak again.
    await as(person).delete(`/api/v1/habits/${habitId}/logs/${DAY}`)
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: { status: 'done', auto: true } }, xp: 40 })

    // Ticked by hand on a day without a workout: an ordinary log.
    await as(person).put(`/api/v1/habits/${habitId}/logs/${DAY_BEFORE}`, { status: 'done' })
    expect((await itemOf(person, habitId, DAY_BEFORE)).item.log).toMatchObject({ status: 'done', auto: false })
  })

  it('counts a workout done earlier the same day, but not one from before the habit existed', async () => {
    const person = await createPerson()
    await as(person).put(`/api/v1/workouts/${newId()}`, workoutOn(DAY_BEFORE))
    await as(person).put(`/api/v1/workouts/${newId()}`, workoutOn(DAY))

    const habitId = newId()
    await as(person).put(`/api/v1/habits/${habitId}`, habitOf({ effectiveFrom: DAY }))
    // Two workouts at 30 each, and the habit for the day it started on.
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: { status: 'done', auto: true }, stats: { kept: 1 } }, xp: 70 })

    const history = (await (await as(person).get(`/api/v1/habits/${habitId}/history?from=2026-06-01&to=${DAY}`)).json()) as { logs: { date: string, auto: boolean }[] }
    expect(history.logs).toMatchObject([{ date: DAY, status: 'done', auto: true }])
  })

  it('is not kept by a workout without a set done, or by a workout of somebody else', async () => {
    const person = await createPerson()
    const other = await createPerson()
    const habitId = newId()
    await as(person).put(`/api/v1/habits/${habitId}`, habitOf())
    await as(person).put(`/api/v1/workouts/${newId()}`, workoutOn(DAY, { exercises: [] }))
    await as(other).put(`/api/v1/workouts/${newId()}`, workoutOn(DAY))
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: null }, xp: 0 })
  })
})

describe('a habit kept by sleep', () => {
  it('follows the sleep reported in the check-in', async () => {
    const person = await createPerson()
    const habitId = newId()
    await as(person).put(`/api/v1/habits/${habitId}`, habitOf({ name: 'Siedem godzin snu', area: 'mind', auto: { type: 'sleep', hours: 7 } }))

    // 5 for the check-in and 10 for the habit it keeps.
    const enough = await as(person).put(`/api/v1/checkins/${DAY}`, checkin(7.5))
    expect(await enough.json()).toMatchObject({ xpGained: 15 })
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: { status: 'done', auto: true } }, xp: 15 })

    // Corrected to a shorter night: the habit is no longer kept. No shaming, just no points.
    await as(person).put(`/api/v1/checkins/${DAY}`, checkin(6))
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: null }, xp: 5 })

    // No sleep reported: nothing to go by.
    await as(person).put(`/api/v1/checkins/${DAY_BEFORE}`, checkin(null))
    expect((await itemOf(person, habitId, DAY_BEFORE)).item.log).toBeNull()
  })

  it('goes by the night a strap measured when the check-in says nothing of sleep', async () => {
    const person = await createPerson()
    const habitId = newId()
    await as(person).put(`/api/v1/habits/${habitId}`, habitOf({ name: 'Siedem godzin snu', area: 'mind', auto: { type: 'sleep', hours: 7 } }))

    const measured = (date: string, asleepMin: number) => sendNights(person, [nightOn(date, { asleepMin })])

    // 6 h 57 min is 7 h the way it is shown; the night itself earns nothing.
    await measured(DAY, 417)
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: { status: 'done', auto: true }, stats: { kept: 1 } }, xp: 10 })
    await measured(DAY, 417)
    expect((await itemOf(person, habitId)).xp).toBe(10)

    // A check-in without the hours changes nothing; with them it knows better than the strap.
    await as(person).put(`/api/v1/checkins/${DAY}`, checkin(null))
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: { status: 'done', auto: true } }, xp: 15 })
    await as(person).put(`/api/v1/checkins/${DAY}`, checkin(6))
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: null }, xp: 5 })
    await measured(DAY, 470)
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: null }, xp: 5 })

    // The night was worked out again as a shorter one, and then taken back altogether.
    await measured(DAY_BEFORE, 450)
    expect((await itemOf(person, habitId, DAY_BEFORE)).xp).toBe(15)
    await measured(DAY_BEFORE, 400)
    expect(await itemOf(person, habitId, DAY_BEFORE)).toMatchObject({ item: { log: null }, xp: 5 })
    await measured(DAY_BEFORE, 450)
    await sendNights(person, [], { complete: { from: DAY_BEFORE, to: DAY_BEFORE } })
    expect(await itemOf(person, habitId, DAY_BEFORE)).toMatchObject({ item: { log: null }, xp: 5 })
  })

  it('follows trackers that are joined and taken apart', async () => {
    const person = await createPerson()
    const habitId = newId()
    await as(person).put(`/api/v1/habits/${habitId}`, habitOf({ name: 'Siedem godzin snu', area: 'mind', auto: { type: 'sleep', hours: 7 } }))
    const [strap, watch, file] = ['com.example.strap', 'com.example.watch', 'whoop.export'].map((id) => ({ id, name: id }))
    await sendNights(person, [nightOn(DAY_BEFORE)], { tracker: strap })
    await sendNights(person, [nightOn(DAY, { asleepMin: 300 })], { tracker: watch })
    await sendNights(person, [nightOn(DAY, { asleepMin: 450 })], { tracker: file })
    const status = async () => (await itemOf(person, habitId)).item.log?.status ?? null
    expect(await status()).toBeNull()
    await as(person).put(`/api/v1/trackers/${file!.id}/joined`, { to: strap!.id })
    expect(await status()).toBe('done')
    // Without the strap the file stands by itself again, after the watch.
    await as(person).delete(`/api/v1/trackers/${strap!.id}`)
    expect(await status()).toBeNull()
  })

  it('goes by the tracker that counts, whichever that is now', async () => {
    const person = await createPerson()
    const habitId = newId()
    await as(person).put(`/api/v1/habits/${habitId}`, habitOf({ name: 'Siedem godzin snu', area: 'mind', auto: { type: 'sleep', hours: 7 } }))
    const watch = { id: 'com.example.watch', name: 'Zegarek' }
    await sendNights(person, [nightOn(DAY, { asleepMin: 450 })])
    await sendNights(person, [nightOn(DAY, { asleepMin: 300 })], { tracker: watch })
    const kept = { item: { log: { status: 'done', auto: true } }, xp: 10 }
    expect(await itemOf(person, habitId)).toMatchObject(kept)

    await as(person).put('/api/v1/trackers/main', { id: watch.id })
    expect(await itemOf(person, habitId)).toMatchObject({ item: { log: null }, xp: 0 })
    // With the watch goes its night, and the strap counts again.
    await as(person).delete(`/api/v1/trackers/${watch.id}`)
    expect(await itemOf(person, habitId)).toMatchObject(kept)
  })
})

describe('the setting itself', () => {
  it('is only for yes/no habits, and can be switched off', async () => {
    const person = await createPerson()
    const counted = habitOf({ kind: 'duration', unit: 'min', target: 20 })
    expect((await as(person).put(`/api/v1/habits/${newId()}`, counted)).status).toBe(422)

    const habitId = newId()
    await as(person).put(`/api/v1/habits/${habitId}`, habitOf())
    await as(person).put(`/api/v1/workouts/${newId()}`, workoutOn(DAY))
    expect((await itemOf(person, habitId)).item.log).toMatchObject({ auto: true })

    // Without the field a habit is ticked by hand only: the workout no longer keeps it.
    const { auto: _auto, ...byHand } = habitOf({ effectiveFrom: DAY })
    expect(await (await as(person).put(`/api/v1/habits/${habitId}`, byHand)).json()).toMatchObject({ auto: null })
    expect((await itemOf(person, habitId)).item.log).toBeNull()
  })
})
