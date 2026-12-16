/** Habits: definitions with their schedule history, daily logs, and the statistics computed from them. */
import {
  type Area,
  type Habit,
  type HabitInputSchema,
  type HabitKind,
  type HabitLog,
  type HabitLogInput,
  type HabitLogStatus,
  type HabitSchedule,
  type LocalDate,
  type ScheduleVersion,
  type TodayHabit,
  addDays,
  habitStats,
  isDueOn,
  isKept,
  newId,
  resolveLog,
  statsWindowStart,
  versionOn
} from '@baseline/shared'
import type { z } from '@hono/zod-openapi'
import { and, asc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { habitLogs, habitSchedules, habits } from '../db/schema'
import { ApiError } from '../http/errors'
import { recordActivity, revokeActivity } from '../progress/service'

type HabitRow = typeof habits.$inferSelect
type LogRow = typeof habitLogs.$inferSelect
type SavedHabit = z.output<typeof HabitInputSchema>

/** Later than any real day: "the version in force now". */
const FAR_FUTURE = '9999-12-31'

interface LoadedHabit {
  row: HabitRow
  versions: ScheduleVersion[]
}

/** The same schedule always reads the same, so two saves of it compare equal. */
function normalised(schedule: HabitSchedule): HabitSchedule {
  return schedule.type === 'weekdays' ? { type: 'weekdays', days: [...schedule.days].sort((a, b) => a - b) } : schedule
}

function sameRules(version: ScheduleVersion, input: Pick<SavedHabit, 'schedule' | 'target' | 'minimalTarget'>): boolean {
  return JSON.stringify(normalised(version.schedule)) === JSON.stringify(normalised(input.schedule)) && version.target === input.target && version.minimalTarget === input.minimalTarget
}

function toHabit({ row, versions }: LoadedHabit): Habit {
  const current = versionOn(versions, FAR_FUTURE)
  return {
    id: row.id,
    name: row.name,
    // Plain text columns; the contract schema checks the values on the way out.
    kind: row.kind as HabitKind,
    area: row.area as Area,
    unit: row.unit,
    target: current.target,
    minimalTarget: current.minimalTarget,
    cue: row.cue,
    minimalLabel: row.minimalLabel,
    schedule: current.schedule,
    templateId: row.templateId,
    startDate: row.startDate,
    position: row.position,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString()
  }
}

function toLog(row: LogRow): HabitLog {
  return { habitId: row.habitId, date: row.localDate, status: row.status as HabitLogStatus, value: row.value, updatedAt: row.updatedAt.toISOString() }
}

async function loadVersions(tx: Tx, userId: string, habitIds: string[]): Promise<Map<string, ScheduleVersion[]>> {
  const byHabit = new Map<string, ScheduleVersion[]>(habitIds.map((id) => [id, []]))
  if (habitIds.length === 0) return byHabit
  const rows = await tx
    .select()
    .from(habitSchedules)
    .where(and(eq(habitSchedules.userId, userId), inArray(habitSchedules.habitId, habitIds)))
    .orderBy(asc(habitSchedules.effectiveFrom))
  for (const row of rows) {
    byHabit.get(row.habitId)?.push({ effectiveFrom: row.effectiveFrom, schedule: row.schedule, target: row.target, minimalTarget: row.minimalTarget })
  }
  return byHabit
}

async function loadHabits(tx: Tx, userId: string, where = sql`true`): Promise<LoadedHabit[]> {
  const rows = await tx
    .select()
    .from(habits)
    .where(and(eq(habits.userId, userId), isNull(habits.deletedAt), where))
    .orderBy(asc(habits.position), asc(habits.createdAt))
  const versions = await loadVersions(
    tx,
    userId,
    rows.map((row) => row.id)
  )
  // A habit without a version cannot exist (both are written in one transaction); it would be unusable.
  return rows.map((row) => ({ row, versions: versions.get(row.id) ?? [] })).filter((habit) => habit.versions.length > 0)
}

/** The person's own habit, or 404: somebody else's habit does not exist as far as they can tell. */
async function loadHabit(tx: Tx, userId: string, id: string): Promise<LoadedHabit> {
  const [habit] = await loadHabits(tx, userId, eq(habits.id, id))
  if (!habit) throw new ApiError(404, 'not_found', 'No habit with this id.')
  return habit
}

/** Logs of the given habits, per habit and day, from the earliest day their statistics need up to `to`. */
async function loadLogs(tx: Tx, userId: string, loaded: LoadedHabit[], today: LocalDate, to: LocalDate = today): Promise<Map<string, Map<LocalDate, LogRow>>> {
  const byHabit = new Map<string, Map<LocalDate, LogRow>>(loaded.map((habit) => [habit.row.id, new Map()]))
  if (loaded.length === 0) return byHabit
  const from = loaded.map((habit) => statsWindowStart(habit.row.startDate, today)).reduce((earliest, day) => (day < earliest ? day : earliest))
  const rows = await tx
    .select()
    .from(habitLogs)
    .where(
      and(
        eq(habitLogs.userId, userId),
        inArray(
          habitLogs.habitId,
          loaded.map((habit) => habit.row.id)
        ),
        gte(habitLogs.localDate, from),
        lte(habitLogs.localDate, to)
      )
    )
  for (const row of rows) byHabit.get(row.habitId)?.set(row.localDate, row)
  return byHabit
}

function todayItem(habit: LoadedHabit, logs: Map<LocalDate, LogRow>, date: LocalDate): TodayHabit {
  const statuses = new Map([...logs].map(([day, row]) => [day, row.status as HabitLogStatus]))
  const log = logs.get(date)
  return {
    habit: toHabit(habit),
    due: isDueOn(versionOn(habit.versions, date).schedule, date),
    log: log ? toLog(log) : null,
    stats: habitStats({ versions: habit.versions, startDate: habit.row.startDate, logs: statuses }, date)
  }
}

/** No day later than tomorrow by UTC exists yet anywhere on Earth. */
export function assertNotInFuture(date: LocalDate, now: Date = new Date()): void {
  const latest = addDays(now.toISOString().slice(0, 10), 1)
  if (date > latest) throw new ApiError(422, 'validation_error', 'This day has not started yet.', [{ path: 'date', message: 'A day in the future' }])
}

export async function listHabits(userId: string): Promise<Habit[]> {
  return (await loadHabits(db, userId)).map(toHabit)
}

/**
 * Creates the habit or updates it; the same request sent twice leaves the same habit. A changed
 * schedule or target becomes a new version from `effectiveFrom`, so earlier days keep their rules.
 */
export async function saveHabit(userId: string, id: string, input: SavedHabit, now: Date = new Date()): Promise<Habit> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(habits).where(eq(habits.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No habit with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This habit was deleted.')
    if (existing && existing.kind !== input.kind) throw new ApiError(409, 'conflict', 'The kind of a habit cannot change; create a new habit instead.')

    const fields = {
      name: input.name,
      area: input.area,
      unit: input.kind === 'boolean' ? null : input.unit,
      cue: input.cue,
      minimalLabel: input.minimalLabel,
      templateId: input.templateId
    }

    if (existing) {
      await tx
        .update(habits)
        .set({
          ...fields,
          position: input.position ?? existing.position,
          archivedAt: input.archived ? (existing.archivedAt ?? now) : null
        })
        .where(eq(habits.id, id))
    } else {
      const [last] = await tx
        .select({ position: sql<number>`coalesce(max(${habits.position}), -1)::int` })
        .from(habits)
        .where(and(eq(habits.userId, userId), isNull(habits.deletedAt)))
      await tx.insert(habits).values({
        id,
        userId,
        kind: input.kind,
        ...fields,
        startDate: input.effectiveFrom,
        position: input.position ?? (last?.position ?? -1) + 1,
        archivedAt: input.archived ? now : null
      })
    }

    const versions = (await loadVersions(tx, userId, [id])).get(id) ?? []
    const latest = versions.length > 0 ? versionOn(versions, FAR_FUTURE) : null
    if (!latest || !sameRules(latest, input)) {
      // A change dated before the latest version would be hidden behind it; it takes its place instead.
      const effectiveFrom = latest && latest.effectiveFrom > input.effectiveFrom ? latest.effectiveFrom : input.effectiveFrom
      const rules = { schedule: normalised(input.schedule), target: input.target, minimalTarget: input.minimalTarget }
      await tx
        .insert(habitSchedules)
        .values({ id: newId(), userId, habitId: id, effectiveFrom, ...rules })
        .onConflictDoUpdate({ target: [habitSchedules.habitId, habitSchedules.effectiveFrom], set: rules })
    }

    return toHabit(await loadHabit(tx, userId, id))
  })
}

