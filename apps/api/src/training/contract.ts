/** Routes of strength training: exercises, plans, workouts and what is read back from them. No logic here. */
import {
  ExerciseInputSchema,
  ExerciseListSchema,
  ExerciseProgressSchema,
  ExerciseSchema,
  IdSchema,
  LocalDateSchema,
  ProgramInputSchema,
  ProgramListSchema,
  ProgramSchema,
  TrainingPackSchema,
  TrainingSummarySchema,
  WorkoutInputSchema,
  WorkoutListSchema,
  WorkoutSavedSchema,
  WorkoutSchema
} from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['training'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

export const RemovedSchema = z.object({ id: IdSchema }).meta({ id: 'Removed' })

// ---- exercises --------------------------------------------------------------------------------

export const listExercisesRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/exercises',
  operationId: 'listExercises',
  summary: 'Every exercise the person can use: the catalogue and their own',
  responses: { 200: json(ExerciseListSchema, 'Exercises; the app keeps the list and searches it itself'), ...sessionProblems }
})

export const putExerciseRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/exercises/{id}',
  operationId: 'putExercise',
  summary: "Create one of the person's own exercises or change it; the id is chosen by the client",
  request: { params: idParams, body: jsonBody(ExerciseInputSchema) },
  responses: {
    200: json(ExerciseSchema, 'The exercise as saved'),
    404: problem('The id belongs to a catalogue exercise or to somebody else'),
    409: problem('The request changes how an exercise with sets is tracked'),
    ...sessionProblems
  }
})

export const deleteExerciseRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/exercises/{id}',
  operationId: 'deleteExercise',
  summary: "Remove one of the person's own exercises; answers the same whether or not there was one",
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The exercise is no longer offered'), ...sessionProblems }
})

export const getExerciseProgressRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/exercises/{id}/progress',
  operationId: 'getExerciseProgress',
  summary: 'The sessions of one exercise, oldest first, and its bests',
  request: { params: idParams },
  responses: { 200: json(ExerciseProgressSchema, 'Sessions with their sets'), 404: problem('No exercise with this id'), ...sessionProblems }
})

// ---- plans ------------------------------------------------------------------------------------

export const listProgramsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/programs',
  operationId: 'listPrograms',
  summary: 'The training plans of the person, with their days and exercises',
  responses: { 200: json(ProgramListSchema, 'Plans, oldest first'), ...sessionProblems }
})

export const putProgramRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/programs/{id}',
  operationId: 'putProgram',
  summary: 'Create a plan or replace it whole; the id is chosen by the client',
  request: { params: idParams, body: jsonBody(ProgramInputSchema) },
  responses: {
    200: json(ProgramSchema, 'The plan as saved'),
    404: problem('The id belongs to a plan of somebody else'),
    409: problem('The plan was deleted'),
    ...sessionProblems
  }
})

export const deleteProgramRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/programs/{id}',
  operationId: 'deleteProgram',
  summary: 'Remove a plan; answers the same whether or not there was one',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The plan is gone; workouts done from it stay'), ...sessionProblems }
})

// ---- workouts ---------------------------------------------------------------------------------

export const listWorkoutsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/workouts',
  operationId: 'listWorkouts',
  summary: 'Workouts between two days, newest first, each as one line',
  request: { query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(WorkoutListSchema, 'Summaries'), ...sessionProblems }
})

export const getWorkoutRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/workouts/{id}',
  operationId: 'getWorkout',
  summary: 'One workout with its exercises and sets',
  request: { params: idParams },
  responses: { 200: json(WorkoutSchema, 'The workout'), 404: problem('No workout with this id'), ...sessionProblems }
})

export const putWorkoutRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/workouts/{id}',
  operationId: 'putWorkout',
  summary: 'Save a workout as the device has it; a revision older than the stored one changes nothing',
  request: { params: idParams, body: jsonBody(WorkoutInputSchema) },
  responses: {
    200: json(WorkoutSavedSchema, 'The workout as stored, the points earned, and the records of a finished workout'),
    404: problem('The id belongs to a workout of somebody else'),
    409: problem('The workout was deleted, or one of its ids is used by another workout'),
    ...sessionProblems
  }
})

export const deleteWorkoutRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/workouts/{id}',
  operationId: 'deleteWorkout',
  summary: 'Remove a workout and the points it earned; answers the same whether or not there was one',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The workout is gone'), ...sessionProblems }
})

// ---- looking back -----------------------------------------------------------------------------

export const getTrainingPackRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/training/pack',
  operationId: 'getTrainingPack',
  summary: 'Everything a device needs to run a workout without a connection',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(TrainingPackSchema, 'Plans, the workout in progress, and the last sessions of exercises used lately'), ...sessionProblems }
})

export const getTrainingSummaryRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/training/summary',
  operationId: 'getTrainingSummary',
  summary: 'Workouts, hard sets and work per muscle for the last weeks',
  request: { query: z.object({ date: LocalDateSchema, weeks: z.coerce.number().int().min(1).max(26).default(8) }) },
  responses: { 200: json(TrainingSummarySchema, 'One entry per ISO week, oldest first, up to the week of `date`'), ...sessionProblems }
})
