/**
 * What measures the nights of a person. An app the phone reads appears here by itself, with its
 * first nights. Anything else is added by the person and gets a key, with which it can send nights
 * of its own and do nothing more.
 */
import { createHash, randomBytes } from 'node:crypto'
import type { Tracker, TrackerInput, TrackerKey } from '@baseline/shared'
import { and, count, eq, max, sql } from 'drizzle-orm'
import type { Sender } from '../context'
import { type Tx, db } from '../db/client'
import { nights, trackers, users } from '../db/schema'
import { settleAutoHabits } from '../habits/service'
import { ApiError } from '../http/errors'
import { mainFirst } from './counted'

/** It says whose it is, so that one found in a script or in a log is easy to recognise. */
const newKey = (): string => `baseline_${randomBytes(32).toString('base64url')}`
const hashOf = (key: string): string => createHash('sha256').update(key).digest('hex')

const own = (userId: string, id: string) => and(eq(trackers.userId, userId), eq(trackers.id, id))

/**
 * Which night counts depends on all the trackers of a person, so what changes it goes one at a
 * time: two phones sending at once would otherwise settle a habit by nights the other cannot see.
 */
export async function oneAtATime(tx: Tx, userId: string): Promise<void> {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('no key update')
}

/** The main one first, and after it the others in the order in which they stand in for it. */
export async function listTrackers(userId: string, tx: Tx = db): Promise<Tracker[]> {
  const rows = await tx
    .select({ tracker: trackers, nights: count(nights.localDate), lastNight: max(nights.localDate) })
    .from(trackers)
    .leftJoin(nights, and(eq(nights.userId, trackers.userId), eq(nights.trackerId, trackers.id)))
    .where(eq(trackers.userId, userId))
    .groupBy(trackers.userId, trackers.id)
    .orderBy(...mainFirst)
  return rows.map(({ tracker, ...measured }, index) => ({
    id: tracker.id,
    name: tracker.name,
    hasKey: tracker.keyHash !== null,
    ...measured,
    syncedAt: tracker.syncedAt?.toISOString() ?? null,
    main: index === 0
  }))
}

async function withKey(userId: string, id: string, key: string): Promise<TrackerKey> {
  const tracker = (await listTrackers(userId)).find((item) => item.id === id)
  if (!tracker) throw new ApiError(404, 'not_found', 'No tracker with this id.')
  return { tracker, key }
}

export async function addTracker(userId: string, { id, name }: TrackerInput): Promise<TrackerKey> {
  const key = newKey()
  const added = await db
    .insert(trackers)
    .values({ userId, id, name, keyHash: hashOf(key) })
    .onConflictDoNothing({ target: [trackers.userId, trackers.id] })
    .returning({ id: trackers.id })
  // The key is shown only now, so a repeated request cannot be answered with the same body as the first.
  if (added.length === 0) throw new ApiError(409, 'conflict', 'This tracker exists already. If its key was lost, ask for a new one.')
  return withKey(userId, id, key)
}

/** The key before it stops working at once. The nights stay. */
export async function renewKey(userId: string, id: string): Promise<TrackerKey> {
  const key = newKey()
  await db
    .update(trackers)
    .set({ keyHash: hashOf(key) })
    .where(own(userId, id))
  return withKey(userId, id, key)
}

/** Who sends with this key. null when it was never given, was replaced, or went away with its tracker. */
export async function senderWith(key: string): Promise<Sender | null> {
  const [sender] = await db
    .select({ userId: trackers.userId, trackerId: trackers.id })
    .from(trackers)
    .where(eq(trackers.keyHash, hashOf(key)))
  return sender ?? null
}

/** Makes a tracker the main one: its nights count, and those of the others only where it has none. */
export async function chooseTracker(userId: string, id: string, now: Date = new Date()): Promise<Tracker[]> {
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const chosen = await tx.update(trackers).set({ chosenAt: now }).where(own(userId, id)).returning({ id: trackers.id })
    if (chosen.length === 0) throw new ApiError(404, 'not_found', 'No tracker with this id.')
    const measuredTwice = await tx
      .select({ date: nights.localDate })
      .from(nights)
      .where(eq(nights.userId, userId))
      .groupBy(nights.localDate)
      .having(sql`count(*) > 1`)
    for (const { date } of measuredTwice) await settleAutoHabits(userId, date, tx)
    return listTrackers(userId, tx)
  })
}

/** Removes a tracker with its nights and its key. Does nothing when there is none. */
export async function removeTracker(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const measured = await tx
      .select({ date: nights.localDate })
      .from(nights)
      .where(and(eq(nights.userId, userId), eq(nights.trackerId, id)))
    await tx.delete(trackers).where(own(userId, id))
    for (const { date } of measured) await settleAutoHabits(userId, date, tx)
  })
}
