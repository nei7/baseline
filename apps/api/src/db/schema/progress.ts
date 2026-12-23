/** Challenges of the week, goals with a number, aims of days and weeks, and reminders. Levels and achievements need no tables: they are read from the ledger. */
import { boolean, date, doublePrecision, index, integer, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'
import { exercises } from './training'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

/** Written when the week is first looked at: something logged late for an earlier week must not move the target. */
export const weeklyChallenges = pgTable(
  'weekly_challenges',
  {
    userId: owner(),
    /** The Monday. */
    weekStart: date({ mode: 'string' }).notNull(),
    /** A key of CHALLENGE_RULES in @baseline/shared. */
    key: text().notNull(),
    /** The order on the screen. */
    position: integer().notNull(),
    target: integer().notNull(),
    createdAt: createdAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.weekStart, table.key] })]
)

export const goals = pgTable(
  'goals',
  {
    /** Chosen by the client. */
    id: uuid().primaryKey(),
    userId: owner(),
    /** weight or lift. */
    kind: text().notNull(),
    exerciseId: uuid().references(() => exercises.id, { onDelete: 'cascade' }),
    /** Where it began; stays when the target is changed. */
    startKg: doublePrecision().notNull(),
    startDate: date({ mode: 'string' }).notNull(),
    targetKg: doublePrecision().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId)]
)

/**
 * What a person set for their days and weeks (domain/aims.ts of the shared package). A row holds from
 * its day until the next one of the same kind, so the days before a change stay as they were lived.
 * Whether an aim was met is not kept: it is read from what is recorded, and its points are in the ledger.
 */
export const aims = pgTable(
  'aims',
  {
    userId: owner(),
    /** A key of AIM_RULES in @baseline/shared. */
    kind: text().notNull(),
    effectiveFrom: date({ mode: 'string' }).notNull(),
    /** false: put away from that day on. */
    active: boolean().notNull(),
    /** The number of the aim, in its own unit. null for the two that go by the target of the food diary. */
    amount: doublePrecision(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind, table.effectiveFrom] })]
)

/** `HH:MM` of the person's own day for each reminder, empty for none. */
export const reminderSettings = pgTable('reminder_settings', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  plan: text(),
  workout: text(),
  checkin: text(),
  /** Also by e-mail, to the address of the account. */
  mail: boolean().notNull().default(false),
  /** Habits at their own hours, and whether the notification names the habit. */
  habits: boolean().notNull().default(false),
  names: boolean().notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt()
})

/** Browsers that agreed to show notifications. One belongs to the person who subscribed on it last. */
export const pushDevices = pgTable(
  'push_devices',
  {
    /** The address at the push service: unique to the browser, and all that is needed to reach it. */
    endpoint: text().primaryKey(),
    userId: owner(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    createdAt: createdAt()
  },
  (table) => [index().on(table.userId)]
)

/**
 * One row per reminder and day: written before it is sent, so it goes out once at the most. A habit
 * has a row of its own, under `habit:<id>`.
 */
export const remindersSent = pgTable(
  'reminders_sent',
  {
    userId: owner(),
    kind: text().notNull(),
    localDate: date({ mode: 'string' }).notNull(),
    /** Put off by the person until then; emptied when it goes out again. */
    againAt: timestamp({ withTimezone: true }),
    createdAt: createdAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind, table.localDate] })]
)
