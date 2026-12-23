/**
 * The record of what connections added and changed. It is what makes a call that arrives twice
 * harmless, what the person reads in the settings, and where a thing waits as it was before a
 * connection changed it, so that they can put it back.
 */
import { type ChangeTarget, type ConnectionChange, newId } from '@baseline/shared'
import { and, desc, eq, isNull } from 'drizzle-orm'
import type { z } from 'zod'
import { derivedId } from '../db/catalog-id'
import { db } from '../db/client'
import { connectionActions } from '../db/schema'
import { ApiError } from '../http/errors'
import type { Call } from './tool'

type Row = typeof connectionActions.$inferSelect

/** A value in one spelling, its keys in order: two things written alike are alike, and the same thing always has the same name. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (typeof value !== 'object' || value === null) return JSON.stringify(value) ?? 'null'
  const fields = Object.entries(value)
    .filter(([, field]) => field !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return `{${fields.map(([key, field]) => `${JSON.stringify(key)}:${canonical(field)}`).join(',')}}`
}

/** The id of one thing done through a connection: the same connection, tool and thing always give the same one. */
export const actionId = ({ caller }: Call, tool: string, what: string): string => derivedId(`connection-action:${caller.connectionId}:${tool}:${what}`)

/** The id of a row an addition makes. */
export const partOf = (id: string) => (index: number | string): string => derivedId(`connection-part:${id}:${index}`)

/**
 * Writes down an addition before it is made. false when exactly this was added before: then
 * nothing is added again (the shopping list adds amounts up).
 */
export async function begin({ caller }: Call, id: string, tool: string, label: string): Promise<boolean> {
  const made = await db
    .insert(connectionActions)
    .values({ id, userId: caller.userId, connectionId: caller.connectionId, kind: 'add', tool, label })
    .onConflictDoNothing({ target: connectionActions.id })
    .returning({ id: connectionActions.id })
  return made.length > 0
}

/** Takes an addition back out of the record, when making it failed: it can be tried again. */
export async function undo(id: string): Promise<void> {
  await db.delete(connectionActions).where(eq(connectionActions.id, id))
}

/** When this was done through the connection, or null when it never was. */
export async function doneAt(id: string): Promise<Date | null> {
  const [row] = await db.select({ createdAt: connectionActions.createdAt }).from(connectionActions).where(eq(connectionActions.id, id))
  return row?.createdAt ?? null
}

/** Writes down something that was done and may be done again, such as a day of a habit: once, with the time of the last. */
export async function note({ caller, now }: Call, id: string, tool: string, label: string): Promise<void> {
  await db
    .insert(connectionActions)
    .values({ id, userId: caller.userId, connectionId: caller.connectionId, kind: 'add', tool, label, createdAt: now })
    .onConflictDoUpdate({ target: connectionActions.id, set: { label, createdAt: now }, setWhere: eq(connectionActions.userId, caller.userId) })
}

// ---- changes ----------------------------------------------------------------------------------

/** One kind of thing a connection can change. `T` holds what it can change of it, and nothing else. */
export interface Target<T> {
  kind: ChangeTarget
  /** What was kept, read back from the record. */
  shape: z.ZodType<T>
  /** The thing as it is now, or null when it is gone or not the person's to change. */
  read: (userId: string, id: string) => Promise<T | null>
  /** Makes the thing this, and leaves the rest of it as it is. */
  write: (userId: string, id: string, value: T, now: Date) => Promise<void>
  /** What the thing is called, for the list the person reads. */
  label: (value: T) => string
}

/**
 * Changes a thing: keeps what it was, then makes it what it is to be, then keeps what that left.
 * "same" when it is that already: nothing is written then, so the same call twice changes once.
 */
export async function change<T>(call: Call, tool: string, target: Target<T>, id: string, before: T, next: T): Promise<'same' | 'changed'> {
  if (canonical(before) === canonical(next)) return 'same'
  const { caller, now } = call
  const actionId = newId()
  await db.insert(connectionActions).values({ id: actionId, userId: caller.userId, connectionId: caller.connectionId, kind: 'edit', tool, label: target.label(next), targetKind: target.kind, targetId: id, before, after: next })
  try {
    await target.write(caller.userId, id, next, now)
  } catch (error) {
    await undo(actionId)
    throw error
  }
  // A service may write a thing down in its own way (words trimmed, a muscle listed once): what it left is what counts.
  const after = await target.read(caller.userId, id)
  if (after === null) return 'changed'
  if (canonical(after) === canonical(before)) {
    await undo(actionId)
    return 'same'
  }
  if (canonical(after) !== canonical(next)) await db.update(connectionActions).set({ after, label: target.label(after) }).where(eq(connectionActions.id, actionId))
  return 'changed'
}

