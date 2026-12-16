/** Routes of the "today" view, the daily check-in and the mode of a day. No logic here. */
import { CheckinInputSchema, CheckinListSchema, CheckinSchema, DayModeInputSchema, DayModeSchema, LocalDateSchema, ProgressSchema, TodaySchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, sessionProblems, sessionSecurity } from '../http/contract'

const dateParams = z.object({ date: LocalDateSchema })

// A plain array: spread into a route, a readonly tuple no longer fits the type the route expects.
const guarded = { security: sessionSecurity, middleware: [requireUser] }

export const getTodayRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/today',
  operationId: 'getToday',
  tags: ['today'],
  summary: 'Everything the first screen shows for a day: habits with logs, the check-in, the level',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(TodaySchema, 'The day as it stands'), ...sessionProblems }
})

export const DayModeResultSchema = z.object({ date: LocalDateSchema, mode: DayModeSchema }).meta({ id: 'DayModeResult' })

export const putDayModeRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/days/{date}/mode',
  operationId: 'putDayMode',
  tags: ['today'],
  summary: 'Mark a day as hard (only the minimal versions are asked for), or back to normal',
  request: { params: dateParams, body: jsonBody(DayModeInputSchema) },
  responses: { 200: json(DayModeResultSchema, 'The mode of the day'), ...sessionProblems }
})

export const CheckinResultSchema = z
  .object({
    checkin: CheckinSchema,
    /** Points this request earned; 0 when the day already had a check-in. */
    xpGained: z.number().int(),
    progress: ProgressSchema
  })
  .meta({ id: 'CheckinResult' })

export const putCheckinRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/checkins/{date}',
  operationId: 'putCheckin',
  tags: ['checkins'],
  summary: 'Save the check-in of a day (mood, energy, stress, sleep); sending it again replaces it',
  request: { params: dateParams, body: jsonBody(CheckinInputSchema) },
  responses: { 200: json(CheckinResultSchema, 'The check-in as saved and the new level'), ...sessionProblems }
})

export const listCheckinsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/checkins',
  operationId: 'listCheckins',
  tags: ['checkins'],
  summary: 'Check-ins between two days, oldest first',
  request: { query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(CheckinListSchema, 'One entry per day that has a check-in'), ...sessionProblems }
})
