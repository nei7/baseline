import { EXERCISE_GUIDES, SESSIONS_AT_HAND, addDays, newId } from '@baseline/shared'
import { sql } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { exerciseCatalog, seedExerciseCatalog } from '../src/training/catalog'
import { type Person, as, createPerson } from './helpers'

const catalog = exerciseCatalog()
const inCatalog = (key: string) => {
  const exercise = catalog.exercises.find((entry) => entry.key === key)
  if (!exercise) throw new Error(`no ${key} in the catalogue`)
  return exercise
}
const BENCH = inCatalog('Barbell_Bench_Press_-_Medium_Grip')
const SQUAT = inCatalog('Barbell_Squat')
const PULLUPS = inCatalog('Pullups')
const PLANK = inCatalog('Plank')

// Days that are surely in the past; nothing here depends on the clock.
const MONDAY = '2026-06-08'
const WEDNESDAY = '2026-06-10'
const FRIDAY = '2026-06-12'

type SetInput = { id: string, type: string, weightKg: number | null, reps: number | null, rir: number | null, durationSec: number | null, completedAt: string | null }

const set = (weightKg: number | null, reps: number | null, extra: Partial<SetInput> = {}): SetInput => ({
  id: newId(),
  type: 'working',
  weightKg,
  reps,
  rir: null,
  durationSec: null,
  completedAt: '2026-06-10T17:10:00Z',
  ...extra
})

function workoutOn(date: string, exercises: { exerciseId: string, sets: SetInput[] }[], extra: Record<string, unknown> = {}) {
  return {
    rev: 1,
    date,
    name: 'Trening',
    startedAt: `${date}T17:00:00Z`,
    finishedAt: `${date}T18:00:00Z`,
    programId: null,
    programDayId: null,
    bodyweightKg: null,
    note: null,
    exercises: exercises.map((exercise) => ({ id: newId(), exerciseId: exercise.exerciseId, supersetGroup: null, note: null, prescription: null, sets: exercise.sets })),
    ...extra
  }
}

type Saved = {
  workout: { id: string, rev: number, finishedAt: string | null, exercises: { exerciseId: string, sets: { weightKg: number | null, reps: number | null }[] }[] }
  xpGained: number
  progress: { overall: { xp: number }, areas: { strength: { xp: number } } }
  records: { exerciseId: string, kind: string, value: number, previous: number }[]
}
type Pack = {
  programs: { id: string, active: boolean }[]
  activeWorkout: { id: string } | null
  history: { exerciseId: string, sessions: { workoutId: string, date: string, sets: { weightKg: number | null, reps: number | null }[], bests: Record<string, number | null> }[], bests: Record<string, number | null> }[]
  bodyweightKg: number | null
  lastProgramDayId: string | null
  recent: { id: string, sets: number, volumeKg: number, exercises: number, finishedAt: string | null }[]
}

const put = async (who: Person, id: string, body: unknown) => {
  const response = await as(who).put(`/api/v1/workouts/${id}`, body)
  if (response.status !== 200) throw new Error(`saving a workout failed: ${response.status} ${await response.text()}`)
  return (await response.json()) as Saved
}
const pack = async (who: Person, date = FRIDAY) => (await (await as(who).get(`/api/v1/training/pack?date=${date}`)).json()) as Pack

const programExercise = (exerciseId: string) => ({
  id: newId(),
  exerciseId,
  supersetGroup: null,
  note: null,
  sets: 3,
  repMin: 6,
  repMax: 8,
  targetRir: 2,
  restSec: 120,
  progression: { type: 'double', incrementKg: 2.5 }
})
const programOf = (extra: Record<string, unknown> = {}) => ({
  name: 'Plan',
  note: null,
  active: true,
  days: [{ id: newId(), name: 'A', weekdays: [], exercises: [programExercise(BENCH.id), programExercise(SQUAT.id)] }],
  ...extra
})

