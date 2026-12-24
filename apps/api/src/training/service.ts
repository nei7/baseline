/** Strength training: exercises, plans, workouts, and what is read back from them. */
import {
  type Bests,
  type Equipment,
  type Exercise,
  type ExerciseCategory,
  type ExerciseHistory,
  type ExerciseInput,
  type ExerciseProgress,
  type LocalDate,
  type Muscle,
  type MusclePart,
  type MuscleWork,
  NO_BESTS,
  type PerformedSet,
  type Program,
  type ProgramInput,
  SESSIONS_AT_HAND,
  type SetType,
  type Tracking,
  type TrainingPack,
  type TrainingSummary,
  type Workout,
  type WorkoutInput,
  type WorkoutRecord,
  type WorkoutSummary,
  addDays,
  effectiveLoad,
  estimateOneRepMax,
  countsAsMuscleWork,
  partsOfMuscle,
  partsWithin,
  isHardSet,
  isWorkDone,
  newRecords,
  sessionBests,
  startOfIsoWeek,
  weeklyMuscleSets,
  weeklyPartSets
} from '@baseline/shared'
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { exercises, measurements, programs, workoutExercises, workoutHearts, workoutSets, workouts } from '../db/schema'
import { assertNotInFuture } from '../habits/service'
import { settleDay } from '../progress/settle'
import { ApiError } from '../http/errors'
import { forgetPictures, knownPictures } from '../pictures/service'
import { recordActivity, revokeActivity } from '../progress/service'

type ExerciseRow = typeof exercises.$inferSelect
type ProgramRow = typeof programs.$inferSelect
type WorkoutRow = typeof workouts.$inferSelect
type WorkoutExerciseRow = typeof workoutExercises.$inferSelect
type WorkoutSetRow = typeof workoutSets.$inferSelect

/** An exercise done within this many days counts as "used lately". */
const RECENT_DAYS = 180
const RECENT_WORKOUTS = 8
const SESSIONS_IN_PROGRESS = 60

const round1 = (value: number): number => Math.round(value * 10) / 10

// ---- exercises --------------------------------------------------------------------------------

function toExercise(row: ExerciseRow): Exercise {
  return {
    id: row.id,
    sourceKey: row.sourceKey,
    name: row.name,
    namePl: row.namePl,
    // Plain text columns; the contract schema checks the values on the way out.
    category: row.category as ExerciseCategory,
    equipment: row.equipment as Equipment,
    mechanic: row.mechanic as Exercise['mechanic'],
    tracking: row.tracking as Tracking,
    primaryMuscles: row.primaryMuscles as Muscle[],
    secondaryMuscles: row.secondaryMuscles as Muscle[],
    muscleParts: row.muscleParts as MusclePart[],
    steps: row.steps,
    filmUrl: row.filmUrl,
    pictureId: row.pictureId,
    custom: row.userId !== null,
    archived: row.deletedAt !== null
  }
}

/** What a person may use: the catalogue and their own exercises. */
const visibleTo = (userId: string) => or(isNull(exercises.userId), eq(exercises.userId, userId))

export async function listExercises(userId: string): Promise<Exercise[]> {
  const rows = await db.select().from(exercises).where(visibleTo(userId)).orderBy(asc(exercises.name))
  return rows.map(toExercise)
}

/** The rows of the given exercises, or 422 when one of them is not there for this person. */
async function knownExercises(tx: Tx, userId: string, ids: string[]): Promise<Map<string, ExerciseRow>> {
  const wanted = [...new Set(ids)]
  if (wanted.length === 0) return new Map()
  const rows = await tx
    .select()
    .from(exercises)
    .where(and(inArray(exercises.id, wanted), visibleTo(userId)))
  if (rows.length !== wanted.length) {
    throw new ApiError(422, 'validation_error', 'The request names an exercise that does not exist.', [{ path: 'exerciseId', message: 'Unknown exercise' }])
  }
  return new Map(rows.map((row) => [row.id, row]))
}

