/**
 * What is recorded for the days and weeks of a person, as far as their aims care. Read straight from
 * the tables and through the handle it is given, so that whatever has just been written in the same
 * transaction is seen: the points of an aim are settled together with the fact that earned them.
 */
import { type AimDayFacts, type AimWeekFacts, type LocalDate, addDays, clockMinutes, countedSteps, dateRange, localDateAt, startOfIsoWeek } from '@baseline/shared'
import { and, asc, eq, gte, isNull, lte, sql } from 'drizzle-orm'
import type { Tx } from '../db/client'
import { diaryEntries, nutritionTargets, stepDays, trackers, userProfiles } from '../db/schema'
import { loadDayFacts } from '../habits/facts'
import { countedNights, itsLeader, leaders, mainFirst } from '../nights/counted'

export interface AimFacts {
  /** The day of the person at the moment asked about. */
  today: LocalDate
  day: (date: LocalDate) => AimDayFacts
  /** The week a day lies in, from its Monday to its Sunday. */
  week: (date: LocalDate) => AimWeekFacts
}

/** The steps of each day between two days, each hour from one tracker (countedSteps). */
async function stepsOf(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<Map<LocalDate, number>> {
  const rows = await tx
    .select({ localDate: stepDays.localDate, tracker: stepDays.trackerId, steps: stepDays.steps, wornMin: stepDays.wornMin })
    .from(stepDays)
    .innerJoin(trackers, and(eq(trackers.userId, stepDays.userId), eq(trackers.id, stepDays.trackerId)))
    .innerJoin(leaders, itsLeader)
    .where(and(eq(stepDays.userId, userId), gte(stepDays.localDate, from), lte(stepDays.localDate, to)))
    .orderBy(asc(stepDays.localDate), ...mainFirst('steps'))
  const days = new Map<LocalDate, typeof rows>()
  for (const row of rows) days.set(row.localDate, [...(days.get(row.localDate) ?? []), row])
  const totals = new Map<LocalDate, number>()
  for (const [date, sources] of days) {
    const counted = countedSteps(sources)
    if (counted) totals.set(date, counted.total)
  }
  return totals
}

/** What the food diary of each day with something in it adds up to. */
export async function eatenOn(tx: Tx, userId: string, from: LocalDate, to: LocalDate): Promise<Map<LocalDate, { kcal: number, proteinG: number }>> {
  const rows = await tx
    .select({ date: diaryEntries.localDate, kcal: sql<number>`sum(${diaryEntries.kcal})::float`, proteinG: sql<number>`sum(${diaryEntries.proteinG})::float` })
    .from(diaryEntries)
    .where(and(eq(diaryEntries.userId, userId), isNull(diaryEntries.deletedAt), gte(diaryEntries.localDate, from), lte(diaryEntries.localDate, to)))
    .groupBy(diaryEntries.localDate)
  return new Map(rows.map(({ date, kcal, proteinG }) => [date, { kcal, proteinG }]))
}

/** The targets of the food diary in force on a day: the latest that began on or before it. */
export async function targetsUpTo(tx: Tx, userId: string, to: LocalDate): Promise<(date: LocalDate) => { kcal: number, proteinG: number } | null> {
  const rows = await tx
    .select({ from: nutritionTargets.effectiveFrom, kcal: nutritionTargets.kcal, proteinG: nutritionTargets.proteinG })
    .from(nutritionTargets)
    .where(and(eq(nutritionTargets.userId, userId), lte(nutritionTargets.effectiveFrom, to)))
    .orderBy(asc(nutritionTargets.effectiveFrom))
  return (date) => {
    const held = rows.findLast((row) => row.from <= date)
    return held ? { kcal: held.kcal, proteinG: held.proteinG } : null
  }
}

/** Everything the aims go by, for the whole weeks that two days lie in. */
export async function aimFacts(tx: Tx, userId: string, from: LocalDate, to: LocalDate, now: Date): Promise<AimFacts> {
  const [first, last] = [startOfIsoWeek(from), addDays(startOfIsoWeek(to), 6)]
  const [profile] = await tx.select({ timeZone: userProfiles.timeZone, dayStartHour: userProfiles.dayStartHour }).from(userProfiles).where(eq(userProfiles.userId, userId))
  const timeZone = profile?.timeZone ?? 'Europe/Warsaw'
  const today = localDateAt(now, timeZone, profile?.dayStartHour ?? 0)

  // Sleep as a habit kept by sleep reads it (the check-in first, then the night), and the workouts that earn points.
  const recorded = await loadDayFacts(tx, userId, first, last)
  const bedClock = new Map((await countedNights(tx, userId, first, last)).map((night) => [night.localDate, clockMinutes(night.startedAt, timeZone)]))
  const steps = await stepsOf(tx, userId, first, last)
  const eaten = await eatenOn(tx, userId, first, last)
  const target = await targetsUpTo(tx, userId, last)

  return {
    today,
    day: (date) => ({
      sleepHours: recorded.get(date)?.sleepHours ?? null,
      bedClock: bedClock.get(date) ?? null,
      steps: steps.get(date) ?? null,
      eaten: eaten.get(date) ?? null,
      target: target(date),
      over: date < today
    }),
    week: (date) => {
      const monday = startOfIsoWeek(date)
      const days = dateRange(monday, addDays(monday, 6))
      return { workouts: days.reduce((sum, day) => sum + (recorded.get(day)?.workouts ?? 0), 0), foodDays: days.filter((day) => eaten.has(day)).length }
    }
  }
}
