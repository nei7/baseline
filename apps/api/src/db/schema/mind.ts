/** The journal, the answers to questionnaires, and the safety plan. The most private rows of the app. */
import { date, index, jsonb, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import type { SafetyPlanInput } from '@baseline/shared'
import { users } from './auth'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

export const journalEntries = pgTable(
  'journal_entries',
  {
    /** Chosen by the client. */
    id: uuid().primaryKey(),
    userId: owner(),
    /** The person's own day the entry belongs to. */
    localDate: date({ mode: 'string' }).notNull(),
    /** free, morning, evening, three_good_things, thought_record, weekly_review or woop. */
    kind: text().notNull(),
    title: text(),
    body: text().notNull(),
    /** Answers to the questions of the kind, by the key of the question. */
    answers: jsonb().$type<Record<string, string>>().notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId, table.localDate)]
)

/** One set of answers per person, questionnaire and day. The score is never stored: it is worked out when read. */
export const questionnaireResponses = pgTable(
  'questionnaire_responses',
  {
    userId: owner(),
    /** phq9 or gad7. */
    questionnaire: text().notNull(),
    localDate: date({ mode: 'string' }).notNull(),
    answers: smallint().array().notNull(),
    /** The extra question about everyday life, 0 to 3. */
    difficulty: smallint(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.questionnaire, table.localDate] })]
)

export const safetyPlans = pgTable('safety_plans', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  plan: jsonb().$type<SafetyPlanInput>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt()
})
