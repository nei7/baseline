/** Other assistants the person connected: their keys and switches, and what they added and changed. */
import { boolean, index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import type { ChangeKind, ChangeTarget, ConnectionAllow } from '@baseline/shared'
import { users } from './auth'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

/** One assistant somewhere else, let in with a key of its own. */
export const assistantConnections = pgTable(
  'assistant_connections',
  {
    /** Chosen by the client. */
    id: uuid().primaryKey(),
    userId: owner(),
    name: text().notNull(),
    /** SHA-256 of the key. The key itself is shown once and kept nowhere. */
    keyHash: text().notNull().unique(),
    /** The parts it may read. A part added to the app later is not in an older row, and so is off. */
    allow: jsonb().$type<ConnectionAllow>().notNull(),
    /** Whether it may add new things and tick off, in the parts it may read. */
    mayWrite: boolean().notNull().default(false),
    /** Whether it may change what is there, in the parts it may read. */
    mayEdit: boolean().notNull().default(false),
    /** When an assistant last came with the key; written at most once a minute. */
    usedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow()
  },
  (table) => [index().on(table.userId)]
)

/**
 * What a connection added or changed. The row is written before the thing itself, so the same call
 * arriving twice adds nothing twice; of a change it keeps what was there, so the person can put it back.
 * What the assistant sent is not kept: a journal entry or a note would be here a second time, and
 * would stay when the person removes it.
 */
export const connectionActions = pgTable(
  'connection_actions',
  {
    /** Of an addition: follows from the connection, the tool, what was added and the person's day. */
    id: uuid().primaryKey(),
    userId: owner(),
    connectionId: uuid()
      .notNull()
      .references(() => assistantConnections.id, { onDelete: 'cascade' }),
    kind: text().$type<ChangeKind>().notNull(),
    /** The tool that was called. */
    tool: text().notNull(),
    /** The name of the thing, or of the things, for the list the person reads. Empty when the tool says it all. */
    label: text().notNull(),
    /** Of a change: what was changed, */
    targetKind: text().$type<ChangeTarget>(),
    targetId: uuid(),
    /** what it was before, and what the change left. Both hold only what a connection can change. */
    before: jsonb(),
    after: jsonb(),
    /** When the person put back what was there before. */
    restoredAt: timestamp({ withTimezone: true }),
    createdAt: createdAt()
  },
  (table) => [index().on(table.connectionId, table.createdAt), index().on(table.userId, table.targetKind, table.targetId)]
)
