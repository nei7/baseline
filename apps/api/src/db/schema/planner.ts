/** The planner: tasks and events on the person's own days. */
import { date, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import type { ActivityRating, Repeat } from '@baseline/shared'
import { users } from './auth'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

export const plannerItems = pgTable(
  'planner_items',
  {
    /** Chosen by the client. The next round of a repeating task gets an id worked out from the task and the day. */
    id: uuid().primaryKey(),
    userId: owner(),
    /** task or event. */
    kind: text().notNull(),
    title: text().notNull(),
    notes: text().notNull().default(''),
    /** The person's own day; empty for a task not yet put on a day. */
    localDate: date({ mode: 'string' }),
    /** `HH:MM` of the person's own day. Never an instant: 7:30 stays 7:30 when the clocks change. */
    startTime: text(),
    durationMin: integer(),
    /** low, normal or high. */
    priority: text().notNull(),
    /** low, medium or high; empty when the person did not say. */
    energy: text(),
    repeat: jsonb().$type<Repeat>(),
    /** The first day of a repeating task: the rule counts from it, also after a round was moved. */
    repeatFrom: date({ mode: 'string' }),
    /** The day the rule put this round on; stays when the person moves the round. */
    roundDate: date({ mode: 'string' }),
    /** The first task of a repeating one, on every round made from it. */
    seriesId: uuid(),
    doneAt: timestamp({ withTimezone: true }),
    /** The person's own day the task was done on. */
    doneDate: date({ mode: 'string' }),
    /** Ratings of a task planned as an activity; empty for any other. */
    activity: jsonb().$type<ActivityRating>(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index().on(table.userId, table.localDate),
    index().on(table.userId, table.doneDate),
    // Open tasks are asked for on every load, whatever their day.
    index('planner_items_open_tasks')
      .on(table.userId)
      .where(sql`${table.kind} = 'task' and ${table.doneAt} is null and ${table.deletedAt} is null`)
  ]
)
