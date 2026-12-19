/** The journal: the most private rows of the app. Below it, two tables of parts the app no longer has. */
import { date, index, jsonb, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core'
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

// Nothing reads or writes the two tables below any more. They stay here because what people wrote
// in them is still theirs: it goes into the export of their data and away with the account (see
// account/data.ts, which goes by this schema). Taking a table out of this file makes the next
// migration drop it with every row, so that is a decision of its own.

/** Answers to the PHQ-9 and GAD-7 questionnaires, from when the app had them. */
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

/** Safety plans, from when the app had them. */
export const safetyPlans = pgTable('safety_plans', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  plan: jsonb().$type<Record<string, unknown>>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt()
})
