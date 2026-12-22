/** What the app keeps about a person besides their login: the profile and the invitations they sent. */
import { date, index, pgTable, real, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'

export const userProfiles = pgTable('user_profiles', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text().notNull(),
  locale: text().notNull(),
  timeZone: text().notNull(),
  /** The hour a new day starts at for this person (0-6). */
  dayStartHour: smallint().notNull().default(0),
  sex: text(),
  birthDate: date({ mode: 'string' }),
  heightCm: real(),
  /** The highest pulse the person knows of themselves, in beats a minute. null: worked out from their age. */
  maxHeartRate: smallint(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow()
})

export const invites = pgTable(
  'invites',
  {
    id: uuid().primaryKey(),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** SHA-256 of the token. The token itself is shown once, to its creator, and never stored. */
    tokenHash: text().notNull().unique('invites_token_hash_unique'),
    /** If set, only this address can register with the invitation. */
    email: text(),
    note: text(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    usedAt: timestamp({ withTimezone: true }),
    usedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow()
  },
  (table) => [index().on(table.userId, table.createdAt)]
)
