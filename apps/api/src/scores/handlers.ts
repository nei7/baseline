import { ScoreReportSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { listScoresRoute } from './contract'
import { listScores } from './service'

export const listScoresHandler: RouteHandler<typeof listScoresRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, ScoreReportSchema, await listScores(c.get('user').id, from, to))
}
