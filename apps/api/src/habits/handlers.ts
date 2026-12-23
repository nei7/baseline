import { HabitHistorySchema, HabitListSchema, HabitSchema, HabitTrySchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { getProgress } from '../progress/service'
import {
  HabitLogResultSchema,
  HabitRemovedSchema,
  type deleteHabitLogRoute,
  type deleteHabitRoute,
  type getHabitHistoryRoute,
  type listHabitsRoute,
  type putHabitLogRoute,
  type putHabitRoute,
  type tryHabitRuleRoute
} from './contract'
import { clearHabitLog, getHabitHistory, listHabits, logHabit, removeHabit, saveHabit } from './service'
import { tryHabitRule } from './try'

export const listHabitsHandler: RouteHandler<typeof listHabitsRoute, AppEnv> = async (c) => ok(c, HabitListSchema, { items: await listHabits(c.get('user').id) })

export const putHabitHandler: RouteHandler<typeof putHabitRoute, AppEnv> = async (c) =>
  ok(c, HabitSchema, await saveHabit(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const tryHabitRuleHandler: RouteHandler<typeof tryHabitRuleRoute, AppEnv> = async (c) => ok(c, HabitTrySchema, await tryHabitRule(c.get('user').id, c.req.valid('json')))

export const deleteHabitHandler: RouteHandler<typeof deleteHabitRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeHabit(c.get('user').id, id)
  return ok(c, HabitRemovedSchema, { id })
}

export const putHabitLogHandler: RouteHandler<typeof putHabitLogRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const { id, date } = c.req.valid('param')
  const { item, xpGained } = await logHabit(userId, id, date, c.req.valid('json'), c.req.valid('query').today)
  return ok(c, HabitLogResultSchema, { item, xpGained, progress: await getProgress(userId) })
}

export const deleteHabitLogHandler: RouteHandler<typeof deleteHabitLogRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const { id, date } = c.req.valid('param')
  const item = await clearHabitLog(userId, id, date, c.req.valid('query').today)
  return ok(c, HabitLogResultSchema, { item, xpGained: 0, progress: await getProgress(userId) })
}

export const getHabitHistoryHandler: RouteHandler<typeof getHabitHistoryRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, HabitHistorySchema, await getHabitHistory(c.get('user').id, c.req.valid('param').id, from, to))
}
