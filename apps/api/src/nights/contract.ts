/** Routes of nights measured by a strap or a watch. No logic here. */
import { LocalDateSchema, NightInputSchema, NightListSchema, NightSavedSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['nights'], security: sessionSecurity, middleware: [requireUser] }
const nightParams = z.object({ date: LocalDateSchema })

export const listNightsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/nights',
  operationId: 'listNights',
  summary: 'The nights that ended between two days, in order of day',
  request: { query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(NightListSchema, 'At most one night a day, by the day the person woke up on'), ...sessionProblems }
})

export const putNightRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/nights/{date}',
  operationId: 'putNight',
  summary: 'Record the night that ended on a day; sending it again replaces it',
  request: { params: nightParams, body: jsonBody(NightInputSchema) },
  responses: { 200: json(NightSavedSchema, 'The night as saved, and the new level'), ...sessionProblems }
})

export const NightRemovedSchema = z.object({ date: LocalDateSchema }).meta({ id: 'NightRemoved' })

export const deleteNightRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/nights/{date}',
  operationId: 'deleteNight',
  summary: 'Take back the night of a day; answers the same whether or not there was one',
  request: { params: nightParams },
  responses: { 200: json(NightRemovedSchema, 'The night is gone'), ...sessionProblems }
})