/** Creates one of the person's own exercises or changes it. Saving a removed one brings it back. */
export async function saveExercise(userId: string, id: string, input: ExerciseInput): Promise<Exercise> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(exercises).where(eq(exercises.id, id)).for('update')
    // A catalogue exercise or somebody else's: nothing here is this person's to change.
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No exercise of yours with this id.')
    if (existing && existing.tracking !== input.tracking) {
      const [used] = await tx.select({ id: workoutSets.id }).from(workoutSets).where(eq(workoutSets.exerciseId, id)).limit(1)
      if (used) throw new ApiError(409, 'conflict', 'How an exercise is tracked cannot change once it has sets.')
    }
    // The muscles may have changed without a word about the parts: those of a muscle that is gone go with it.
    const parts = input.muscleParts ?? ((existing?.muscleParts ?? []) as MusclePart[])
    const fields = {
      name: input.name,
      equipment: input.equipment,
      tracking: input.tracking,
      primaryMuscles: input.primaryMuscles,
      secondaryMuscles: input.secondaryMuscles.filter((muscle) => !input.primaryMuscles.includes(muscle)),
      muscleParts: partsWithin(parts, [...input.primaryMuscles, ...input.secondaryMuscles]),
      // Left out: an update leaves the column alone, and a new row has none (or the kind it starts with, below).
      category: input.category,
      steps: input.steps,
      filmUrl: input.filmUrl,
      pictureId: input.pictureId === undefined ? undefined : (await knownPictures(tx, userId, [input.pictureId]))(input.pictureId),
      deletedAt: null
    }
    const [row] = existing
      ? await tx.update(exercises).set(fields).where(eq(exercises.id, id)).returning()
      : await tx
          .insert(exercises)
          .values({ id, userId, source: 'custom', sourceKey: null, namePl: null, mechanic: null, ...fields, category: input.category ?? 'strength' })
          .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The exercise was not saved.')
    if (existing && existing.pictureId !== row.pictureId) await forgetPictures(tx, userId, [existing.pictureId])
    return toExercise(row)
  })
}

/** Takes one of the person's own exercises out of the pickers. Workouts that used it keep it. */
export async function removeExercise(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(exercises)
    .set({ deletedAt: now })
    .where(and(eq(exercises.id, id), eq(exercises.userId, userId), isNull(exercises.deletedAt)))
}

// ---- plans ------------------------------------------------------------------------------------

function toProgram(row: ProgramRow): Program {
  return {
    id: row.id,
    name: row.name,
    note: row.note,
    active: row.active,
    days: row.days,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  }
}

export async function listPrograms(userId: string, tx: Tx = db): Promise<Program[]> {
  const rows = await tx
    .select()
    .from(programs)
    .where(and(eq(programs.userId, userId), isNull(programs.deletedAt)))
    .orderBy(asc(programs.createdAt), asc(programs.id))
  return rows.map(toProgram)
}

/** Creates a plan or replaces it whole. Activating it takes the role from the plan that had it. */
export async function saveProgram(userId: string, id: string, input: ProgramInput): Promise<Program> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(programs).where(eq(programs.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No plan with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This plan was deleted.')
    await knownExercises(
      tx,
      userId,
      input.days.flatMap((day) => day.exercises.map((exercise) => exercise.exerciseId))
    )
    if (input.active) {
      // First, or the index that allows one active plan would refuse this one.
      await tx
        .update(programs)
        .set({ active: false })
        .where(and(eq(programs.userId, userId), eq(programs.active, true), ne(programs.id, id)))
    }
    const fields = { name: input.name, note: input.note, active: input.active, days: input.days }
    const [row] = existing
      ? await tx.update(programs).set(fields).where(eq(programs.id, id)).returning()
      : await tx
          .insert(programs)
          .values({ id, userId, ...fields })
          .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The plan was not saved.')
    return toProgram(row)
  })
}

/** Removes a plan. Workouts done from it stay as they are. */
export async function removeProgram(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(programs)
    .set({ deletedAt: now, active: false })
    .where(and(eq(programs.id, id), eq(programs.userId, userId), isNull(programs.deletedAt)))
}

// ---- workouts ---------------------------------------------------------------------------------

