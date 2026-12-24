import {
  type Bests,
  type Equipment,
  type Exercise,
  type ExerciseHistory,
  type ExerciseKind,
  type LocalDate,
  MAX_EXERCISE_STEPS,
  MAX_STEP_LENGTH,
  MUSCLES,
  MUSCLE_PARTS,
  type Muscle,
  type MusclePart,
  type MusclePlace,
  NO_BESTS,
  type PastSession,
  type PerformedSet,
  type Prescription,
  type Program,
  type ProgramDay,
  RECORD_KINDS,
  SESSIONS_AT_HAND,
  type Stall,
  type Suggestion,
  type Tracking,
  type TrainingPack,
  type Workout,
  type WorkoutExercise,
  type WorkoutInput,
  type WorkoutRecord,
  type WorkoutSet,
  effectiveLoad,
  exerciseKind,
  findStall,
  isForPlace,
  isWorkDone,
  lastSession,
  lighterSession,
  newRecords,
  normaliseText,
  partsAtWork,
  sessionBests,
  suggestNext
} from '@baseline/shared'
// Imported by name, not left to auto-import: the unit tests run this file without Nuxt.
import { formatDecimal } from './numbers'

/** Rest after a set when the plan does not say. */
export const DEFAULT_REST_SEC = 120

/** The name to show: Polish where the catalogue has one. */
export const exerciseName = (exercise: Pick<Exercise, 'name' | 'namePl'> | undefined): string => exercise?.namePl ?? exercise?.name ?? ''

/** The key of the name of a place. A group of one muscle is called as the muscle is. */
export function placeKey(place: MusclePlace): string {
  if ((MUSCLES as readonly string[]).includes(place)) return `muscles.${place}`
  return (MUSCLE_PARTS as readonly string[]).includes(place) ? `muscleParts.${place}` : `muscleGroups.${place}`
}

/** What an exercise is for, on one line: the parts of its first muscle it loads most, or the muscle. */
export function mainPlaces(exercise: Pick<Exercise, 'primaryMuscles' | 'muscleParts'>): (Muscle | MusclePart)[] {
  const muscle = exercise.primaryMuscles[0] ?? 'chest'
  const parts = partsAtWork(exercise, muscle)
  return parts.length > 0 ? parts : [muscle]
}

/** Why steps typed for an exercise cannot be kept, as the key of a message and the number in it; null when they can. */
export function stepsProblem(steps: readonly string[]): { key: string, n: number } | null {
  if (steps.length > MAX_EXERCISE_STEPS) return { key: 'training.exerciseForm.stepsTooMany', n: MAX_EXERCISE_STEPS }
  const long = steps.findIndex(step => step.length > MAX_STEP_LENGTH)
  return long === -1 ? null : { key: 'training.exerciseForm.stepTooLong', n: long + 1 }
}

export interface ExerciseFilter {
  query: string
  kind: ExerciseKind | null
  /** A group of muscles, a muscle or a part of one. */
  place: MusclePlace | null
  equipment: Equipment | null
}

/** A typed word this long or longer also matches by its stem. */
const STEM_FROM_LENGTH = 5

/**
 * Polish words change their endings: "ławka" is "na ławce" in the name of an exercise. A longer
 * word therefore also matches a word of the name that begins like it without its last two
 * letters ("law" finds "lawce"). Crude, but it is what makes typing the plain form work.
 */
function matchesWord(haystack: string, haystackWords: readonly string[], word: string): 'exact' | 'stem' | null {
  if (haystack.includes(word)) return 'exact'
  if (word.length < STEM_FROM_LENGTH) return null
  const stem = word.slice(0, -2)
  return haystackWords.some(candidate => candidate.startsWith(stem)) ? 'stem' : null
}

/**
 * Exercises matching what was typed: every word has to be in the Polish or the English name.
 * The person's own exercises come first, then those with a Polish name (the common ones), then
 * names that start with what was typed, then the alphabet. A match by the stem only comes last.
 */
