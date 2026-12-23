/** A rule tried on the days that have just passed, for the form of a habit. Nothing is written. */
import { type HabitTry, type HabitTryInput, TRY_DAYS, addDays, dateRange, isKept, normalRule, sourceOf, usualOf } from '@baseline/shared'
import { db } from '../db/client'
import { clockOf, ruleDays, standingOn } from './days'
import { assertNotInFuture } from './service'

export async function tryHabitRule(userId: string, input: HabitTryInput, now: Date = new Date()): Promise<HabitTry> {
  assertNotInFuture(input.date, now)
  const rule = normalRule(input.rule)
  const habit = { kind: input.kind, target: input.target, minimalTarget: input.minimalTarget, rule }
  const from = addDays(input.date, 1 - TRY_DAYS)
  const dayOf = await ruleDays(db, userId, await clockOf(db, userId, now), from, input.date)
  const tried = dateRange(from, input.date).map((date) => ({ date, ...standingOn(dayOf, habit, date) }))
  const days = tried.map(({ date, value, parts, status }) => ({ date, value, parts, status, known: parts.every((part) => part.value !== null) }))

  // What is usual is said of the number of a day: of one condition that has a number, and only of
  // days whose number is whole. The sum of a week so far, or a day read half way, is not one.
  const [only, ...others] = rule.all
  const numbered = !rule.weekly && only !== undefined && others.length === 0 && (sourceOf(only.of)?.amount ?? null) !== null
  const numbers = numbered ? tried.flatMap(({ value, final }) => (value !== null && final ? [value] : [])) : []
  return {
    days,
    kept: days.filter(({ status }) => isKept(status ?? undefined)).length,
    known: days.filter(({ known }) => known).length,
    usual: usualOf(numbers)
  }
}
