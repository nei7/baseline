/** Habits with their schedule history and daily logs, the daily check-in, and the mode of a day. */
import { date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import type { HabitAuto, HabitSchedule } from '@baseline/shared'
import { users } from './auth'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

export const habits = pgTable(
  'habits',
  {
    /** Chosen by the client. */
    id: uuid().primaryKey(),
    userId: owner(),
    name: text().notNull(),
    /** boolean, quantity, duration or limit. Never changes: the logs would lose their meaning. */
    kind: text().notNull(),
    area: text().notNull(),
    unit: text(),
    cue: text(),
    minimalLabel: text(),
    templateId: text(),
    /** What keeps the habit by itself (a finished workout, enough sleep); empty for a habit ticked by hand. */
    auto: jsonb().$type<HabitAuto>(),
    /** The hour of the person's own day to be reminded at, `HH:MM`. */
    time: text(),
    /** The first day the habit is graded for. */
    startDate: date({ mode: 'string' }).notNull(),
    position: integer().notNull().default(0),
    archivedAt: timestamp({ withTimezone: true }),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId, table.position)]
)

/**
 * The schedule and targets of a habit, each with the day it came into force. A change adds a row
 * instead of replacing one, so a day already lived is always graded by the rules it was lived under.
 */
export const habitSchedules = pgTable(
  'habit_schedules',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    habitId: uuid()
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    effectiveFrom: date({ mode: 'string' }).notNull(),
    schedule: jsonb().$type<HabitSchedule>().notNull(),
    target: doublePrecision(),
    minimalTarget: doublePrecision(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [unique('habit_schedules_habit_id_effective_from_unique').on(table.habitId, table.effectiveFrom)]
)

/** One row per habit per day. The key is the natural one, so two devices write the same row. */
export const habitLogs = pgTable(
  'habit_logs',
  {
    habitId: uuid()
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    localDate: date({ mode: 'string' }).notNull(),
    userId: owner(),
    /** done, minimal, partial, missed or skipped: worked out by the server from `value`. */
    status: text().notNull(),
    value: doublePrecision(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.habitId, table.localDate] }), index().on(table.userId, table.localDate)]
)

export const checkins = pgTable(
  'checkins',
  {
    userId: owner(),
    localDate: date({ mode: 'string' }).notNull(),
    mood: smallint().notNull(),
    energy: smallint(),
    stress: smallint(),
    sleepHours: doublePrecision(),
    sleepQuality: smallint(),
    tags: text().array().notNull().default([]),
    note: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.localDate] })]
)

/** Days the person marked as hard. A day without a row is a normal day. */
export const dayFlags = pgTable(
  'day_flags',
  {
    userId: owner(),
    localDate: date({ mode: 'string' }).notNull(),
    mode: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.localDate] })]
)
