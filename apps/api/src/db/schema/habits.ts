/** Habits with their schedule history and daily logs, the daily check-in, and the mode of a day. */
import { boolean, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import type { HabitAuto, HabitCount, HabitRule, HabitSchedule } from '@baseline/shared'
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
    /**
     * The rule in force now as an app from before rules reads it (a finished workout, enough sleep,
     * a journal entry); empty when the habit has no rule or the rule says more than that. The rule
     * itself is kept with the schedule, day by day.
     */
    auto: jsonb().$type<HabitAuto>(),
    /** The hour of the person's own day to be reminded at, `HH:MM`. */
    time: text(),
    /**
     * When the days lived before the habit had counts were counted by its rule (src/habits/backfill.ts).
     * Empty until then: a habit that kept itself before rules were stored has its history counted once.
     */
    countedAt: timestamp({ withTimezone: true }),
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
 * The schedule, the targets and the rule of a habit, each with the day it came into force. A change
 * adds a row instead of replacing one, so a day already lived is always graded by the rules it was
 * lived under.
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
    /** What keeps the habit by itself; empty for a habit ticked by hand. */
    rule: jsonb().$type<HabitRule>(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [unique('habit_schedules_habit_id_effective_from_unique').on(table.habitId, table.effectiveFrom)]
)

/**
 * What the rule of a habit counted for a day, written whenever something it counts changes. The
 * log of the day is read from here unless the person logged the day by hand.
 */
export const habitCounts = pgTable(
  'habit_counts',
  {
    habitId: uuid()
      .notNull()
      .references(() => habits.id, { onDelete: 'cascade' }),
    localDate: date({ mode: 'string' }).notNull(),
    userId: owner(),
    /** done, minimal, partial or missed. Empty: the day has a number and nothing to say of it yet. */
    status: text(),
    /** What the one condition of the rule counted. Empty with several conditions, or with nothing to go by. */
    value: doublePrecision(),
    /** The numbers will not change any more. */
    final: boolean().notNull(),
    /** What each condition counted, in the order of the rule. */
    parts: jsonb().$type<HabitCount[]>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.habitId, table.localDate] }), index().on(table.userId, table.localDate)]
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
