import { type Exercise, MUSCLE_PLACES, type MusclePlace, type Program, type TrainingPack, type Workout, type WorkoutSet, newId, normaliseText } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import {
  describeSets,
  exerciseGuide,
  exerciseName,
  finishedWorkout,
  formatClock,
  mainPlaces,
  newWorkout,
  placeKey,
  recordsOfWorkout,
  searchExercises,
  stepsProblem,
  withFinishedWorkout,
  workoutInput,
  workoutTotals
} from '../../app/utils/training'
import pl from '../../i18n/locales/pl.json'

const exercise = (extra: Partial<Exercise>): Exercise => ({
  id: newId(),
  sourceKey: null,
  name: 'Exercise',
  namePl: null,
  category: 'strength',
  equipment: 'barbell',
  mechanic: 'compound',
  tracking: 'weight_reps',
  primaryMuscles: ['chest'],
  secondaryMuscles: [],
  steps: [],
  filmUrl: null,
  pictureId: null,
  custom: false,
  archived: false,
  ...extra
})

const bench = exercise({ name: 'Barbell Bench Press - Medium Grip', namePl: 'Wyciskanie sztangi na ławce poziomej' })
const pulldown = exercise({ name: 'Wide-Grip Lat Pulldown', namePl: 'Ściąganie drążka wyciągu górnego szerokim chwytem', equipment: 'cable', primaryMuscles: ['lats'] })
const pullups = exercise({ name: 'Pullups', namePl: 'Podciąganie na drążku nachwytem', equipment: 'bodyweight', tracking: 'bodyweight_reps', primaryMuscles: ['lats'] })
const plank = exercise({ name: 'Plank', namePl: 'Deska (plank)', equipment: 'bodyweight', tracking: 'duration', primaryMuscles: ['abdominals'] })
const obscure = exercise({ name: 'Bench Press with Chains', primaryMuscles: ['triceps'] })
const mine = exercise({ name: 'Ławka z pauzą', custom: true })
const removed = exercise({ name: 'Ławka usunięta', custom: true, archived: true })
const all = [obscure, pulldown, bench, pullups, plank, mine, removed]
const byId = new Map(all.map(item => [item.id, item]))

const set = (weightKg: number | null, reps: number | null, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: newId(),
  type: 'working',
  weightKg,
  reps,
  rir: null,
  durationSec: null,
  completedAt: '2026-12-16T17:10:00.000Z',
  ...extra
})

const prescription = { sets: 3, repMin: 6, repMax: 8, targetRir: 2, restSec: 150, progression: { type: 'double' as const, incrementKg: 2.5 } }

const workoutWith = (exercises: { exerciseId: string, sets: WorkoutSet[] }[], extra: Partial<Workout> = {}): Workout => ({
  id: newId(),
  rev: 3,
  date: '2026-12-16',
  name: 'Trening',
  startedAt: '2026-12-16T17:00:00.000Z',
  finishedAt: '2026-12-16T18:02:00.000Z',
  programId: null,
  programDayId: null,
  bodyweightKg: null,
  note: null,
  updatedAt: '2026-12-16T18:02:00.000Z',
  exercises: exercises.map(entry => ({ id: newId(), exerciseId: entry.exerciseId, supersetGroup: null, note: null, prescription: null, sets: entry.sets })),
  ...extra
})

const emptyPack = (): TrainingPack => ({ programs: [], activeWorkout: null, history: [], bodyweightKg: null, lastProgramDayId: null, recent: [] })

const benchHistory = (workoutId = newId()) => ({
  exerciseId: bench.id,
  sessions: [{ workoutId, date: '2026-12-10', sets: [80, 80, 80].map((weightKg, index) => ({ type: 'working' as const, weightKg, reps: 8 - (index === 2 ? 1 : 0), rir: null, durationSec: null })), bests: { weight: 80, e1rm: 101.33, volume: 1840, reps: null } }],
  bests: { weight: 80, e1rm: 101.33, volume: 1840, reps: null }
})

