/** The nights as a table, for whoever wants to look at them in a spreadsheet or take them elsewhere. */
import { NIGHT_FILE_COLUMNS, spreadsheetText } from '@baseline/shared'
import { and, asc, eq } from 'drizzle-orm'
import { db } from '../db/client'
import { nights, trackers, userProfiles } from '../db/schema'
import { itsLeader, leaders, mainFirst } from './counted'

/**
 * Every night of every tracker, the oldest first. Of a day measured by several all are here, the one
 * that counts before the others: this is what was measured, and nothing is left out of it.
 */
export async function nightsTable(userId: string): Promise<string> {
  const [profile] = await db.select({ timeZone: userProfiles.timeZone }).from(userProfiles).where(eq(userProfiles.userId, userId))
  // "2026-12-17 22:41" on the clock of the person, which every spreadsheet takes for a moment.
  const clock = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: profile?.timeZone ?? 'Europe/Warsaw' })
  const rows = await db
    .select({ night: nights, tracker: trackers.name })
    .from(nights)
    .innerJoin(trackers, and(eq(trackers.userId, nights.userId), eq(trackers.id, nights.trackerId)))
    .innerJoin(leaders, itsLeader)
    .where(eq(nights.userId, userId))
    .orderBy(asc(nights.localDate), ...mainFirst('sleep'))
  return spreadsheetText([
    NIGHT_FILE_COLUMNS,
    ...rows.map(({ night, tracker }) => [
      night.localDate,
      tracker,
      clock.format(night.startedAt),
      clock.format(night.endedAt),
      night.asleepMin,
      night.deepMin,
      night.remMin,
      night.lightMin,
      night.restingHr,
      night.hrvMs,
      night.breathsPerMin
    ])
  ])
}
