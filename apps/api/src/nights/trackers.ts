/**
 * What measures a person. An app the phone reads appears here by itself, with the first things it
 * measured, and so do a strap and the phone. Anything else is added by the person and gets a key, with which it can send nights
 * of its own and do nothing more.
 */
import { createHash, randomBytes } from 'node:crypto'
import { PHONE_STEPS, SIGNALS, type Signal, type Tracker, type TrackerInput, type TrackerKey } from '@baseline/shared'
import { and, count, eq, max, or, sql } from 'drizzle-orm'
import type { Sender } from '../context'
import { type Tx, db } from '../db/client'
import { heartDays, nights, screenDays, stepDays, trackers, users, workoutHearts } from '../db/schema'
import { settleHabits } from '../habits/service'
import { settleDays } from '../progress/settle'
import { ApiError } from '../http/errors'
import { CHOSEN, itsLeader, leaders, mainFirst } from './counted'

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

/** Notes that a tracker was heard of, and adds it when the phone reads it for the first time. */
export async function heardOf(tx: Tx, { userId, trackerId }: Sender, named: TrackerInput | null | undefined, now: Date): Promise<string> {
  if (trackerId !== null) {
    if (named) throw new ApiError(422, 'validation_error', 'A key belongs to one tracker.', [{ path: 'tracker', message: 'Leave it out when you send a key' }])
    const [own] = await tx
      .update(trackers)
      .set({ syncedAt: now })
      .where(and(eq(trackers.userId, userId), eq(trackers.id, trackerId)))
      .returning({ id: trackers.id })
    // Removed in the moment since its key was checked.
    if (!own) throw new ApiError(401, 'unauthorized', 'This tracker was removed.')
    return own.id
  }
  if (!named) throw new ApiError(422, 'validation_error', 'It has to be said which tracker measured it.', [{ path: 'tracker', message: 'Needed without a key' }])
  await tx
    .insert(trackers)
    .values({ userId, ...named, syncedAt: now })
    .onConflictDoUpdate({ target: [trackers.userId, trackers.id], set: { name: named.name, syncedAt: now } })
  return named.id
}

type Group = { leader: typeof trackers.$inferSelect, members: { id: string, knows: Signal[] }[] }

/** The main tracker for a signal: of those that stand by themselves the first that measured it, or has one joined to it that did. */
function mainFor(groups: readonly Group[], signal: Signal): string | undefined {
  const chosen = ({ leader }: Group) => leader[CHOSEN[signal]]?.getTime() ?? -Infinity
  return groups.filter(({ members }) => members.some(({ knows }) => knows.includes(signal))).sort((a, b) => (chosen(b) === chosen(a) ? 0 : chosen(b) - chosen(a)))[0]?.leader.id
}

/**
 * The main one first, and after it the others in the order in which they stand in for it: first those
 * joined to it. The order is that of sleep. A phone that only counts steps does not stand in front
 * of a strap because it was here before it. What only says how long a phone was in use is not
 * listed at all: that is none of the three things this list is about.
 */
