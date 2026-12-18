import { NightListSchema, NightSavedSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { getProgress } from '../progress/service'
import { NightRemovedSchema, type deleteNightRoute, type listNightsRoute, type putNightRoute } from './contract'
import { listNights, removeNight, saveNight } from './service'

export const listNightsHandler: RouteHandler<typeof listNightsRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, NightListSchema, { items: await listNights(c.get('user').id, from, to) })
}

export const putNightHandler: RouteHandler<typeof putNightRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const saved = await saveNight(userId, c.req.valid('param').date, c.req.valid('json'))
  return ok(c, NightSavedSchema, { ...saved, progress: await getProgress(userId) })
}

export const deleteNightHandler: RouteHandler<typeof deleteNightRoute, AppEnv> = async (c) => {
  const { date } = c.req.valid('param')
  await removeNight(c.get('user').id, date)
  return ok(c, NightRemovedSchema, { date })
}
