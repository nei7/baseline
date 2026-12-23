/** The daily check-in, the mode of a day, and the "today" view that gathers a day in one answer. */
import { type Checkin, type CheckinInput, type DayMode, type LocalDate, type Today, addDays, dateRange } from '@baseline/shared'
import { and, asc, eq, gte, lte } from 'drizzle-orm'
import { SETTLED_BACK_DAYS } from '../aims/service'
import { type Tx, db } from '../db/client'
import { checkins, dayFlags } from '../db/schema'
import { ApiError } from '../http/errors'
import { assertNotInFuture, getTodayHabits, settleHabits } from '../habits/service'
import { settleDay } from '../progress/settle'
import { getProgress, recordActivity } from '../progress/service'

type CheckinRow = typeof checkins.$inferSelect

function toCheckin(row: CheckinRow): Checkin {
  return {
    date: row.localDate,
    mood: row.mood,
    energy: row.energy,
    stress: row.stress,
    sleepHours: row.sleepHours,
    sleepQuality: row.sleepQuality,
    tags: row.tags,
    note: row.note,
    updatedAt: row.updatedAt.toISOString()
  }
}

export async function getCheckin(userId: string, date: LocalDate, tx: Tx = db): Promise<Checkin | null> {
  const [row] = await tx
    .select()
    .from(checkins)
    .where(and(eq(checkins.userId, userId), eq(checkins.localDate, date)))
  return row ? toCheckin(row) : null
}

export async function listCheckins(userId: string, from: LocalDate, to: LocalDate): Promise<Checkin[]> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  const rows = await db
    .select()
    .from(checkins)
    .where(and(eq(checkins.userId, userId), gte(checkins.localDate, from), lte(checkins.localDate, to)))
    .orderBy(asc(checkins.localDate))
  return rows.map(toCheckin)
}

export interface SavedCheckin {
  checkin: Checkin
  xpGained: number
}

/** Saves the check-in of a day; saving it again replaces it. The first save of a day earns points. */
export async function saveCheckin(userId: string, date: LocalDate, input: CheckinInput): Promise<SavedCheckin> {
  assertNotInFuture(date)
  return db.transaction(async (tx) => {
    const values = {
      mood: input.mood,
      energy: input.energy,
      stress: input.stress,
      sleepHours: input.sleepHours,
      sleepQuality: input.sleepQuality,
      tags: input.tags,
      note: input.note
    }
    const [row] = await tx
      .insert(checkins)
      .values({ userId, localDate: date, ...values })
      .onConflictDoUpdate({ target: [checkins.userId, checkins.localDate], set: values })
      .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The check-in was not saved.')
    const { xp } = await recordActivity(userId, { type: 'checkin_done', subject: date, localDate: date }, tx)
    // The sleep in the check-in may keep (or no longer keep) a habit that is kept by itself, and meet an aim.
    const fromHabits = await settleDay(userId, date, tx)
    return { checkin: toCheckin(row), xpGained: xp + fromHabits }
  })
}

export async function getDayMode(userId: string, date: LocalDate, tx: Tx = db): Promise<DayMode> {
  const [row] = await tx
    .select({ mode: dayFlags.mode })
    .from(dayFlags)
    .where(and(eq(dayFlags.userId, userId), eq(dayFlags.localDate, date)))
  return row?.mode === 'hard' ? 'hard' : 'normal'
}

/** Marks a day as hard, or back to normal. A normal day has no row. */
export async function setDayMode(userId: string, date: LocalDate, mode: DayMode): Promise<DayMode> {
  assertNotInFuture(date)
  if (mode === 'normal') {
    await db.delete(dayFlags).where(and(eq(dayFlags.userId, userId), eq(dayFlags.localDate, date)))
  } else {
    await db
      .insert(dayFlags)
      .values({ userId, localDate: date, mode })
      .onConflictDoUpdate({ target: [dayFlags.userId, dayFlags.localDate], set: { mode } })
  }
  return mode
}

/** Everything the first screen shows for a day. */
export async function getToday(userId: string, date: LocalDate, now: Date = new Date()): Promise<Today> {
  assertNotInFuture(date, now)
  // What the rule of a habit says of a day changes with the clock as well: the day ends, and only
  // then is "at most" kept. So the day and the six before it are counted when the day is read, like
  // the aims: a night, steps or the rest of a day of the phone may come a few days late.
  await db.transaction((tx) => settleHabits(userId, dateRange(addDays(date, -SETTLED_BACK_DAYS), date), tx, now))
  const [mode, habits, checkin, progress] = await Promise.all([getDayMode(userId, date), getTodayHabits(userId, date), getCheckin(userId, date), getProgress(userId)])
  return { date, mode, habits, checkin, progress }
}
