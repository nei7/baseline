import { PlannerItemSavedSchema, PlannerLayersSchema, PlannerListSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import { getProgress } from '../progress/service'
import type { deletePlannerItemRoute, getPlannerLayersRoute, listPlannerRoute, putPlannerItemRoute } from './contract'
import { getPlannerLayers, listPlanner, removePlannerItem, savePlannerItem } from './service'

export const listPlannerHandler: RouteHandler<typeof listPlannerRoute, AppEnv> = async (c) => {
  const { from, to, open } = c.req.valid('query')
  return ok(c, PlannerListSchema, { items: await listPlanner(c.get('user').id, from, to, open === 'true') })
}

export const putPlannerItemHandler: RouteHandler<typeof putPlannerItemRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const saved = await savePlannerItem(userId, c.req.valid('param').id, c.req.valid('json'))
  return ok(c, PlannerItemSavedSchema, { ...saved, progress: await getProgress(userId) })
}

export const deletePlannerItemHandler: RouteHandler<typeof deletePlannerItemRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removePlannerItem(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const getPlannerLayersHandler: RouteHandler<typeof getPlannerLayersRoute, AppEnv> = async (c) => {
  const { from, to, date } = c.req.valid('query')
  return ok(c, PlannerLayersSchema, await getPlannerLayers(c.get('user').id, from, to, date))
}
