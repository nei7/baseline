/**
 * How a day was spent, as it was recorded: the phone (one row for each day and phone), coding as
 * WakaTime reports it (one row for each day), and the link with WakaTime.
 */
import { boolean, date, foreignKey, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'
import { trackers } from './nights'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

/** An app of a day: what the phone calls it, what the person sees, and the seconds it was in front in each of the 24 hours. */
export interface StoredApp {
  id: string
  name: string
  seconds: number[]
}

export interface StoredName {
  name: string
  seconds: number
}

export const screenDays = pgTable(
  'screen_days',
  {
    userId: owner(),
    /** The person's own day, from midnight. */
    localDate: date({ mode: 'string' }).notNull(),
    trackerId: text().notNull(),
    /** How far into the day the reading goes, in seconds since midnight: 86400 for a day that is over. */
    until: integer().notNull(),
    /** Seconds the phone was unlocked: what the sessions add up to. */
    totalS: integer().notNull(),
    /** How many times it was unlocked in each of the 24 hours. */
    unlocks: jsonb().$type<number[]>().notNull(),
    /** When it was unlocked: [seconds since midnight, seconds], in order. */
    sessions: jsonb().$type<[number, number][]>().notNull(),
    apps: jsonb().$type<StoredApp[]>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.localDate, table.trackerId] }),
    foreignKey({ columns: [table.userId, table.trackerId], foreignColumns: [trackers.userId, trackers.id] }).onDelete('cascade')
  ]
)

export const codingDays = pgTable(
  'coding_days',
  {
    userId: owner(),
    /** The person's own day, from midnight on their clock. */
    localDate: date({ mode: 'string' }).notNull(),
    /** How far into the day the reading goes, in seconds since midnight: 86400 for a day that was over when it was read. */
    until: integer().notNull(),
    /** Seconds of coding, as WakaTime counts them. */
    totalS: integer().notNull(),
    /** When it was: [seconds since midnight, seconds, project], in order. Empty: the hours of a day could not be read, only its total. */
    spans: jsonb().$type<[number, number, string][]>(),
    projects: jsonb().$type<StoredName[]>().notNull(),
    languages: jsonb().$type<StoredName[]>().notNull(),
    editors: jsonb().$type<StoredName[]>().notNull(),
    categories: jsonb().$type<StoredName[]>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.localDate] })]
)

/** The link of a person with WakaTime. Left out of the export of the account: it holds a secret, not the person's data. */
export const codingLinks = pgTable('coding_links', {
  userId: owner().primaryKey(),
  /** The token of the person's WakaTime account, sealed with a key only this server has (src/coding/sealed.ts). */
  token: text().notNull(),
  /** false once WakaTime said that the token may not read the hours of a day. */
  hours: boolean().notNull().default(true),
  /** Why the last reading did not work: one of CODING_PROBLEMS. */
  problem: text(),
  /** When days are read next. */
  nextAt: timestamp({ withTimezone: true }).notNull(),
  /** When they were last read. */
  lastAt: timestamp({ withTimezone: true }),
  /** When the person last asked for a reading themselves. */
  askedAt: timestamp({ withTimezone: true }),
  /** A reading is going on until then, so that two do not run at once. */
  leaseUntil: timestamp({ withTimezone: true }),
  /** The day the next week of the way back ends before: older days are asked about a week at a time. Empty until the first of them, which is the week that ends today. */
  backTo: date({ mode: 'string' }),
  /** WakaTime has nothing older, or does not give it. */
  backDone: boolean().notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt()
})
