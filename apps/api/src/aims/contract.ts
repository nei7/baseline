/** Routes of the aims a person sets for their days and weeks. No logic here. */
import { AimInputSchema, AimKindSchema, AimsSchema, LocalDateSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['aims'], security: sessionSecurity, middleware: [requireUser] }

export const listAimsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/aims',
  operationId: 'listAims',
  summary: 'The aims of the person and where each stands on a day and in its week',
  description:
    'Whether an aim is met is read from what is recorded: nights, steps, workouts and the food diary. Reading also brings the points of the last days in line with it. An aim that is not met costs nothing.',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(AimsSchema, 'Every kind of aim, set or not'), ...sessionProblems }
})

export const putAimRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/aims/{kind}',
  operationId: 'putAim',
  summary: 'Set an aim from a day on, change its number, or put it away',
  description: 'Sent again it changes nothing. Days before the given one stay as they were, with the points they earned.',
  request: { params: z.object({ kind: AimKindSchema }), body: jsonBody(AimInputSchema) },
  responses: { 200: json(AimsSchema, 'The aims as they stand on that day'), ...sessionProblems }
})