describe('exercise names and search', () => {
  it('prefers the Polish name', () => {
    expect(exerciseName(bench)).toBe('Wyciskanie sztangi na ławce poziomej')
    expect(exerciseName(obscure)).toBe('Bench Press with Chains')
    expect(exerciseName(undefined)).toBe('')
  })

  it('ignores case and Polish letters', () => {
    expect(normaliseText('Ściąganie DRĄŻKA, łódź')).toBe('sciaganie drazka, lodz')
    expect(searchExercises(all, { query: 'sciaganie drazka', kind: null, place: null, equipment: null })).toEqual([pulldown])
  })

  it('finds by the Polish and by the English name, every word having to match', () => {
    const found = (query: string) => searchExercises(all, { query, kind: null, place: null, equipment: null }).map(exerciseName)
    // "ławka" also finds "na ławce": the plain form of a word finds its other endings.
    expect(found('lawka')).toEqual(['Ławka z pauzą', 'Wyciskanie sztangi na ławce poziomej'])
    expect(found('sztanga')).toEqual(['Wyciskanie sztangi na ławce poziomej'])
    expect(found('drążek')).toEqual(['Podciąganie na drążku nachwytem', 'Ściąganie drążka wyciągu górnego szerokim chwytem'])
    // Short words stay exact, or everything would match everything.
    expect(found('pla')).toEqual(['Deska (plank)'])
    expect(found('bench press')).toEqual(['Wyciskanie sztangi na ławce poziomej', 'Bench Press with Chains'])
    expect(found('bench chains')).toEqual(['Bench Press with Chains'])
    expect(found('nic takiego')).toEqual([])
  })

  it('puts the person\'s own exercises first, then the common ones, and hides removed ones', () => {
    const names = searchExercises(all, { query: '', kind: null, place: null, equipment: null }).map(exerciseName)
    expect(names[0]).toBe('Ławka z pauzą')
    expect(names.at(-1)).toBe('Bench Press with Chains')
    expect(names).not.toContain('Ławka usunięta')
  })

  it('narrows by main muscle and by equipment', () => {
    expect(searchExercises(all, { query: '', kind: null, place: 'lats', equipment: null })).toEqual([pullups, pulldown])
    expect(searchExercises(all, { query: '', kind: null, place: 'lats', equipment: 'cable' })).toEqual([pulldown])
    expect(searchExercises(all, { query: '', kind: null, place: null, equipment: null }, 2)).toHaveLength(2)
  })

  it('narrows by a group of muscles and by a part of one', () => {
    const incline = exercise({ name: 'Incline Press', muscleParts: ['upper_chest', 'front_delts'], secondaryMuscles: ['shoulders'] })
    const found = (place: MusclePlace) => searchExercises([...all, incline], { query: '', kind: null, place, equipment: null })
    expect(found('back')).toEqual([pullups, pulldown])
    expect(found('arms')).toEqual([obscure])
    expect(found('chest')).toContain(incline)
    expect(found('upper_chest')).toEqual([incline])
    // Only helped by it.
    expect(found('front_delts')).toEqual([])
  })

  it('says what an exercise is for by the parts of its main muscle, or by the muscle', () => {
    expect(mainPlaces({ primaryMuscles: ['chest'], muscleParts: ['lower_chest', 'upper_chest', 'front_delts'] })).toEqual(['upper_chest', 'lower_chest'])
    expect(mainPlaces({ primaryMuscles: ['chest'], muscleParts: ['front_delts'] })).toEqual(['chest'])
    // A copy kept from before the parts.
    expect(mainPlaces({ primaryMuscles: ['lats'] })).toEqual(['lats'])
  })

  it('has a name for every place', () => {
    const name = (key: string) => key.split('.').reduce<unknown>((texts, part) => (texts as Record<string, unknown>)[part], pl)
    for (const { place } of MUSCLE_PLACES) expect(name(placeKey(place)), place).toEqual(expect.any(String))
  })
})

describe('stepsProblem', () => {
  it('finds nothing wrong with none, and with as many and as long as can be kept', () => {
    expect(stepsProblem([])).toBeNull()
    expect(stepsProblem(Array.from({ length: 20 }, () => 'a'.repeat(1000)))).toBeNull()
  })

  it('says how many there may be, and which one is too long', () => {
    expect(stepsProblem(Array.from({ length: 21 }, () => 'Usiądź.'))).toEqual({ key: 'training.exerciseForm.stepsTooMany', n: 20 })
    expect(stepsProblem(['Usiądź.', 'a'.repeat(1001)])).toEqual({ key: 'training.exerciseForm.stepTooLong', n: 2 })
  })
})

describe('describeSets', () => {
  it('puts sets of one load together and leaves warm-ups out', () => {
    expect(describeSets([set(40, 10, { type: 'warmup' }), set(80, 8), set(80, 8), set(80, 7), set(82.5, 5)], 'weight_reps')).toBe('80 kg × 8, 8, 7 · 82,5 kg × 5')
  })

  it('reads body-weight and timed sets their own way', () => {
    expect(describeSets([set(null, 8), set(null, 6), set(10, 5)], 'bodyweight_reps')).toBe('8, 6 · +10 kg × 5')
    expect(describeSets([set(null, null, { durationSec: 45 }), set(null, null, { durationSec: 40 })], 'duration')).toBe('45 s, 40 s')
    expect(describeSets([], 'weight_reps')).toBe('')
  })
})

