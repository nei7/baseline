/**
 * Nights measured by a strap or a watch, one for each day the person woke up on. The phone reads
 * them and decides which day a night belongs to; here they are kept and nothing is worked out.
 */
import type { LocalDate, Night, NightInput } from '@baseline/shared'
import { and, asc, eq, gte, lte } from 'drizzle-orm'
import { db } from '../db/client'
import { nights } from '../db/schema'
import { assertNotInFuture, settleAutoHabits } from '../habits/service'
import { ApiError } from '../http/errors'

type NightRow = typeof nights.$inferSelect

const toNight = (row: NightRow): Night => ({
  date: row.localDate,
  startedAt: row.startedAt.toISOString(),
  endedAt: row.endedAt.toISOString(),
  asleepMin: row.asleepMin,
  deepMin: row.deepMin,
  remMin: row.remMin,
  lightMin: row.lightMin,
  restingHr: row.restingHr,
  hrvMs: row.hrvMs,
  breathsPerMin: row.breathsPerMin,
  source: row.source,
  updatedAt: row.updatedAt.toISOString()
})

export async function listNights(userId: string, from: LocalDate, to: LocalDate): Promise<Night[]> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  const rows = await db
    .select()
    .from(nights)
    .where(and(eq(nights.userId, userId), gte(nights.localDate, from), lte(nights.localDate, to)))
    .orderBy(asc(nights.localDate))
  return rows.map(toNight)
}

export interface SavedNight {
  night: Night
  xpGained: number
}

/**
 * Saves the night of a day; saving again replaces it, because the app it comes from keeps working
 * on the last few nights. Sleeping earns nothing by itself: the points are those of a habit the
 * night keeps.
 */
export async function saveNight(userId: string, date: LocalDate, input: NightInput): Promise<SavedNight> {
  assertNotInFuture(date)
  return db.transaction(async (tx) => {
    const values = { ...input, startedAt: new Date(input.startedAt), endedAt: new Date(input.endedAt) }
    const [row] = await tx
      .insert(nights)
      .values({ userId, localDate: date, ...values })
      .onConflictDoUpdate({ target: [nights.userId, nights.localDate], set: values })
      .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The night was not saved.')
    return { night: toNight(row), xpGained: await settleAutoHabits(userId, date, tx) }
  })
}

export async function removeNight(userId: string, date: LocalDate): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(nights).where(and(eq(nights.userId, userId), eq(nights.localDate, date)))
    await settleAutoHabits(userId, date, tx)
  })
}
