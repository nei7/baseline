/** Routes of the time a phone was in use. No logic here. Only a session opens them. */
import { MAX_SCREEN_DAYS, ScreenInputSchema, SignalsSavedSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['time'], security: sessionSecurity, middleware: [requireUser] }

export const syncScreenRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/screen',
  operationId: 'syncScreen',
  summary: 'Send what one phone recorded of its own use',
  description: `Sent again it changes nothing. A day that is there is replaced only by a reading that goes at least as far into it, so a later look at an old day, of which the phone remembers less, takes nothing away. What several phones recorded is added up when it is read. At most ${MAX_SCREEN_DAYS} days at a time.`,
  request: { body: jsonBody(ScreenInputSchema) },
  responses: { 200: json(SignalsSavedSchema, 'How many days changed'), ...sessionProblems }
})

export const ScreenForgottenSchema = z.object({ days: z.number().int().describe('How many days were removed') }).meta({ id: 'ScreenForgotten' })

export const forgetScreenRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/screen',
  operationId: 'forgetScreen',
  summary: 'Remove everything the phones of the person sent of their use',
  description: 'Answers the same whether or not there was anything. Habits kept by it are counted again without it.',
  responses: { 200: json(ScreenForgottenSchema, 'It is gone'), ...sessionProblems }
})