const performed = (row: Pick<WorkoutSetRow, 'type' | 'weightKg' | 'reps' | 'rir' | 'durationSec' | 'completedAt'>): PerformedSet => ({
  type: row.type as SetType,
  weightKg: row.weightKg,
  reps: row.reps,
  rir: row.rir,
  durationSec: row.durationSec,
  completed: row.completedAt !== null
})

function toWorkout(row: WorkoutRow, exerciseRows: WorkoutExerciseRow[], setRows: WorkoutSetRow[]): Workout {
  return {
    id: row.id,
    rev: row.rev,
    date: row.localDate,
    name: row.name,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
    programId: row.programId,
    programDayId: row.programDayId,
    bodyweightKg: row.bodyweightKg,
    note: row.note,
    exercises: exerciseRows.map((exercise) => ({
      id: exercise.id,
      exerciseId: exercise.exerciseId,
      supersetGroup: exercise.supersetGroup,
      note: exercise.note,
      prescription: exercise.prescription,
      sets: setRows
        .filter((set) => set.workoutExerciseId === exercise.id)
        .map((set) => ({
          id: set.id,
          type: set.type as SetType,
          weightKg: set.weightKg,
          reps: set.reps,
          rir: set.rir,
          durationSec: set.durationSec,
          completedAt: set.completedAt ? set.completedAt.toISOString() : null
        }))
    })),
    updatedAt: row.updatedAt.toISOString()
  }
}

async function childrenOf(tx: Tx, userId: string, workoutIds: string[]): Promise<{ exerciseRows: WorkoutExerciseRow[], setRows: WorkoutSetRow[] }> {
  if (workoutIds.length === 0) return { exerciseRows: [], setRows: [] }
  const exerciseRows = await tx
    .select()
    .from(workoutExercises)
    .where(and(eq(workoutExercises.userId, userId), inArray(workoutExercises.workoutId, workoutIds)))
    .orderBy(asc(workoutExercises.position))
  const setRows = await tx
    .select()
    .from(workoutSets)
    .where(and(eq(workoutSets.userId, userId), inArray(workoutSets.workoutId, workoutIds)))
    .orderBy(asc(workoutSets.position))
  return { exerciseRows, setRows }
}

async function assemble(tx: Tx, userId: string, row: WorkoutRow): Promise<Workout> {
  const { exerciseRows, setRows } = await childrenOf(tx, userId, [row.id])
  return toWorkout(row, exerciseRows, setRows)
}

const ownWorkout = (userId: string) => and(eq(workouts.userId, userId), isNull(workouts.deletedAt))

export async function getWorkout(userId: string, id: string): Promise<Workout> {
  const [row] = await db
    .select()
    .from(workouts)
    .where(and(eq(workouts.id, id), ownWorkout(userId)))
  if (!row) throw new ApiError(404, 'not_found', 'No workout with this id.')
  return assemble(db, userId, row)
}

