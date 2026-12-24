/**
 * The points that follow from what is recorded for a day, brought in line with it: habits kept by
 * themselves, and the aims of the person. Whatever changes those records calls this, in the same
 * transaction, so a fact and its points are written together. Resolves to the points newly earned.
 */
import type { LocalDate } from '@baseline/shared'
import { settleAims } from '../aims/service'
import type { Tx } from '../db/client'
import { settleHabits } from '../habits/service'

/** Many days at once cost little more than one: what is recorded for them is read once. */
export async function settleDays(userId: string, dates: readonly LocalDate[], tx: Tx, now: Date = new Date()): Promise<number> {
  return (await settleHabits(userId, dates, tx, now)) + (await settleAims(userId, dates, tx, now))
}

export async function settleDay(userId: string, date: LocalDate, tx: Tx): Promise<number> {
  return settleDays(userId, [date], tx)
}