describe('the exercise catalogue', () => {
  it('is there for everybody, with Polish names for the common exercises', async () => {
    const person = await createPerson()
    const { items } = (await (await as(person).get('/api/v1/exercises')).json()) as { items: { id: string, sourceKey: string, name: string, namePl: string | null, custom: boolean, tracking: string }[] }
    expect(items).toHaveLength(catalog.exercises.length)
    expect(items.length).toBeGreaterThan(800)
    expect(items.every((item) => !item.custom)).toBe(true)
    expect(items.find((item) => item.id === SQUAT.id)).toMatchObject({ sourceKey: 'Barbell_Squat', name: 'Barbell Squat', namePl: 'Przysiad ze sztangą na plecach', tracking: 'weight_reps' })
    expect(items.find((item) => item.id === PLANK.id)).toMatchObject({ tracking: 'duration' })
    expect(items.find((item) => item.id === PULLUPS.id)).toMatchObject({ tracking: 'bodyweight_reps' })
  })

  it('can be loaded again without changing a row', async () => {
    const state = async () => (await db.execute<{ n: number, latest: string }>(sql`select count(*)::int as n, max(updated_at)::text as latest from exercises where user_id is null`)).rows[0]
    const before = await state()
    await db.transaction((tx) => seedExerciseCatalog(tx))
    expect(await state()).toEqual(before)
  })

  it('has a guide for every exercise with a Polish name, and none for an exercise it does not know', () => {
    const named = catalog.exercises.filter((exercise) => exercise.namePl !== null).map((exercise) => exercise.key)
    expect(Object.keys(EXERCISE_GUIDES).sort()).toEqual(named.sort())
  })

  it('has exercises of our own next to the open list, each with a Polish name, and no name twice', async () => {
    const own = catalog.exercises.filter((exercise) => exercise.source === 'baseline')
    expect(own.length).toBeGreaterThan(100)
    expect(catalog.exercises.filter((exercise) => exercise.source !== 'baseline' && exercise.source !== 'free-exercise-db')).toEqual([])
    expect(own.filter((exercise) => exercise.namePl === null || !/^[a-z0-9]+(-[a-z0-9]+)+$/.test(exercise.key))).toEqual([])
    const polish = catalog.exercises.flatMap((exercise) => (exercise.namePl === null ? [] : [exercise.namePl.toLowerCase()]))
    expect(polish.filter((name, index) => polish.indexOf(name) !== index)).toEqual([])
    expect(new Set(catalog.exercises.map((exercise) => exercise.key)).size).toBe(catalog.exercises.length)

    const squat = own.find((exercise) => exercise.key === 'pendlay-row')!
    const person = await createPerson()
    const { items } = (await (await as(person).get('/api/v1/exercises')).json()) as { items: { id: string, sourceKey: string, namePl: string | null, custom: boolean }[] }
    expect(items.find((item) => item.id === squat.id)).toMatchObject({ sourceKey: squat.key, namePl: squat.namePl, custom: false })
  })

  it('has ids that are valid for the contract and do not repeat', () => {
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    expect(catalog.exercises.filter((exercise) => !uuid.test(exercise.id))).toEqual([])
    expect(new Set(catalog.exercises.map((exercise) => exercise.id)).size).toBe(catalog.exercises.length)
  })
})

