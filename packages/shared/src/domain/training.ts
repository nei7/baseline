/**
 * Strength training: what a set is worth, what to load next time, which sets are records, and how
 * much work each muscle got in a week. Pure functions, used by the API and by the app, which has
 * to answer the same questions in a gym without a connection.
 *
 * What is convention here and not measurement (the app says so where it shows the numbers):
 *  - the one-rep max is an estimate (Epley's formula), less certain the more reps a set had
 *  - a muscle that only assists in an exercise gets half a set
 *  - a set counts as "hard" when it was stopped at most four reps before failure
 */
import { type LocalDate, startOfIsoWeek } from '../dates'

export const MUSCLES = [
  'chest',
  'shoulders',
  'triceps',
  'lats',
  'middle_back',
  'traps',
  'biceps',
  'forearms',
  'lower_back',
  'abdominals',
  'glutes',
  'quadriceps',
  'hamstrings',
  'adductors',
  'abductors',
  'calves',
  'neck'
] as const
export type Muscle = (typeof MUSCLES)[number]

export const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight', 'kettlebell', 'ez_bar', 'bands', 'medicine_ball', 'exercise_ball', 'foam_roll', 'other'] as const
export type Equipment = (typeof EQUIPMENT)[number]

export const EXERCISE_CATEGORIES = ['strength', 'powerlifting', 'olympic', 'strongman', 'plyometrics', 'stretching', 'cardio'] as const
export type ExerciseCategory = (typeof EXERCISE_CATEGORIES)[number]

/**
 * What a set of the exercise is made of.
 * weight_reps      a load and reps (bench press)
 * bodyweight_reps  reps with the body, plus an optional added load (pull-up)
 * duration         seconds (plank, a stretch)
 */
export const TRACKING = ['weight_reps', 'bodyweight_reps', 'duration'] as const
export type Tracking = (typeof TRACKING)[number]

export const SET_TYPES = ['warmup', 'working', 'drop', 'amrap'] as const
export type SetType = (typeof SET_TYPES)[number]

/**
 * How the load grows from one session to the next.
 * double  stay at a load until every set reaches the top of the rep range, then add
 * linear  add every time every set reaches the bottom of the range
 * none    no suggestion beyond repeating the last load
 */
export const PROGRESSION_TYPES = ['double', 'linear', 'none'] as const
export type ProgressionType = (typeof PROGRESSION_TYPES)[number]

export interface Progression {
  type: ProgressionType
  incrementKg: number
}

/** What the plan asks for in one exercise. */
export interface Prescription {
  sets: number
  repMin: number
  repMax: number
  /** Reps left before failure to aim for; null when the plan does not say. */
  targetRir: number | null
  restSec: number | null
  progression: Progression
}

/** One set as it was done. */
export interface PerformedSet {
  type: SetType
  /** weight_reps: the load. bodyweight_reps: the load added to the body, null or 0 for none. */
  weightKg: number | null
  reps: number | null
  rir: number | null
  durationSec: number | null
  completed: boolean
}

/** The sets of one exercise in one workout. */
export interface PastSession {
  workoutId: string
  date: LocalDate
  sets: PerformedSet[]
}

const LARGEST_REPS_FOR_ESTIMATE = 12
const HARD_SET_MAX_RIR = 4

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** Loads are compared after rounding to this, so 82.5 and 82.50000001 are the same load. */
export const roundLoad = (kg: number): number => round(kg, 2)

/**
 * The one-rep max estimated from a set, by Epley's formula: load * (1 + reps / 30).
 * null when the set says too little: no load, no reps, or so many reps that the estimate would be
 * a guess.
 */
export function estimateOneRepMax(loadKg: number | null, reps: number | null): number | null {
  if (loadKg === null || reps === null) return null
  if (!(loadKg > 0) || !Number.isInteger(reps) || reps < 1 || reps > LARGEST_REPS_FOR_ESTIMATE) return null
  return reps === 1 ? roundLoad(loadKg) : roundLoad(loadKg * (1 + reps / 30))
}

