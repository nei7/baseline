/** Strength training and body measurements: exercises, plans, workouts and what is read from them. */
import { z } from 'zod'
import { MUSCLE_PARTS } from '../domain/muscles'
import { MAX_STEP_LENGTH } from '../domain/recipes'
import { EQUIPMENT, EXERCISE_CATEGORIES, MAX_EXERCISE_STEPS, MUSCLES, PROGRESSION_TYPES, RECORD_KINDS, SET_TYPES, TRACKING } from '../domain/training'
import { youtubeLink } from '../domain/youtube'
import { IdSchema, InstantSchema, LocalDateSchema, orNull } from './common'
import { ProgressSchema } from './progress'

const unique = <T>(values: readonly T[]): boolean => new Set(values).size === values.length

export const MuscleSchema = z.enum(MUSCLES)
export const MusclePartSchema = z.enum(MUSCLE_PARTS)
export const TrackingSchema = z.enum(TRACKING)

// ---- exercises --------------------------------------------------------------------------------

export const ExerciseSchema = z
  .object({
    id: IdSchema,
    /** The key of the exercise in the open catalogue it comes from; null for the person's own. */
    sourceKey: z.string().nullable(),
    /** English for catalogue exercises, the person's own words for theirs. */
    name: z.string(),
    /** The Polish name, where the catalogue has one. */
    namePl: z.string().nullable(),
    category: z.enum(EXERCISE_CATEGORIES),
    equipment: z.enum(EQUIPMENT),
    mechanic: z.enum(['compound', 'isolation']).nullable(),
    tracking: TrackingSchema,
    primaryMuscles: z.array(MuscleSchema),
    secondaryMuscles: z.array(MuscleSchema),
    /** The parts of its muscles it loads most. Always there from a server that knows of them; an app may have kept exercises from before. */
    muscleParts: z.array(MusclePartSchema).optional(),
    /** How the person does it, one step after another. Empty for the catalogue, whose guides come with the app. */
    steps: z.array(z.string()),
    /** A film on YouTube the person chose. */
    filmUrl: z.string().nullable(),
    /** Their photograph of it: GET /pictures/{id}. */
    pictureId: IdSchema.nullable(),
    /** Made by the person; only these can be changed or removed. */
    custom: z.boolean(),
    /** Removed by the person: old workouts can still name it, pickers no longer offer it. */
    archived: z.boolean()
  })
  .meta({ id: 'Exercise' })
export type Exercise = z.infer<typeof ExerciseSchema>

export const ExerciseListSchema = z.object({ items: z.array(ExerciseSchema) }).meta({ id: 'ExerciseList' })

export const ExerciseInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    equipment: z.enum(EQUIPMENT),
    /** Never changes once the exercise has sets: they would lose their meaning. */
    tracking: TrackingSchema,
    primaryMuscles: z.array(MuscleSchema).min(1).max(3).refine(unique, 'A muscle can be listed once'),
    secondaryMuscles: z.array(MuscleSchema).max(8).refine(unique, 'A muscle can be listed once'),
    // Left out, these five stay as they are: an app from before them must not erase them.
    /** Parts of the muscles above; one of another muscle is left out. */
    muscleParts: z.array(MusclePartSchema).max(MUSCLE_PARTS.length).refine(unique, 'A part can be listed once').optional(),
    /** What kind of exercise it is; a new one without it is for strength. */
    category: z.enum(EXERCISE_CATEGORIES).optional(),
    steps: z.array(z.string().trim().min(1).max(MAX_STEP_LENGTH)).max(MAX_EXERCISE_STEPS).optional(),
    /** In the form of `youtubeLink`. */
    filmUrl: z.string().max(200).refine((url) => youtubeLink(url) === url, 'Not a link to a film on YouTube').nullable().optional(),
    /** Sent before, with PUT /pictures/{id}. One that is not there is left out. */
    pictureId: IdSchema.nullable().optional()
  })
  .meta({ id: 'ExerciseInput' })
export type ExerciseInput = z.infer<typeof ExerciseInputSchema>

// ---- plans ------------------------------------------------------------------------------------

