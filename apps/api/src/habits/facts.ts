/**
 * What training, sleep and the journal hold for the days of a person. The aims read it here, and so
 * do the rules of habits (days.ts, which adds everything else a rule can count). Read through the
 * handle it is given, so that what has just been written in the same transaction is seen.
 */
import { type DayFacts, type LocalDate, NO_FACTS, sleepHoursOf } from '@baseline/shared'
import { and, eq, gte, isNotNull, isNull, lte, sql } from 'drizzle-orm'
import type { Tx } from '../db/client'
import { checkins, journalEntries, workoutSets, workouts } from '../db/schema'
import { type NightRow, countedNights } from '../nights/counted'

/** A workout that counts: finished, with at least one set done. The same rule as for the points of a workout. */
export const showedUp = and(
  isNull(workouts.deletedAt),
  isNotNull(workouts.finishedAt),
  sql`exists (select 1 from ${workoutSets} where ${workoutSets.workoutId} = ${workouts.id} and ${workoutSets.completedAt} is not null)`
)

/**
 * The hours asleep on each day between two days that says anything of sleep. `nights` are the
 * nights that count on those days: what a strap measured comes first, and what the person wrote
 * themselves in the check-in replaces it.
 */
export async function sleepHoursOn(tx: Tx, userId: string, from: LocalDate, to: LocalDate, nights: readonly NightRow[]): Promise<Map<LocalDate, number>> {
  const hours = new Map(nights.map((night) => [night.localDate, sleepHoursOf(night)]))
  const slept = await tx
    .select({ date: checkins.localDate, hours: checkins.sleepHours })
    .from(checkins)
    .where(and(eq(checkins.userId, userId), gte(checkins.localDate, from), lte(checkins.localDate, to), isNotNull(checkins.sleepHours)))
  for (const row of slept) if (row.hours !== null) hours.set(row.date, row.hours)
  return hours
}

/** The kinds of the journal entries written on each day between two days that has any. */
export async function journalKindsOn(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<Map<LocalDate, string[]>> {
  const written = await tx
    .select({ date: journalEntries.localDate, kind: journalEntries.kind })
    .from(journalEntries)
    .where(and(eq(journalEntries.userId, userId), isNull(journalEntries.deletedAt), gte(journalEntries.localDate, from), lte(journalEntries.localDate, to)))
  const kinds = new Map<LocalDate, string[]>()
  for (const row of written) kinds.set(row.date, [...(kinds.get(row.date) ?? []), row.kind])
  return kinds
}

/** What the other modules recorded on each day between two days. Days with nothing are left out. */
export async function loadDayFacts(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<Map<LocalDate, DayFacts>> {
  const facts = new Map<LocalDate, DayFacts>()
  const on = (date: LocalDate): DayFacts => {
    let day = facts.get(date)
    if (!day) {
      day = { ...NO_FACTS }
      facts.set(date, day)
    }
    return day
  }
  const trained = await tx
    .select({ date: workouts.localDate, count: sql<number>`count(*)::int` })
    .from(workouts)
    .where(and(eq(workouts.userId, userId), showedUp, gte(workouts.localDate, from), lte(workouts.localDate, to)))
    .groupBy(workouts.localDate)
  for (const row of trained) on(row.date).workouts = row.count
  for (const [date, hours] of await sleepHoursOn(tx, userId, from, to, await countedNights(tx, userId, from, to))) on(date).sleepHours = hours
  for (const [date, kinds] of await journalKindsOn(tx, userId, from, to)) on(date).journalKinds = kinds
  return facts
}
