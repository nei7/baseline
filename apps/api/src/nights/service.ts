/**
 * Nights as the trackers send them: one a day from each, by the day the person woke up on. Here
 * they are kept and nothing about them is worked out; which of them counts is in counted.ts.
 */
import type { LocalDate, Night, NightInput, NightsInput, NightsSaved } from '@baseline/shared'
import { and, between, eq, inArray, or } from 'drizzle-orm'
import type { Sender } from '../context'
import { db } from '../db/client'
import { nights } from '../db/schema'
import { assertNotInFuture } from '../habits/service'
import { settleDay } from '../progress/settle'
import { ApiError } from '../http/errors'
import { type NightRow, countedNights } from './counted'
import { heardOf, oneAtATime } from './trackers'

export const toNight = (row: NightRow): Night => ({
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
 * of straps write the pulse down apart from the sleep, and the phone may be told to hide it. The
 * timeline does not: it is counted from the beginning of the night, and that may be another now.
 */
const measuredIn = (night: NightInput, known: NightRow | undefined) => ({
  startedAt: new Date(night.startedAt),
  endedAt: new Date(night.endedAt),
  asleepMin: night.asleepMin,
  deepMin: night.deepMin,
  remMin: night.remMin,
  lightMin: night.lightMin,
  stages: night.stages,
  restingHr: night.restingHr ?? known?.restingHr ?? null,
  hrvMs: night.hrvMs ?? known?.hrvMs ?? null,
  breathsPerMin: night.breathsPerMin ?? known?.breathsPerMin ?? null
})

type Measured = ReturnType<typeof measuredIn>

const sameAs = (known: NightRow, night: Measured): boolean =>
  (Object.keys(night) as (keyof Measured)[]).every((key) => known[key]?.valueOf() === night[key]?.valueOf())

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

    for (const date of [...changed, ...removed]) await settleDay(userId, date, tx)
    return { saved: changed.length, removed: removed.length }
  })
}
