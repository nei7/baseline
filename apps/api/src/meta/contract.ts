import { HealthSchema } from '@baseline/shared'
import { createRoute } from '@hono/zod-openapi'
import { json, problems } from '../http/contract'

export const healthRoute = createRoute({
  method: 'get',
  path: '/api/health',
  operationId: 'getHealth',
  tags: ['meta'],
  summary: 'Liveness of the API and of its database',
  responses: { 200: json(HealthSchema, 'The API answers; `database` says whether it can reach PostgreSQL'), ...problems }
})