describe('exerciseGuide', () => {
  it('shows last time and what to aim for today', () => {
    const guide = exerciseGuide({ prescription }, 'weight_reps', benchHistory(), '2026-12-12')
    expect(guide.last).toEqual({ date: '2026-12-10', text: '80 kg × 8, 8, 7' })
    expect(guide.suggestion).toEqual({ weightKg: 80, reps: 8, reason: 'add_reps' })
  })

  it('has nothing to say about last time for a new exercise, and no load to suggest', () => {
    expect(exerciseGuide({ prescription }, 'weight_reps', null, '2026-12-12')).toEqual({ last: null, suggestion: { weightKg: null, reps: 6, reason: 'first_time' }, lighter: null })
  })

  it('suggests nothing without a plan or for a timed exercise', () => {
    expect(exerciseGuide({ prescription: null }, 'weight_reps', benchHistory(), '2026-12-12').suggestion).toBeNull()
    const holds = { exerciseId: plank.id, sessions: [{ workoutId: newId(), date: '2026-12-10', sets: [{ type: 'working' as const, weightKg: null, reps: null, rir: null, durationSec: 45 }], bests: { weight: null, e1rm: null, volume: null, reps: null } }], bests: { weight: null, e1rm: null, volume: null, reps: null } }
    expect(exerciseGuide({ prescription }, 'duration', holds, '2026-12-12')).toEqual({ last: { date: '2026-12-10', text: '45 s' }, suggestion: null, lighter: null })
  })

  it('offers a lighter session when the exercise stands still, unless the next step is more load', () => {
    const history = benchHistory()
    const weekly = (reps: number[]) => ({
      ...history,
      sessions: ['2026-12-10', '2026-12-03', '2026-11-26', '2026-11-19', '2026-11-12'].map(date => ({ ...history.sessions[0]!, workoutId: newId(), date, sets: reps.map(count => ({ type: 'working' as const, weightKg: 80, reps: count, rir: null, durationSec: null })) }))
    })
    expect(exerciseGuide({ prescription }, 'weight_reps', weekly([8, 8, 7]), '2026-12-12').lighter).toEqual({ since: '2026-11-12', sessions: 4, weightKg: 72.5, reps: 6 })
    expect(exerciseGuide({ prescription }, 'weight_reps', weekly([8, 8, 8]), '2026-12-12')).toMatchObject({ suggestion: { reason: 'increase' }, lighter: null })
    // After a long break it is a fresh start, not a standstill.
    expect(exerciseGuide({ prescription }, 'weight_reps', weekly([8, 8, 7]), '2027-02-01').lighter).toBeNull()
  })
})

