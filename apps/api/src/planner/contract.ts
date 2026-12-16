/** Routes of the planner: tasks, events, and what else falls on the days of a calendar. No logic here. */
import { IdSchema, LocalDateSchema, PlannerItemInputSchema, PlannerItemSavedSchema, PlannerLayersSchema, PlannerListSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['planner'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

export const listPlannerRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/planner/items',
  operationId: 'listPlanner',
  summary: 'Tasks and events between two days; with `open`, also every task still to do',
  request: {
    query: z.object({
      from: LocalDateSchema,
      to: LocalDateSchema,
      /** `true`: add the open tasks of other days and the ones not yet put on a day. */
      open: z.enum(['true', 'false']).optional()
    })
  },
  responses: { 200: json(PlannerListSchema, 'The items; a repeating event is listed once, on its first day'), ...sessionProblems }
})

export const putPlannerItemRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/planner/items/{id}',
  operationId: 'putPlannerItem',
  summary: 'Create a task or an event, or replace it; the id is chosen by the client',
  request: { params: idParams, body: jsonBody(PlannerItemInputSchema) },
  responses: {
    200: json(PlannerItemSavedSchema, 'The item as saved, the next round of a repeating task that was done, and the new level'),
    404: problem('The id belongs to an item of somebody else'),
    409: problem('The item was deleted'),
    ...sessionProblems
  }
})

export const deletePlannerItemRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/planner/items/{id}',
  operationId: 'deletePlannerItem',
  summary: 'Remove a task or an event',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'Removed, or was not there'), ...sessionProblems }
})

export const getPlannerLayersRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/planner/layers',
  operationId: 'getPlannerLayers',
  summary: 'What training and the questionnaires put on the days between two days',
  request: {
    query: z.object({
      from: LocalDateSchema,
      to: LocalDateSchema,
      /** The person's today: planned workouts are shown from it on. */
      date: LocalDateSchema
    })
  },
  responses: { 200: json(PlannerLayersSchema, 'Workouts done and planned, and questionnaires that come round again'), ...sessionProblems }
})
