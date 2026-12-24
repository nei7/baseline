/** The assistant: consent, conversations as they went to the model, proposals, cost and summaries. */
import { bigint, boolean, date, index, integer, json, jsonb, pgTable, primaryKey, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core'
import type { AssistantAllow, AssistantProposal, PeriodFacts, SummaryText, WeekFacts, WeekText, WeekTimeText } from '@baseline/shared'
import { users } from './auth'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

/** No row: the person was never asked, or said no. The assistant then reads nothing. */
export const assistantSettings = pgTable('assistant_settings', {
  userId: uuid()
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  enabled: boolean().notNull(),
  allow: jsonb().$type<AssistantAllow>().notNull(),
  /** The review of the week written by itself, on Monday from this hour of the person's clock on. */
  weeklyOn: boolean().notNull().default(false),
  weeklyTime: text().notNull().default('08:00'),
  /** Somebody is writing it, or it is not to be tried again before this moment. */
  weeklyLeaseUntil: timestamp({ withTimezone: true }),
  /** The Monday of the last week that is settled: written, or with nothing to write. */
  weeklyDoneFor: date({ mode: 'string' }),
  /** How many times in a row the model failed for the week that is due. */
  weeklyTries: integer().notNull().default(0),
  /** Why the last week was not written: `model`; null when it was. */
  weeklyProblem: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt()
})

export const assistantConversations = pgTable(
  'assistant_conversations',
  {
    /** Chosen by the client. */
    id: uuid().primaryKey(),
    userId: owner(),
    title: text().notNull(),
    /**
     * The fingerprint of the model, the instructions and the tools the conversation began with.
     * The model's reasoning is tied to all three, so a conversation from before a change of any
     * of them is kept to read, not to continue.
     */
    rules: text().notNull(),
    /** Set while an answer is being written; one at a time. */
    runningSince: timestamp({ withTimezone: true }),
    lastMessageAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId, table.lastMessageAt)]
)

/**
 * The conversation exactly as it is sent to the model, one row per message of its API. Rows are
 * only ever added: the model refuses a history that was changed behind its back, and the trigger
 * in the migration refuses the change first. A conversation is removed whole.
 */
export const assistantMessages = pgTable(
  'assistant_messages',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    conversationId: uuid()
      .notNull()
      .references(() => assistantConversations.id, { onDelete: 'cascade' }),
    seq: integer().notNull(),
    /** The id of the question this belongs to: a question, its lookups and its answer share it. */
    turnId: uuid().notNull(),
    /** question, lookup (the model asks for tools), results (what they gave) or answer. */
    kind: text().notNull(),
    /** json, not jsonb: kept to the letter, the order of keys included. */
    content: json().$type<unknown[]>().notNull(),
    stopReason: text(),
    /** The answer came with the numbers to call. */
    crisis: boolean().notNull().default(false),
    createdAt: createdAt()
  },
  (table) => [unique().on(table.conversationId, table.seq)]
)

/** What the assistant proposed. Nothing of it is written anywhere else until the person accepts. */
export const assistantActions = pgTable(
  'assistant_actions',
  {
    /** Follows from the conversation and the tool call that made it. */
    id: uuid().primaryKey(),
    userId: owner(),
    conversationId: uuid()
      .notNull()
      .references(() => assistantConversations.id, { onDelete: 'cascade' }),
    turnId: uuid().notNull(),
    proposal: jsonb().$type<AssistantProposal>().notNull(),
    /** pending, accepted or rejected. */
    status: text().notNull(),
    decidedAt: timestamp({ withTimezone: true }),
    /** When the assistant was told of the decision: with the next question. */
    reportedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.conversationId)]
)

/** What every call to the model cost. Stays when the conversation is removed: the money was spent. */
export const assistantUsage = pgTable(
  'assistant_usage',
  {
    /** The id the API gave the message. */
    messageId: text().primaryKey(),
    userId: owner(),
    /** chat, summary, leaflet, leaflets_auto or recipes. */
    feature: text().notNull(),
    model: text().notNull(),
    inputTokens: integer().notNull(),
    outputTokens: integer().notNull(),
    cacheReadTokens: integer().notNull(),
    cacheWriteTokens: integer().notNull(),
    /** Millionths of a US dollar, at the prices in src/assistant/prices.ts. */
    costMicroUsd: bigint({ mode: 'number' }).notNull(),
    createdAt: createdAt()
  },
  (table) => [index().on(table.userId, table.createdAt)]
)

/** The latest summary of each day and week it was asked for. */
export const assistantSummaries = pgTable(
  'assistant_summaries',
  {
    userId: owner(),
    /** day or week. */
    kind: text().notNull(),
    /** The day, or the Monday of the week. */
    periodStart: date({ mode: 'string' }).notNull(),
    text: jsonb().$type<SummaryText>().notNull(),
    facts: jsonb().$type<PeriodFacts>().notNull(),
    /** The review of a week in full, next to its short form above; null for a day, and for a week from before reviews. Its words have a paragraph about the phone and coding only in a week that has numbers of them. */
    detail: jsonb().$type<{ text: WeekText | WeekTimeText, facts: WeekFacts, crisis: boolean }>(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [primaryKey({ columns: [table.userId, table.kind, table.periodStart] })]
)
