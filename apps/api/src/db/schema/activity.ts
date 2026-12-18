/**
 * The activity ledger. Every module records here what the person did (finished a workout, ticked
 * a habit, wrote an entry); experience points, levels and achievements are all read from it.
 *
 * A row is identified by what it is about: (user, type, subject). Recording the same fact twice,
 * as a repeated request or an offline replay would, writes it once.
 */
import { date, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'

export const activityEvents = pgTable(
  'activity_events',
  {
    id: uuid().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** A key of ACTIVITY_RULES in @baseline/shared, or one it used to have: points once earned stay. */
    type: text().notNull(),
    /** What the event is about, for example a workout id or `habitId:2026-12-16`. */
    subject: text().notNull(),
    area: text().notNull(),
    /** Points granted. 0 when the daily cap for this type was already reached. */
    xp: integer().notNull(),
    /** The person's own day the event counts towards. */
    localDate: date({ mode: 'string' }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow()
  },
  (table) => [uniqueIndex().on(table.userId, table.type, table.subject), index().on(table.userId, table.localDate)]
)