describe("a person's own exercises", () => {
  const cableY = { name: 'Wznosy Y na wyciągu', equipment: 'cable', tracking: 'weight_reps', primaryMuscles: ['shoulders'], secondaryMuscles: ['traps', 'shoulders'] }

  it('are created with the id the client chose, listed, changed and removed', async () => {
    const person = await createPerson()
    const id = newId()
    const created = await as(person).put(`/api/v1/exercises/${id}`, cableY)
    expect(created.status).toBe(200)
    // A muscle listed as both main and assisting is the main one only.
    expect(await created.json()).toMatchObject({ id, name: 'Wznosy Y na wyciągu', namePl: null, custom: true, archived: false, category: 'strength', primaryMuscles: ['shoulders'], secondaryMuscles: ['traps'] })

    expect((await as(person).put(`/api/v1/exercises/${id}`, { ...cableY, name: 'Wznosy Y' })).status).toBe(200)
    const list = async () => ((await (await as(person).get('/api/v1/exercises')).json()) as { items: { id: string, name: string, archived: boolean }[] }).items.find((item) => item.id === id)
    expect(await list()).toMatchObject({ name: 'Wznosy Y', archived: false })

    expect((await as(person).delete(`/api/v1/exercises/${id}`)).status).toBe(200)
    // Still named, so old workouts can show it; no longer offered.
    expect(await list()).toMatchObject({ archived: true })
    // Saving it again brings it back.
    expect((await as(person).put(`/api/v1/exercises/${id}`, cableY)).status).toBe(200)
    expect(await list()).toMatchObject({ archived: false })
  })

  it('are of the kind the person says, and an app that does not know kinds changes none', async () => {
    const person = await createPerson()
    const id = newId()
    const bridge = { name: 'Mostek', equipment: 'bodyweight', tracking: 'duration', primaryMuscles: ['lower_back'], secondaryMuscles: [] }
    expect(await (await as(person).put(`/api/v1/exercises/${id}`, { ...bridge, category: 'stretching' })).json()).toMatchObject({ category: 'stretching' })
    expect(await (await as(person).put(`/api/v1/exercises/${id}`, { ...bridge, name: 'Mostek gimnastyczny' })).json()).toMatchObject({ name: 'Mostek gimnastyczny', category: 'stretching' })
    expect(await (await as(person).put(`/api/v1/exercises/${id}`, { ...bridge, category: 'cardio' })).json()).toMatchObject({ category: 'cardio' })
    expect((await as(person).put(`/api/v1/exercises/${id}`, { ...bridge, category: 'yoga' })).status).toBe(422)
  })

  it('keep the parts of their muscles, and lose one only with its muscle', async () => {
    const person = await createPerson()
    const id = newId()
    const save = async (body: object) => {
      const response = await as(person).put(`/api/v1/exercises/${id}`, body)
      return response.status === 200 ? ((await response.json()) as { muscleParts: string[] }).muscleParts : response.status
    }
    expect(await save(cableY)).toEqual([])
    // Those of a muscle that does not work are left out.
    expect(await save({ ...cableY, muscleParts: ['lower_traps', 'rear_delts', 'obliques'] })).toEqual(['rear_delts', 'lower_traps'])
    // An app from before the parts does not know them, and takes none away.
    expect(await save({ ...cableY, name: 'Wznosy Y' })).toEqual(['rear_delts', 'lower_traps'])
    expect(await save({ ...cableY, secondaryMuscles: [] })).toEqual(['rear_delts'])
    expect(await save({ ...cableY, muscleParts: [] })).toEqual([])
    expect(await save({ ...cableY, muscleParts: ['left_delts'] })).toBe(422)
  })

  it('cannot change how they are tracked once they have sets', async () => {
    const person = await createPerson()
    const id = newId()
    await as(person).put(`/api/v1/exercises/${id}`, cableY)
    expect((await as(person).put(`/api/v1/exercises/${id}`, { ...cableY, tracking: 'duration' })).status).toBe(200)
    await as(person).put(`/api/v1/exercises/${id}`, cableY)
    await put(person, newId(), workoutOn(WEDNESDAY, [{ exerciseId: id, sets: [set(10, 12)] }]))
    expect((await as(person).put(`/api/v1/exercises/${id}`, { ...cableY, tracking: 'duration' })).status).toBe(409)
    expect((await as(person).put(`/api/v1/exercises/${id}`, { ...cableY, name: 'Inna nazwa' })).status).toBe(200)
  })

  it('never replace an exercise of the catalogue', async () => {
    const person = await createPerson()
    expect((await as(person).put(`/api/v1/exercises/${SQUAT.id}`, cableY)).status).toBe(404)
    expect((await as(person).delete(`/api/v1/exercises/${SQUAT.id}`)).status).toBe(200)
    const { items } = (await (await as(person).get('/api/v1/exercises')).json()) as { items: { id: string, name: string, archived: boolean }[] }
    expect(items.find((item) => item.id === SQUAT.id)).toMatchObject({ name: 'Barbell Squat', archived: false })
  })
})

