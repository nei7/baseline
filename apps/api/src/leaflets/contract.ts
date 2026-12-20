/** Routes of the leaflets the server loads by itself. No logic here. */
import { LeafletSettingsSchema, LeafletsSchema } from '@baseline/shared'
import { createRoute } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['offers'], security: sessionSecurity, middleware: [requireUser], path: '/api/v1/leaflets' }

export const getLeafletsRoute = createRoute({
  ...guarded,
  method: 'get',
  operationId: 'getLeaflets',
  summary: 'Whether the server loads leaflets by itself, whose and how often, and what came of it',
  responses: { 200: json(LeafletsSchema, 'The settings and the leaflets that have not ended'), ...sessionProblems }
})

export const putLeafletsRoute = createRoute({
  ...guarded,
  method: 'put',
  operationId: 'putLeaflets',
  summary: 'Have the server load leaflets by itself, or stop it; switched on, it begins at once',
  request: { body: jsonBody(LeafletSettingsSchema) },
  responses: {
    200: json(LeafletsSchema, 'The settings as saved'),
    503: problem('This server has no key to the model'),
    ...sessionProblems
  }
})
