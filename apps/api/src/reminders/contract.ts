/** Routes of the reminders. No logic here. */
import { HabitRemindersSchema, InstantSchema, PushSubscriptionSchema, ReminderAnswerInputSchema, ReminderMailInputSchema, ReminderSettingsSchema, RemindersSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['reminders'], security: sessionSecurity, middleware: [requireUser] }

export const SentSchema = z.object({ sent: z.number().int() }).meta({ id: 'SentNotifications' })

/** When a reminder that was put off comes back; null when it does not. */
export const ReminderAnsweredSchema = z.object({ againAt: InstantSchema.nullable() }).meta({ id: 'ReminderAnswered' })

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

export const putHabitRemindersRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/reminders/habits',
  operationId: 'putHabitReminders',
  summary: 'Remind of habits at their own hours, with or without their names, or stop',
  description: 'Apart from the hours of the other reminders, so that an app that knows nothing of this never switches it off. With `names` the name of a habit can be read on a locked screen.',
  request: { body: jsonBody(HabitRemindersSchema) },
  responses: { 200: json(RemindersSchema, 'The reminders after the change'), ...sessionProblems }
})

export const answerReminderRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/reminders/answer',
  operationId: 'answerReminder',
  summary: 'Answer a reminder from its buttons: tick the habit off, put it off for an hour, or say that it is not for today',
  description: 'What the buttons under a notification send. Answering twice changes nothing. A habit is ticked off here only while it still waits on that day: a button of an old notification never undoes what was written in the app since. Inside the app a habit is logged with `PUT /api/v1/habits/{id}/logs/{date}`.',
  request: { body: jsonBody(ReminderAnswerInputSchema) },
  responses: { 200: json(ReminderAnsweredSchema, 'When it comes back, if it does'), 404: problem('No habit with this id'), ...sessionProblems }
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
