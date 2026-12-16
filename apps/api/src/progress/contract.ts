import { ProgressSchema } from '@baseline/shared'
import { createRoute } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, sessionProblems, sessionSecurity } from '../http/contract'

export const getProgressRoute = createRoute({
  method: 'get',
  path: '/api/v1/progress',
  operationId: 'getProgress',
  tags: ['progress'],
  summary: 'Experience points and levels, overall and for each of the four areas',
  security: sessionSecurity,
  middleware: [requireUser] as const,
  responses: { 200: json(ProgressSchema, 'Levels computed from the activity ledger'), ...sessionProblems }
})