const MAX_CHANGES = 100

const toChange = (row: Row, canRestore: boolean): ConnectionChange => ({
  id: row.id,
  kind: row.kind,
  tool: row.tool,
  label: row.label,
  createdAt: row.createdAt.toISOString(),
  restoredAt: row.restoredAt?.toISOString() ?? null,
  canRestore
})

type Targets = { [K in ChangeTarget]: Target<unknown> }

/** The last change of a thing that was not put back, whichever connection made it. Only that one can be. */
async function lastChangeOf(userId: string, kind: ChangeTarget, id: string): Promise<string | null> {
  const [row] = await db
    .select({ id: connectionActions.id })
    .from(connectionActions)
    .where(and(eq(connectionActions.userId, userId), eq(connectionActions.kind, 'edit'), eq(connectionActions.targetKind, kind), eq(connectionActions.targetId, id), isNull(connectionActions.restoredAt)))
    .orderBy(desc(connectionActions.createdAt), desc(connectionActions.id))
    .limit(1)
  return row?.id ?? null
}

/** Whether what was there before a change can be put back: it is the last one of the thing, and the thing is still as it left it. */
async function restorable(userId: string, row: Row, targets: Targets): Promise<boolean> {
  if (row.kind !== 'edit' || row.restoredAt !== null || row.targetKind === null || row.targetId === null) return false
  if ((await lastChangeOf(userId, row.targetKind, row.targetId)) !== row.id) return false
  const now = await targets[row.targetKind].read(userId, row.targetId)
  return now !== null && canonical(now) === canonical(row.after)
}

/** What a connection added and changed, the latest first, at most a hundred. */
export async function listChanges(userId: string, connectionId: string, targets: Targets): Promise<ConnectionChange[]> {
  const rows = await db
    .select()
    .from(connectionActions)
    .where(and(eq(connectionActions.userId, userId), eq(connectionActions.connectionId, connectionId)))
    .orderBy(desc(connectionActions.createdAt), desc(connectionActions.id))
    .limit(MAX_CHANGES)
  return Promise.all(rows.map(async (row) => toChange(row, await restorable(userId, row, targets))))
}

/**
 * Puts back what was there before a change. Only where nothing happened to the thing since: what
 * the person, or anybody, did to it later is never written over. Asked twice, it is done once.
 */
export async function restoreChange(userId: string, connectionId: string, id: string, targets: Targets, now: Date = new Date()): Promise<ConnectionChange> {
  const mine = and(eq(connectionActions.id, id), eq(connectionActions.userId, userId), eq(connectionActions.connectionId, connectionId))
  const [row] = await db.select().from(connectionActions).where(mine)
  if (!row) throw new ApiError(404, 'not_found', 'No change with this id.')
  if (row.restoredAt !== null) return toChange(row, false)
  if (row.targetKind === null || row.targetId === null || !(await restorable(userId, row, targets))) {
    throw new ApiError(409, 'conflict', 'What was there before cannot be put back: the thing was changed since, or is gone, or this was an addition.')
  }
  const target = targets[row.targetKind]
  const before = target.shape.safeParse(row.before)
  if (!before.success) throw new ApiError(409, 'conflict', 'What was kept of this thing no longer fits it.')
  // Taken first, so that two requests put it back once.
  const [taken] = await db
    .update(connectionActions)
    .set({ restoredAt: now })
    .where(and(mine, isNull(connectionActions.restoredAt)))
    .returning()
  if (!taken) return toChange({ ...row, restoredAt: now }, false)
  try {
    await target.write(userId, row.targetId, before.data, now)
  } catch (error) {
    await db.update(connectionActions).set({ restoredAt: null }).where(mine)
    if (error instanceof ApiError && error.status < 500) throw new ApiError(409, 'conflict', `What was there before cannot be put back: ${error.message}`)
    throw error
  }
  return toChange(taken, false)
}
