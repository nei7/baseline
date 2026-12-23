/**
 * The days lived before habits had counts. A habit that kept itself (by a workout, by sleep, by a
 * journal entry) used to have its days worked out on every read; now the log of such a day is read
 * from what its rule counted (`habit_counts`). The migration gave those habits their rules, and this
 * counts their days once, from the first to the person's today, so that their history reads as it
 * did. `habits.counted_at` says it is done.
 *
 * It runs when the server starts, before it listens: nobody reads a day that is not counted yet.
 */
import { and, isNull } from 'drizzle-orm'
import { db } from '../db/client'
import { habits } from '../db/schema'
import { countDaysLived } from './service'

export async function countDaysBeforeCounts(now: Date = new Date()): Promise<void> {
  const people = await db
    .selectDistinct({ userId: habits.userId })
    .from(habits)
    .where(and(isNull(habits.countedAt), isNull(habits.deletedAt)))
  for (const { userId } of people) {
    try {
      await db.transaction((tx) => countDaysLived(userId, tx, now))
    } catch (error) {
      // What cannot be counted for one person must not keep the server from everybody else. It is tried again at the next start.
      console.error('The days of the habits of a person could not be counted.', error)
    }
  }
}