/** Replaces the exercises and sets of a workout with those of the document. */
async function writeChildren(tx: Tx, userId: string, workoutId: string, input: WorkoutInput, known: Map<string, ExerciseRow>): Promise<void> {
  const exerciseIds = input.exercises.map((exercise) => exercise.id)
  const setIds = input.exercises.flatMap((exercise) => exercise.sets.map((set) => set.id))
  // The ids come from the device. One that already names a row of another workout stays there.
  if (exerciseIds.length > 0) {
    const [taken] = await tx
      .select({ id: workoutExercises.id })
      .from(workoutExercises)
      .where(and(inArray(workoutExercises.id, exerciseIds), ne(workoutExercises.workoutId, workoutId)))
      .limit(1)
    if (taken) throw new ApiError(409, 'conflict', 'An exercise id of this workout is already used by another workout.')
  }
  if (setIds.length > 0) {
    const [taken] = await tx
      .select({ id: workoutSets.id })
      .from(workoutSets)
      .where(and(inArray(workoutSets.id, setIds), ne(workoutSets.workoutId, workoutId)))
      .limit(1)
    if (taken) throw new ApiError(409, 'conflict', 'A set id of this workout is already used by another workout.')
  }

  // The sets go with their exercises (on delete cascade).
  await tx.delete(workoutExercises).where(eq(workoutExercises.workoutId, workoutId))
  if (input.exercises.length === 0) return

  await tx.insert(workoutExercises).values(
    input.exercises.map((exercise, position) => ({
      id: exercise.id,
      userId,
      workoutId,
      exerciseId: exercise.exerciseId,
      position,
      supersetGroup: exercise.supersetGroup,
      note: exercise.note,
      prescription: exercise.prescription
    }))
  )

  const sets = input.exercises.flatMap((exercise) => {
    const tracking = (known.get(exercise.exerciseId)?.tracking ?? 'weight_reps') as Tracking
    return exercise.sets.map((set, position) => {
      const completedAt = set.completedAt ? new Date(set.completedAt) : null
      const done: PerformedSet = { type: set.type, weightKg: set.weightKg, reps: set.reps, rir: set.rir, durationSec: set.durationSec, completed: completedAt !== null }
      const counts = isWorkDone(done) && (set.reps ?? 0) > 0
      const load = counts ? effectiveLoad(tracking, set.weightKg, input.bodyweightKg) : null
      return {
        id: set.id,
        userId,
        workoutId,
        workoutExerciseId: exercise.id,
        exerciseId: exercise.exerciseId,
        localDate: input.date,
        position,
        type: set.type,
        weightKg: set.weightKg,
        reps: set.reps,
        rir: set.rir,
        durationSec: set.durationSec,
        completedAt,
        effectiveLoadKg: load,
        e1rmKg: estimateOneRepMax(load, set.reps),
        hard: isHardSet(done)
      }
    })
  })
  if (sets.length > 0) await tx.insert(workoutSets).values(sets)
}

/**
 * The best of each exercise over the person's finished workouts, per kind of record.
 * With `before`, only workouts earlier than that one count.
 */
async function loadBests(tx: Tx, userId: string, exerciseIds: string[], before?: { date: LocalDate, startedAt: string }): Promise<Map<string, Bests>> {
  const bests = new Map<string, Bests>()
  const wanted = [...new Set(exerciseIds)]
  if (wanted.length === 0) return bests
  const earlier = before ? sql`and (${workouts.localDate}, ${workouts.startedAt}) < (${before.date}::date, ${before.startedAt}::timestamptz)` : sql``
  const result = await tx.execute<{ exercise_id: string, tracking: string, weight: number | null, e1rm: number | null, reps: number | null, volume: number | null }>(sql`
    with per_session as (
      select ${workoutSets.exerciseId} as exercise_id,
             ${workoutSets.workoutId} as workout_id,
             max(${workoutSets.effectiveLoadKg}) as weight,
             max(${workoutSets.e1rmKg}) as e1rm,
             max(${workoutSets.reps}) as reps,
             sum(${workoutSets.effectiveLoadKg} * ${workoutSets.reps}) as volume
      from ${workoutSets}
      join ${workouts} on ${workouts.id} = ${workoutSets.workoutId}
      where ${workoutSets.userId} = ${userId}
        and ${inArray(workoutSets.exerciseId, wanted)}
        and ${workoutSets.completedAt} is not null
        and ${workoutSets.type} <> 'warmup'
        and ${workoutSets.reps} > 0
        and ${workouts.deletedAt} is null
        and ${workouts.finishedAt} is not null
        ${earlier}
      group by 1, 2
    )
    select per_session.exercise_id,
           ${exercises.tracking} as tracking,
           max(weight)::float8 as weight,
           max(e1rm)::float8 as e1rm,
           max(reps)::int as reps,
           max(volume)::float8 as volume
    from per_session
    join ${exercises} on ${exercises.id} = per_session.exercise_id
    group by 1, 2`)
  for (const row of result.rows) {
    bests.set(row.exercise_id, {
      weight: row.weight,
      e1rm: row.e1rm,
      volume: row.volume === null ? null : round1(row.volume),
      reps: row.tracking === 'bodyweight_reps' ? row.reps : null
    })
  }
  return bests
}

