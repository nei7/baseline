import { LeafletsSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { getLeafletsRoute, putLeafletsRoute } from './contract'
import { getLeaflets, saveLeafletSettings, wakeLeaflets } from './service'

export const getLeafletsHandler: RouteHandler<typeof getLeafletsRoute, AppEnv> = async (c) => ok(c, LeafletsSchema, await getLeaflets(c.get('user').id))

export const putLeafletsHandler: RouteHandler<typeof putLeafletsRoute, AppEnv> = async (c) => {
  const saved = await saveLeafletSettings(c.get('user').id, c.req.valid('json'))
  wakeLeaflets()
  return ok(c, LeafletsSchema, saved)
}