describe('plans', () => {
  it('are saved whole and read back the same', async () => {
    const person = await createPerson()
    const id = newId()
    const program = programOf()
    const saved = await as(person).put(`/api/v1/programs/${id}`, program)
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ id, ...program })
    // The same request again changes nothing.
    expect((await as(person).put(`/api/v1/programs/${id}`, program)).status).toBe(200)
    const { items } = (await (await as(person).get('/api/v1/programs')).json()) as { items: unknown[] }
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ id, ...program })
  })

  it('have one active plan at a time', async () => {
    const person = await createPerson()
    const first = newId()
    const second = newId()
    await as(person).put(`/api/v1/programs/${first}`, programOf({ name: 'Pierwszy' }))
    expect((await as(person).put(`/api/v1/programs/${second}`, programOf({ name: 'Drugi' }))).status).toBe(200)
    const { items } = (await (await as(person).get('/api/v1/programs')).json()) as { items: { id: string, active: boolean }[] }
    expect(items.map((item) => [item.id, item.active])).toEqual([
      [first, false],
      [second, true]
    ])
  })

  it('refuse an exercise that does not exist, and are gone after removal', async () => {
    const person = await createPerson()
    const id = newId()
    const unknown = programOf()
    unknown.days[0]!.exercises[0]!.exerciseId = newId()
    expect((await as(person).put(`/api/v1/programs/${id}`, unknown)).status).toBe(422)

    await as(person).put(`/api/v1/programs/${id}`, programOf())
    expect((await as(person).delete(`/api/v1/programs/${id}`)).status).toBe(200)
    expect(await (await as(person).get('/api/v1/programs')).json()).toEqual({ items: [] })
    expect((await as(person).put(`/api/v1/programs/${id}`, programOf())).status).toBe(409)
    // Removing it again is not an error.
    expect((await as(person).delete(`/api/v1/programs/${id}`)).status).toBe(200)
  })
})

