/**
 * The points that follow from what is recorded for a day, brought in line with it: habits kept by
 * themselves, and the aims of the person. Whatever changes those records calls this, in the same
 * transaction, so a fact and its points are written together. Resolves to the points newly earned.
 */
import type { LocalDate } from '@baseline/shared'
import { settleAims } from '../aims/service'
import type { Tx } from '../db/client'
import { settleAutoHabits } from '../habits/service'

export async function settleDay(userId: string, date: LocalDate, tx: Tx): Promise<number> {
  return (await settleAutoHabits(userId, date, tx)) + (await settleAims(userId, [date], tx))
}