/** Records set in a finished workout: where an exercise beat everything done before that workout. */
async function recordsOf(tx: Tx, userId: string, workout: Workout): Promise<WorkoutRecord[]> {
  const exerciseIds = [...new Set(workout.exercises.map((exercise) => exercise.exerciseId))]
  if (exerciseIds.length === 0) return []
  const rows = await tx.select({ id: exercises.id, tracking: exercises.tracking }).from(exercises).where(inArray(exercises.id, exerciseIds))
  const tracking = new Map(rows.map((row) => [row.id, row.tracking as Tracking]))
  const before = await loadBests(tx, userId, exerciseIds, { date: workout.date, startedAt: workout.startedAt })
  return exerciseIds.flatMap((exerciseId) => {
    // The same exercise can appear twice in a workout; it is one session of it all the same.
    const sets = workout.exercises
      .filter((exercise) => exercise.exerciseId === exerciseId)
      .flatMap((exercise) => exercise.sets.map((set) => ({ ...set, completed: set.completedAt !== null })))
    const now = sessionBests(sets, tracking.get(exerciseId) ?? 'weight_reps', workout.bodyweightKg)
    return newRecords(now, before.get(exerciseId) ?? NO_BESTS).map((record) => ({ exerciseId, ...record }))
  })
}

/** How many records were set in the workouts finished between two days. */
export async function countRecords(userId: string, from: LocalDate, to: LocalDate): Promise<number> {
  const rows = await db
    .select()
    .from(workouts)
    .where(and(ownWorkout(userId), isNotNull(workouts.finishedAt), gte(workouts.localDate, from), lte(workouts.localDate, to)))
  let records = 0
  for (const row of rows) records += (await recordsOf(db, userId, await assemble(db, userId, row))).length
  return records
}

export interface SavedWorkout {
  workout: Workout
  xpGained: number
  records: WorkoutRecord[]
}

/**
 * Saves a workout as the device has it: the whole document, with a revision number. A request
 * older than what is stored (a late retry, a second device that fell behind) changes nothing and
 * gets the stored workout back, so sets never disappear because requests arrived out of order.
 */
export async function saveWorkout(userId: string, id: string, input: WorkoutInput): Promise<SavedWorkout> {
  assertNotInFuture(input.date)
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(workouts).where(eq(workouts.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No workout with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This workout was deleted.')

    if (!existing || input.rev > existing.rev) {
      const known = await knownExercises(
        tx,
        userId,
        input.exercises.map((exercise) => exercise.exerciseId)
      )
      // A plan that is gone, or not this person's, is simply not remembered.
      let programId = input.programId
      if (programId) {
        const [program] = await tx
          .select({ id: programs.id })
          .from(programs)
          .where(and(eq(programs.id, programId), eq(programs.userId, userId)))
        if (!program) programId = null
      }
      const fields = {
        localDate: input.date,
        name: input.name,
        startedAt: new Date(input.startedAt),
        finishedAt: input.finishedAt ? new Date(input.finishedAt) : null,
        programId,
        programDayId: programId ? input.programDayId : null,
        bodyweightKg: input.bodyweightKg,
        note: input.note,
        rev: input.rev
      }
      if (existing) await tx.update(workouts).set(fields).where(eq(workouts.id, id))
      else await tx.insert(workouts).values({ id, userId, ...fields })
      await writeChildren(tx, userId, id, input, known)
    }

    const [row] = await tx.select().from(workouts).where(eq(workouts.id, id))
    if (!row) throw new ApiError(500, 'internal_error', 'The workout was not saved.')
    const workout = await assemble(tx, userId, row)

    // Points are for showing up: a finished workout with at least one set done, whatever the numbers.
    const showedUp = workout.finishedAt !== null && workout.exercises.some((exercise) => exercise.sets.some((set) => set.completedAt !== null))
    let xpGained = 0
    if (showedUp) xpGained = (await recordActivity(userId, { type: 'workout_completed', subject: id, localDate: workout.date }, tx)).xp
    else await revokeActivity(userId, 'workout_completed', id, tx)
    // A finished workout keeps the habits that are kept by training and counts towards an aim; a reopened one no longer does.
    xpGained += await settleDay(userId, workout.date, tx)
    if (existing && existing.localDate !== workout.date) await settleDay(userId, existing.localDate, tx)

    return { workout, xpGained, records: workout.finishedAt ? await recordsOf(tx, userId, workout) : [] }
  })
}

