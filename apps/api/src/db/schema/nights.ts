/** Nights measured by a strap or a watch, as the phone of the person read them. */
import { date, doublePrecision, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'

export const nights = pgTable(
  'nights',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The person's own day they woke up on. One night a day. */
    localDate: date({ mode: 'string' }).notNull(),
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
    /** The app that measured the night, by the name of its package. */
    source: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow()
  },
  (table) => [primaryKey({ columns: [table.userId, table.localDate] })]
)
