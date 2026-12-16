import { describe, expect, it } from 'vitest'
import {
  type PastSession,
  type PerformedSet,
  type Prescription,
  NO_BESTS,
  PROGRAM_TEMPLATES,
  ProgramInputSchema,
  WorkoutInputSchema,
  effectiveLoad,
  estimateOneRepMax,
  isHardSet,
  lastSession,
  newId,
  newRecords,
  nextPlanDay,
  sessionBests,
  suggestNext,
  weeklyMuscleSets
} from '../src'

const set = (weightKg: number | null, reps: number | null, extra: Partial<PerformedSet> = {}): PerformedSet => ({
  type: 'working',
  weightKg,
  reps,
  rir: null,
  durationSec: null,
  completed: true,
  ...extra
})

const session = (sets: PerformedSet[], date = '2026-12-01'): PastSession => ({ workoutId: newId(), date, sets })

const plan = (extra: Partial<Prescription> = {}): Prescription => ({
  sets: 3,
  repMin: 6,
  repMax: 8,
  targetRir: 2,
  restSec: 120,
  progression: { type: 'double', incrementKg: 2.5 },
  ...extra
})

describe('estimateOneRepMax', () => {
  it.each([
    [100, 1, 100],
    [100, 5, 116.67],
    [80, 8, 101.33],
    [60, 12, 84],
    [82.5, 3, 90.75]
  ])('%s kg x %s is about %s kg', (load, reps, expected) => {
    expect(estimateOneRepMax(load, reps)).toBe(expected)
  })

  it.each([
    [null, 5],
    [100, null],
    [0, 5],
    [-20, 5],
    [100, 0],
    [100, 13],
    [100, 2.5]
  ])('says nothing for %s kg x %s', (load, reps) => {
    expect(estimateOneRepMax(load, reps)).toBeNull()
  })
})

describe('effectiveLoad', () => {
  it('is the bar for exercises with a load', () => {
    expect(effectiveLoad('weight_reps', 80, 75)).toBe(80)
    expect(effectiveLoad('weight_reps', null, 75)).toBeNull()
    expect(effectiveLoad('weight_reps', 0, 75)).toBeNull()
  })

  it('is the body plus what was added for exercises done with the body', () => {
    expect(effectiveLoad('bodyweight_reps', null, 75)).toBe(75)
    expect(effectiveLoad('bodyweight_reps', 10, 75)).toBe(85)
    // Unknown as long as the weight of the body is.
    expect(effectiveLoad('bodyweight_reps', 10, null)).toBeNull()
  })

  it('does not exist for exercises tracked by time', () => {
    expect(effectiveLoad('duration', 20, 75)).toBeNull()
  })
})

describe('isHardSet', () => {
  it('counts sets that were done and taken close to failure', () => {
    expect(isHardSet(set(80, 8))).toBe(true)
    expect(isHardSet(set(80, 8, { rir: 4 }))).toBe(true)
    expect(isHardSet(set(80, 8, { type: 'drop' }))).toBe(true)
    expect(isHardSet(set(null, null, { durationSec: 45 }))).toBe(true)
  })

  it('leaves out warm-ups, easy sets and sets that were not done', () => {
    expect(isHardSet(set(40, 10, { type: 'warmup' }))).toBe(false)
    expect(isHardSet(set(80, 8, { rir: 5 }))).toBe(false)
    expect(isHardSet(set(80, 8, { completed: false }))).toBe(false)
    expect(isHardSet(set(80, 0))).toBe(false)
  })
})

describe('suggestNext, double progression', () => {
  it('has no load to suggest the first time', () => {
    expect(suggestNext(plan(), [])).toEqual({ weightKg: null, reps: 6, reason: 'first_time' })
  })

  it('keeps the load and asks for one more rep than the weakest set', () => {
    const history = [session([set(80, 8), set(80, 8), set(80, 7)])]
    expect(suggestNext(plan(), history)).toEqual({ weightKg: 80, reps: 8, reason: 'add_reps' })
  })

  it('adds load when every set reached the top of the range, and goes back to the bottom', () => {
    const history = [session([set(80, 8), set(80, 8), set(80, 9)])]
    expect(suggestNext(plan(), history)).toEqual({ weightKg: 82.5, reps: 6, reason: 'increase' })
  })

  it('does not add load when a set is missing', () => {
    const history = [session([set(80, 8), set(80, 8)])]
    expect(suggestNext(plan(), history)).toEqual({ weightKg: 80, reps: 8, reason: 'add_reps' })
  })

  it('never suggests less than the bottom of the range, and never a lighter load after a bad day', () => {
    const history = [session([set(80, 3), set(80, 2), set(80, 2)])]
    expect(suggestNext(plan(), history)).toEqual({ weightKg: 80, reps: 6, reason: 'add_reps' })
  })

  it('goes by the heaviest sets and ignores warm-ups, drop sets and sets not done', () => {
    const history = [
      session([
        set(40, 10, { type: 'warmup' }),
        set(80, 8),
        set(80, 8),
        set(80, 8),
        set(60, 12, { type: 'drop' }),
        set(100, 8, { completed: false })
      ])
    ]
    expect(suggestNext(plan(), history)).toEqual({ weightKg: 82.5, reps: 6, reason: 'increase' })
  })

  it('goes by the latest session that has sets to go by', () => {
    const history = [session([set(40, 10, { type: 'warmup' })], '2026-12-08'), session([set(70, 8), set(70, 8), set(70, 8)], '2026-12-01')]
    expect(lastSession(history)?.date).toBe('2026-12-01')
    expect(suggestNext(plan(), history)).toMatchObject({ weightKg: 72.5, reason: 'increase' })
  })

  it('adds load to an exercise done with the body once the top of the range is reached', () => {
    const pullups = plan({ repMin: 5, repMax: 10 })
    expect(suggestNext(pullups, [session([set(null, 8), set(null, 7), set(null, 6)])])).toEqual({ weightKg: null, reps: 7, reason: 'add_reps' })
    expect(suggestNext(pullups, [session([set(null, 10), set(null, 10), set(null, 10)])])).toEqual({ weightKg: 2.5, reps: 5, reason: 'increase' })
  })

  it('avoids floating point leftovers in the load', () => {
    const history = [session([set(0.1 + 0.2, 8), set(0.1 + 0.2, 8), set(0.1 + 0.2, 8)])]
    expect(suggestNext(plan({ progression: { type: 'double', incrementKg: 0.1 } }), history).weightKg).toBe(0.4)
  })
})