/** Removes a workout, with the points it earned. */
export async function removeWorkout(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const removed = await tx
      .update(workouts)
      .set({ deletedAt: now })
      .where(and(eq(workouts.id, id), ownWorkout(userId)))
      .returning({ id: workouts.id, localDate: workouts.localDate })
    const [gone] = removed
    if (!gone) return
    await tx.delete(workoutHearts).where(and(eq(workoutHearts.userId, userId), eq(workoutHearts.workoutId, id)))
    await revokeActivity(userId, 'workout_completed', id, tx)
    await settleDay(userId, gone.localDate, tx)
  })
}

async function summarise(tx: Tx, userId: string, rows: WorkoutRow[]): Promise<WorkoutSummary[]> {
  const { exerciseRows, setRows } = await childrenOf(
    tx,
    userId,
    rows.map((row) => row.id)
  )
  return rows.map((row) => {
    const done = setRows.filter((set) => set.workoutId === row.id && set.type !== 'warmup' && isWorkDone(performed(set)))
    return {
      id: row.id,
      date: row.localDate,
      name: row.name,
      startedAt: row.startedAt.toISOString(),
      finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
      exercises: exerciseRows.filter((exercise) => exercise.workoutId === row.id).length,
      sets: done.length,
      volumeKg: round1(done.reduce((sum, set) => sum + (set.effectiveLoadKg ?? 0) * (set.reps ?? 0), 0))
    }
  })
}

const newestFirst = [desc(workouts.localDate), desc(workouts.startedAt), desc(workouts.id)] as const

export async function listWorkouts(userId: string, from: LocalDate, to: LocalDate): Promise<WorkoutSummary[]> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  const rows = await db
    .select()
    .from(workouts)
    .where(and(ownWorkout(userId), gte(workouts.localDate, from), lte(workouts.localDate, to)))
    .orderBy(...newestFirst)
  return summarise(db, userId, rows)
}

// ---- looking back -----------------------------------------------------------------------------

// A type and not an interface: only a type can stand for the row of a raw query.
type SessionRow = {
  exercise_id: string
  workout_id: string
  local_date: string
  bodyweight_kg: number | null
  tracking: string
  type: string
  weight_kg: number | null
  reps: number | null
  rir: number | null
  duration_sec: number | null
}

/** Rows of one exercise, already in order, folded into sessions. */
function toSessions(rows: SessionRow[]): ExerciseHistory['sessions'] {
  const sessions: ExerciseHistory['sessions'] = []
  let current: { workoutId: string, row: SessionRow, sets: PerformedSet[] } | undefined
  const close = () => {
    if (!current) return
    sessions.push({
      workoutId: current.workoutId,
      date: current.row.local_date,
      sets: current.sets.map(({ completed: _completed, ...set }) => set),
      bests: sessionBests(current.sets, current.row.tracking as Tracking, current.row.bodyweight_kg)
    })
  }
  for (const row of rows) {
    if (current?.workoutId !== row.workout_id) {
      close()
      current = { workoutId: row.workout_id, row, sets: [] }
    }
    current.sets.push({ type: row.type as SetType, weightKg: row.weight_kg, reps: row.reps, rir: row.rir, durationSec: row.duration_sec, completed: true })
  }
  close()
  return sessions
}