export const ProgressionSchema = z
  .object({
    type: z.enum(PROGRESSION_TYPES),
    /** How much is added when the goal is reached. */
    incrementKg: z.number().min(0).max(50)
  })
  .meta({ id: 'Progression' })

const prescriptionFields = {
  sets: z.number().int().min(1).max(12),
  /** The range to work in: reps, or seconds for an exercise that is tracked by time. */
  repMin: z.number().int().min(1).max(600),
  repMax: z.number().int().min(1).max(600),
  /** Reps left before failure to aim for. */
  targetRir: z.number().int().min(0).max(6).nullable(),
  restSec: z.number().int().min(0).max(900).nullable(),
  progression: ProgressionSchema
}

const repRangeIsOrdered = (value: { repMin: number, repMax: number }) => value.repMin <= value.repMax
const REP_RANGE = { path: ['repMax'], message: 'The top of the rep range is below its bottom' }

/** What a plan asks for in one exercise. A workout keeps its own copy from the moment it starts. */
export const PrescriptionSchema = z.object(prescriptionFields).refine(repRangeIsOrdered, REP_RANGE).meta({ id: 'Prescription' })

export const ProgramExerciseSchema = z
  .object({
    id: IdSchema,
    exerciseId: IdSchema,
    /** Exercises of a day that share a number are done in turns, as a superset. */
    supersetGroup: z.number().int().min(1).max(20).nullable(),
    note: z.string().trim().max(200).nullable(),
    ...prescriptionFields
  })
  .refine(repRangeIsOrdered, REP_RANGE)
  .meta({ id: 'ProgramExercise' })
export type ProgramExercise = z.infer<typeof ProgramExerciseSchema>

export const ProgramDaySchema = z
  .object({
    id: IdSchema,
    name: z.string().trim().min(1).max(60),
    /** ISO weekdays (1 = Monday) the day is meant for. Empty: the days simply take turns. */
    weekdays: z.array(z.number().int().min(1).max(7)).max(7).refine(unique, 'A weekday can be listed once'),
    exercises: z.array(ProgramExerciseSchema).max(30)
  })
  .meta({ id: 'ProgramDay' })
export type ProgramDay = z.infer<typeof ProgramDaySchema>

const programFields = {
  name: z.string().trim().min(1).max(80),
  note: z.string().trim().max(500).nullable(),
  /** The plan workouts are offered from. One plan at a time; activating one deactivates the rest. */
  active: z.boolean(),
  days: z.array(ProgramDaySchema).min(1).max(10)
}

export const ProgramInputSchema = z
  .object(programFields)
  .refine((program) => unique(program.days.flatMap((day) => [day.id, ...day.exercises.map((exercise) => exercise.id)])), {
    path: ['days'],
    message: 'Every day and every exercise of a plan needs its own id'
  })
  .meta({ id: 'ProgramInput' })
export type ProgramInput = z.infer<typeof ProgramInputSchema>

export const ProgramSchema = z
  .object({ id: IdSchema, ...programFields, createdAt: InstantSchema, updatedAt: InstantSchema })
  .meta({ id: 'Program' })
export type Program = z.infer<typeof ProgramSchema>

export const ProgramListSchema = z.object({ items: z.array(ProgramSchema) }).meta({ id: 'ProgramList' })

// ---- workouts ---------------------------------------------------------------------------------

export const WorkoutSetSchema = z
  .object({
    id: IdSchema,
    type: z.enum(SET_TYPES),
    /** The load; for exercises done with the body, what was added to it. */
    weightKg: z.number().min(0).max(2000).nullable(),
    reps: z.number().int().min(0).max(1000).nullable(),
    /** Reps left before failure, as it felt. */
    rir: z.number().int().min(0).max(10).nullable(),
    durationSec: z.number().int().min(0).max(86_400).nullable(),
    /** When the set was ticked off; null while it is only planned. */
    completedAt: InstantSchema.nullable()
  })
  .meta({ id: 'WorkoutSet' })
export type WorkoutSet = z.infer<typeof WorkoutSetSchema>

