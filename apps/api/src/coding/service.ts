/** The link of a person with WakaTime, and the days read through it. */
import { type CodingLink, addDays, localDateAt } from '@baseline/shared'
import { and, count, eq, gt, isNull, lte, max, min, or } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { codingDays, codingLinks } from '../db/schema'
import { ApiError } from '../http/errors'
import { oneAtATime } from '../nights/trackers'
import { dayClock, timeZoneOf } from './clock'
import { keepDays, readAt, settleCoding } from './days'
import { seal, unseal } from './sealed'
import { problemOf, readNow, wakeCoding } from './sync'
import { askDays, askHours } from './wakatime'

/** The days WakaTime is asked about before a token is kept: enough to show something at once, and no more than the least of its plans shows. */
const FIRST_DAYS = 7
/** How often a person may ask for a reading themselves. */
const ASK_EVERY_MS = 60_000

/** The link as it stands. The days are those with any coding: a day read as empty is nothing to count. */
async function standing(tx: Tx, userId: string): Promise<CodingLink> {
  const [link] = await tx.select().from(codingLinks).where(eq(codingLinks.userId, userId))
  const [coded] = await tx
    .select({ days: count(), firstDay: min(codingDays.localDate), lastDay: max(codingDays.localDate) })
    .from(codingDays)
    .where(and(eq(codingDays.userId, userId), gt(codingDays.totalS, 0)))
  return {
    linked: link !== undefined,
    hours: link?.hours ?? true,
    // A token sealed with a secret this server no longer has cannot be sent: the person pastes theirs again.
    problem: link === undefined ? null : unseal(link.token) === null ? 'token' : link.problem,
    lastAt: link?.lastAt?.toISOString() ?? null,
    days: coded?.days ?? 0,
    firstDay: coded?.firstDay ?? null,
    lastDay: coded?.lastDay ?? null
  }
}

export async function getCodingLink(userId: string): Promise<CodingLink> {
  return standing(db, userId)
}

/**
 * Links WakaTime, or replaces the token of a link. WakaTime is asked about the last days first: a
 * token it does not take never reaches the database, and a link that was there stays as it was.
 * The days of that answer are kept at once, today with its hours. The hours of the other days and
 * the days before them are left to the reading that follows, which nobody waits for.
 */
export async function linkCoding(userId: string, token: string, now: Date = new Date()): Promise<CodingLink> {
  const timeZone = await timeZoneOf(userId)
  const { date: today, at: passed } = dayClock(timeZone)(now.getTime())
  let totals = await askDays(token, addDays(today, 1 - FIRST_DAYS), today, timeZone)
  // An account that is not given a whole week: today alone tells whether the token is taken.
  if (!totals.ok && totals.why === 'refused') totals = await askDays(token, today, today, timeZone)
  if (!totals.ok) return { ...(await standing(db, userId)), problem: problemOf(totals.why) }
  // The hours of one day tell whether the token may read them at all. Only a plain no settles it: anything else is left to the reading that follows.
  const hours = await askHours(token, today, timeZone)
  const days = totals.value.map((day) => ({ ...readAt(day, today, passed), ...(hours.ok && day.date === today && { spans: hours.value }) }))
  const link = await db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const fresh = {
      token: seal(token),
      hours: hours.ok || hours.why !== 'rights',
      problem: null,
      nextAt: now,
      lastAt: now,
      // A reading that is going on with the token from before loses the link here, and writes nothing more.
      leaseUntil: null,
      // The way back begins with the week that was just read, for the hours of its days, also for a token that reaches further than the one before it.
      backTo: addDays(today, 1),
      backDone: false
    }
    const [kept] = await tx
      .insert(codingLinks)
      .values({ userId, createdAt: now, ...fresh })
      .onConflictDoUpdate({ target: codingLinks.userId, set: fresh })
      .returning({ since: codingLinks.createdAt })
    await keepDays(tx, userId, days, today, localDateAt(kept?.since ?? now, timeZone))
    return standing(tx, userId)
  })
  wakeCoding()
  return link
}

/** Forgets the token. With the days: removes them as well, and settles the habits they kept. Done twice it changes nothing. */
export async function unlinkCoding(userId: string, withDays: boolean): Promise<CodingLink> {
  const today = localDateAt(new Date(), await timeZoneOf(userId))
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    // A reading that is going on loses the link here, and writes nothing more.
    await tx.delete(codingLinks).where(eq(codingLinks.userId, userId))
    if (withDays) {
      const gone = await tx.delete(codingDays).where(eq(codingDays.userId, userId)).returning({ date: codingDays.localDate })
      await settleCoding(
        tx,
        userId,
        gone.map(({ date }) => date),
        today
      )
    }
    return standing(tx, userId)
  })
}

/** Reads today and yesterday now, at the person's asking. */
export async function refreshCoding(userId: string, now: Date = new Date()): Promise<CodingLink> {
  const [asked] = await db
    .update(codingLinks)
    .set({ askedAt: now })
    .where(and(eq(codingLinks.userId, userId), or(isNull(codingLinks.askedAt), lte(codingLinks.askedAt, new Date(now.getTime() - ASK_EVERY_MS)))))
    .returning({ userId: codingLinks.userId })
  if (!asked) {
    const link = await standing(db, userId)
    if (link.linked) throw new ApiError(429, 'rate_limited', 'Days were read a moment ago. Ask again in a minute.')
    return link
  }
  await readNow(userId, now)
  return standing(db, userId)
}
