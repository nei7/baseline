/** Reading and writing the activity ledger, and the levels computed from it. */
import { ACTIVITY_RULES, AREAS, type ActivityRule, type ActivityType, type Area, type Progress, levelProgress, newId } from '@baseline/shared'
import { and, eq, gt, sql } from 'drizzle-orm'
import { db, type Tx } from '../db/client'
import { activityEvents } from '../db/schema'

export interface Activity {
  type: ActivityType
  /** What the event is about; together with the type it identifies the fact. */
  subject: string
  /** The person's own day the event counts towards. */
  localDate: string
  /** Needed for events whose rule leaves the area open (a habit carries its own). */
  area?: Area
}

export interface RecordedActivity {
  /** false when this fact was already in the ledger. */
  recorded: boolean
  xp: number
  area: Area
}

/**
 * Writes a fact to the ledger once. Calling it again with the same type and subject changes
 * nothing, so handlers can call it on every request, including repeated and replayed ones.
 */
export async function recordActivity(userId: string, activity: Activity, tx: Tx = db): Promise<RecordedActivity> {
  const rule: ActivityRule = ACTIVITY_RULES[activity.type]
  const area = rule.area ?? activity.area
  if (area === undefined) throw new Error(`Activity ${activity.type} needs an area`)
  let xp: number = rule.xp
  if (rule.dailyCap !== null) {
    const earning = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(activityEvents)
      .where(
        and(eq(activityEvents.userId, userId), eq(activityEvents.type, activity.type), eq(activityEvents.localDate, activity.localDate), gt(activityEvents.xp, 0))
      )
    if ((earning[0]?.count ?? 0) >= rule.dailyCap) xp = 0
  }
  const inserted = await tx
    .insert(activityEvents)
    .values({ id: newId(), userId, type: activity.type, subject: activity.subject, area, xp, localDate: activity.localDate })
    .onConflictDoNothing({ target: [activityEvents.userId, activityEvents.type, activityEvents.subject] })
    .returning({ xp: activityEvents.xp })
  const row = inserted[0]
  return row ? { recorded: true, xp: row.xp, area } : { recorded: false, xp: 0, area }
}

/** Takes a fact back, for example when a habit is unticked. */
export async function revokeActivity(userId: string, type: ActivityType, subject: string, tx: Tx = db): Promise<void> {
  await tx.delete(activityEvents).where(and(eq(activityEvents.userId, userId), eq(activityEvents.type, type), eq(activityEvents.subject, subject)))
}

export async function getProgress(userId: string, tx: Tx = db): Promise<Progress> {
  const rows = await tx
    .select({ area: activityEvents.area, xp: sql<number>`coalesce(sum(${activityEvents.xp}), 0)::int` })
    .from(activityEvents)
    .where(eq(activityEvents.userId, userId))
    .groupBy(activityEvents.area)
  const byArea = new Map(rows.map((row) => [row.area, row.xp]))
  const xpOf = (area: Area) => byArea.get(area) ?? 0
  const total = AREAS.reduce((sum, area) => sum + xpOf(area), 0)
  return {
    overall: levelProgress(total),
    areas: {
      strength: levelProgress(xpOf('strength')),
      nutrition: levelProgress(xpOf('nutrition')),
      mind: levelProgress(xpOf('mind')),
      organisation: levelProgress(xpOf('organisation'))
    }
  }
}