/** Removes the habit from every list. Its logs stay, so points already earned are not taken back. */
export async function removeHabit(userId: string, id: string, now: Date = new Date()): Promise<void> {
  // Nothing to say when there was nothing to remove: the request may be a repeat, and a habit of
  // somebody else must look exactly like one that does not exist.
  await db
    .update(habits)
    .set({ deletedAt: now })
    .where(and(eq(habits.id, id), eq(habits.userId, userId), isNull(habits.deletedAt)))
}

/** Active habits as they stand on `date`, each with its log for that day and its statistics. */
export async function getTodayHabits(userId: string, date: LocalDate, tx: Tx = db): Promise<TodayHabit[]> {
  const loaded = await loadHabits(tx, userId, and(isNull(habits.archivedAt), lte(habits.startDate, date)))
  const logs = await loadLogs(tx, userId, loaded, date)
  return loaded.map((habit) => todayItem(habit, logs.get(habit.row.id) ?? new Map(), date))
}

export interface LoggedHabit {
  item: TodayHabit
  xpGained: number
}

/**
 * Records what the person did on `date`. `today` is the day the returned statistics are for;
 * it differs from `date` when a past day is being filled in.
 */
export async function logHabit(userId: string, habitId: string, date: LocalDate, input: HabitLogInput, today: LocalDate = date): Promise<LoggedHabit> {
  assertNotInFuture(date)
  return db.transaction(async (tx) => {
    const habit = await loadHabit(tx, userId, habitId)
    // Filling in a day before the habit's first day moves the first day back: the person had the habit then.
    if (date < habit.row.startDate) {
      await tx.update(habits).set({ startDate: date }).where(eq(habits.id, habitId))
      habit.row.startDate = date
    }

    const resolved = resolveLog(habit.row.kind as HabitKind, versionOn(habit.versions, date), input)
    await tx
      .insert(habitLogs)
      .values({ habitId, localDate: date, userId, status: resolved.status, value: resolved.value })
      .onConflictDoUpdate({ target: [habitLogs.habitId, habitLogs.localDate], set: { status: resolved.status, value: resolved.value } })

    const subject = `${habitId}:${date}`
    let xpGained = 0
    if (isKept(resolved.status)) {
      xpGained = (await recordActivity(userId, { type: 'habit_kept', subject, localDate: date, area: habit.row.area as Area }, tx)).xp
    } else {
      await revokeActivity(userId, 'habit_kept', subject, tx)
    }

    const viewDay = today < date ? date : today
    const logs = await loadLogs(tx, userId, [habit], viewDay)
    return { item: todayItem(habit, logs.get(habitId) ?? new Map(), viewDay === today ? today : date), xpGained }
  })
}

