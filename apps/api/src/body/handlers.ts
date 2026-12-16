import { MeasurementListSchema, MeasurementSavedSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { getProgress } from '../progress/service'
import { MeasurementRemovedSchema, type deleteMeasurementRoute, type listMeasurementsRoute, type putMeasurementRoute } from './contract'
import { listMeasurements, removeMeasurement, saveMeasurement } from './service'

export const listMeasurementsHandler: RouteHandler<typeof listMeasurementsRoute, AppEnv> = async (c) => {
  const { metric, from, to } = c.req.valid('query')
  return ok(c, MeasurementListSchema, { items: await listMeasurements(c.get('user').id, metric, from, to) })
}

export const putMeasurementHandler: RouteHandler<typeof putMeasurementRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const { metric, date } = c.req.valid('param')
  const saved = await saveMeasurement(userId, metric, date, c.req.valid('json').value)
  return ok(c, MeasurementSavedSchema, { ...saved, progress: await getProgress(userId) })
}

export const deleteMeasurementHandler: RouteHandler<typeof deleteMeasurementRoute, AppEnv> = async (c) => {
  const { metric, date } = c.req.valid('param')
  await removeMeasurement(c.get('user').id, metric, date)
  return ok(c, MeasurementRemovedSchema, { metric, date })
}
