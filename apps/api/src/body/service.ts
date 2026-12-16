/** Body measurements: weight and circumferences, one value per kind and day. */
import type { LocalDate, Measurement, MeasurementMetric } from '@baseline/shared'
import { and, asc, eq, gte, lte } from 'drizzle-orm'
import { db } from '../db/client'
import { measurements } from '../db/schema'
import { assertNotInFuture } from '../habits/service'
import { ApiError } from '../http/errors'
import { recordActivity, revokeActivity } from '../progress/service'

type MeasurementRow = typeof measurements.$inferSelect

const toMeasurement = (row: MeasurementRow): Measurement => ({
  metric: row.metric as MeasurementMetric,
  date: row.localDate,
  value: row.value,
  updatedAt: row.updatedAt.toISOString()
})

export async function listMeasurements(userId: string, metric: MeasurementMetric, from: LocalDate, to: LocalDate): Promise<Measurement[]> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  const rows = await db
    .select()
    .from(measurements)
    .where(and(eq(measurements.userId, userId), eq(measurements.metric, metric), gte(measurements.localDate, from), lte(measurements.localDate, to)))
    .orderBy(asc(measurements.localDate))
  return rows.map(toMeasurement)
}

export interface SavedMeasurement {
  measurement: Measurement
  xpGained: number
}

/** Saves the value of a day; saving again replaces it. The first weighing of a day earns points. */
export async function saveMeasurement(userId: string, metric: MeasurementMetric, date: LocalDate, value: number): Promise<SavedMeasurement> {
  assertNotInFuture(date)
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(measurements)
      .values({ userId, metric, localDate: date, value })
      .onConflictDoUpdate({ target: [measurements.userId, measurements.metric, measurements.localDate], set: { value } })
      .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The measurement was not saved.')
    const xpGained = metric === 'weight' ? (await recordActivity(userId, { type: 'weight_logged', subject: date, localDate: date }, tx)).xp : 0
    return { measurement: toMeasurement(row), xpGained }
  })
}

export async function removeMeasurement(userId: string, metric: MeasurementMetric, date: LocalDate): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(measurements).where(and(eq(measurements.userId, userId), eq(measurements.metric, metric), eq(measurements.localDate, date)))
    if (metric === 'weight') await revokeActivity(userId, 'weight_logged', date, tx)
  })
}