/** The sets done in the latest `limit` finished sessions of each exercise, newest session first. */
async function latestSessions(tx: Tx, userId: string, exerciseIds: string[], limit: number): Promise<Map<string, ExerciseHistory['sessions']>> {
  const byExercise = new Map<string, SessionRow[]>()
  if (exerciseIds.length === 0) return new Map()
  const result = await tx.execute<SessionRow & { nth: number }>(sql`
    select exercise_id, workout_id, local_date, bodyweight_kg, tracking, type, weight_kg, reps, rir, duration_sec
    from (
      select ${workoutSets.exerciseId} as exercise_id,
             ${workoutSets.workoutId} as workout_id,
             ${workouts.localDate}::text as local_date,
             ${workouts.bodyweightKg} as bodyweight_kg,
             ${exercises.tracking} as tracking,
             ${workoutSets.type} as type,
             ${workoutSets.weightKg} as weight_kg,
             ${workoutSets.reps} as reps,
             ${workoutSets.rir}::int as rir,
             ${workoutSets.durationSec} as duration_sec,
             ${workoutExercises.position} as exercise_position,
             ${workoutSets.position} as set_position,
             dense_rank() over (
               partition by ${workoutSets.exerciseId}
               order by ${workouts.localDate} desc, ${workouts.startedAt} desc, ${workouts.id}
             ) as nth
      from ${workoutSets}
      join ${workouts} on ${workouts.id} = ${workoutSets.workoutId}
      join ${workoutExercises} on ${workoutExercises.id} = ${workoutSets.workoutExerciseId}
      join ${exercises} on ${exercises.id} = ${workoutSets.exerciseId}
      where ${workoutSets.userId} = ${userId}
        and ${inArray(workoutSets.exerciseId, exerciseIds)}
        and ${workoutSets.completedAt} is not null
        and ${workouts.deletedAt} is null
        and ${workouts.finishedAt} is not null
    ) ranked
    where nth <= ${limit}
    order by exercise_id, nth, exercise_position, set_position`)
  for (const row of result.rows) {
    const rows = byExercise.get(row.exercise_id) ?? []
    rows.push(row)
    byExercise.set(row.exercise_id, rows)
  }
  return new Map([...byExercise].map(([exerciseId, rows]) => [exerciseId, toSessions(rows)]))
}

async function latestWeight(tx: Tx, userId: string): Promise<number | null> {
  const [row] = await tx
    .select({ value: measurements.value })
    .from(measurements)
    .where(and(eq(measurements.userId, userId), eq(measurements.metric, 'weight')))
    .orderBy(desc(measurements.localDate))
    .limit(1)
  return row?.value ?? null
}

/** Everything a device needs to run a workout without a connection. `today` is the person's day. */
export async function getTrainingPack(userId: string, today: LocalDate): Promise<TrainingPack> {
  const tx = db
  const programList = await listPrograms(userId, tx)

  const [activeRow] = await tx
    .select()
    .from(workouts)
    .where(and(ownWorkout(userId), isNull(workouts.finishedAt)))
    .orderBy(...newestFirst)
    .limit(1)
  const activeWorkout = activeRow ? await assemble(tx, userId, activeRow) : null

  const recentRows = await tx
    .select()
    .from(workouts)
    .where(ownWorkout(userId))
    .orderBy(...newestFirst)
    .limit(RECENT_WORKOUTS)

  const [lastFromPlan] = await tx
    .select({ programDayId: workouts.programDayId })
    .from(workouts)
    .where(and(ownWorkout(userId), isNotNull(workouts.finishedAt), isNotNull(workouts.programDayId)))
    .orderBy(...newestFirst)
    .limit(1)

  const usedLately = await tx
    .selectDistinct({ id: workoutSets.exerciseId })
    .from(workoutSets)
    .where(and(eq(workoutSets.userId, userId), gte(workoutSets.localDate, addDays(today, -RECENT_DAYS))))
  const exerciseIds = [
    ...new Set([
      ...usedLately.map((row) => row.id),
      ...programList.flatMap((program) => program.days.flatMap((day) => day.exercises.map((exercise) => exercise.exerciseId))),
      ...(activeWorkout?.exercises.map((exercise) => exercise.exerciseId) ?? [])
    ])
  ]
  const sessions = await latestSessions(tx, userId, exerciseIds, SESSIONS_AT_HAND)
  const bests = await loadBests(tx, userId, exerciseIds)

  return {
    programs: programList,
    activeWorkout,
    // Only exercises with something to look back at.
    history: exerciseIds.filter((id) => sessions.has(id)).map((id) => ({ exerciseId: id, sessions: sessions.get(id) ?? [], bests: bests.get(id) ?? NO_BESTS })),
    bodyweightKg: await latestWeight(tx, userId),
    lastProgramDayId: lastFromPlan?.programDayId ?? null,
    recent: await summarise(tx, userId, recentRows)
  }
}

