/** Routes of the reminders. No logic here. */
import { PushSubscriptionSchema, ReminderMailInputSchema, ReminderSettingsSchema, RemindersSchema } from '@baseline/shared'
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

export const putReminderMailRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/reminders/mail',
  operationId: 'putReminderMail',
  summary: 'Send the reminders by e-mail as well, to the address of the account, or stop',
  request: { body: jsonBody(ReminderMailInputSchema) },
  responses: { 200: json(RemindersSchema, 'The reminders after the change'), ...sessionProblems }
})

export const testReminderMailRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/reminders/mail/test',
  operationId: 'testReminderMail',
  summary: 'Send an e-mail right away, to see that it works',
  responses: {
    200: json(SentSchema, '1 when the mail server took it, 0 when it did not'),
    429: problem('Too many test messages in the last hour'),
    503: problem('This server has no mailbox to send from'),
    ...sessionProblems
  }
})

export const testPushRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/reminders/test',
  operationId: 'testPush',
  summary: 'Send a notification right away, to see that it works',
  responses: { 200: json(SentSchema, 'How many devices took it'), 503: problem('This server has no keys for notifications'), ...sessionProblems }
})
