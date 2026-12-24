/**
 * Strength training: what a set is worth, what to load next time, which sets are records, and how
 * much work each muscle got in a week. Pure functions, used by the API and by the app, which has
 * to answer the same questions in a gym without a connection.
 *
 * What is convention here and not measurement (the app says so where it shows the numbers):
 *  - the one-rep max is an estimate (Epley's formula), less certain the more reps a set had
 *  - a muscle that only assists in an exercise gets half a set
 *  - a set counts as "hard" when it was stopped at most four reps before failure
 *  - an exercise "stands still" after four sessions and three weeks without a step forward
 *  - a lighter session is about a tenth lighter
 */
import { type LocalDate, diffDays, startOfIsoWeek } from '../dates'
import { type MusclePart, partsAtWork } from './muscles'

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
 * The kinds a person looks for an exercise by. The catalogue tells the strength sports apart, which
 * nobody in a gym does, and files rolling under stretching, which it is not.
 */
export const EXERCISE_KINDS = ['strength', 'stretching', 'rolling', 'cardio', 'jumps'] as const
export type ExerciseKind = (typeof EXERCISE_KINDS)[number]

export function exerciseKind(exercise: { name: string, category: ExerciseCategory, equipment: Equipment }): ExerciseKind {
  switch (exercise.category) {
    case 'stretching':
      // "SMR", self-myofascial release, is how the catalogue names rolling without a foam roll too.
      return exercise.equipment === 'foam_roll' || exercise.name.endsWith('-SMR') ? 'rolling' : 'stretching'
    case 'cardio':
      return 'cardio'
    case 'plyometrics':
      return 'jumps'
    default:
      return 'strength'
  }
}

/** The kinds a person can say their own exercise is, and how each is kept. Rolling is stretching with a foam roll. */
export const OWN_EXERCISE_CATEGORIES = ['strength', 'stretching', 'cardio', 'plyometrics'] as const satisfies readonly ExerciseCategory[]

/** Whether its sets are work for a muscle, to be counted by the week: an hour on a bike or a stretch is not. */
export const countsAsMuscleWork = (category: ExerciseCategory): boolean => category !== 'stretching' && category !== 'cardio'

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
  /** Every set left clearly more in reserve than the plan asks for: more load already now. */
  | 'spare'
  /** Last time was lighter on purpose: back to the load before it. */
  | 'after_lighter'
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
 * Reps in reserve above the plan, in every set, that make the load too light. People tend to say
 * they have about one rep less left than they really do (Halperin et al. 2022,
 * doi:10.1007/s40279-021-01559-x), so a reserve this far above the plan is not a misjudged set.
 */
const SPARE_RIR = 2

/**
 * The load and reps to aim for today, from the plan and the last session of the exercise.
 * Never a decrease: after a bad day the suggestion is the same load again, and after a session
 * made lighter on purpose it is the load from before it.
 */
export function suggestNext(prescription: Prescription, history: readonly PastSession[]): Suggestion {
  const sessions = history.filter((session) => progressionSets(session).length > 0)
  const [latest, before] = sessions
  if (!latest) return { weightKg: null, reps: prescription.repMin, reason: 'first_time' }
  if (before && isLighter(latest, before) && findStall(sessions.slice(1))) {
    const back = nextAfter(prescription, before)
    return back.reason === 'increase' || back.reason === 'spare' ? back : { ...nextAfter({ ...prescription, progression: { type: 'none', incrementKg: 0 } }, before), reason: 'after_lighter' }
  }
  return nextAfter(prescription, latest)
}

function nextAfter(prescription: Prescription, last: PastSession): Suggestion {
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

  const { targetRir } = prescription
  const toSpare = targetRir !== null && atTop.length >= prescription.sets && fewest >= prescription.repMin && atTop.every((set) => set.rir !== null && set.rir >= targetRir + SPARE_RIR)
  if (toSpare && top > 0 && incrementKg > 0) return { weightKg: roundLoad(top + incrementKg), reps: prescription.repMin, reason: 'spare' }

  if (type === 'linear') return { weightKg: load, reps: prescription.repMin, reason: 'repeat' }
  // One more rep than the weakest set of last time, inside the range.
  return { weightKg: load, reps: clamp(fewest + 1, prescription.repMin, prescription.repMax), reason: 'add_reps' }
}

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value))