describe('a workout', () => {
  it('is saved while in progress, then finished, and earns its points once', async () => {
    const person = await createPerson()
    const id = newId()
    const sets = [set(80, 8), set(80, 8), set(80, 7)]
    const running = workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets }], { finishedAt: null })

    const started = await put(person, id, running)
    expect(started).toMatchObject({ workout: { id, rev: 1, finishedAt: null }, xpGained: 0, records: [] })
    expect((await pack(person)).activeWorkout).toMatchObject({ id })

    const finished = await put(person, id, { ...running, rev: 2, finishedAt: `${WEDNESDAY}T18:00:00Z` })
    expect(finished.xpGained).toBe(30)
    expect(finished.progress.areas.strength.xp).toBe(30)
    // The first session of an exercise is the starting point, not a record.
    expect(finished.records).toEqual([])

    // The same request again: the same workout, and no second reward.
    const again = await put(person, id, { ...running, rev: 2, finishedAt: `${WEDNESDAY}T18:00:00Z` })
    expect(again.xpGained).toBe(0)
    expect(again.progress.overall.xp).toBe(30)

    const after = await pack(person)
    expect(after.activeWorkout).toBeNull()
    expect(after.recent).toMatchObject([{ id, exercises: 1, sets: 3, volumeKg: 80 * 23 }])
    expect(after.history).toHaveLength(1)
    expect(after.history[0]).toMatchObject({
      exerciseId: BENCH.id,
      sessions: [{ workoutId: id, date: WEDNESDAY, sets: [{ weightKg: 80, reps: 8 }, { weightKg: 80, reps: 8 }, { weightKg: 80, reps: 7 }] }],
      bests: { weight: 80, e1rm: 101.33, volume: 1840, reps: null }
    })
  })

  it('ignores a revision older than the one it has', async () => {
    const person = await createPerson()
    const id = newId()
    const full = workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets: [set(80, 8), set(80, 8)] }], { rev: 5 })
    await put(person, id, full)
    // A request that left the device earlier arrives later.
    const late = await put(person, id, { ...full, rev: 4, exercises: [] })
    expect(late.workout.rev).toBe(5)
    expect(late.workout.exercises[0]?.sets).toHaveLength(2)
  })

  it('names the records it set against everything done before it', async () => {
    const person = await createPerson()
    await put(person, newId(), workoutOn(MONDAY, [{ exerciseId: BENCH.id, sets: [set(60, 5, { type: 'warmup' }), set(80, 8), set(80, 8), set(80, 7)] }]))

    const better = await put(person, newId(), workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets: [set(82.5, 8), set(82.5, 7), set(82.5, 6)] }, { exerciseId: SQUAT.id, sets: [set(100, 5)] }]))
    expect(better.records).toEqual([
      { exerciseId: BENCH.id, kind: 'weight', value: 82.5, previous: 80 },
      { exerciseId: BENCH.id, kind: 'e1rm', value: 104.5, previous: 101.33 }
      // Less volume than on Monday (1732.5 against 1840), and the squat is new: no more records.
    ])

    // A later, worse session sets none; and filling in an older day is compared with what came before it only.
    const worse = await put(person, newId(), workoutOn(FRIDAY, [{ exerciseId: BENCH.id, sets: [set(80, 6)] }]))
    expect(worse.records).toEqual([])
    const filledIn = await put(person, newId(), workoutOn('2026-06-09', [{ exerciseId: BENCH.id, sets: [set(81, 8), set(81, 8), set(81, 8)] }]))
    expect(filledIn.records.map((record) => record.kind)).toEqual(['weight', 'e1rm', 'volume'])
  })

  it('counts the body for exercises done with it', async () => {
    const person = await createPerson()
    await put(person, newId(), workoutOn(MONDAY, [{ exerciseId: PULLUPS.id, sets: [set(null, 8), set(null, 6)] }], { bodyweightKg: 80 }))
    const loaded = await put(person, newId(), workoutOn(WEDNESDAY, [{ exerciseId: PULLUPS.id, sets: [set(5, 9)] }], { bodyweightKg: 80 }))
    expect(loaded.records).toEqual([
      { exerciseId: PULLUPS.id, kind: 'weight', value: 85, previous: 80 },
      { exerciseId: PULLUPS.id, kind: 'e1rm', value: 110.5, previous: 101.33 },
      { exerciseId: PULLUPS.id, kind: 'reps', value: 9, previous: 8 }
    ])
    const history = (await pack(person)).history.find((entry) => entry.exerciseId === PULLUPS.id)
    expect(history?.bests).toEqual({ weight: 85, e1rm: 110.5, volume: 1120, reps: 9 })
  })

  it('keeps timed sets, which set no records', async () => {
    const person = await createPerson()
    const hold = (seconds: number) => set(null, null, { durationSec: seconds })
    await put(person, newId(), workoutOn(MONDAY, [{ exerciseId: PLANK.id, sets: [hold(40)] }]))
    const saved = await put(person, newId(), workoutOn(WEDNESDAY, [{ exerciseId: PLANK.id, sets: [hold(60), hold(45)] }]))
    expect(saved.records).toEqual([])
    expect(saved.xpGained).toBe(30)
    const history = (await pack(person)).history.find((entry) => entry.exerciseId === PLANK.id)
    expect(history?.sessions[0]?.sets).toMatchObject([{ durationSec: 60 }, { durationSec: 45 }])
  })

  it('earns nothing when no set was done, and loses its points when it is reopened', async () => {
    const person = await createPerson()
    const empty = await put(person, newId(), workoutOn(MONDAY, [{ exerciseId: BENCH.id, sets: [set(80, 8, { completedAt: null })] }]))
    expect(empty.xpGained).toBe(0)

    const id = newId()
    const done = workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets: [set(80, 8)] }])
    expect((await put(person, id, done)).xpGained).toBe(30)
    const reopened = await put(person, id, { ...done, rev: 2, finishedAt: null })
    expect(reopened.progress.overall.xp).toBe(0)
    expect((await put(person, id, { ...done, rev: 3 })).xpGained).toBe(30)
  })

  it('earns points once a day, however many workouts', async () => {
    const person = await createPerson()
    expect((await put(person, newId(), workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets: [set(80, 8)] }]))).xpGained).toBe(30)
    const second = await put(person, newId(), workoutOn(WEDNESDAY, [{ exerciseId: SQUAT.id, sets: [set(100, 5)] }], { startedAt: `${WEDNESDAY}T19:00:00Z`, finishedAt: `${WEDNESDAY}T19:30:00Z` }))
    expect(second.xpGained).toBe(0)
    expect(second.progress.overall.xp).toBe(30)
  })

  it('refuses what cannot be right', async () => {
    const person = await createPerson()
    const other = await createPerson()
    const sets = [set(80, 8)]
    const mine = workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets }])
    await put(person, newId(), mine)

    // An exercise that does not exist; a day that has not come; a set id that belongs elsewhere.
    expect((await as(person).put(`/api/v1/workouts/${newId()}`, workoutOn(WEDNESDAY, [{ exerciseId: newId(), sets: [set(80, 8)] }]))).status).toBe(422)
    expect((await as(person).put(`/api/v1/workouts/${newId()}`, workoutOn('2999-01-01', [{ exerciseId: BENCH.id, sets: [set(80, 8)] }]))).status).toBe(422)
    expect((await as(person).put(`/api/v1/workouts/${newId()}`, workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets }]))).status).toBe(409)
    expect((await as(other).put(`/api/v1/workouts/${newId()}`, workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets }]))).status).toBe(409)
    // Nothing of the refused requests was kept.
    expect((await pack(person)).recent).toHaveLength(1)
    expect((await pack(other)).recent).toHaveLength(0)
  })

  it('is read back whole, listed by day, and removed with its points', async () => {
    const person = await createPerson()
    const id = newId()
    const workout = workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets: [set(80, 8, { rir: 2 })] }], { note: 'Dobry dzień', bodyweightKg: 81.4 })
    await put(person, id, workout)

    const read = await as(person).get(`/api/v1/workouts/${id}`)
    expect(read.status).toBe(200)
    expect(await read.json()).toMatchObject({ id, ...workout, startedAt: `${WEDNESDAY}T17:00:00.000Z`, finishedAt: `${WEDNESDAY}T18:00:00.000Z`, exercises: [{ sets: [{ rir: 2, completedAt: '2026-06-10T17:10:00.000Z' }] }] })

    const listed = async () => ((await (await as(person).get(`/api/v1/workouts?from=${MONDAY}&to=${FRIDAY}`)).json()) as { items: { id: string }[] }).items
    expect(await listed()).toMatchObject([{ id, date: WEDNESDAY, sets: 1, volumeKg: 640 }])

    expect((await as(person).delete(`/api/v1/workouts/${id}`)).status).toBe(200)
    expect(await listed()).toEqual([])
    expect((await as(person).get(`/api/v1/workouts/${id}`)).status).toBe(404)
    expect(await (await as(person).get('/api/v1/progress')).json()).toMatchObject({ overall: { xp: 0 } })
    expect((await pack(person)).history).toEqual([])
    // A device that did not hear about the removal cannot bring the workout back.
    expect((await as(person).put(`/api/v1/workouts/${id}`, { ...workout, rev: 9 })).status).toBe(409)
    expect((await as(person).delete(`/api/v1/workouts/${id}`)).status).toBe(200)
  })

  it('remembers the day of the plan it was done from', async () => {
    const person = await createPerson()
    const programId = newId()
    const program = programOf()
    await as(person).put(`/api/v1/programs/${programId}`, program)
    const dayId = program.days[0]!.id
    await put(person, newId(), workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets: [set(80, 8)] }], { programId, programDayId: dayId }))
    const loaded = await pack(person)
    expect(loaded.lastProgramDayId).toBe(dayId)
    expect(loaded.programs).toMatchObject([{ id: programId, active: true }])
    // A plan that is not this person's is not remembered.
    const stranger = await put(person, newId(), workoutOn(FRIDAY, [{ exerciseId: BENCH.id, sets: [set(80, 8)] }], { programId: newId(), programDayId: newId() }))
    expect(stranger.workout).toMatchObject({ programId: null, programDayId: null })
  })
})

