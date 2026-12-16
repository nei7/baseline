/** Routes of body measurements. No logic here. */
import { LocalDateSchema, MeasurementInputSchema, MeasurementListSchema, MeasurementMetricSchema, MeasurementSavedSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['body'], security: sessionSecurity, middleware: [requireUser] }
const entryParams = z.object({ metric: MeasurementMetricSchema, date: LocalDateSchema })

export const listMeasurementsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/measurements',
  operationId: 'listMeasurements',
  summary: 'The values of one measurement between two days, in order of day',
  request: { query: z.object({ metric: MeasurementMetricSchema, from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(MeasurementListSchema, 'Weight in kilograms, circumferences in centimetres'), ...sessionProblems }
})

export const putMeasurementRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/measurements/{metric}/{date}',
  operationId: 'putMeasurement',
  summary: 'Record a measurement of a day; sending it again replaces it',
  request: { params: entryParams, body: jsonBody(MeasurementInputSchema) },
  responses: { 200: json(MeasurementSavedSchema, 'The measurement as saved, and the new level'), ...sessionProblems }
})

export const MeasurementRemovedSchema = z.object({ metric: MeasurementMetricSchema, date: LocalDateSchema }).meta({ id: 'MeasurementRemoved' })

export const deleteMeasurementRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/measurements/{metric}/{date}',
  operationId: 'deleteMeasurement',
  summary: 'Take back the measurement of a day; answers the same whether or not there was one',
  request: { params: entryParams },
  responses: { 200: json(MeasurementRemovedSchema, 'The measurement is gone'), ...sessionProblems }
})
