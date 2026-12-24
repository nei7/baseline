/** Strength training: exercises, plans, workouts with their sets, and body measurements. */
import { boolean, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import type { Prescription, ProgramDay } from '@baseline/shared'
import { users } from './auth'
import { pictures } from './pictures'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

/**
 * Exercises: the shared catalogue and each person's own.
 *
 * The one table of the app whose `user_id` may be empty. A row without it belongs to the
 * catalogue: everybody reads it, the app never changes it, and it is written only from
 * data/exercise-catalog.json when the server starts. A row with it is that person's own.
 */
export const exercises = pgTable(
  'exercises',
  {
    /** Catalogue: derived from the key, so loading the catalogue again keeps it. Own: chosen by the client. */
    id: uuid().primaryKey(),
    userId: uuid().references(() => users.id, { onDelete: 'cascade' }),
    /** Of the catalogue: `free-exercise-db` or `baseline` (written for this app). Of a person: `custom`. */
    source: text().notNull(),
    sourceKey: text(),
    /** English for catalogue rows, the person's own words for theirs. */
    name: text().notNull(),
    namePl: text(),
    category: text().notNull(),
    equipment: text().notNull(),
    mechanic: text(),
    /** weight_reps, bodyweight_reps or duration. Never changes: the sets would lose their meaning. */
    tracking: text().notNull(),
    primaryMuscles: text().array().notNull(),
    secondaryMuscles: text().array().notNull().default([]),
    /** The parts of those muscles the exercise loads most; empty when nobody said. */
    muscleParts: text().array().notNull().default([]),
    // Of a person's own: how they do it, a film on YouTube, and their photograph. The catalogue has its guides in the code.
    steps: text().array().notNull().default([]),
    filmUrl: text(),
    pictureId: uuid().references(() => pictures.id, { onDelete: 'set null' }),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [unique('exercises_source_source_key_unique').on(table.source, table.sourceKey), index().on(table.userId)]
)

/**
 * A plan with its days and their exercises. The days are one document: a plan is always read and
 * written whole, and a workout copies what it needs when it starts, so nothing ever asks for a
 * single row of a plan.
 */
export const programs = pgTable(
  'programs',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    name: text().notNull(),
    note: text(),
    active: boolean().notNull().default(false),
    days: jsonb().$type<ProgramDay[]>().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index().on(table.userId),
    // At most one plan is the one workouts are offered from.
    uniqueIndex('programs_one_active_per_user')
      .on(table.userId)
      .where(sql`${table.active} and ${table.deletedAt} is null`)
  ]
)

export const workouts = pgTable(
  'workouts',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    /** The person's own day the workout belongs to. */
    localDate: date({ mode: 'string' }).notNull(),
    name: text().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    /** Empty while the workout is in progress. */
    finishedAt: timestamp({ withTimezone: true }),
    programId: uuid().references(() => programs.id, { onDelete: 'set null' }),
    /** The id of a day inside the plan's document. */
    programDayId: uuid(),
    /** The weight of the body on that day, for exercises done with it. */
    bodyweightKg: doublePrecision(),
    note: text(),
    /** The highest revision received from a device; older ones are ignored. */
    rev: integer().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId, table.localDate)]
)

export const workoutExercises = pgTable(
  'workout_exercises',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    workoutId: uuid()
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    exerciseId: uuid()
      .notNull()
      .references(() => exercises.id),
    position: integer().notNull(),
    supersetGroup: smallint(),
    note: text(),
    /** What the plan asked for when the workout started. Later changes of the plan do not reach it. */
    prescription: jsonb().$type<Prescription>(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.workoutId, table.position)]
)

/**
 * One row per set. The workout, the exercise and the day are repeated here so that the history of
 * an exercise and the work of a week are read from this table alone.
 */
export const workoutSets = pgTable(
  'workout_sets',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    workoutId: uuid()
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    workoutExerciseId: uuid()
      .notNull()
      .references(() => workoutExercises.id, { onDelete: 'cascade' }),
    exerciseId: uuid()
      .notNull()
      .references(() => exercises.id),
    localDate: date({ mode: 'string' }).notNull(),
    position: integer().notNull(),
    /** warmup, working, drop or amrap. */
    type: text().notNull(),
    weightKg: doublePrecision(),
    reps: integer(),
    rir: smallint(),
    durationSec: integer(),
    /** Empty while the set is only planned. */
    completedAt: timestamp({ withTimezone: true }),
    // Worked out by the server from the fields above, so reports do not repeat the rules.
    /** The load moved: the bar, or the body plus what was added. */
    effectiveLoadKg: doublePrecision(),
    /** The estimated one-rep max of the set. */
    e1rmKg: doublePrecision(),
    /** Counts towards weekly volume. */
    hard: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId, table.exerciseId, table.localDate), index().on(table.userId, table.localDate), index().on(table.workoutId)]
)

/** Body weight and circumferences: one value per person, kind and day. */
export const measurements = pgTable(
  'measurements',
  {
    userId: owner(),
    /** weight (kg) or a circumference (cm). */
    metric: text().notNull(),
    localDate: date({ mode: 'string' }).notNull(),
    value: doublePrecision().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.metric, table.localDate] })]
)