/** Takes back the log of a day (a mis-tap), and the points it earned. */
export async function clearHabitLog(userId: string, habitId: string, date: LocalDate, today: LocalDate = date): Promise<TodayHabit> {
  return db.transaction(async (tx) => {
    const habit = await loadHabit(tx, userId, habitId)
    await tx.delete(habitLogs).where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.localDate, date), eq(habitLogs.userId, userId)))
    await revokeActivity(userId, 'habit_kept', `${habitId}:${date}`, tx)
    const viewDay = today < date ? date : today
    const logs = await loadLogs(tx, userId, [habit], viewDay)
    return todayItem(habit, logs.get(habitId) ?? new Map(), viewDay)
  })
}

export interface HabitHistoryView {
  habit: Habit
  from: LocalDate
  to: LocalDate
  logs: HabitLog[]
  stats: TodayHabit['stats']
}

/** The logs of one habit between two days, and its statistics as of `to`. */
export async function getHabitHistory(userId: string, habitId: string, from: LocalDate, to: LocalDate): Promise<HabitHistoryView> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  const habit = await loadHabit(db, userId, habitId)
  const logs = (await loadLogs(db, userId, [habit], to)).get(habitId) ?? new Map<LocalDate, LogRow>()
  const item = todayItem(habit, logs, to)
  const shown = [...logs.values()].filter((row) => row.localDate >= from).sort((a, b) => (a.localDate < b.localDate ? -1 : 1))
  return { habit: item.habit, from, to, logs: shown.map(toLog), stats: item.stats }
}