// ---- a set done against the clock -------------------------------------------------------------

/** Time to get from the phone into position before the clock of a set starts. */
export const SET_PREPARE_SEC = 5
/** The last seconds of a timed set, each with a short sound: nobody looks at a phone in a plank. */
export const SET_LAST_SEC = 3

/**
 * How long a set counted by time is to last: what was typed in, then as long as last time within
 * what the plan asks for, then the least the plan asks for. null when nothing says: the clock then
 * counts up until it is stopped. So it does for cardio without a plan, where last time is no limit.
 */
export function timedTarget(typedSec: number | null, lastSec: number | null, plan: { repMin: number, repMax: number } | null, category: ExerciseCategory): number | null {
  if (typedSec !== null && typedSec > 0) return typedSec
  const last = lastSec !== null && lastSec > 0 ? lastSec : null
  if (plan) return last === null ? plan.repMin : clamp(last, plan.repMin, plan.repMax)
  return category === 'cardio' ? null : last
}

// ---- when an exercise stands still ------------------------------------------------------------

/** Both have to pass without a step forward: with one session a week the first decides, with three the second. */
export const STALL_SESSIONS = 4
export const STALL_DAYS = 21
/** After a longer gap the count starts again: coming back is not standing still. */
const LONGEST_GAP_DAYS = 21
/**
 * How many of the latest sessions of an exercise the app keeps at hand without a connection:
 * four weeks of an exercise done three times a week, which `findStall` needs.
 */
export const SESSIONS_AT_HAND = 12
/** A session at this share of the load before it, or below, was a lighter one. */
const LIGHTER_AT_MOST = 0.925
const LIGHTER_BY = 0.1
/** The step of the load when the plan does not say. */
const DEFAULT_STEP_KG = 2.5
/** Reps left before failure that an exercise put in a plan starts with: hard, but not to failure. */
export const DEFAULT_TARGET_RIR = 2
/** How many steps a person's own exercise may be described in. */
export const MAX_EXERCISE_STEPS = 20

const topLoad = (session: PastSession): number => Math.max(...progressionSets(session).map((set) => set.weightKg ?? 0))

function isLighter(session: PastSession, before: PastSession): boolean {
  const reference = topLoad(before)
  return reference > 0 && topLoad(session) <= reference * LIGHTER_AT_MOST
}

/**
 * Was the session a step forward: a load never used before, or at its load (or above it) more
 * reps than ever, in total or in one set? More reps in the second set is progress that an
 * estimated one-rep max does not see.
 */
function isStepForward(session: PastSession, earlier: readonly PastSession[]): boolean {
  const load = topLoad(session)
  const at = (other: PastSession) => {
    const reps = progressionSets(other).filter((set) => (set.weightKg ?? 0) >= load).map((set) => set.reps ?? 0)
    return { total: reps.reduce((sum, value) => sum + value, 0), most: Math.max(0, ...reps) }
  }
  const now = at(session)
  const before = earlier.map(at)
  return now.total > Math.max(0, ...before.map((other) => other.total)) || now.most > Math.max(0, ...before.map((other) => other.most))
}

export interface Stall {
  /** The last session that was a step forward. */
  since: LocalDate
  /** Sessions after it. */
  sessions: number
}

/**
 * Has the exercise been standing still? `history` is newest first. Looks only at the sessions
 * since the last long break and since the last lighter session, so somebody coming back, or
 * somebody who has just taken it easier, hears nothing. With `today` given, an exercise left
 * alone for longer than such a break has no answer either, and neither do timed exercises.
 */
