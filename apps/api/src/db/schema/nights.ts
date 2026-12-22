/** Trackers, and the nights measured by them. What else they measure is in signals.ts. */
import { date, doublePrecision, foreignKey, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'

/** What measures a person: a strap or an app their phone reads, the phone itself, or a program with a key of its own. */
export const trackers = pgTable(
  'trackers',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The package of the app on the phone, or a UUID. */
    id: text().notNull(),
    name: text().notNull(),
    /** SHA-256 of the key it sends nights with. null: it has none. */
    keyHash: text().unique(),
    /** When it was last heard of, also with nothing new. */
    syncedAt: timestamp({ withTimezone: true }),
    /** When the person last said that this is the one whose nights count. */
    chosenAt: timestamp({ withTimezone: true }),
    /** The same for steps and for the pulse. */
    stepsChosenAt: timestamp({ withTimezone: true }),
    heartChosenAt: timestamp({ withTimezone: true }),
    /** The tracker it is shown as one with, which is never joined to another itself. null: it stands by itself. */
    joinedTo: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow()
  },
  (table) => [primaryKey({ columns: [table.userId, table.id] }), foreignKey({ columns: [table.userId, table.joinedTo], foreignColumns: [table.userId, table.id] })]
)

export const nights = pgTable(
  'nights',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The person's own day they woke up on. One night a day from each tracker. */
    localDate: date({ mode: 'string' }).notNull(),
    trackerId: text().notNull(),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    endedAt: timestamp({ withTimezone: true }).notNull(),
    /** Minutes asleep, without the breaks. */
    asleepMin: smallint().notNull(),
    /** Minutes of each stage; null when the device does not tell them apart. */
    deepMin: smallint(),
    remMin: smallint(),
    lightMin: smallint(),
    /** Beats a minute. */
    restingHr: doublePrecision(),
    /** RMSSD in milliseconds. */
    hrvMs: doublePrecision(),
    breathsPerMin: doublePrecision(),
    /** What every half a minute of the night was, one letter for each from `startedAt`. null: nobody told. */
    stages: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow()
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.localDate, table.trackerId] }),
    foreignKey({ columns: [table.userId, table.trackerId], foreignColumns: [trackers.userId, trackers.id] }).onDelete('cascade')
  ]
)
