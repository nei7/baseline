/** Steps and the pulse measured by straps, watches and the phone: one row for each day and tracker. */
import { date, foreignKey, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { users } from './auth'
import { trackers } from './nights'
import { workouts } from './training'

/** One value for each piece of a day. null: not measured. */
type Values = (number | null)[]

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

export const stepDays = pgTable(
  'step_days',
  {
    userId: owner(),
    /** The person's own day, from midnight. */
    localDate: date({ mode: 'string' }).notNull(),
    trackerId: text().notNull(),
    /** Of each of the 24 hours on the person's clock. */
    steps: jsonb().$type<Values>().notNull(),
    /** Minutes the tracker was on the body in each hour. null: it cannot tell. */
    wornMin: jsonb().$type<Values>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.localDate, table.trackerId] }),
    foreignKey({ columns: [table.userId, table.trackerId], foreignColumns: [trackers.userId, trackers.id] }).onDelete('cascade')
  ]
)

export const heartDays = pgTable(
  'heart_days',
  {
    userId: owner(),
    /** The person's own day, from midnight. */
    localDate: date({ mode: 'string' }).notNull(),
    trackerId: text().notNull(),
    /** The mean pulse of every five minutes, beats a minute. */
    beats: jsonb().$type<Values>().notNull(),
    /** The same, only where the body was still. */
    stillBeats: jsonb().$type<Values>().notNull(),
    /** RMSSD in milliseconds, where the body was still. */
    hrv: jsonb().$type<Values>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.localDate, table.trackerId] }),
    foreignKey({ columns: [table.userId, table.trackerId], foreignColumns: [trackers.userId, trackers.id] }).onDelete('cascade')
  ]
)

export const workoutHearts = pgTable(
  'workout_hearts',
  {
    userId: owner(),
    workoutId: uuid()
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    trackerId: text().notNull(),
    /** When the first of the values begins: the workout may have been moved since. */
    startedAt: timestamp({ withTimezone: true }).notNull(),
    /** The mean pulse of every five seconds. */
    beats: jsonb().$type<Values>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    primaryKey({ columns: [table.workoutId, table.trackerId] }),
    foreignKey({ columns: [table.userId, table.trackerId], foreignColumns: [trackers.userId, trackers.id] }).onDelete('cascade')
  ]
)
