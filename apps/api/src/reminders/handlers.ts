import { RemindersSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import {
  ReminderAnsweredSchema,
  SentSchema,
  type answerReminderRoute,
  type deletePushDeviceRoute,
  type getRemindersRoute,
  type putHabitRemindersRoute,
  type putPushDeviceRoute,
  type putReminderMailRoute,
  type putRemindersRoute,
  type testPushRoute,
  type testReminderMailRoute
} from './contract'
import { addDevice, answerReminder, getReminders, removeDevice, saveHabitReminders, saveMail, saveReminders, sendTest, sendTestMail } from './service'

export const getRemindersHandler: RouteHandler<typeof getRemindersRoute, AppEnv> = async (c) => ok(c, RemindersSchema, await getReminders(c.get('user').id))

export const putRemindersHandler: RouteHandler<typeof putRemindersRoute, AppEnv> = async (c) => ok(c, RemindersSchema, await saveReminders(c.get('user').id, c.req.valid('json')))

export const putPushDeviceHandler: RouteHandler<typeof putPushDeviceRoute, AppEnv> = async (c) => ok(c, RemindersSchema, await addDevice(c.get('user').id, c.req.valid('json')))

export const deletePushDeviceHandler: RouteHandler<typeof deletePushDeviceRoute, AppEnv> = async (c) =>
  ok(c, RemindersSchema, await removeDevice(c.get('user').id, c.req.valid('query').endpoint))

export const testPushHandler: RouteHandler<typeof testPushRoute, AppEnv> = async (c) => ok(c, SentSchema, { sent: await sendTest(c.get('user').id) })

export const putReminderMailHandler: RouteHandler<typeof putReminderMailRoute, AppEnv> = async (c) => ok(c, RemindersSchema, await saveMail(c.get('user').id, c.req.valid('json').on))

export const putHabitRemindersHandler: RouteHandler<typeof putHabitRemindersRoute, AppEnv> = async (c) => ok(c, RemindersSchema, await saveHabitReminders(c.get('user').id, c.req.valid('json')))

export const answerReminderHandler: RouteHandler<typeof answerReminderRoute, AppEnv> = async (c) =>
  ok(c, ReminderAnsweredSchema, { againAt: (await answerReminder(c.get('user').id, c.req.valid('json')))?.toISOString() ?? null })

export const testReminderMailHandler: RouteHandler<typeof testReminderMailRoute, AppEnv> = async (c) => ok(c, SentSchema, { sent: await sendTestMail(c.get('user').id) })
