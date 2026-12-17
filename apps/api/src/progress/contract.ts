import { GoalInputSchema, GoalSchema, IdSchema, LocalDateSchema, ProgressOverviewSchema, ProgressSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['progress'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

export const getProgressRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/progress',
  operationId: 'getProgress',
  summary: 'Experience points and levels, overall and for each of the four areas',
  responses: { 200: json(ProgressSchema, 'Levels computed from the activity ledger'), ...sessionProblems }
})

export const getProgressOverviewRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/progress/overview',
  operationId: 'getProgressOverview',
  summary: 'The year at a glance, achievements, the challenges of this week, and goals with a forecast',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(ProgressOverviewSchema, 'Everything the progress screen shows, as of the given day'), ...sessionProblems }
})

export const putGoalRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/goals/{id}',
  operationId: 'putGoal',
  summary: 'Set a goal or change its target; the id is chosen by the client',
  request: { params: idParams, body: jsonBody(GoalInputSchema) },
  responses: {
    200: json(GoalSchema, 'The goal and how far it is'),
    404: problem('The id belongs to a goal of somebody else, or there is no such exercise'),
    409: problem('The goal was removed, or is about something else'),
    ...sessionProblems
  }
})

export const deleteGoalRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/goals/{id}',
  operationId: 'deleteGoal',
  summary: 'Remove a goal',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'Removed, or was not there'), ...sessionProblems }
})
