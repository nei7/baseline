import { CheckinListSchema, TodaySchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { getProgress } from '../progress/service'
import { CheckinResultSchema, DayModeResultSchema, type getTodayRoute, type listCheckinsRoute, type putCheckinRoute, type putDayModeRoute } from './contract'
import { getToday, listCheckins, saveCheckin, setDayMode } from './service'

export const getTodayHandler: RouteHandler<typeof getTodayRoute, AppEnv> = async (c) => ok(c, TodaySchema, await getToday(c.get('user').id, c.req.valid('query').date))

export const putDayModeHandler: RouteHandler<typeof putDayModeRoute, AppEnv> = async (c) => {
  const { date } = c.req.valid('param')
  return ok(c, DayModeResultSchema, { date, mode: await setDayMode(c.get('user').id, date, c.req.valid('json').mode) })
}

export const putCheckinHandler: RouteHandler<typeof putCheckinRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const { checkin, xpGained } = await saveCheckin(userId, c.req.valid('param').date, c.req.valid('json'))
  return ok(c, CheckinResultSchema, { checkin, xpGained, progress: await getProgress(userId) })
}

export const listCheckinsHandler: RouteHandler<typeof listCheckinsRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, CheckinListSchema, { items: await listCheckins(c.get('user').id, from, to) })
}
