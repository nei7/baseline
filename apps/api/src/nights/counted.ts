/**
 * Which night counts on a day measured by several trackers: that of the one the person chose, or
 * else of the one that came first. Where it has no night, the next one's counts. Trackers joined
 * together stand in the place of the one they are joined to, right after it. Everything that
 * reads nights reads them through here, so that the screen and the habits never disagree.
 *
 * Steps and the pulse go by the same order, only the main tracker is chosen for each of them apart.
 */
import type { LocalDate, Signal } from '@baseline/shared'
import { and, asc, eq, gte, lte, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Tx } from '../db/client'
import { nights, trackers } from '../db/schema'

/** The one a tracker is joined to, or the tracker itself. Whatever is put in the order below is joined with it. */
export const leaders = alias(trackers, 'leaders')
export const itsLeader = and(eq(leaders.userId, trackers.userId), eq(leaders.id, sql`coalesce(${trackers.joinedTo}, ${trackers.id})`))

/** Where it is written that a tracker was chosen, for each thing it can measure. */
export const CHOSEN = { sleep: 'chosenAt', steps: 'stepsChosenAt', heart: 'heartChosenAt' } as const satisfies Record<Signal, keyof typeof trackers.$inferSelect>

/** The trackers of a person, the main one for a signal first, and each followed by those joined to it. */
export const mainFirst = (signal: Signal) => [
  sql`${leaders[CHOSEN[signal]]} desc nulls last`,
  asc(leaders.createdAt),
  asc(leaders.id),
  sql`${trackers.joinedTo} asc nulls first`,
  asc(trackers.createdAt),
  asc(trackers.id)
]

export type NightRow = typeof nights.$inferSelect

/** At most one night for each day between two days, in order of day. */
export async function countedNights(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<NightRow[]> {
  const rows = await tx
    .selectDistinctOn([nights.localDate], { night: nights })
    .from(nights)
    .innerJoin(trackers, and(eq(trackers.userId, nights.userId), eq(trackers.id, nights.trackerId)))
    .innerJoin(leaders, itsLeader)
    .where(and(eq(nights.userId, userId), gte(nights.localDate, from), lte(nights.localDate, to)))
    .orderBy(asc(nights.localDate), ...mainFirst('sleep'))
  return rows.map((row) => row.night)
}
