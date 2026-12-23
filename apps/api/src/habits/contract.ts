/** Routes of habits and their daily logs. No logic here. */
import {
  HabitHistorySchema,
  HabitInputSchema,
  HabitListSchema,
  HabitLogInputSchema,
  HabitSchema,
  HabitTryInputSchema,
  HabitTrySchema,
  IdSchema,
  LocalDateSchema,
  ProgressSchema,
  TRY_DAYS,
  TodayHabitSchema
} from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const habitParams = z.object({ id: IdSchema })
const logParams = z.object({ id: IdSchema, date: LocalDateSchema })
/** The day the returned statistics are for, when it is not the day being logged. */
const todayQuery = z.object({ today: LocalDateSchema.optional() })

// A plain array: spread into a route, a readonly tuple no longer fits the type the route expects.
const guarded = { tags: ['habits'], security: sessionSecurity, middleware: [requireUser] }

export const listHabitsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/habits',
  operationId: 'listHabits',
  summary: 'Every habit of the person, archived ones included, in their own order',
  responses: { 200: json(HabitListSchema, 'Habits with the schedule and targets in force now'), ...sessionProblems }
})

export const putHabitRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/habits/{id}',
  operationId: 'putHabit',
  summary: 'Create a habit or change it; the id is chosen by the client',
  request: { params: habitParams, body: jsonBody(HabitInputSchema) },
  responses: {
    200: json(HabitSchema, 'The habit as saved'),
    404: problem('The id belongs to a habit of somebody else'),
    409: problem('The habit was deleted, or the request tries to change its kind'),
    ...sessionProblems
  }
})

export const tryHabitRuleRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/habits/try',
  operationId: 'tryHabitRule',
  summary: 'What a rule would have counted on the days that have just passed',
  description: `For the form of a habit, before anything is saved: the number of each of the last ${TRY_DAYS} days, on how many of them the habit would have been kept, and between which values the number mostly lay. Nothing is written.`,
  request: { body: jsonBody(HabitTryInputSchema) },
  responses: { 200: json(HabitTrySchema, 'The days, the oldest first'), ...sessionProblems }
})

export const HabitRemovedSchema = z.object({ id: IdSchema }).meta({ id: 'HabitRemoved' })

export const deleteHabitRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/habits/{id}',
  operationId: 'deleteHabit',
  summary: 'Remove a habit; answers the same whether or not there was one',
  request: { params: habitParams },
  responses: { 200: json(HabitRemovedSchema, 'The habit is gone'), ...sessionProblems }
})

export const HabitLogResultSchema = z
  .object({
    item: TodayHabitSchema,
    /** Points this request earned; 0 for a repeat. */
    xpGained: z.number().int(),
    progress: ProgressSchema
  })
  .meta({ id: 'HabitLogResult' })

export const putHabitLogRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/habits/{id}/logs/{date}',
  operationId: 'putHabitLog',
  summary: 'Record what was done for a habit on a day; sending it again replaces it',
  request: { params: logParams, query: todayQuery, body: jsonBody(HabitLogInputSchema) },
  responses: { 200: json(HabitLogResultSchema, 'The habit with its log, statistics and the new level'), 404: problem('No habit with this id'), ...sessionProblems }
})

export const deleteHabitLogRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/habits/{id}/logs/{date}',
  operationId: 'deleteHabitLog',
  summary: 'Take back the log of a day, and the points it earned',
  request: { params: logParams, query: todayQuery },
  responses: { 200: json(HabitLogResultSchema, 'The habit without the log'), 404: problem('No habit with this id'), ...sessionProblems }
})

export const getHabitHistoryRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/habits/{id}/history',
  operationId: 'getHabitHistory',
  summary: 'The logs of a habit between two days, and its statistics as of the last one',
  request: { params: habitParams, query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(HabitHistorySchema, 'Logs in order of day'), 404: problem('No habit with this id'), ...sessionProblems }
})