/**
 * The load a set moved. With body-weight exercises that is the body plus what was added, and it
 * is unknown as long as the weight of the body is.
 */
export function effectiveLoad(tracking: Tracking, weightKg: number | null, bodyweightKg: number | null): number | null {
  if (tracking === 'weight_reps') return weightKg !== null && weightKg > 0 ? roundLoad(weightKg) : null
  if (tracking === 'bodyweight_reps') return bodyweightKg !== null && bodyweightKg > 0 ? roundLoad(bodyweightKg + (weightKg ?? 0)) : null
  return null
}

/** A set that did some work: done, and with reps or time in it. */
export function isWorkDone(set: PerformedSet): boolean {
  return set.completed && ((set.reps ?? 0) > 0 || (set.durationSec ?? 0) > 0)
}

/** A set that counts towards weekly volume: not a warm-up, and taken close enough to failure. */
export function isHardSet(set: PerformedSet): boolean {
  return isWorkDone(set) && set.type !== 'warmup' && (set.rir === null || set.rir <= HARD_SET_MAX_RIR)
}

// ---- what to load next time -------------------------------------------------------------------

export type SuggestionReason =
  /** No earlier session to go by. */
  | 'first_time'
  /** Every set reached the goal last time: more load, back to the bottom of the range. */
  | 'increase'
  /** Same load, more reps than last time. */
  | 'add_reps'
  /** Same as last time. */
  | 'repeat'

export interface Suggestion {
  /** null: no load to suggest (first time, or an exercise done with the body alone). */
  weightKg: number | null
  /** Reps to aim for in each set. */
  reps: number
  reason: SuggestionReason
}

/** The sets that carry the progression: done, with reps, and neither a warm-up nor a drop set. */
const progressionSets = (session: PastSession): PerformedSet[] => session.sets.filter((set) => isWorkDone(set) && (set.reps ?? 0) > 0 && (set.type === 'working' || set.type === 'amrap'))

/** The most recent session of the exercise that has sets to go by. `history` is newest first. */
export function lastSession(history: readonly PastSession[]): PastSession | null {
  return history.find((session) => progressionSets(session).length > 0) ?? null
}

/**
 * The load and reps to aim for today, from the plan and the last session of the exercise.
 * Never a decrease: after a bad day the suggestion is the same load again.
 */
export function suggestNext(prescription: Prescription, history: readonly PastSession[]): Suggestion {
  const last = lastSession(history)
  if (!last) return { weightKg: null, reps: prescription.repMin, reason: 'first_time' }

  const sets = progressionSets(last)
  const top = Math.max(...sets.map((set) => set.weightKg ?? 0))
  const atTop = sets.filter((set) => (set.weightKg ?? 0) === top).slice(0, prescription.sets)
  const fewest = Math.min(...atTop.map((set) => set.reps ?? 0))
  const load = top > 0 ? roundLoad(top) : null
  const { type, incrementKg } = prescription.progression

  if (type === 'none') return { weightKg: load, reps: clamp(fewest, prescription.repMin, prescription.repMax), reason: 'repeat' }

  const goal = type === 'linear' ? prescription.repMin : prescription.repMax
  const everySetThere = atTop.length >= prescription.sets && fewest >= goal
  if (everySetThere && incrementKg > 0) return { weightKg: roundLoad(top + incrementKg), reps: prescription.repMin, reason: 'increase' }

  if (type === 'linear') return { weightKg: load, reps: prescription.repMin, reason: 'repeat' }
  // One more rep than the weakest set of last time, inside the range.
  return { weightKg: load, reps: clamp(fewest + 1, prescription.repMin, prescription.repMax), reason: 'add_reps' }
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))

// ---- records ----------------------------------------------------------------------------------

/**
 * weight  the heaviest load moved for at least one rep
 * e1rm    the highest estimated one-rep max
 * volume  the most load times reps in one session of the exercise
 * reps    the most reps in one set (body-weight exercises, where the load is not always known)
 */
export const RECORD_KINDS = ['weight', 'e1rm', 'volume', 'reps'] as const
export type RecordKind = (typeof RECORD_KINDS)[number]