export function searchExercises(list: readonly Exercise[], filter: ExerciseFilter, limit = 60): Exercise[] {
  const words = normaliseText(filter.query).split(/\s+/).filter(Boolean)
  const scored: { exercise: Exercise, rank: number, name: string }[] = []
  for (const exercise of list) {
    if (exercise.archived) continue
    if (filter.kind && exerciseKind(exercise) !== filter.kind) continue
    if (filter.place && !isForPlace(exercise, filter.place)) continue
    if (filter.equipment && exercise.equipment !== filter.equipment) continue
    const name = normaliseText(exerciseName(exercise))
    const haystack = `${name} ${normaliseText(exercise.name)}`
    const matches = words.map(word => matchesWord(haystack, haystack.split(/[^\p{L}\p{N}]+/u), word))
    if (matches.includes(null)) continue
    const starts = words.length > 0 && name.startsWith(words[0]!)
    scored.push({ exercise, name, rank: (exercise.custom ? 0 : exercise.namePl ? 2 : 6) + (starts ? 0 : 1) + (matches.includes('stem') ? 10 : 0) })
  }
  scored.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'pl'))
  return scored.slice(0, limit).map(entry => entry.exercise)
}

const kg = (value: number): string => `${formatDecimal(value)} kg`

/**
 * The sets of a session on one line: "80 kg × 8, 8, 7 · 85 kg × 5". Body-weight sets read
 * "8, 6" or "+10 kg × 6"; timed sets "45 s, 40 s". Warm-ups are left out.
 */
export function describeSets(sets: readonly Pick<WorkoutSet, 'type' | 'weightKg' | 'reps' | 'durationSec'>[], tracking: Tracking): string {
  const done = sets.filter(set => set.type !== 'warmup')
  if (tracking === 'duration') return done.filter(set => (set.durationSec ?? 0) > 0).map(set => `${set.durationSec} s`).join(', ')

  const groups: { weight: number, reps: number[] }[] = []
  for (const set of done) {
    if ((set.reps ?? 0) <= 0) continue
    const weight = set.weightKg ?? 0
    const last = groups.at(-1)
    if (last && last.weight === weight) last.reps.push(set.reps ?? 0)
    else groups.push({ weight, reps: [set.reps ?? 0] })
  }
  return groups
    .map((group) => {
      const reps = group.reps.join(', ')
      if (group.weight <= 0) return reps
      return `${tracking === 'bodyweight_reps' ? '+' : ''}${kg(group.weight)} × ${reps}`
    })
    .join(' · ')
}

/** What was done before, in the shape the progression rules read. */
export function pastSessions(history: Pick<ExerciseHistory, 'sessions'> | null | undefined): PastSession[] {
  return (history?.sessions ?? []).map(session => ({ workoutId: session.workoutId, date: session.date, sets: session.sets.map(set => ({ ...set, completed: true })) }))
}

export interface ExerciseGuide {
  /** The last session with sets to go by, if any. */
  last: { date: LocalDate, text: string } | null
  /** What to aim for today; null when the plan says nothing or the exercise is timed. */
  suggestion: Suggestion | null
  /** The exercise has been standing still, and this is what a lighter session would be. */
  lighter: (Stall & { weightKg: number, reps: number }) | null
}

/**
 * What the card of an exercise shows above its sets: last time, what to aim for today, and the
 * way out when it has been standing still. `today` is the day of the workout.
 */
export function exerciseGuide(entry: Pick<WorkoutExercise, 'prescription'>, tracking: Tracking, history: ExerciseHistory | null | undefined, today: LocalDate): ExerciseGuide {
  const sessions = pastSessions(history)
  const latest = tracking === 'duration' ? (sessions[0] ?? null) : lastSession(sessions)
  const text = latest ? describeSets(latest.sets, tracking) : ''
  const suggestion = entry.prescription && tracking !== 'duration' ? suggestNext(entry.prescription, sessions) : null
  // When the next step is more load, that is the way out, and nothing else has to be said.
  const stall = suggestion?.reason === 'add_reps' || suggestion?.reason === 'repeat' ? findStall(sessions, today) : null
  const lighter = stall && entry.prescription ? lighterSession(entry.prescription, sessions) : null
  return {
    last: latest && text ? { date: latest.date, text } : null,
    suggestion,
    lighter: stall && lighter ? { ...stall, ...lighter } : null
  }
}

