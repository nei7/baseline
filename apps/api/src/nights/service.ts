/**
 * Nights as the trackers send them: one a day from each, by the day the person woke up on. Here
 * they are kept and nothing about them is worked out; which of them counts is in counted.ts.
 */
import type { LocalDate, Night, NightInput, NightsInput, NightsSaved } from '@baseline/shared'
import { and, between, eq, inArray, or } from 'drizzle-orm'
import type { Sender } from '../context'
import { type Tx, db } from '../db/client'
import { nights, trackers } from '../db/schema'
import { assertNotInFuture, settleAutoHabits } from '../habits/service'
import { ApiError } from '../http/errors'
import { type NightRow, countedNights } from './counted'
import { oneAtATime } from './trackers'

const toNight = (row: NightRow): Night => ({
  date: row.localDate,
  tracker: row.trackerId,
  startedAt: row.startedAt.toISOString(),
  endedAt: row.endedAt.toISOString(),
  asleepMin: row.asleepMin,
  deepMin: row.deepMin,
  remMin: row.remMin,
  lightMin: row.lightMin,
  restingHr: row.restingHr,
  hrvMs: row.hrvMs,
  breathsPerMin: row.breathsPerMin,
  updatedAt: row.updatedAt.toISOString()
})

export async function listNights(userId: string, from: LocalDate, to: LocalDate): Promise<Night[]> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  return (await countedNights(db, userId, from, to)).map(toNight)
}

/**
 * What is stored of a night. A number the tracker sent before and now leaves out stays: the apps
 * of straps write the pulse down apart from the sleep, and the phone may be told to hide it.
 */
const measuredIn = (night: NightInput, known: NightRow | undefined) => ({
  startedAt: new Date(night.startedAt),
  endedAt: new Date(night.endedAt),
  asleepMin: night.asleepMin,
  deepMin: night.deepMin,
  remMin: night.remMin,
  lightMin: night.lightMin,
  restingHr: night.restingHr ?? known?.restingHr ?? null,
  hrvMs: night.hrvMs ?? known?.hrvMs ?? null,
  breathsPerMin: night.breathsPerMin ?? known?.breathsPerMin ?? null
})

type Measured = ReturnType<typeof measuredIn>

const sameAs = (known: NightRow, night: Measured): boolean =>
  (Object.keys(night) as (keyof Measured)[]).every((key) => known[key]?.valueOf() === night[key]?.valueOf())

/** Notes that a tracker was heard of, and adds it when it is an app the phone reads for the first time. */
async function heardOf(tx: Tx, { userId, trackerId }: Sender, named: NightsInput['tracker'], now: Date): Promise<string> {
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
  if (!named) throw new ApiError(422, 'validation_error', 'It has to be said which tracker measured the nights.', [{ path: 'tracker', message: 'Needed without a key' }])
  await tx
    .insert(trackers)
    .values({ userId, ...named, syncedAt: now })
    .onConflictDoUpdate({ target: [trackers.userId, trackers.id], set: { name: named.name, syncedAt: now } })
  return named.id
}

/**
 * Takes in what a tracker measured. Sent again it changes nothing, so a tracker may send its last
 * weeks each time and needs to remember nothing. Sleeping earns no points by itself: they are those
 * of a habit the night keeps.
 */
export async function syncNights(sender: Sender, input: NightsInput, now: Date = new Date()): Promise<NightsSaved> {
  const { userId } = sender
  const { complete } = input
  input.nights.forEach((night, index) => assertNotInFuture(night.date, now, `nights.${index}.date`))
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const trackerId = await heardOf(tx, sender, input.tracker, now)
    const mine = and(eq(nights.userId, userId), eq(nights.trackerId, trackerId))
    const sent = input.nights.map((night) => night.date)
    const rows = await tx
      .select()
      .from(nights)
      .where(and(mine, or(inArray(nights.localDate, sent), complete ? between(nights.localDate, complete.from, complete.to) : undefined)))
    const known = new Map(rows.map((row) => [row.localDate, row]))

    const changed: LocalDate[] = []
    for (const night of input.nights) {
      const before = known.get(night.date)
      const measured = measuredIn(night, before)
      if (before && sameAs(before, measured)) continue
      await tx
        .insert(nights)
        .values({ userId, trackerId, localDate: night.date, ...measured })
        .onConflictDoUpdate({ target: [nights.userId, nights.localDate, nights.trackerId], set: measured })
      changed.push(night.date)
    }
    // Every row found was sent just now or lies in the days the list is complete for.
    const removed = [...known.keys()].filter((date) => !sent.includes(date))
    if (removed.length > 0) await tx.delete(nights).where(and(mine, inArray(nights.localDate, removed)))

    for (const date of [...changed, ...removed]) await settleAutoHabits(userId, date, tx)
    return { saved: changed.length, removed: removed.length }
  })
}