export function findStall(history: readonly PastSession[], today?: LocalDate): Stall | null {
  const sessions = history.filter((session) => progressionSets(session).length > 0)
  const run: PastSession[] = []
  for (const [index, session] of sessions.entries()) {
    const older = sessions[index + 1]
    if (older && isLighter(session, older)) break
    run.push(session)
    if (older && diffDays(older.date, session.date) > LONGEST_GAP_DAYS) break
  }
  const newest = run[0]
  // The oldest session is the starting point; the newest one that beat all before it counts.
  const forward = run.findIndex((session, index) => index === run.length - 1 || isStepForward(session, run.slice(index + 1)))
  const last = run[forward]
  if (!newest || !last || forward < STALL_SESSIONS || diffDays(last.date, newest.date) < STALL_DAYS) return null
  if (today !== undefined && diffDays(newest.date, today) > LONGEST_GAP_DAYS) return null
  return { since: last.date, sessions: forward }
}

/**
 * The same exercise made lighter for one session: about a tenth off the last load, in steps the
 * plan uses, and the bottom of the rep range. null when there is no load to take off.
 */
export function lighterSession(prescription: Prescription, history: readonly PastSession[]): { weightKg: number, reps: number } | null {
  const last = lastSession(history)
  const top = last ? topLoad(last) : 0
  if (!(top > 0)) return null
  const step = prescription.progression.incrementKg > 0 ? prescription.progression.incrementKg : DEFAULT_STEP_KG
  const steps = Math.max(Math.ceil(round((top * (1 - LIGHTER_AT_MOST)) / step, 6)), Math.round((top * LIGHTER_BY) / step))
  const weightKg = roundLoad(top - steps * step)
  return weightKg > 0 ? { weightKg, reps: prescription.repMin } : null
}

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

/** The muscles of an exercise, the main ones first, each with how much of a set it gets. */
export function musclesAtWork(exercise: { primaryMuscles: readonly Muscle[], secondaryMuscles: readonly Muscle[] }): { muscle: Muscle, share: number }[] {
  return [
    ...exercise.primaryMuscles.map((muscle) => ({ muscle, share: 1 })),
    ...exercise.secondaryMuscles.filter((muscle) => !exercise.primaryMuscles.includes(muscle)).map((muscle) => ({ muscle, share: SECONDARY_MUSCLE_SHARE }))
  ]
}

export interface MuscleWork {
  date: LocalDate
  primaryMuscles: readonly Muscle[]
  secondaryMuscles: readonly Muscle[]
  muscleParts?: readonly MusclePart[]
  /** Hard sets of the exercise on that day. */
  hardSets: number
}

/**
 * Hard sets per part of a muscle for every ISO week that has any, keyed by the Monday of the week. A
 * set counts for a part as much as for its muscle, and for every part the exercise loads, so the parts
 * need not add up to the muscle: some exercises have two, and some have none.
 */
export function weeklyPartSets(work: readonly MuscleWork[]): Map<LocalDate, Partial<Record<MusclePart, number>>> {
  const weeks = new Map<LocalDate, Partial<Record<MusclePart, number>>>()
  for (const item of work) {
    if (item.hardSets <= 0) continue
    const monday = startOfIsoWeek(item.date)
    const week = weeks.get(monday) ?? {}
    for (const { muscle, share } of musclesAtWork(item)) {
      for (const part of partsAtWork(item, muscle)) week[part] = (week[part] ?? 0) + item.hardSets * share
    }
    weeks.set(monday, week)
  }
  return weeks
}

/** Hard sets per muscle for every ISO week that has any, keyed by the Monday of the week. */
export function weeklyMuscleSets(work: readonly MuscleWork[]): Map<LocalDate, Partial<Record<Muscle, number>>> {
  const weeks = new Map<LocalDate, Partial<Record<Muscle, number>>>()
  for (const item of work) {
    if (item.hardSets <= 0) continue
    const monday = startOfIsoWeek(item.date)
    const week = weeks.get(monday) ?? {}
    for (const { muscle, share } of musclesAtWork(item)) week[muscle] = (week[muscle] ?? 0) + item.hardSets * share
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
