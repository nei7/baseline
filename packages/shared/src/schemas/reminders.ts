/** Reminders: which, when, and the devices they go to. */
import { z } from 'zod'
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

export const RemindersSchema = z
  .object({
    /** The key a browser needs to subscribe; null when this server cannot send notifications. */
    publicKey: z.string().nullable(),
    settings: ReminderSettingsSchema,
    /** How many devices get them. */
    devices: z.number().int()
  })
  .meta({ id: 'Reminders' })
export type Reminders = z.infer<typeof RemindersSchema>
