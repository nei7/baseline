/** Routes of the reminders. No logic here. */
import { PushSubscriptionSchema, ReminderSettingsSchema, RemindersSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['reminders'], security: sessionSecurity, middleware: [requireUser] }

export const SentSchema = z.object({ sent: z.number().int() }).meta({ id: 'SentNotifications' })

export const getRemindersRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/reminders',
  operationId: 'getReminders',
  summary: 'Which reminders are on, and whether this server can send any',
  responses: { 200: json(RemindersSchema, 'The reminders of this person'), ...sessionProblems }
})

export const putRemindersRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/reminders/settings',
  operationId: 'putReminders',
  summary: 'Choose the hour of each reminder, or none',
  request: { body: jsonBody(ReminderSettingsSchema) },
  responses: { 200: json(RemindersSchema, 'The reminders after the change'), ...sessionProblems }
})

export const putPushDeviceRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/reminders/devices',
  operationId: 'putPushDevice',
  summary: 'Send notifications to this browser; adding it again changes nothing',
  request: { body: jsonBody(PushSubscriptionSchema) },
  responses: { 200: json(RemindersSchema, 'The reminders, with the devices counted'), ...sessionProblems }
})

export const deletePushDeviceRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/reminders/devices',
  operationId: 'deletePushDevice',
  summary: 'Stop sending notifications to a browser',
  request: { query: z.object({ endpoint: z.string().min(1).max(1000) }) },
  responses: { 200: json(RemindersSchema, 'The reminders, with the devices counted'), ...sessionProblems }
})

export const testPushRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/reminders/test',
  operationId: 'testPush',
  summary: 'Send a notification right away, to see that it works',
  responses: { 200: json(SentSchema, 'How many devices took it'), 503: problem('This server has no keys for notifications'), ...sessionProblems }
})