describe('suggestNext, other rules', () => {
  const fives = plan({ sets: 3, repMin: 5, repMax: 5, progression: { type: 'linear', incrementKg: 5 } })

  it('linear: adds load every time every set reached the reps', () => {
    expect(suggestNext(fives, [session([set(100, 5), set(100, 5), set(100, 5)])])).toEqual({ weightKg: 105, reps: 5, reason: 'increase' })
  })

  it('linear: repeats the load after a missed set', () => {
    expect(suggestNext(fives, [session([set(100, 5), set(100, 5), set(100, 4)])])).toEqual({ weightKg: 100, reps: 5, reason: 'repeat' })
  })

  it('none: repeats what was done', () => {
    const fixed = plan({ progression: { type: 'none', incrementKg: 0 } })
    expect(suggestNext(fixed, [session([set(50, 8), set(50, 8), set(50, 8)])])).toEqual({ weightKg: 50, reps: 8, reason: 'repeat' })
  })

  it('an increment of zero never increases', () => {
    const stuck = plan({ progression: { type: 'double', incrementKg: 0 } })
    expect(suggestNext(stuck, [session([set(50, 8), set(50, 8), set(50, 8)])])).toMatchObject({ weightKg: 50, reason: 'add_reps' })
  })
})

describe('sessionBests', () => {
  it('finds the heaviest load, the best estimate and the volume, without warm-ups', () => {
    const sets = [set(60, 5, { type: 'warmup' }), set(100, 5), set(100, 4), set(90, 8)]
    expect(sessionBests(sets, 'weight_reps', null)).toEqual({ weight: 100, e1rm: 116.67, volume: 1620, reps: null })
  })

  it('counts the body for exercises done with it, and the most reps in a set', () => {
    const sets = [set(null, 10), set(10, 6)]
    expect(sessionBests(sets, 'bodyweight_reps', 80)).toEqual({ weight: 90, e1rm: 108, volume: 1340, reps: 10 })
    // Without the weight of the body only the reps can be compared.
    expect(sessionBests(sets, 'bodyweight_reps', null)).toEqual({ weight: null, e1rm: null, volume: null, reps: 10 })
  })

  it('has nothing for a session without sets done', () => {
    expect(sessionBests([set(100, 5, { completed: false })], 'weight_reps', null)).toEqual(NO_BESTS)
  })
})

describe('newRecords', () => {
  it('names the kinds in which the session beat everything before it', () => {
    const before = { weight: 100, e1rm: 116.67, volume: 2000, reps: null }
    const now = { weight: 102.5, e1rm: 116.67, volume: 1800, reps: null }
    expect(newRecords(now, before)).toEqual([{ kind: 'weight', value: 102.5, previous: 100 }])
  })

  it('sets no records the first time: there is nothing to beat', () => {
    expect(newRecords({ weight: 100, e1rm: 110, volume: 1500, reps: null }, NO_BESTS)).toEqual([])
  })

  it('does not call an equal result a record', () => {
    const same = { weight: 100, e1rm: 110, volume: 1500, reps: 12 }
    expect(newRecords(same, same)).toEqual([])
  })
})