/** The best of a session, or of everything before it, per kind. null: nothing to compare. */
export type Bests = Record<RecordKind, number | null>

export const NO_BESTS: Bests = { weight: null, e1rm: null, volume: null, reps: null }

/**
 * The best of the sets of one exercise in one session. Warm-ups never count. `bodyweightKg` is
 * the weight of the body on that day, needed for exercises done with it.
 */
export function sessionBests(sets: readonly PerformedSet[], tracking: Tracking, bodyweightKg: number | null): Bests {
  const done = sets.filter((set) => isWorkDone(set) && set.type !== 'warmup' && (set.reps ?? 0) > 0)
  const loaded = done.map((set) => ({ load: effectiveLoad(tracking, set.weightKg, bodyweightKg), reps: set.reps ?? 0 })).filter((set): set is { load: number, reps: number } => set.load !== null)
  const max = (values: number[]): number | null => (values.length > 0 ? Math.max(...values) : null)
  const estimates = loaded.map((set) => estimateOneRepMax(set.load, set.reps)).filter((value): value is number => value !== null)
  return {
    weight: max(loaded.map((set) => set.load)),
    e1rm: max(estimates),
    volume: loaded.length > 0 ? round(loaded.reduce((sum, set) => sum + set.load * set.reps, 0), 1) : null,
    reps: tracking === 'bodyweight_reps' ? max(done.map((set) => set.reps ?? 0)) : null
  }
}

export interface ExerciseRecord {
  kind: RecordKind
  value: number
  /** The best before this session. */
  previous: number
}

/**
 * Records set in a session: the kinds in which it beat everything before it. A kind with nothing
 * before it sets no record: the first session of an exercise is the starting point.
 */
export function newRecords(session: Bests, before: Bests): ExerciseRecord[] {
  const records: ExerciseRecord[] = []
  for (const kind of RECORD_KINDS) {
    const value = session[kind]
    const previous = before[kind]
    if (value !== null && previous !== null && value > previous) records.push({ kind, value, previous })
  }
  return records
}

// ---- weekly work per muscle -------------------------------------------------------------------

/** A muscle that only assists gets this much of a set. A convention, not a measurement. */
export const SECONDARY_MUSCLE_SHARE = 0.5

export interface MuscleWork {
  date: LocalDate
  primaryMuscles: readonly Muscle[]
  secondaryMuscles: readonly Muscle[]
  /** Hard sets of the exercise on that day. */
  hardSets: number
}

/** Hard sets per muscle for every ISO week that has any, keyed by the Monday of the week. */
export function weeklyMuscleSets(work: readonly MuscleWork[]): Map<LocalDate, Partial<Record<Muscle, number>>> {
  const weeks = new Map<LocalDate, Partial<Record<Muscle, number>>>()
  for (const item of work) {
    if (item.hardSets <= 0) continue
    const monday = startOfIsoWeek(item.date)
    const week = weeks.get(monday) ?? {}
    for (const muscle of item.primaryMuscles) week[muscle] = (week[muscle] ?? 0) + item.hardSets
    for (const muscle of item.secondaryMuscles) {
      if (!item.primaryMuscles.includes(muscle)) week[muscle] = (week[muscle] ?? 0) + item.hardSets * SECONDARY_MUSCLE_SHARE
    }
    weeks.set(monday, week)
  }
  return weeks
}

// ---- which day of the plan is next ------------------------------------------------------------

export interface PlanDay {
  id: string
  /** ISO weekdays (1 = Monday) the day is meant for; empty when the days simply take turns. */
  weekdays: readonly number[]
}

/**
 * The day of the plan to offer now: the one meant for this weekday if there is one, otherwise
 * the one after the day trained last, in the order of the plan.
 */
export function nextPlanDay<D extends PlanDay>(days: readonly D[], weekday: number, lastDayId: string | null): D | null {
  if (days.length === 0) return null
  const scheduled = days.find((day) => day.weekdays.includes(weekday))
  if (scheduled) return scheduled
  const last = days.findIndex((day) => day.id === lastDayId)
  return days[(last + 1) % days.length] ?? null
}