/** The sessions of one exercise, oldest first, for its page and chart. */
export async function getExerciseProgress(userId: string, exerciseId: string): Promise<ExerciseProgress> {
  const [row] = await db
    .select()
    .from(exercises)
    .where(and(eq(exercises.id, exerciseId), visibleTo(userId)))
  if (!row) throw new ApiError(404, 'not_found', 'No exercise with this id.')
  const sessions = (await latestSessions(db, userId, [exerciseId], SESSIONS_IN_PROGRESS)).get(exerciseId) ?? []
  const bests = (await loadBests(db, userId, [exerciseId])).get(exerciseId) ?? NO_BESTS
  return { exercise: toExercise(row), sessions: sessions.reverse(), bests }
}

/** The work of the last `weeks` ISO weeks up to the week of `today`, oldest week first. */
export async function getTrainingSummary(userId: string, today: LocalDate, weeks: number): Promise<TrainingSummary> {
  const lastMonday = startOfIsoWeek(today)
  const firstMonday = addDays(lastMonday, -7 * (weeks - 1))
  const until = addDays(lastMonday, 6)

  const finished = await db
    .select({ id: workouts.id, localDate: workouts.localDate })
    .from(workouts)
    .where(and(ownWorkout(userId), isNotNull(workouts.finishedAt), gte(workouts.localDate, firstMonday), lte(workouts.localDate, until)))
  const finishedIds = new Set(finished.map((row) => row.id))

  const sets = await db
    .select({
      workoutId: workoutSets.workoutId,
      localDate: workoutSets.localDate,
      type: workoutSets.type,
      reps: workoutSets.reps,
      effectiveLoadKg: workoutSets.effectiveLoadKg,
      hard: workoutSets.hard,
      category: exercises.category,
      primaryMuscles: exercises.primaryMuscles,
      secondaryMuscles: exercises.secondaryMuscles,
      muscleParts: exercises.muscleParts
    })
    .from(workoutSets)
    .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
    .where(and(eq(workoutSets.userId, userId), isNotNull(workoutSets.completedAt), gte(workoutSets.localDate, firstMonday), lte(workoutSets.localDate, until)))
  const counted = sets
    .filter((set) => finishedIds.has(set.workoutId))
    .map((set) => ({ ...set, hard: set.hard && countsAsMuscleWork(set.category as ExerciseCategory) }))

  const work: MuscleWork[] = counted
    .filter((set) => set.hard)
    .map((set) => ({ date: set.localDate, primaryMuscles: set.primaryMuscles as Muscle[], secondaryMuscles: set.secondaryMuscles as Muscle[], muscleParts: set.muscleParts as MusclePart[], hardSets: 1 }))
  const muscles = weeklyMuscleSets(work)
  const parts = weeklyPartSets(work)

  return {
    weeks: Array.from({ length: weeks }, (_, index) => {
      const weekStart = addDays(firstMonday, 7 * index)
      const inWeek = (date: LocalDate) => startOfIsoWeek(date) === weekStart
      const weekSets = counted.filter((set) => inWeek(set.localDate))
      return {
        weekStart,
        workouts: finished.filter((row) => inWeek(row.localDate)).length,
        hardSets: weekSets.filter((set) => set.hard).length,
        volumeKg: round1(weekSets.filter((set) => set.type !== 'warmup').reduce((sum, set) => sum + (set.effectiveLoadKg ?? 0) * (set.reps ?? 0), 0)),
        muscles: Object.entries(muscles.get(weekStart) ?? {})
          .map(([muscle, count]) => ({
            muscle: muscle as Muscle,
            sets: count,
            parts: partsOfMuscle(muscle as Muscle).flatMap((part) => {
              const partSets = parts.get(weekStart)?.[part]
              return partSets ? [{ part, sets: partSets }] : []
            })
          }))
          .sort((a, b) => b.sets - a.sets || (a.muscle < b.muscle ? -1 : 1))
      }
    })
  }
}
