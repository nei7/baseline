import { GoalSchema, ProgressOverviewSchema, ProgressSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import type { deleteGoalRoute, getProgressOverviewRoute, getProgressRoute, putGoalRoute } from './contract'
import { getOverview, removeGoal, saveGoal } from './overview'
import { getProgress } from './service'

export const getProgressHandler: RouteHandler<typeof getProgressRoute, AppEnv> = async (c) => ok(c, ProgressSchema, await getProgress(c.get('user').id))

export const getProgressOverviewHandler: RouteHandler<typeof getProgressOverviewRoute, AppEnv> = async (c) =>
  ok(c, ProgressOverviewSchema, await getOverview(c.get('user').id, c.req.valid('query').date))

export const putGoalHandler: RouteHandler<typeof putGoalRoute, AppEnv> = async (c) =>
  ok(c, GoalSchema, await saveGoal(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deleteGoalHandler: RouteHandler<typeof deleteGoalRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeGoal(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}
