/** Routes of steps and the pulse. No logic here. Only a session opens them: the key of a tracker sends nights and nothing else. */
import { HeartDaySchema, HeartInputSchema, IdSchema, LoadReportSchema, LocalDateSchema, MAX_SIGNAL_DAYS, SignalsSavedSchema, StepListSchema, StepsInputSchema, WorkoutHeartInputSchema, WorkoutHeartSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['signals'], security: sessionSecurity, middleware: [requireUser] }

export const listStepsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/steps',
  operationId: 'listSteps',
  summary: 'The steps of every day between two that has any, in order of day',
  description: 'Each hour is from one tracker: the main one, or the next where that one was not worn. What several counted is never added up.',
  request: { query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(StepListSchema, 'The days with steps'), ...sessionProblems }
})

export const syncStepsRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/steps',
  operationId: 'syncSteps',
  summary: 'Send the steps one tracker counted',
  description: 'Sent again they change nothing. An hour left out stays as it was, and so does one the tracker was worn for longer when it counted it before.',
  request: { body: jsonBody(StepsInputSchema) },
  responses: { 200: json(SignalsSavedSchema, 'How many days changed'), ...sessionProblems }
})

export const syncHeartRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/heart',
  operationId: 'syncHeart',
  summary: 'Send the pulse one tracker measured through the day',
  description: 'Sent again it changes nothing. A piece of the day left out stays as it was.',
  request: { body: jsonBody(HeartInputSchema) },
  responses: { 200: json(SignalsSavedSchema, 'How many days changed'), ...sessionProblems }
})

export const getHeartRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/heart/{date}',
  operationId: 'getHeart',
  summary: 'The pulse of one day, what is usual for the person, and how stirred up the body was through it',
  description: 'A day without any measurement is answered the same way, with nothing in it.',
  request: { params: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(HeartDaySchema, 'The day'), ...sessionProblems }
})

export const listLoadRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/load',
  operationId: 'listLoad',
  summary: 'The load of every day between two that has a pulse, and what is usual for the person',
  description: `Worked out from the pulse alone, when it is asked for, and put on a scale from 0 to 21 that is the app's own. It has no target and earns no points. At most ${MAX_SIGNAL_DAYS} days at a time.`,
  request: { query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(LoadReportSchema, 'The days with a pulse'), ...sessionProblems }
})

const workoutParams = z.object({ id: IdSchema })

export const getWorkoutHeartRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/workouts/{id}/heart',
  operationId: 'getWorkoutHeart',
  summary: 'The pulse through a workout, from its beginning to its end, and its load',
  request: { params: workoutParams },
  responses: { 200: json(WorkoutHeartSchema, 'The pulse, empty when nothing measured it'), 404: problem('No such workout'), ...sessionProblems }
})

export const putWorkoutHeartRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/workouts/{id}/heart',
  operationId: 'putWorkoutHeart',
  summary: 'Send the pulse one tracker measured through a workout',
  description: 'Sent again it changes nothing. What is left out stays as it was.',
  request: { params: workoutParams, body: jsonBody(WorkoutHeartInputSchema) },
  responses: { 200: json(WorkoutHeartSchema, 'The pulse as it is now'), 404: problem('No such workout'), ...sessionProblems }
})
