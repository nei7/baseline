/** Reminders: which, when, and the devices they go to. */
import { z } from 'zod'
import { REMINDERS } from '../content/reminders'
import { NOTICE_ACTIONS, isHabitAnswer } from '../domain/notices'
import { IdSchema, LocalDateSchema, orNull } from './common'
import { TimeOfDaySchema } from './planner'

/** The hour of each reminder, or null for none. */
export const ReminderSettingsSchema = z
  .object({ plan: TimeOfDaySchema.nullable(), workout: TimeOfDaySchema.nullable(), checkin: TimeOfDaySchema.nullable() })
  .meta({ id: 'ReminderSettings' })
export type ReminderSettings = z.infer<typeof ReminderSettingsSchema>

/** What the browser gives when the person allows notifications. */
export const PushSubscriptionSchema = z
  .object({
    endpoint: z.url({ protocol: /^https$/ }).max(1000),
    keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) })
  })
  .meta({ id: 'PushSubscription' })
export type PushSubscription = z.infer<typeof PushSubscriptionSchema>

/** Reminders by e-mail: the address of the account, and whether they go there. */
export const ReminderMailSchema = z.object({ address: z.string(), on: z.boolean() }).meta({ id: 'ReminderMail' })
export type ReminderMail = z.infer<typeof ReminderMailSchema>

/** Apart from the hours: an older app sends those alone, and must not switch the mail off by it. */
export const ReminderMailInputSchema = z.object({ on: z.boolean() }).meta({ id: 'ReminderMailInput' })
export type ReminderMailInput = z.infer<typeof ReminderMailInputSchema>

/**
 * Habits at their own hours. `names`: the notification carries the name of the habit, which can
 * then be read on a locked screen; without it the notification says only that it is time for a habit.
 */
export const HabitRemindersSchema = z.object({ on: z.boolean(), names: z.boolean() }).meta({ id: 'HabitReminders' })
export type HabitReminders = z.infer<typeof HabitRemindersSchema>

/**
 * What the person answered a reminder with, from its buttons. `later`: it comes back in an hour,
 * unless the day of the person is over by then. `quiet`: nothing more of it today. `done`,
 * `minimal` and `skip` are for a habit alone and write its day, but only while it still waits:
 * a notification can be hours old, and its button never undoes what was written in the app since.
 * Answering twice changes nothing.
 */
export const ReminderAnswerInputSchema = z
  .object({
    kind: z.enum([...REMINDERS, 'habit']),
    /** The day the reminder was of. */
    date: LocalDateSchema,
    /** Which habit; only for `habit`. */
    habitId: IdSchema.nullable().default(null),
    answer: z.enum(NOTICE_ACTIONS)
  })
  .refine((input) => (input.kind === 'habit') === (input.habitId !== null), { path: ['habitId'], message: 'A habit needs its id, and nothing else has one' })
  .refine((input) => input.kind === 'habit' || !isHabitAnswer(input.answer), { path: ['answer'], message: 'Only a habit can be ticked off' })
  .meta({ id: 'ReminderAnswerInput' })
export type ReminderAnswerInput = z.infer<typeof ReminderAnswerInputSchema>

export const RemindersSchema = z
  .object({
    /** The key a browser needs to subscribe; null when this server cannot send notifications. */
    publicKey: z.string().nullable(),
    settings: ReminderSettingsSchema,
    habits: HabitRemindersSchema,
    /** How many devices get them. */
    devices: z.number().int(),
    /** Null when this server has no mailbox to send from. */
    mail: orNull(ReminderMailSchema)
  })
  .meta({ id: 'Reminders' })
export type Reminders = z.infer<typeof RemindersSchema>
