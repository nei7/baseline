import { describe, expect, it } from 'vitest'
import {
  type PastSession,
  type PerformedSet,
  type Prescription,
  NO_BESTS,
  ProgramInputSchema,
  WorkoutInputSchema,
  addDays,
  countsAsMuscleWork,
  effectiveLoad,
  estimateOneRepMax,
  exerciseKind,
  findStall,
  isHardSet,
  lastSession,
  lighterSession,
  musclesAtWork,
  newId,
  newRecords,
  nextPlanDay,
  sessionBests,
  suggestNext,
  timedTarget,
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

describe('suggestNext, reps in reserve', () => {
  const easy = { rir: 4 }

  it('adds load before the top of the range when every set left clearly more than the plan asks for', () => {
    expect(suggestNext(plan(), [session([set(80, 7, easy), set(80, 7, easy), set(80, 6, easy)])])).toEqual({ weightKg: 82.5, reps: 6, reason: 'spare' })
  })

  it.each([
    ['one set was harder', [set(80, 7, easy), set(80, 7, easy), set(80, 6, { rir: 3 })]],
    ['one set has no rating', [set(80, 7, easy), set(80, 7, easy), set(80, 6)]],
    ['a set is missing', [set(80, 7, easy), set(80, 7, easy)]],
    ['the reps were below the range', [set(80, 5, easy), set(80, 5, easy), set(80, 5, easy)]]
  ])('keeps the load when %s', (_, sets) => {
    expect(suggestNext(plan(), [session(sets)])).toMatchObject({ weightKg: 80, reason: 'add_reps' })
  })

  it('does not read the reserve when the plan names none', () => {
    expect(suggestNext(plan({ targetRir: null }), [session([set(80, 7, easy), set(80, 7, easy), set(80, 7, easy)])])).toMatchObject({ weightKg: 80, reason: 'add_reps' })
  })
})

/** Sessions a number of days apart, given oldest first as "load x reps", returned newest first. */
const weeks = (sessions: [number | null, number[]][], everyDays = 7): PastSession[] =>
  sessions.map(([load, reps], index) => session(reps.map((count) => set(load, count)), addDays('2026-09-01', index * everyDays))).reverse()

describe('findStall', () => {
  it('speaks up after four sessions and three weeks without a step forward', () => {
    const still = weeks([[80, [8, 8, 7]], [80, [8, 7, 7]], [80, [8, 8, 7]], [80, [7, 7, 7]], [80, [8, 7, 6]]])
    expect(findStall(still)).toEqual({ since: '2026-09-01', sessions: 4 })
    expect(findStall(still.slice(1))).toBeNull()
  })

  it('waits for three weeks when the exercise is trained often', () => {
    const often: [number, number[]][] = Array.from({ length: 7 }, () => [80, [8, 8, 7]])
    expect(findStall(weeks(often, 3))).toBeNull()
    expect(findStall(weeks([...often, [80, [8, 8, 7]]], 3))).toEqual({ since: '2026-09-01', sessions: 7 })
  })

  it('sees one more rep in a later set as a step forward, though the estimated maximum is the same', () => {
    expect(findStall(weeks([[80, [8, 6, 6]], [80, [8, 7, 6]], [80, [8, 7, 7]], [80, [8, 8, 7]], [80, [8, 8, 8]]]))).toBeNull()
  })

  it('sees more load with fewer reps, and more reps in one set, as a step forward', () => {
    expect(findStall(weeks([[80, [8, 8, 8]], [80, [8, 8, 8]], [80, [8, 8, 8]], [80, [8, 8, 8]], [82.5, [6, 6, 6]]]))).toBeNull()
    expect(findStall(weeks([[80, [8, 8, 8]], [80, [8, 8, 8]], [80, [8, 8, 8]], [80, [8, 8, 8]], [80, [9, 6, 5]]]))).toBeNull()
  })

  it('counts from the last step forward, not from the first session', () => {
    expect(findStall(weeks([[75, [8, 8, 8]], [80, [8, 8, 7]], [80, [8, 8, 7]], [80, [8, 7, 7]], [80, [8, 8, 7]], [80, [8, 8, 7]]]))).toEqual({ since: '2026-09-08', sessions: 4 })
  })

  it('says nothing to somebody coming back after a break', () => {
    const before: [number, number[]][] = Array.from({ length: 5 }, () => [100, [5, 5, 5]])
    const back = session([set(95, 5), set(95, 5), set(95, 5)], '2026-12-01')
    expect(findStall(weeks(before))).not.toBeNull()
    expect(findStall([back, ...weeks(before)])).toBeNull()
  })

  it('says nothing about an exercise left alone for weeks', () => {
    const still = weeks(Array.from({ length: 5 }, () => [80, [8, 8, 7]]))
    expect(findStall(still, '2026-10-06')).not.toBeNull()
    expect(findStall(still, '2026-10-21')).toBeNull()
  })

  it('starts again after a lighter session', () => {
    const still: [number, number[]][] = Array.from({ length: 5 }, () => [80, [8, 8, 7]])
    expect(findStall(weeks([...still, [72.5, [6, 6, 6]]]))).toBeNull()
    expect(findStall(weeks([...still, [72.5, [6, 6, 6]], [80, [8, 8, 7]]]))).toBeNull()
  })

  it('works for exercises done with the body, and has no answer for warm-ups and timed sets', () => {
    expect(findStall(weeks(Array.from({ length: 5 }, () => [null, [8, 7, 6]])))).toEqual({ since: '2026-09-01', sessions: 4 })
    const holds = Array.from({ length: 6 }, (_, index) => session([set(null, null, { durationSec: 45 })], addDays('2026-09-01', index * 7))).reverse()
    expect(findStall(holds)).toBeNull()
    expect(findStall([])).toBeNull()
  })
})

describe('lighterSession and the way back', () => {
  const still: [number, number[]][] = Array.from({ length: 5 }, () => [80, [8, 8, 7]])

  it('takes about a tenth off, in steps of the plan', () => {
    expect(lighterSession(plan(), weeks(still))).toEqual({ weightKg: 72.5, reps: 6 })
    expect(lighterSession(plan({ progression: { type: 'double', incrementKg: 2 } }), weeks([[10, [8, 8, 8]]]))).toEqual({ weightKg: 8, reps: 6 })
    expect(lighterSession(plan({ progression: { type: 'linear', incrementKg: 5 } }), weeks([[100, [5, 5, 5]]]))).toEqual({ weightKg: 90, reps: 6 })
    expect(lighterSession(plan({ progression: { type: 'none', incrementKg: 0 } }), weeks([[60, [8, 8, 8]]]))).toEqual({ weightKg: 55, reps: 6 })
  })

  it('has nothing to offer without a load to take off', () => {
    expect(lighterSession(plan(), [])).toBeNull()
    expect(lighterSession(plan(), weeks([[null, [8, 8, 8]]]))).toBeNull()
    expect(lighterSession(plan(), weeks([[2.5, [8, 8, 8]]]))).toBeNull()
  })

  it('is always seen as a lighter one afterwards', () => {
    for (const load of [5, 7.5, 12.5, 20, 33.5, 47.5, 80, 102.5, 180]) {
      const lighter = lighterSession(plan(), weeks([[load, [8, 8, 8]]]))
      expect(lighter!.weightKg, String(load)).toBeLessThanOrEqual(load * 0.925)
    }
  })

  it('goes back to the load from before, not on from the lighter one', () => {
    const history = weeks([...still, [72.5, [6, 6, 6]]])
    expect(suggestNext(plan(), history)).toEqual({ weightKg: 80, reps: 7, reason: 'after_lighter' })
  })

  it('goes on from a lighter load when nothing stood still before it', () => {
    expect(suggestNext(plan(), weeks([[80, [8, 8, 7]], [70, [7, 7, 7]]]))).toEqual({ weightKg: 70, reps: 8, reason: 'add_reps' })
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

describe('musclesAtWork', () => {
  it('lists the main muscles first and names each once', () => {
    expect(musclesAtWork({ primaryMuscles: ['glutes'], secondaryMuscles: ['glutes', 'hamstrings'] })).toEqual([
      { muscle: 'glutes', share: 1 },
      { muscle: 'hamstrings', share: 0.5 }
    ])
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
    const program = { name: 'Plan', note: null, active: true, days: [{ id: newId(), name: 'A', weekdays: [], exercises: [{ ...programExercise(), repMin: 10, repMax: 8 }] }] }
    expect(ProgramInputSchema.safeParse(program).success).toBe(false)
    program.days[0]!.exercises[0]!.repMax = 12
    expect(ProgramInputSchema.safeParse(program).success).toBe(true)
  })

  it('refuse a plan in which two rows share an id', () => {
    const exercise = programExercise()
    const program = { name: 'Plan', note: null, active: true, days: [{ id: newId(), name: 'A', weekdays: [], exercises: [exercise, { ...exercise }] }] }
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

describe('the kind of an exercise', () => {
  const kind = (category: Parameters<typeof exerciseKind>[0]['category'], name = 'x', equipment: Parameters<typeof exerciseKind>[0]['equipment'] = 'other') => exerciseKind({ name, category, equipment })

  it('is strength for every sport of strength', () => {
    expect((['strength', 'powerlifting', 'olympic', 'strongman'] as const).map((category) => kind(category))).toEqual(['strength', 'strength', 'strength', 'strength'])
    expect([kind('cardio'), kind('plyometrics'), kind('stretching')]).toEqual(['cardio', 'jumps', 'stretching'])
  })

  it('tells rolling from stretching, by the foam roll or by the name', () => {
    expect(kind('stretching', 'Adductor', 'foam_roll')).toBe('rolling')
    expect(kind('stretching', 'Foot-SMR')).toBe('rolling')
    expect(kind('strength', 'Rollout', 'foam_roll')).toBe('strength')
  })

  it('says whose sets are work for a muscle', () => {
    expect([countsAsMuscleWork('strength'), countsAsMuscleWork('plyometrics'), countsAsMuscleWork('stretching'), countsAsMuscleWork('cardio')]).toEqual([true, true, false, false])
  })
})

describe('how long a set counted by time is to last', () => {
  const plan = { repMin: 30, repMax: 60 }

  it('is what was typed in, whatever else is known', () => {
    expect(timedTarget(75, 40, plan, 'strength')).toBe(75)
    expect(timedTarget(1200, 900, null, 'cardio')).toBe(1200)
  })

  it('is as long as last time, within the plan', () => {
    expect([20, 45, 90].map((last) => timedTarget(null, last, plan, 'strength'))).toEqual([30, 45, 60])
    expect(timedTarget(0, null, plan, 'stretching')).toBe(30)
  })

  it('is as long as last time without a plan, except for cardio, which counts up', () => {
    expect(timedTarget(null, 45, null, 'stretching')).toBe(45)
    expect(timedTarget(null, null, null, 'strength')).toBeNull()
    expect(timedTarget(null, 1800, null, 'cardio')).toBeNull()
  })
})
