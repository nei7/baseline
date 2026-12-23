/** Routes that read back how days were spent. No logic here. Only a session opens them. */
import { LocalDateSchema, MAX_TIME_DAYS, TimeDaySchema, TimeReportSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['time'], security: sessionSecurity, middleware: [requireUser] }

export const listTimeRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/time',
  operationId: 'listTime',
  summary: 'The totals of every day between two, what is usual for the person, and where the time mostly went',
  description: `The phone, coding, focus, workouts, sleep and steps of each day, side by side. Worked out when it is asked for. Nothing here is a score or has a target. At most ${MAX_TIME_DAYS} days at a time.`,
  request: { query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(TimeReportSchema, 'The days that have anything, and what they add up to'), ...sessionProblems }
})

export const getTimeDayRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/time/{date}',
  operationId: 'getTimeDay',
  summary: 'One day on the clock: sleep, workouts, the plan, coding, the phone and steps',
  description: 'A day with nothing recorded is answered the same way, with nothing in it.',
  request: { params: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(TimeDaySchema, 'The day'), ...sessionProblems }
})