export const WorkoutExerciseSchema = z
  .object({
    id: IdSchema,
    exerciseId: IdSchema,
    supersetGroup: z.number().int().min(1).max(20).nullable(),
    note: z.string().trim().max(500).nullable(),
    /** What the plan asked for when the workout started; null for an exercise added on the spot. */
    prescription: orNull(PrescriptionSchema),
    sets: z.array(WorkoutSetSchema).max(40)
  })
  .meta({ id: 'WorkoutExercise' })
export type WorkoutExercise = z.infer<typeof WorkoutExerciseSchema>

const workoutFields = {
  /**
   * Counts the changes made to the workout on the device. The server keeps the highest it has
   * seen and ignores anything older, so a late or repeated request cannot undo newer sets.
   */
  rev: z.number().int().min(1).max(1_000_000),
  /** The person's own day the workout belongs to. */
  date: LocalDateSchema,
  name: z.string().trim().min(1).max(80),
  startedAt: InstantSchema,
  /** null while the workout is in progress. */
  finishedAt: InstantSchema.nullable(),
  programId: IdSchema.nullable(),
  programDayId: IdSchema.nullable(),
  /** The weight of the body on that day, for exercises done with it. */
  bodyweightKg: z.number().min(20).max(400).nullable(),
  note: z.string().trim().max(1000).nullable(),
  exercises: z.array(WorkoutExerciseSchema).max(40)
}

export const WorkoutInputSchema = z
  .object(workoutFields)
  .refine((workout) => unique(workout.exercises.flatMap((exercise) => [exercise.id, ...exercise.sets.map((set) => set.id)])), {
    path: ['exercises'],
    message: 'Every exercise and every set of a workout needs its own id'
  })
  .refine((workout) => workout.finishedAt === null || Date.parse(workout.finishedAt) >= Date.parse(workout.startedAt), {
    path: ['finishedAt'],
    message: 'A workout cannot end before it starts'
  })
  .meta({ id: 'WorkoutInput' })
export type WorkoutInput = z.infer<typeof WorkoutInputSchema>

export const WorkoutSchema = z.object({ id: IdSchema, ...workoutFields, updatedAt: InstantSchema }).meta({ id: 'Workout' })
export type Workout = z.infer<typeof WorkoutSchema>

export const WorkoutRecordSchema = z
  .object({
    exerciseId: IdSchema,
    kind: z.enum(RECORD_KINDS),
    value: z.number(),
    /** The best before this workout. */
    previous: z.number()
  })
  .meta({ id: 'WorkoutRecord' })
export type WorkoutRecord = z.infer<typeof WorkoutRecordSchema>

export const WorkoutSavedSchema = z
  .object({
    workout: WorkoutSchema,
    /** Points this request earned; 0 for a repeat. */
    xpGained: z.number().int(),
    progress: ProgressSchema,
    /** Records set in the workout, once it is finished. */
    records: z.array(WorkoutRecordSchema)
  })
  .meta({ id: 'WorkoutSaved' })

export const WorkoutSummarySchema = z
  .object({
    id: IdSchema,
    date: LocalDateSchema,
    name: z.string(),
    startedAt: InstantSchema,
    finishedAt: InstantSchema.nullable(),
    exercises: z.number().int(),
    /** Sets done, warm-ups not counted. */
    sets: z.number().int(),
    /** Load times reps, over the sets with a known load. */
    volumeKg: z.number()
  })
  .meta({ id: 'WorkoutSummary' })
export type WorkoutSummary = z.infer<typeof WorkoutSummarySchema>

export const WorkoutListSchema = z.object({ items: z.array(WorkoutSummarySchema) }).meta({ id: 'WorkoutList' })

// ---- what earlier workouts say ----------------------------------------------------------------

/** A set that was done, as later workouts look back at it. */
export const PastSetSchema = z
  .object({
    type: z.enum(SET_TYPES),
    weightKg: z.number().nullable(),
    reps: z.number().int().nullable(),
    rir: z.number().int().nullable(),
    durationSec: z.number().int().nullable()
  })
  .meta({ id: 'PastSet' })

