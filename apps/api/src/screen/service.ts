/** The time a phone was in use: what phones send, a row for each day and phone. */
import type { LocalDate, ScreenDayInput, ScreenInput, SignalsSaved } from '@baseline/shared'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '../db/client'
import { type StoredApp, screenDays } from '../db/schema'
import { assertNotInFuture, settleAutoHabits } from '../habits/service'
import { heardOf, oneAtATime } from '../nights/trackers'

/** What is kept of one day of one phone. */
interface Reading {
  until: number
  totalS: number
  unlocks: number[]
  sessions: [number, number][]
  apps: StoredApp[]
}

/** A day as it is kept. Only the apps that were in front at all, and always in the same order: a phone may list them differently each time. */
function readingOf(day: ScreenDayInput): Reading {
  return {
    until: day.until,
    totalS: day.sessions.reduce((sum, session) => sum + session.seconds, 0),
    unlocks: day.unlocks,
    sessions: day.sessions.map(({ at, seconds }) => [at, seconds]),
    apps: day.apps
      .filter((app) => app.seconds.some((seconds) => seconds > 0))
      .map(({ id, name, seconds }) => ({ id, name, seconds }))
      .sort((a, b) => (a.id < b.id ? -1 : 1))
  }
}

/** A reading written out, so that two of them can be compared. */
const written = ({ until, unlocks, sessions, apps }: Reading): string => JSON.stringify([until, unlocks, sessions, apps.map(({ id, name, seconds }) => [id, name, seconds])])

/**
 * Whether a reading takes the place of the one that is kept. A phone forgets what happened after
 * a few days, so a later look at an old day sees less of it than an earlier one did: only a
 * reading that goes at least as far into the day counts, and the same one again is no change.
 */
function replaces(sent: Reading, kept: Reading): boolean {
  const asFar = sent.until > kept.until || (sent.until === kept.until && sent.totalS >= kept.totalS)
  return asFar && written(sent) !== written(kept)
}

/**
 * Takes in what one phone recorded of its own use. Sent again it changes nothing, so a phone may
 * send all the days it remembers each time. The time on the phone earns no points by itself: they
 * are those of a habit it keeps.
 */
export async function syncScreen(userId: string, { tracker, days }: ScreenInput, now: Date = new Date()): Promise<SignalsSaved> {
  days.forEach((day, index) => assertNotInFuture(day.date, now, `days.${index}.date`))
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const trackerId = await heardOf(tx, { userId, trackerId: null }, tracker, now)
    const dates = days.map(({ date }) => date)
    const rows = await tx
      .select()
      .from(screenDays)
      .where(and(eq(screenDays.userId, userId), eq(screenDays.trackerId, trackerId), inArray(screenDays.localDate, dates)))
    const known = new Map(rows.map((row) => [row.localDate, row]))
    const changed: LocalDate[] = []
    for (const day of days) {
      const reading = readingOf(day)
      const kept = known.get(day.date)
      if (kept && !replaces(reading, kept)) continue
      await tx
        .insert(screenDays)
        .values({ userId, trackerId, localDate: day.date, ...reading })
        .onConflictDoUpdate({ target: [screenDays.userId, screenDays.localDate, screenDays.trackerId], set: reading })
      changed.push(day.date)
    }
    // A habit can be kept by the time on the phone, and every row is written by now: a rule that looks at two days sees both.
    for (const date of changed.sort()) await settleAutoHabits(userId, date, tx)
    return { saved: changed.length }
  })
}

/**
 * Removes everything the phones of a person sent of their use, and lets the habits kept by it be
 * counted again without it. The phones stay among the trackers: they may count steps. Resolves to
 * the number of days removed.
 */
export async function forgetScreen(userId: string): Promise<number> {
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const gone = await tx.delete(screenDays).where(eq(screenDays.userId, userId)).returning({ date: screenDays.localDate })
    const days = [...new Set(gone.map(({ date }) => date))].sort()
    for (const date of days) await settleAutoHabits(userId, date, tx)
    return days.length
  })
}
