/**
 * Connections of other assistants. The person makes one, says what it may read, add and change,
 * and gets a key for it; an assistant that comes with the key is let into /api/mcp and nowhere else.
 */
import { createHash, randomBytes } from 'node:crypto'
import { CONNECTION_DATA, CONNECTION_KEY_PREFIX, type Connection, type ConnectionAllow, type ConnectionInput, type ConnectionKey, type NewConnection } from '@baseline/shared'
import { and, asc, eq, isNull, lt, or } from 'drizzle-orm'
import { db } from '../db/client'
import { assistantConnections } from '../db/schema'
import { ApiError } from '../http/errors'

type Row = typeof assistantConnections.$inferSelect

const newKey = (): string => `${CONNECTION_KEY_PREFIX}${randomBytes(32).toString('base64url')}`
const hashOf = (key: string): string => createHash('sha256').update(key).digest('hex')

const NOTHING = Object.fromEntries(CONNECTION_DATA.map((part) => [part, false])) as ConnectionAllow

/** A part added to the app later is not covered by an older consent. */
const allowOf = (row: Row): ConnectionAllow => ({ ...NOTHING, ...row.allow })

/**
 * What a connection may read, as it is kept. A page from before a switch existed does not send it:
 * the switch stays where it was, and on a new connection it is off. Measurements of the body went
 * by the switch of sleep and steps then, so such a page still says both with the one it has.
 */
const allowed = (sent: ConnectionInput['allow'], before: ConnectionAllow = NOTHING): ConnectionAllow => ({
  ...sent,
  measurements: sent.measurements ?? sent.body,
  screen: sent.screen ?? before.screen,
  coding: sent.coding ?? before.coding
})

const toConnection = (row: Row): Connection => ({
  id: row.id,
  name: row.name,
  allow: allowOf(row),
  mayWrite: row.mayWrite,
  mayEdit: row.mayEdit,
  usedAt: row.usedAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString()
})

const own = (userId: string, id: string) => and(eq(assistantConnections.userId, userId), eq(assistantConnections.id, id))

export async function listConnections(userId: string): Promise<Connection[]> {
  const rows = await db.select().from(assistantConnections).where(eq(assistantConnections.userId, userId)).orderBy(asc(assistantConnections.createdAt), asc(assistantConnections.id))
  return rows.map(toConnection)
}

export async function addConnection(userId: string, { id, name, allow, mayWrite, mayEdit }: NewConnection): Promise<ConnectionKey> {
  const key = newKey()
  const [row] = await db
    .insert(assistantConnections)
    .values({ id, userId, name, allow: allowed(allow), mayWrite, mayEdit, keyHash: hashOf(key) })
    .onConflictDoNothing({ target: assistantConnections.id }).returning()
  // The key is shown only now, so a repeated request cannot be answered with the same body as the first.
  if (!row) throw new ApiError(409, 'conflict', 'This connection exists already. If its key was lost, ask for a new one.')
  return { connection: toConnection(row), key }
}

/** Changes what a connection is called and what it may do. Its key stays. */
export async function saveConnection(userId: string, id: string, { name, allow, mayWrite, mayEdit }: ConnectionInput): Promise<Connection> {
  const before = await ownConnection(userId, id)
  const [row] = await db
    .update(assistantConnections)
    .set({ name, allow: allowed(allow, before.allow), mayWrite, mayEdit })
    .where(own(userId, id))
    .returning()
  if (!row) throw new ApiError(404, 'not_found', 'No connection with this id.')
  return toConnection(row)
}

/** The key before it stops working at once. What the connection may do stays. */
export async function renewConnectionKey(userId: string, id: string): Promise<ConnectionKey> {
  const key = newKey()
  const [row] = await db
    .update(assistantConnections)
    .set({ keyHash: hashOf(key) })
    .where(own(userId, id))
    .returning()
  if (!row) throw new ApiError(404, 'not_found', 'No connection with this id.')
  return { connection: toConnection(row), key }
}

/** Removes a connection with its key and the list of what it did. What it added and changed stays in the app. Does nothing when there is none. */
export async function removeConnection(userId: string, id: string): Promise<void> {
  await db.delete(assistantConnections).where(own(userId, id))
}

export async function ownConnection(userId: string, id: string): Promise<Connection> {
  const [row] = await db.select().from(assistantConnections).where(own(userId, id))
  if (!row) throw new ApiError(404, 'not_found', 'No connection with this id.')
  return toConnection(row)
}

/** Who comes through a connection, and what they may do there. */
export interface Caller {
  connectionId: string
  userId: string
  allow: ConnectionAllow
  mayWrite: boolean
  mayEdit: boolean
}

const USED_EVERY_MS = 60_000

/**
 * Who comes with this key. null when it was never given, was replaced, or went away with its
 * connection. Notes that it was used, at most once a minute.
 */
export async function callerWith(key: string, now: Date = new Date()): Promise<Caller | null> {
  if (!key.startsWith(CONNECTION_KEY_PREFIX)) return null
  const [row] = await db
    .select()
    .from(assistantConnections)
    .where(eq(assistantConnections.keyHash, hashOf(key)))
  if (!row) return null
  const before = new Date(now.getTime() - USED_EVERY_MS)
  if (row.usedAt === null || row.usedAt < before) {
    await db
      .update(assistantConnections)
      .set({ usedAt: now })
      .where(and(eq(assistantConnections.id, row.id), or(isNull(assistantConnections.usedAt), lt(assistantConnections.usedAt, before))))
  }
  return { connectionId: row.id, userId: row.userId, allow: allowOf(row), mayWrite: row.mayWrite, mayEdit: row.mayEdit }
}
