/**
 * The review of the week written by itself, for a person who asked for that: on Monday, from the
 * hour they chose on their own clock, about the week that ended. Tuesday makes up for a Monday the
 * server was down. Nothing of this runs for somebody who did not switch it on.
 */
import { type LocalDate, addDays, intoDay, isoWeekday, localDateAt, startOfIsoWeek } from '@baseline/shared'
import { and, eq, isNull, lt, lte, or } from 'drizzle-orm'
import { db } from '../db/client'
import { assistantSettings, assistantSummaries, userProfiles } from '../db/schema'
import { ApiError } from '../http/errors'
import { notify, weekNotice } from '../reminders/service'
import { hasClaude } from './claude'
import { writeWeek } from './week'

/** Longer than a review takes to write: a second server, or the next minute, leaves the person alone meanwhile. */
const LEASE_MS = 10 * 60_000
/** When the model fails, the week is tried again after this long. */
const AGAIN_MS = 60 * 60_000
/** After this many failures in a row the week is left alone; the person can still ask on the page. */
const MOST_TRIES = 3

const MONDAY = 1
const TUESDAY = 2

const clockAt = (now: Date, timeZone: string): string => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(now)

/**
 * The Monday of the week whose review is due for a person at this moment, or null. The day is the
 * person's own: an hour before their day starts still belongs to the day before.
 */
export function weekDue(now: Date, { timeZone, dayStartHour, time }: { timeZone: string, dayStartHour: number, time: string }): LocalDate | null {
  const today = localDateAt(now, timeZone, dayStartHour)
  const weekday = isoWeekday(today)
  const isTime = weekday === TUESDAY || (weekday === MONDAY && intoDay(clockAt(now, timeZone), dayStartHour) >= intoDay(time, dayStartHour))
  return isTime ? addDays(startOfIsoWeek(today), -7) : null
}

/** Why a week was not written, when that is nobody's fault: nothing in it, no consent any more, or the month's budget is spent. */
const isQuiet = (error: unknown): boolean => error instanceof ApiError && (error.status === 409 || error.status === 403 || error.code === 'budget_exceeded')

/** The person asked for the review of this week themselves, after it ended: it is whole, and paid for. */
async function isWritten(userId: string, monday: LocalDate): Promise<boolean> {
  const [row] = await db
    .select({ detail: assistantSummaries.detail })
    .from(assistantSummaries)
    .where(and(eq(assistantSummaries.userId, userId), eq(assistantSummaries.kind, 'week'), eq(assistantSummaries.periodStart, monday)))
  return row?.detail?.facts.over === true
}

/** Writes the review for everybody whose hour has come. Called once a minute; answers with how many were written. */
export async function writeDueWeeks(clock: () => Date = () => new Date()): Promise<number> {
  if (!hasClaude()) return 0
  const now = clock()
  const free = or(isNull(assistantSettings.weeklyLeaseUntil), lte(assistantSettings.weeklyLeaseUntil, now))
  const people = await db
    .select({ settings: assistantSettings, timeZone: userProfiles.timeZone, dayStartHour: userProfiles.dayStartHour })
    .from(assistantSettings)
    .innerJoin(userProfiles, eq(userProfiles.userId, assistantSettings.userId))
    // Without the consent nothing is read, so nothing is tried either.
    .where(and(eq(assistantSettings.weeklyOn, true), eq(assistantSettings.enabled, true), free))
  let written = 0
  for (const { settings, timeZone, dayStartHour } of people) {
    const { userId } = settings
    const monday = weekDue(now, { timeZone, dayStartHour, time: settings.weeklyTime })
    const mine = eq(assistantSettings.userId, userId)
    if (monday === null) {
      // A week that kept failing until its days ran out is left alone, and the next one has all its tries.
      if (settings.weeklyTries > 0) await db.update(assistantSettings).set({ weeklyTries: 0 }).where(mine)
      continue
    }
    if (settings.weeklyDoneFor !== null && settings.weeklyDoneFor >= monday) continue
    // Claimed first, so that two servers never write, and pay for, the same week.
    const [claimed] = await db
      .update(assistantSettings)
      .set({ weeklyLeaseUntil: new Date(clock().getTime() + LEASE_MS) })
      .where(and(mine, eq(assistantSettings.weeklyOn, true), free, or(isNull(assistantSettings.weeklyDoneFor), lt(assistantSettings.weeklyDoneFor, monday))))
      .returning({ tries: assistantSettings.weeklyTries })
    if (!claimed) continue

    let outcome: 'written' | 'quiet' | 'failed' = 'failed'
    try {
      if (await isWritten(userId, monday)) {
        outcome = 'quiet'
      } else {
        await writeWeek(userId, addDays(monday, 6), clock(), true)
        outcome = 'written'
      }
    } catch (error) {
      outcome = isQuiet(error) ? 'quiet' : 'failed'
      // One person's trouble must not keep the others from theirs. Not a word of the week in the log.
      if (!(error instanceof ApiError)) console.error('[weekly] a review failed', error)
    }
    const tries = claimed.tries + 1
    if (outcome === 'failed' && tries < MOST_TRIES) {
      await db
        .update(assistantSettings)
        .set({ weeklyTries: tries, weeklyProblem: 'model', weeklyLeaseUntil: new Date(clock().getTime() + AGAIN_MS) })
        .where(mine)
      continue
    }
    await db
      .update(assistantSettings)
      .set({ weeklyDoneFor: monday, weeklyTries: 0, weeklyProblem: outcome === 'failed' ? 'model' : null, weeklyLeaseUntil: null })
      .where(mine)
    if (outcome !== 'written') continue
    written++
    // The notification says only that it is there.
    await notify(userId, weekNotice(monday)).catch((error: unknown) => console.error('[weekly] a notification failed', error))
  }
  return written
}

/** Looks every minute for whose hour has come, for as long as the server runs. */
export function startWeekly(): () => void {
  if (!hasClaude()) return () => undefined
  let busy = false
  const timer = setInterval(() => {
    if (busy) return
    busy = true
    void writeDueWeeks()
      .catch((error: unknown) => console.error('[weekly] looking failed', error))
      .finally(() => {
        busy = false
      })
  }, 60_000)
  return () => clearInterval(timer)
}