describe('weeklyMuscleSets', () => {
  it('gives a full set to the main muscle and half to the ones that assist, per ISO week', () => {
    const weeks = weeklyMuscleSets([
      // Monday and Sunday of the same week.
      { date: '2026-12-14', primaryMuscles: ['chest'], secondaryMuscles: ['triceps', 'shoulders'], hardSets: 4 },
      { date: '2026-12-20', primaryMuscles: ['triceps'], secondaryMuscles: [], hardSets: 3 },
      // The Monday after.
      { date: '2026-12-21', primaryMuscles: ['chest'], secondaryMuscles: ['triceps'], hardSets: 2 },
      { date: '2026-12-22', primaryMuscles: ['lats'], secondaryMuscles: [], hardSets: 0 }
    ])
    expect([...weeks.keys()]).toEqual(['2026-12-14', '2026-12-21'])
    expect(weeks.get('2026-12-14')).toEqual({ chest: 4, triceps: 5, shoulders: 2 })
    expect(weeks.get('2026-12-21')).toEqual({ chest: 2, triceps: 1 })
  })

  it('does not count a muscle twice when it is listed as both', () => {
    const weeks = weeklyMuscleSets([{ date: '2026-12-14', primaryMuscles: ['glutes'], secondaryMuscles: ['glutes', 'hamstrings'], hardSets: 2 }])
    expect(weeks.get('2026-12-14')).toEqual({ glutes: 2, hamstrings: 1 })
  })
})

describe('nextPlanDay', () => {
  const rotating = [
    { id: 'a', weekdays: [] },
    { id: 'b', weekdays: [] },
    { id: 'c', weekdays: [] }
  ]

  it('takes turns when the days have no weekdays', () => {
    expect(nextPlanDay(rotating, 3, null)?.id).toBe('a')
    expect(nextPlanDay(rotating, 3, 'a')?.id).toBe('b')
    expect(nextPlanDay(rotating, 3, 'c')?.id).toBe('a')
    // A day that is no longer in the plan: start over.
    expect(nextPlanDay(rotating, 3, 'gone')?.id).toBe('a')
  })

  it('prefers the day meant for this weekday', () => {
    const fixed = [
      { id: 'upper', weekdays: [1, 4] },
      { id: 'lower', weekdays: [2, 5] }
    ]
    expect(nextPlanDay(fixed, 5, 'lower')?.id).toBe('lower')
    // A day off by the plan: the one after the last, so a missed day is not lost.
    expect(nextPlanDay(fixed, 3, 'upper')?.id).toBe('lower')
  })

  it('has nothing for a plan without days', () => {
    expect(nextPlanDay([], 1, null)).toBeNull()
  })
})

describe('schemas', () => {
  const programExercise = () => ({
    id: newId(),
    exerciseId: newId(),
    supersetGroup: null,
    note: null,
    sets: 3,
    repMin: 6,
    repMax: 8,
    targetRir: 2,
    restSec: 120,
    progression: { type: 'double', incrementKg: 2.5 }
  })

  it('refuse a rep range that is upside down', () => {
    const program = { name: 'Plan', note: null, active: true, templateKey: null, days: [{ id: newId(), name: 'A', weekdays: [], exercises: [{ ...programExercise(), repMin: 10, repMax: 8 }] }] }
    expect(ProgramInputSchema.safeParse(program).success).toBe(false)
    program.days[0]!.exercises[0]!.repMax = 12
    expect(ProgramInputSchema.safeParse(program).success).toBe(true)
  })

  it('refuse a plan in which two rows share an id', () => {
    const exercise = programExercise()
    const program = { name: 'Plan', note: null, active: true, templateKey: null, days: [{ id: newId(), name: 'A', weekdays: [], exercises: [exercise, { ...exercise }] }] }
    expect(ProgramInputSchema.safeParse(program).success).toBe(false)
  })

  it('refuse a workout that ends before it starts', () => {
    const workout = {
      rev: 1,
      date: '2026-12-16',
      name: 'Trening',
      startedAt: '2026-12-16T17:00:00Z',
      finishedAt: '2026-12-16T16:00:00Z',
      programId: null,
      programDayId: null,
      bodyweightKg: null,
      note: null,
      exercises: []
    }
    expect(WorkoutInputSchema.safeParse(workout).success).toBe(false)
    expect(WorkoutInputSchema.safeParse({ ...workout, finishedAt: '2026-12-16T18:05:00+01:00' }).success).toBe(true)
  })
})

describe('plan templates', () => {
  it('have unique keys, days with exercises, and sensible numbers', () => {
    expect(new Set(PROGRAM_TEMPLATES.map((template) => template.key)).size).toBe(PROGRAM_TEMPLATES.length)
    for (const template of PROGRAM_TEMPLATES) {
      expect(template.name.pl, template.key).not.toBe('')
      expect(template.summary.pl, template.key).not.toBe('')
      expect(template.days.length, template.key).toBeGreaterThan(0)
      for (const day of template.days) {
        expect(day.exercises.length, `${template.key} ${day.name.pl}`).toBeGreaterThanOrEqual(4)
        expect(new Set(day.exercises.map((exercise) => exercise.exercise)).size, `${template.key} ${day.name.pl}`).toBe(day.exercises.length)
        for (const exercise of day.exercises) {
          expect(exercise.repMin, exercise.exercise).toBeLessThanOrEqual(exercise.repMax)
          expect(exercise.sets, exercise.exercise).toBeGreaterThanOrEqual(2)
          expect(exercise.sets, exercise.exercise).toBeLessThanOrEqual(5)
        }
      }
    }
  })
})