export async function listTrackers(userId: string, tx: Tx = db): Promise<Tracker[]> {
  const has = (table: typeof stepDays | typeof heartDays | typeof workoutHearts | typeof screenDays) =>
    sql<boolean>`exists(select 1 from ${table} where ${table.userId} = ${trackers.userId} and ${table.trackerId} = ${trackers.id})`
  const rows = await tx
    .select({ tracker: trackers, leader: leaders, nights: count(nights.localDate), lastNight: max(nights.localDate), steps: has(stepDays), heartDay: has(heartDays), heartWorkout: has(workoutHearts), screen: has(screenDays) })
    .from(trackers)
    .innerJoin(leaders, itsLeader)
    .leftJoin(nights, and(eq(nights.userId, trackers.userId), eq(nights.trackerId, trackers.id)))
    .where(eq(trackers.userId, userId))
    .groupBy(trackers.userId, trackers.id, leaders.userId, leaders.id)
    .orderBy(...mainFirst('sleep'))
  const items = rows
    .map(({ tracker, leader, ...found }) => {
      const measures = SIGNALS.filter((signal) => ({ sleep: found.nights > 0, steps: found.steps, heart: found.heartDay || found.heartWorkout })[signal])
      // Nothing came from it yet, so nights may still come. Not so of a phone as itself, which never measures sleep, nor of what says how long a phone was in use.
      const silent = measures.length === 0 && !found.screen && !tracker.id.startsWith(PHONE_STEPS)
      return { tracker, leader, nights: found.nights, lastNight: found.lastNight, measures, silent }
    })
    // Left out: what sends only the time a phone was in use, and the phone that sent it once and nothing since it was forgotten.
    .filter(({ tracker, measures, silent }) => measures.length > 0 || silent || tracker.keyHash !== null)

  const groups = new Map<string, Group>()
  for (const { tracker, leader, measures, silent } of items) {
    const group = groups.get(leader.id) ?? { leader, members: [] }
    groups.set(leader.id, group)
    // Only one that measures something else and no nights is left out. One with a key was added to send them, and one that was chosen is what the person said.
    const sleeps = silent || measures.includes('sleep') || tracker.keyHash !== null || leader.chosenAt !== null
    group.members.push({ id: tracker.id, knows: SIGNALS.filter((signal) => (signal === 'sleep' ? sleeps : measures.includes(signal))) })
  }
  const all = [...groups.values()]
  const main = { sleep: mainFor(all, 'sleep') ?? all[0]?.leader.id, steps: mainFor(all, 'steps'), heart: mainFor(all, 'heart') }
  return [...items.filter(({ leader }) => leader.id === main.sleep), ...items.filter(({ leader }) => leader.id !== main.sleep)].map(({ tracker, measures, ...measured }) => ({
    id: tracker.id,
    name: tracker.name,
    hasKey: tracker.keyHash !== null,
    nights: measured.nights,
    lastNight: measured.lastNight,
    syncedAt: tracker.syncedAt?.toISOString() ?? null,
    main: tracker.id === main.sleep,
    measures,
    mainFor: SIGNALS.filter((signal) => tracker.id === main[signal]),
    joinedTo: tracker.joinedTo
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

/** Settles the days on which another night may count now that the order of the trackers is different. */
async function settleMeasuredTwice(tx: Tx, userId: string): Promise<void> {
  const measuredTwice = await tx
    .select({ date: nights.localDate })
    .from(nights)
    .where(eq(nights.userId, userId))
    .groupBy(nights.localDate)
    .having(sql`count(*) > 1`)
  await settleDays(
    userId,
    measuredTwice.map(({ date }) => date),
    tx
  )
}

/** The tracker a tracker is shown as: the one it is joined to, or itself. */
async function leaderOf(tx: Tx, userId: string, id: string): Promise<string> {
  const [tracker] = await tx.select({ joinedTo: trackers.joinedTo }).from(trackers).where(own(userId, id))
  if (!tracker) throw new ApiError(404, 'not_found', 'No tracker with this id.')
  return tracker.joinedTo ?? id
}

/**
 * Makes a tracker the main one for a signal: what it measured counts, and what the others did only
 * where it has nothing. One that is joined to another brings that one along, because they go as one.
 */
export async function chooseTracker(userId: string, id: string, signal: Signal = 'sleep', now: Date = new Date()): Promise<Tracker[]> {
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const chosen = await leaderOf(tx, userId, id)
    await tx.update(trackers).set({ [CHOSEN[signal]]: now }).where(own(userId, chosen))
    if (signal === 'sleep') await settleMeasuredTwice(tx, userId)
    return listTrackers(userId, tx)
  })
}

/**
 * Joins a tracker to another, with those joined to it, or takes it apart when `to` is null. Every
 * night stays that of the tracker which measured it, so nothing is lost either way. Done twice it
 * changes nothing.
 */
export async function joinTracker(userId: string, id: string, to: string | null): Promise<Tracker[]> {
  if (id === to) throw new ApiError(422, 'validation_error', 'A tracker cannot be joined to itself.', [{ path: 'to', message: 'The same tracker' }])
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    await leaderOf(tx, userId, id)
    const leader = to === null ? null : await leaderOf(tx, userId, to)
    // Joined to one that is joined to it, it is where it should be.
    if (leader !== id) {
      const moved = leader === null ? eq(trackers.id, id) : or(eq(trackers.id, id), eq(trackers.joinedTo, id))
      await tx
        .update(trackers)
        .set({ joinedTo: leader })
        .where(and(eq(trackers.userId, userId), moved))
      await settleMeasuredTwice(tx, userId)
    }
    return listTrackers(userId, tx)
  })
}

/** Removes a tracker with all it measured and its key. Those joined to it stay, by themselves. Does nothing when there is none. */
export async function removeTracker(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const measured = await tx
      .select({ date: nights.localDate })
      .from(nights)
      .where(and(eq(nights.userId, userId), eq(nights.trackerId, id)))
    const walked = await tx
      .select({ date: stepDays.localDate })
      .from(stepDays)
      .where(and(eq(stepDays.userId, userId), eq(stepDays.trackerId, id)))
    const used = await tx
      .select({ date: screenDays.localDate })
      .from(screenDays)
      .where(and(eq(screenDays.userId, userId), eq(screenDays.trackerId, id)))
    await tx
      .update(trackers)
      .set({ joinedTo: null })
      .where(and(eq(trackers.userId, userId), eq(trackers.joinedTo, id)))
    await tx.delete(trackers).where(own(userId, id))
    await settleDays(
      userId,
      measured.map(({ date }) => date),
      tx
    )
    // Its steps and the time on its phone went with it: the habits that count them are counted again without them.
    await settleHabits(
      userId,
      [...walked, ...used].map(({ date }) => date),
      tx
    )
    await settleMeasuredTwice(tx, userId)
  })
}
