import {
  ExerciseListSchema,
  ExerciseProgressSchema,
  ExerciseSchema,
  ProgramListSchema,
  ProgramSchema,
  TrainingPackSchema,
  TrainingSummarySchema,
  WorkoutListSchema,
  WorkoutSavedSchema,
  WorkoutSchema
} from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import { getProgress } from '../progress/service'
import {
  type deleteExerciseRoute,
  type deleteProgramRoute,
  type deleteWorkoutRoute,
  type getExerciseProgressRoute,
  type getTrainingPackRoute,
  type getTrainingSummaryRoute,
  type getWorkoutRoute,
  type listExercisesRoute,
  type listProgramsRoute,
  type listWorkoutsRoute,
  type putExerciseRoute,
  type putProgramRoute,
  type putWorkoutRoute
} from './contract'
import {
  getExerciseProgress,
  getTrainingPack,
  getTrainingSummary,
  getWorkout,
  listExercises,
  listPrograms,
  listWorkouts,
  removeExercise,
  removeProgram,
  removeWorkout,
  saveExercise,
  saveProgram,
  saveWorkout
} from './service'

export const listExercisesHandler: RouteHandler<typeof listExercisesRoute, AppEnv> = async (c) =>
  ok(c, ExerciseListSchema, { items: await listExercises(c.get('user').id) })

export const putExerciseHandler: RouteHandler<typeof putExerciseRoute, AppEnv> = async (c) =>
  ok(c, ExerciseSchema, await saveExercise(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deleteExerciseHandler: RouteHandler<typeof deleteExerciseRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeExercise(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const getExerciseProgressHandler: RouteHandler<typeof getExerciseProgressRoute, AppEnv> = async (c) =>
  ok(c, ExerciseProgressSchema, await getExerciseProgress(c.get('user').id, c.req.valid('param').id))

export const listProgramsHandler: RouteHandler<typeof listProgramsRoute, AppEnv> = async (c) =>
  ok(c, ProgramListSchema, { items: await listPrograms(c.get('user').id) })

export const putProgramHandler: RouteHandler<typeof putProgramRoute, AppEnv> = async (c) =>
  ok(c, ProgramSchema, await saveProgram(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deleteProgramHandler: RouteHandler<typeof deleteProgramRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeProgram(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const listWorkoutsHandler: RouteHandler<typeof listWorkoutsRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, WorkoutListSchema, { items: await listWorkouts(c.get('user').id, from, to) })
}

export const getWorkoutHandler: RouteHandler<typeof getWorkoutRoute, AppEnv> = async (c) =>
  ok(c, WorkoutSchema, await getWorkout(c.get('user').id, c.req.valid('param').id))

export const putWorkoutHandler: RouteHandler<typeof putWorkoutRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const saved = await saveWorkout(userId, c.req.valid('param').id, c.req.valid('json'))
  return ok(c, WorkoutSavedSchema, { ...saved, progress: await getProgress(userId) })
}

export const deleteWorkoutHandler: RouteHandler<typeof deleteWorkoutRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeWorkout(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const getTrainingPackHandler: RouteHandler<typeof getTrainingPackRoute, AppEnv> = async (c) =>
  ok(c, TrainingPackSchema, await getTrainingPack(c.get('user').id, c.req.valid('query').date))

export const getTrainingSummaryHandler: RouteHandler<typeof getTrainingSummaryRoute, AppEnv> = async (c) => {
  const { date, weeks } = c.req.valid('query')
  return ok(c, TrainingSummarySchema, await getTrainingSummary(c.get('user').id, date, weeks))
}