describe('newWorkout', () => {
  const program: Program = {
    id: newId(),
    name: 'Plan',
    note: null,
    active: true,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    days: [{ id: newId(), name: 'Góra A', weekdays: [1], exercises: [{ id: newId(), exerciseId: bench.id, supersetGroup: null, note: 'łopatki ściągnięte', ...prescription }] }]
  }

  it('lays out the sets of a day of the plan, with its own copy of what the plan asks', () => {
    const now = new Date('2026-12-16T17:00:00.000Z')
    const workout = newWorkout({ id: newId(), date: '2026-12-16', now, name: 'Góra A', program, day: program.days[0]!, bodyweightKg: 81.5, makeId: newId })
    expect(workout).toMatchObject({ rev: 1, date: '2026-12-16', name: 'Góra A', startedAt: '2026-12-16T17:00:00.000Z', finishedAt: null, programId: program.id, programDayId: program.days[0]!.id, bodyweightKg: 81.5 })
    expect(workout.exercises).toHaveLength(1)
    expect(workout.exercises[0]).toMatchObject({ exerciseId: bench.id, note: 'łopatki ściągnięte', prescription })
    expect(workout.exercises[0]!.sets).toHaveLength(3)
    expect(workout.exercises[0]!.sets.every(item => item.completedAt === null && item.weightKg === null)).toBe(true)
    // Its own copy: changing the plan afterwards does not reach the workout.
    program.days[0]!.exercises[0]!.progression.incrementKg = 10
    expect(workout.exercises[0]!.prescription?.progression.incrementKg).toBe(2.5)
    // Every row has its own id.
    const ids = [workout.id, ...workout.exercises.flatMap(entry => [entry.id, ...entry.sets.map(item => item.id)])]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('starts empty without a plan', () => {
    const workout = newWorkout({ id: newId(), date: '2026-12-16', now: new Date(), name: 'Trening', program, day: null, bodyweightKg: null, makeId: newId })
    expect(workout).toMatchObject({ programId: null, programDayId: null, exercises: [] })
  })

  it('goes to the API without the fields the server adds', () => {
    const workout = workoutWith([])
    expect(workoutInput(workout)).not.toHaveProperty('id')
    expect(workoutInput(workout)).not.toHaveProperty('updatedAt')
    expect(workoutInput(workout)).toMatchObject({ rev: 3, date: '2026-12-16' })
  })
})

describe('finishing a workout', () => {
  it('keeps what was done and drops what was only planned', () => {
    const workout = workoutWith([
      { exerciseId: bench.id, sets: [set(80, 8), set(80, null, { completedAt: null }), set(null, null, { completedAt: null })] },
      { exerciseId: pulldown.id, sets: [set(null, null, { completedAt: null })] }
    ], { finishedAt: null })
    const finished = finishedWorkout(workout, new Date('2026-12-16T18:00:00.000Z'))
    expect(finished.finishedAt).toBe('2026-12-16T18:00:00.000Z')
    expect(finished.exercises).toHaveLength(1)
    expect(finished.exercises[0]!.sets).toHaveLength(1)
    // The workout that is still on the screen is not touched.
    expect(workout.exercises).toHaveLength(2)
  })

  it('adds up sets, volume and minutes', () => {
    const workout = workoutWith([
      { exerciseId: bench.id, sets: [set(40, 10, { type: 'warmup' }), set(80, 8), set(80, 7)] },
      { exerciseId: pullups.id, sets: [set(null, 10), set(5, 6)] },
      { exerciseId: plank.id, sets: [set(null, null, { durationSec: 60 })] }
    ], { bodyweightKg: 80 })
    // 80*15 + 80*10 + 85*6
    expect(workoutTotals(workout, byId)).toEqual({ sets: 5, volumeKg: 2510, minutes: 62 })
    expect(workoutTotals({ ...workout, finishedAt: null }, byId).minutes).toBeNull()
  })
})

describe('records told on the device', () => {
  it('compares the workout with what the device knows of earlier ones', () => {
    const pack = { ...emptyPack(), history: [benchHistory()] }
    const workout = workoutWith([{ exerciseId: bench.id, sets: [set(82.5, 8), set(82.5, 7)] }, { exerciseId: pulldown.id, sets: [set(60, 10)] }])
    expect(recordsOfWorkout(workout, pack, byId)).toEqual([
      { exerciseId: bench.id, kind: 'weight', value: 82.5, previous: 80 },
      { exerciseId: bench.id, kind: 'e1rm', value: 104.5, previous: 101.33 }
    ])
  })

  it('sets none without history, and none when the workout is already part of it', () => {
    const workout = workoutWith([{ exerciseId: bench.id, sets: [set(100, 8)] }])
    expect(recordsOfWorkout(workout, null, byId)).toEqual([])
    expect(recordsOfWorkout(workout, { ...emptyPack(), history: [benchHistory(workout.id)] }, byId)).toEqual([])
  })
})

describe('withFinishedWorkout', () => {
  it('makes the workout the latest one and its sets "last time"', () => {
    const active = workoutWith([{ exerciseId: bench.id, sets: [set(82.5, 8), set(82.5, 7)] }, { exerciseId: pullups.id, sets: [set(null, 9)] }], { programDayId: newId() })
    const before: TrainingPack = { ...emptyPack(), activeWorkout: active, history: [benchHistory()], recent: [{ id: newId(), date: '2026-12-10', name: 'Wcześniej', startedAt: '2026-12-10T17:00:00.000Z', finishedAt: '2026-12-10T18:00:00.000Z', exercises: 1, sets: 3, volumeKg: 1840 }] }
    const after = withFinishedWorkout(before, active, byId)

    expect(after.activeWorkout).toBeNull()
    expect(after.lastProgramDayId).toBe(active.programDayId)
    expect(after.recent.map(item => item.name)).toEqual(['Trening', 'Wcześniej'])
    expect(after.recent[0]).toMatchObject({ id: active.id, exercises: 2, sets: 3, volumeKg: 1237.5 })

    const benchAfter = after.history.find(entry => entry.exerciseId === bench.id)
    expect(benchAfter?.sessions.map(session => session.date)).toEqual(['2026-12-16', '2026-12-10'])
    expect(benchAfter?.bests).toEqual({ weight: 82.5, e1rm: 104.5, volume: 1840, reps: null })
    expect(after.history.find(entry => entry.exerciseId === pullups.id)?.sessions).toHaveLength(1)
    // The pack the screen was showing is not changed under it.
    expect(before.history[0]!.sessions).toHaveLength(1)
    expect(before.recent).toHaveLength(1)
  })

  it('does not count the workout twice when it is finished again', () => {
    const workout = workoutWith([{ exerciseId: bench.id, sets: [set(82.5, 8)] }])
    const once = withFinishedWorkout(emptyPack(), workout, byId)
    const twice = withFinishedWorkout(once, workout, byId)
    expect(twice.recent).toHaveLength(1)
    expect(twice.history[0]!.sessions).toHaveLength(1)
  })
})

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [65, '1:05'],
    [600, '10:00'],
    [3725, '1:02:05'],
    [-4, '0:00']
  ])('%s s reads %s', (seconds, text) => {
    expect(formatClock(seconds)).toBe(text)
  })
})