const emptySet = (id: string): WorkoutSet => ({ id, type: 'working', weightKg: null, reps: null, rir: null, durationSec: null, completedAt: null })

export function newWorkoutSet(makeId: () => string): WorkoutSet {
  return emptySet(makeId())
}

export interface NewWorkout {
  id: string
  date: LocalDate
  now: Date
  name: string
  program: Program | null
  day: ProgramDay | null
  bodyweightKg: number | null
  makeId: () => string
}

/** A workout that starts now: from a day of a plan, with its sets laid out, or empty. */
export function newWorkout({ id, date, now, name, program, day, bodyweightKg, makeId }: NewWorkout): Workout {
  const instant = now.toISOString()
  return {
    id,
    rev: 1,
    date,
    name,
    startedAt: instant,
    finishedAt: null,
    programId: day ? (program?.id ?? null) : null,
    programDayId: day?.id ?? null,
    bodyweightKg,
    note: null,
    updatedAt: instant,
    exercises: (day?.exercises ?? []).map(planned => ({
      id: makeId(),
      exerciseId: planned.exerciseId,
      supersetGroup: planned.supersetGroup,
      note: planned.note,
      // A copy: changing the plan later does not change what this workout was asked to do.
      prescription: {
        sets: planned.sets,
        repMin: planned.repMin,
        repMax: planned.repMax,
        targetRir: planned.targetRir,
        restSec: planned.restSec,
        progression: { ...planned.progression }
      },
      sets: Array.from({ length: planned.sets }, () => emptySet(makeId()))
    }))
  }
}

/** The workout as the API takes it. */
export function workoutInput({ id: _id, updatedAt: _updatedAt, ...input }: Workout): WorkoutInput {
  return input
}

const asPerformed = (set: WorkoutSet): PerformedSet => ({ type: set.type, weightKg: set.weightKg, reps: set.reps, rir: set.rir, durationSec: set.durationSec, completed: set.completedAt !== null })

/**
 * The workout as it is kept once it is over: sets that were planned and not done are dropped, and
 * so are exercises left without a set.
 */
export function finishedWorkout(workout: Workout, now: Date): Workout {
  return {
    ...workout,
    finishedAt: now.toISOString(),
    exercises: workout.exercises.map(exercise => ({ ...exercise, sets: exercise.sets.filter(set => isWorkDone(asPerformed(set))) })).filter(exercise => exercise.sets.length > 0)
  }
}

export interface WorkoutTotals {
  /** Sets done, warm-ups not counted. */
  sets: number
  volumeKg: number
  minutes: number | null
}

export function workoutTotals(workout: Workout, exercises: ReadonlyMap<string, Exercise>): WorkoutTotals {
  let sets = 0
  let volume = 0
  for (const entry of workout.exercises) {
    const tracking = exercises.get(entry.exerciseId)?.tracking ?? 'weight_reps'
    for (const set of entry.sets) {
      if (set.type === 'warmup' || !isWorkDone(asPerformed(set))) continue
      sets++
      volume += (effectiveLoad(tracking, set.weightKg, workout.bodyweightKg) ?? 0) * (set.reps ?? 0)
    }
  }
  const minutes = workout.finishedAt ? Math.max(0, Math.round((Date.parse(workout.finishedAt) - Date.parse(workout.startedAt)) / 60_000)) : null
  return { sets, volumeKg: Math.round(volume * 10) / 10, minutes }
}

/** The sets of one exercise in a workout, wherever in the workout they are. */
function setsOf(workout: Workout, exerciseId: string): PerformedSet[] {
  return workout.exercises.filter(entry => entry.exerciseId === exerciseId).flatMap(entry => entry.sets.map(asPerformed))
}

