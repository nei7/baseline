/**
 * Which night counts on a day measured by several trackers: that of the one the person chose, or
 * else of the one that came first. Where it has no night, the next one's counts. Everything that
 * reads nights reads them through here, so that the screen and the habits never disagree.
 */
import type { LocalDate } from '@baseline/shared'
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm'
import type { Tx } from '../db/client'
import { nights, trackers } from '../db/schema'

/** The trackers of a person, the main one first. */
export const mainFirst = [sql`${trackers.chosenAt} desc nulls last`, asc(trackers.createdAt), asc(trackers.id)]

export type NightRow = typeof nights.$inferSelect

/** At most one night for each day between two days, in order of day. */
export async function countedNights(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<NightRow[]> {
  const rows = await tx
    .selectDistinctOn([nights.localDate], { night: nights })
    .from(nights)
    .innerJoin(trackers, and(eq(trackers.userId, nights.userId), eq(trackers.id, nights.trackerId)))
    .where(and(eq(nights.userId, userId), gte(nights.localDate, from), lte(nights.localDate, to)))
    .orderBy(asc(nights.localDate), ...mainFirst)
  return rows.map((row) => row.night)
}
