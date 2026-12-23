import { TimeDaySchema, TimeReportSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { getTimeDayRoute, listTimeRoute } from './contract'
import { readTimeDay, readTimeReport } from './service'

export const listTimeHandler: RouteHandler<typeof listTimeRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, TimeReportSchema, await readTimeReport(c.get('user').id, from, to))
}

export const getTimeDayHandler: RouteHandler<typeof getTimeDayRoute, AppEnv> = async (c) => ok(c, TimeDaySchema, await readTimeDay(c.get('user').id, c.req.valid('param').date))