export const BestsSchema = z
  .object({
    weight: z.number().nullable(),
    e1rm: z.number().nullable(),
    volume: z.number().nullable(),
    reps: z.number().nullable()
  })
  .meta({ id: 'Bests' })

export const PastSessionSchema = z
  .object({
    workoutId: IdSchema,
    date: LocalDateSchema,
    sets: z.array(PastSetSchema),
    /** The best of the session, per kind of record. */
    bests: BestsSchema
  })
  .meta({ id: 'PastSession' })

export const ExerciseHistorySchema = z
  .object({
    exerciseId: IdSchema,
    /** The latest sessions of the exercise, newest first. */
    sessions: z.array(PastSessionSchema),
    /** The best of all finished workouts, to tell a record on the spot. */
    bests: BestsSchema
  })
  .meta({ id: 'ExerciseHistory' })
export type ExerciseHistory = z.infer<typeof ExerciseHistorySchema>

/**
 * Everything the app needs to run a workout without a connection: the plans, the workout in
 * progress, and what was done last time in every exercise used lately.
 */
export const TrainingPackSchema = z
  .object({
    programs: z.array(ProgramSchema),
    activeWorkout: orNull(WorkoutSchema),
    history: z.array(ExerciseHistorySchema),
    /** The latest weighing. */
    bodyweightKg: z.number().nullable(),
    /** The day of a plan trained last, so the next one can be offered. */
    lastProgramDayId: IdSchema.nullable(),
    /** The latest workouts, newest first. */
    recent: z.array(WorkoutSummarySchema)
  })
  .meta({ id: 'TrainingPack' })
export type TrainingPack = z.infer<typeof TrainingPackSchema>

export const ExerciseProgressSchema = z
  .object({
    exercise: ExerciseSchema,
    /** Sessions of the exercise, oldest first. */
    sessions: z.array(PastSessionSchema),
    bests: BestsSchema
  })
  .meta({ id: 'ExerciseProgress' })
export type ExerciseProgress = z.infer<typeof ExerciseProgressSchema>

/** The hard sets a muscle got. */
export const MuscleSetsSchema = z.object({
  muscle: MuscleSchema,
  sets: z.number(),
  /** The same sets by the parts exercises load most, from the top. They need not add up to the muscle. */
  parts: z.array(z.object({ part: MusclePartSchema, sets: z.number() })).optional()
})

export const TrainingWeekSchema = z
  .object({
    /** The Monday of the week. */
    weekStart: LocalDateSchema,
    workouts: z.number().int(),
    hardSets: z.number(),
    volumeKg: z.number(),
    /** Hard sets per muscle; a muscle that only assists counts half. Muscles without work are left out. */
    muscles: z.array(MuscleSetsSchema)
  })
  .meta({ id: 'TrainingWeek' })

export const TrainingSummarySchema = z.object({ weeks: z.array(TrainingWeekSchema) }).meta({ id: 'TrainingSummary' })
export type TrainingSummary = z.infer<typeof TrainingSummarySchema>

// ---- body measurements ------------------------------------------------------------------------

/** weight in kilograms, the rest in centimetres. */
export const MEASUREMENT_METRICS = ['weight', 'waist', 'hips', 'chest', 'thigh', 'arm'] as const
export const MeasurementMetricSchema = z.enum(MEASUREMENT_METRICS)
export type MeasurementMetric = z.infer<typeof MeasurementMetricSchema>

export const MeasurementSchema = z
  .object({ metric: MeasurementMetricSchema, date: LocalDateSchema, value: z.number(), updatedAt: InstantSchema })
  .meta({ id: 'Measurement' })
export type Measurement = z.infer<typeof MeasurementSchema>

export const MeasurementInputSchema = z.object({ value: z.number().min(10).max(400) }).meta({ id: 'MeasurementInput' })

export const MeasurementListSchema = z.object({ items: z.array(MeasurementSchema) }).meta({ id: 'MeasurementList' })

export const MeasurementSavedSchema = z
  .object({ measurement: MeasurementSchema, xpGained: z.number().int(), progress: ProgressSchema })
  .meta({ id: 'MeasurementSaved' })
