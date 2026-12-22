import { HeartDaySchema, LoadReportSchema, SignalsSavedSchema, StepListSchema, WorkoutHeartSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { getHeartRoute, getWorkoutHeartRoute, listLoadRoute, listStepsRoute, putWorkoutHeartRoute, syncHeartRoute, syncStepsRoute } from './contract'
import { listLoad } from './load'
import { getHeart, getWorkoutHeart, listSteps, putWorkoutHeart, syncHeart, syncSteps } from './service'

export const listStepsHandler: RouteHandler<typeof listStepsRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, StepListSchema, { items: await listSteps(c.get('user').id, from, to) })
}

export const syncStepsHandler: RouteHandler<typeof syncStepsRoute, AppEnv> = async (c) => ok(c, SignalsSavedSchema, await syncSteps(c.get('user').id, c.req.valid('json')))

export const syncHeartHandler: RouteHandler<typeof syncHeartRoute, AppEnv> = async (c) => ok(c, SignalsSavedSchema, await syncHeart(c.get('user').id, c.req.valid('json')))

export const getHeartHandler: RouteHandler<typeof getHeartRoute, AppEnv> = async (c) => ok(c, HeartDaySchema, await getHeart(c.get('user').id, c.req.valid('param').date))

export const listLoadHandler: RouteHandler<typeof listLoadRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, LoadReportSchema, await listLoad(c.get('user').id, from, to))
}

export const getWorkoutHeartHandler: RouteHandler<typeof getWorkoutHeartRoute, AppEnv> = async (c) =>
  ok(c, WorkoutHeartSchema, await getWorkoutHeart(c.get('user').id, c.req.valid('param').id))

export const putWorkoutHeartHandler: RouteHandler<typeof putWorkoutHeartRoute, AppEnv> = async (c) =>
  ok(c, WorkoutHeartSchema, await putWorkoutHeart(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))