describe('looking back', () => {
  it('does not count a stretch, a roll or a run as work for a muscle', async () => {
    const person = await createPerson()
    const seconds = (durationSec: number) => set(null, null, { durationSec })
    const sets = ['Cat_Stretch', 'Calves-SMR', 'Running_Treadmill'].map((key) => ({ exerciseId: inCatalog(key).id, sets: [seconds(40)] }))
    await put(person, newId(), workoutOn(MONDAY, [...sets, { exerciseId: PLANK.id, sets: [seconds(45)] }]))
    const { weeks } = (await (await as(person).get(`/api/v1/training/summary?date=${FRIDAY}&weeks=1`)).json()) as { weeks: { hardSets: number, muscles: { muscle: string, sets: number }[] }[] }
    expect(weeks[0]).toMatchObject({ workouts: 1, hardSets: 1 })
    expect(weeks[0]!.muscles.map(({ muscle }) => muscle).sort()).toEqual([...PLANK.primaryMuscles, ...PLANK.secondaryMuscles].sort())
  })

  it('counts hard sets per muscle for each week, half for muscles that assist', async () => {
    const person = await createPerson()
    // Monday: three hard sets of bench and one warm-up. The Monday before: one squat set, an easy one.
    await put(person, newId(), workoutOn(MONDAY, [{ exerciseId: BENCH.id, sets: [set(40, 10, { type: 'warmup' }), set(80, 8), set(80, 8), set(80, 7)] }]))
    await put(person, newId(), workoutOn('2026-06-01', [{ exerciseId: SQUAT.id, sets: [set(100, 5), set(60, 5, { rir: 6 })] }]))
    // Not finished: not counted.
    await put(person, newId(), workoutOn(FRIDAY, [{ exerciseId: BENCH.id, sets: [set(80, 8)] }], { finishedAt: null }))

    const { weeks } = (await (await as(person).get(`/api/v1/training/summary?date=${FRIDAY}&weeks=3`)).json()) as {
      weeks: { weekStart: string, workouts: number, hardSets: number, volumeKg: number, muscles: { muscle: string, sets: number }[] }[]
    }
    expect(weeks.map((week) => week.weekStart)).toEqual(['2026-05-25', '2026-06-01', MONDAY])
    expect(weeks[0]).toEqual({ weekStart: '2026-05-25', workouts: 0, hardSets: 0, volumeKg: 0, muscles: [] })
    expect(weeks[1]).toMatchObject({ workouts: 1, hardSets: 1, volumeKg: 800 })
    expect(weeks[2]).toMatchObject({ workouts: 1, hardSets: 3, volumeKg: 1840 })

    const expected = [...BENCH.primaryMuscles.map((muscle) => expect.objectContaining({ muscle, sets: 3 })), ...BENCH.secondaryMuscles.map((muscle) => expect.objectContaining({ muscle, sets: 1.5 }))]
    expect(BENCH.primaryMuscles).toEqual(['chest'])
    expect(BENCH.secondaryMuscles.length).toBeGreaterThan(0)
    expect(weeks[2]!.muscles).toHaveLength(expected.length)
    expect(weeks[2]!.muscles).toEqual(expect.arrayContaining(expected))
    // Most work first.
    expect(weeks[2]!.muscles[0]).toEqual({ muscle: 'chest', sets: 3, parts: [{ part: 'mid_chest', sets: 3 }] })
  })

  it('says how many of the sets of a muscle went to each part of it', async () => {
    const person = await createPerson()
    const own = newId()
    // Both sides of the shoulder at once: each gets the whole set.
    await as(person).put(`/api/v1/exercises/${own}`, { name: 'Wznosy', equipment: 'dumbbell', tracking: 'weight_reps', primaryMuscles: ['shoulders'], secondaryMuscles: [], muscleParts: ['side_delts', 'rear_delts'] })
    await put(person, newId(), workoutOn(MONDAY, [
      { exerciseId: BENCH.id, sets: [set(80, 8), set(80, 8)] },
      { exerciseId: own, sets: [set(10, 12), set(10, 12), set(10, 12)] },
      { exerciseId: SQUAT.id, sets: [set(100, 5)] }
    ]))
    const { weeks } = (await (await as(person).get(`/api/v1/training/summary?date=${FRIDAY}&weeks=1`)).json()) as { weeks: { muscles: { muscle: string, sets: number, parts: unknown }[] }[] }
    const of = (muscle: string) => weeks[0]!.muscles.find((row) => row.muscle === muscle)
    expect(of('shoulders')).toEqual({ muscle: 'shoulders', sets: 4, parts: [{ part: 'front_delts', sets: 1 }, { part: 'side_delts', sets: 3 }, { part: 'rear_delts', sets: 3 }] })
    expect(of('quadriceps')).toMatchObject({ sets: 1, parts: [] })
  })

  it('shows the sessions of an exercise oldest first, with the best of each', async () => {
    const person = await createPerson()
    await put(person, newId(), workoutOn(WEDNESDAY, [{ exerciseId: BENCH.id, sets: [set(82.5, 6)] }]))
    await put(person, newId(), workoutOn(MONDAY, [{ exerciseId: BENCH.id, sets: [set(80, 8), set(80, 7)] }]))

    const progress = (await (await as(person).get(`/api/v1/exercises/${BENCH.id}/progress`)).json()) as { exercise: { id: string }, sessions: { date: string, bests: Record<string, number | null> }[], bests: Record<string, number | null> }
    expect(progress.exercise.id).toBe(BENCH.id)
    expect(progress.sessions.map((session) => [session.date, session.bests.e1rm])).toEqual([
      [MONDAY, 101.33],
      [WEDNESDAY, 99]
    ])
    expect(progress.bests).toEqual({ weight: 82.5, e1rm: 101.33, volume: 1200, reps: null })

    expect((await as(person).get(`/api/v1/exercises/${newId()}/progress`)).status).toBe(404)
    // An exercise never done: no sessions, and nothing to call a best.
    expect(await (await as(person).get(`/api/v1/exercises/${SQUAT.id}/progress`)).json()).toMatchObject({ sessions: [], bests: { weight: null, e1rm: null, volume: null, reps: null } })
  })

  it('keeps only the latest sessions of an exercise at hand, newest first', async () => {
    const person = await createPerson()
    const dates = Array.from({ length: SESSIONS_AT_HAND + 2 }, (_, index) => addDays(WEDNESDAY, -2 * index))
    for (const [index, date] of dates.entries()) {
      await put(person, newId(), workoutOn(date, [{ exerciseId: BENCH.id, sets: [set(70 + index, 8)] }]))
    }
    const history = (await pack(person)).history.find((entry) => entry.exerciseId === BENCH.id)
    expect(history?.sessions.map((session) => session.date)).toEqual(dates.slice(0, SESSIONS_AT_HAND))
    // The best is of all workouts, also of those no longer at hand.
    expect(history?.bests.weight).toBe(70 + SESSIONS_AT_HAND + 1)
  })
})