const bestsOf = (workout: Workout, exerciseId: string, exercises: ReadonlyMap<string, Exercise>): Bests =>
  sessionBests(setsOf(workout, exerciseId), exercises.get(exerciseId)?.tracking ?? 'weight_reps', workout.bodyweightKg)

/**
 * Records set in a workout, told on the device from what it knows of earlier workouts. The same
 * rules as on the server, so the answer is there without a connection.
 */
export function recordsOfWorkout(workout: Workout, pack: TrainingPack | null, exercises: ReadonlyMap<string, Exercise>): WorkoutRecord[] {
  const ids = [...new Set(workout.exercises.map(entry => entry.exerciseId))]
  return ids.flatMap((exerciseId) => {
    const history = pack?.history.find(entry => entry.exerciseId === exerciseId)
    // Looked at again after it was already counted, a workout would be compared with itself.
    if (history?.sessions.some(session => session.workoutId === workout.id)) return []
    return newRecords(bestsOf(workout, exerciseId, exercises), history?.bests ?? NO_BESTS).map(record => ({ exerciseId, ...record }))
  })
}

/**
 * What the device knows after a workout was finished on it, before the server confirms: the
 * workout joins the latest ones, and its sets become "last time" for its exercises.
 */
export function withFinishedWorkout(pack: TrainingPack, workout: Workout, exercises: ReadonlyMap<string, Exercise>): TrainingPack {
  const totals = workoutTotals(workout, exercises)
  const summary = { id: workout.id, date: workout.date, name: workout.name, startedAt: workout.startedAt, finishedAt: workout.finishedAt, exercises: workout.exercises.length, sets: totals.sets, volumeKg: totals.volumeKg }
  const history = pack.history.map(entry => ({ ...entry, sessions: entry.sessions.filter(session => session.workoutId !== workout.id) }))

  for (const exerciseId of new Set(workout.exercises.map(entry => entry.exerciseId))) {
    const done = setsOf(workout, exerciseId).filter(isWorkDone)
    if (done.length === 0) continue
    const bests = bestsOf(workout, exerciseId, exercises)
    const session = { workoutId: workout.id, date: workout.date, sets: done.map(({ completed: _completed, ...set }) => set), bests }
    const existing = history.find(entry => entry.exerciseId === exerciseId)
    if (existing) {
      existing.sessions = [session, ...existing.sessions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, SESSIONS_AT_HAND)
      existing.bests = mergeBests(existing.bests, bests)
    } else {
      history.push({ exerciseId, sessions: [session], bests })
    }
  }

  return {
    ...pack,
    activeWorkout: pack.activeWorkout?.id === workout.id ? null : pack.activeWorkout,
    history,
    lastProgramDayId: workout.programDayId ?? pack.lastProgramDayId,
    recent: [summary, ...pack.recent.filter(item => item.id !== workout.id)].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.startedAt.localeCompare(a.startedAt)))
  }
}

function mergeBests(a: Bests, b: Bests): Bests {
  const merged = { ...a }
  for (const kind of RECORD_KINDS) {
    const values = [a[kind], b[kind]].filter((value): value is number => value !== null)
    merged[kind] = values.length > 0 ? Math.max(...values) : null
  }
  return merged
}

/** What a plan asks for in one exercise, on one line: "3 × 8–12 · przerwa 2:00 · +2,5 kg". */
export function prescriptionText(planned: Prescription, tracking: Tracking | undefined, t: (key: string, values: Record<string, string>) => string): string {
  const timed = tracking === 'duration'
  const range = planned.repMin === planned.repMax ? String(planned.repMin) : `${planned.repMin}–${planned.repMax}`
  const parts = [`${planned.sets} × ${range}${timed ? ' s' : ''}`]
  if (planned.restSec) parts.push(t('training.programForm.restShort', { time: formatClock(planned.restSec) }))
  if (!timed && planned.progression.type !== 'none' && planned.progression.incrementKg > 0) parts.push(`+${formatDecimal(planned.progression.incrementKg)} kg`)
  return parts.join(' · ')
}

/** Minutes and seconds of a timer: "1:05". */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const rest = String(seconds % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}
