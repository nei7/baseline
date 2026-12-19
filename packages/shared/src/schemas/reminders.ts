/** Reminders: which, when, and the devices they go to. */
import { z } from 'zod'
import { orNull } from './common'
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

export const RemindersSchema = z
  .object({
    /** The key a browser needs to subscribe; null when this server cannot send notifications. */
    publicKey: z.string().nullable(),
    settings: ReminderSettingsSchema,
    /** How many devices get them. */
    devices: z.number().int(),
    /** Null when this server has no mailbox to send from. */
    mail: orNull(ReminderMailSchema)
  })
  .meta({ id: 'Reminders' })
export type Reminders = z.infer<typeof RemindersSchema>