describe('body measurements', () => {
  it('keep one value per day, earn points for a weighing, and feed the workouts', async () => {
    const person = await createPerson()
    const first = await as(person).put(`/api/v1/measurements/weight/${MONDAY}`, { value: 82.4 })
    expect(first.status).toBe(200)
    expect(await first.json()).toMatchObject({ measurement: { metric: 'weight', date: MONDAY, value: 82.4 }, xpGained: 5, progress: { areas: { strength: { xp: 5 } } } })

    // Corrected: the same day, the new value, no second reward.
    expect(await (await as(person).put(`/api/v1/measurements/weight/${MONDAY}`, { value: 82.1 })).json()).toMatchObject({ measurement: { value: 82.1 }, xpGained: 0 })
    await as(person).put(`/api/v1/measurements/weight/${WEDNESDAY}`, { value: 81.9 })
    // A circumference earns nothing; it is not asked for daily.
    expect(await (await as(person).put(`/api/v1/measurements/waist/${MONDAY}`, { value: 88 })).json()).toMatchObject({ xpGained: 0 })

    const list = async (metric: string) => ((await (await as(person).get(`/api/v1/measurements?metric=${metric}&from=${MONDAY}&to=${FRIDAY}`)).json()) as { items: { date: string, value: number }[] }).items
    expect((await list('weight')).map((item) => [item.date, item.value])).toEqual([
      [MONDAY, 82.1],
      [WEDNESDAY, 81.9]
    ])
    expect(await list('waist')).toMatchObject([{ date: MONDAY, value: 88 }])
    expect((await pack(person)).bodyweightKg).toBe(81.9)

    expect((await as(person).delete(`/api/v1/measurements/weight/${WEDNESDAY}`)).status).toBe(200)
    expect((await pack(person)).bodyweightKg).toBe(82.1)
    expect(await (await as(person).get('/api/v1/progress')).json()).toMatchObject({ overall: { xp: 5 } })
  })

  it('refuse values that cannot be a body, unknown kinds and days to come', async () => {
    const person = await createPerson()
    expect((await as(person).put(`/api/v1/measurements/weight/${MONDAY}`, { value: 3 })).status).toBe(422)
    expect((await as(person).put(`/api/v1/measurements/weight/${MONDAY}`, { value: 900 })).status).toBe(422)
    expect((await as(person).put(`/api/v1/measurements/height/${MONDAY}`, { value: 180 })).status).toBe(422)
    expect((await as(person).put('/api/v1/measurements/weight/2999-01-01', { value: 80 })).status).toBe(422)
  })
})
