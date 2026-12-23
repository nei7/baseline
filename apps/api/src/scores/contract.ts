/** The route of the scores of days. No logic here. Only a session opens it. */
import { LocalDateSchema, MAX_SIGNAL_DAYS, ScoreReportSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, sessionProblems, sessionSecurity } from '../http/contract'

export const listScoresRoute = createRoute({
  tags: ['scores'],
  security: sessionSecurity,
  middleware: [requireUser],
  method: 'get',
  path: '/api/v1/scores',
  operationId: 'listScores',
  summary: 'The scores of every day between two that has any: sleep, recovery, strain and stress',
  description: `The app's own scores, worked out when they are asked for and never kept. They are made of parts the answer names, their weights are choices of the app, and nobody has tested them against anything: they are not the numbers of WHOOP. A score earns no points and is no target. At most ${MAX_SIGNAL_DAYS} days at a time.`,
  request: { query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(ScoreReportSchema, 'The days with a score'), ...sessionProblems }
})
