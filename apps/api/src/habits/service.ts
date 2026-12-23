/** Habits: definitions with their schedule history, daily logs, and the statistics computed from them. */
import {
  type Area,
  type DayFacts,
  type Habit,
  type HabitInputSchema,
  type HabitKind,
  type HabitLog,
  type HabitLogInput,
  type HabitLogStatus,
  type HabitRule,
  type HabitSchedule,
  type LocalDate,
  NO_FACTS,
  type ScheduleVersion,
  type TodayHabit,
  type WeekDayMark,
  addDays,
  autoOfRule,
  dateRange,
  habitStats,
  isDueOn,
  isKept,
  keptByFacts,
  newId,
  normalRule,
  resolveLog,
  ruleOfAuto,
  ruleProblem,
  sameRule,
  sleepHoursOf,
  statsWindowStart,
  versionOn
} from '@baseline/shared'
import type { z } from '@hono/zod-openapi'
import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, sql } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { checkins, habitLogs, habitSchedules, habits, journalEntries, workoutSets, workouts } from '../db/schema'
import { ApiError } from '../http/errors'
import { countedNights } from '../nights/counted'
import { recordActivity, revokeActivity } from '../progress/service'

type HabitRow = typeof habits.$inferSelect

/** The log of a day: what the person logged, or what the records of the day say for a habit kept by itself. */
interface LogRow {
  habitId: string
  localDate: LocalDate
  status: string
  value: number | null
  updatedAt: Date
  /** Worked out, not stored. */
  auto: boolean
}
type SavedHabit = z.output<typeof HabitInputSchema>

/** Later than any real day: "the version in force now". */
const FAR_FUTURE = '9999-12-31'

/** A version of the schedule, with what kept the habit by itself from that day on. */
interface RuledVersion extends ScheduleVersion {
  rule: HabitRule | null
}

interface LoadedHabit {
  row: HabitRow
  versions: RuledVersion[]
}

/** The same schedule always reads the same, so two saves of it compare equal. */
function normalised(schedule: HabitSchedule): HabitSchedule {
  return schedule.type === 'weekdays' ? { type: 'weekdays', days: [...schedule.days].sort((a, b) => a - b) } : schedule
}

function sameRules(version: RuledVersion, input: Pick<RuledVersion, 'schedule' | 'target' | 'minimalTarget' | 'rule'>): boolean {
  return (
    JSON.stringify(normalised(version.schedule)) === JSON.stringify(normalised(input.schedule)) &&
    version.target === input.target &&
    version.minimalTarget === input.minimalTarget &&
    sameRule(version.rule, input.rule)
  )
}

/**
 * What keeps the habit by itself from now on. `rule` in the request decides. An app from before
 * rules leaves it out and has only `auto` to say it with: the rule stays as it was, unless `auto`
 * says something else than the rule did when that app read it.
 */
function ruleToKeep(input: SavedHabit, before: HabitRule | null): HabitRule | null {
  if (input.rule !== undefined) return input.rule ? normalRule(input.rule) : null
  const sent = input.kind === 'boolean' ? ruleOfAuto(input.auto) : null
  return sameRule(ruleOfAuto(autoOfRule(input.kind, before)), sent) ? before : sent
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
    // What an app from before rules can read of the rule; the column of the same name only mirrors it.
    auto: autoOfRule(row.kind as HabitKind, current.rule),
    rule: current.rule,
    time: row.time,
    startDate: row.startDate,
    position: row.position,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString()
  }
}

function toLog(row: LogRow): HabitLog {
  return { habitId: row.habitId, date: row.localDate, status: row.status as HabitLogStatus, value: row.value, auto: row.auto, updatedAt: row.updatedAt.toISOString() }
}

async function loadVersions(tx: Tx, userId: string, habitIds: string[]): Promise<Map<string, RuledVersion[]>> {
  const byHabit = new Map<string, RuledVersion[]>(habitIds.map((id) => [id, []]))
  if (habitIds.length === 0) return byHabit
  const rows = await tx
    .select()
    .from(habitSchedules)
    .where(and(eq(habitSchedules.userId, userId), inArray(habitSchedules.habitId, habitIds)))
    .orderBy(asc(habitSchedules.effectiveFrom))
  for (const row of rows) {
    byHabit.get(row.habitId)?.push({ effectiveFrom: row.effectiveFrom, schedule: row.schedule, target: row.target, minimalTarget: row.minimalTarget, rule: row.rule })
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
  // The same rule as for the points of a workout: finished, with at least one set done.
  const trained = await tx
    .select({ date: workouts.localDate, count: sql<number>`count(*)::int` })
    .from(workouts)
    .where(
      and(
        eq(workouts.userId, userId),
        isNull(workouts.deletedAt),
        isNotNull(workouts.finishedAt),
        gte(workouts.localDate, from),
        lte(workouts.localDate, to),
        sql`exists (select 1 from ${workoutSets} where ${workoutSets.workoutId} = ${workouts.id} and ${workoutSets.completedAt} is not null)`
      )
    )
    .groupBy(workouts.localDate)
  for (const row of trained) on(row.date).workouts = row.count
  // What a strap measured comes first and what the person wrote themselves replaces it.
  for (const night of await countedNights(tx, userId, from, to)) on(night.localDate).sleepHours = sleepHoursOf(night)
  const slept = await tx
    .select({ date: checkins.localDate, hours: checkins.sleepHours })
    .from(checkins)
    .where(and(eq(checkins.userId, userId), gte(checkins.localDate, from), lte(checkins.localDate, to), isNotNull(checkins.sleepHours)))
  for (const row of slept) on(row.date).sleepHours = row.hours
  const written = await tx
    .select({ date: journalEntries.localDate, kind: journalEntries.kind })
    .from(journalEntries)
    .where(and(eq(journalEntries.userId, userId), isNull(journalEntries.deletedAt), gte(journalEntries.localDate, from), lte(journalEntries.localDate, to)))
  for (const row of written) {
    const day = on(row.date)
    day.journalKinds = [...day.journalKinds, row.kind]
  }
  return facts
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
  for (const row of rows) byHabit.get(row.habitId)?.set(row.localDate, { ...row, auto: false })

  // Habits kept by themselves: a day counts when the records of the day say so, unless the
  // person logged that day by hand. Nothing is stored for it, so nothing has to be undone when
  // a workout is removed.
  const automatic = loaded.filter((habit) => habit.row.auto !== null)
  if (automatic.length > 0) {
    const facts = await loadDayFacts(tx, userId, from, to)
    for (const habit of automatic) {
      const logs = byHabit.get(habit.row.id)
      if (!logs || !habit.row.auto) continue
      for (const [date, day] of facts) {
        if (date < habit.row.startDate || logs.has(date) || !keptByFacts(habit.row.auto, day)) continue
        logs.set(date, { habitId: habit.row.id, localDate: date, status: 'done', value: null, updatedAt: new Date(`${date}T12:00:00Z`), auto: true })
      }
    }
  }
  return byHabit
}

/**
 * Brings the points of habits kept by themselves in line with what is recorded for a day. Whatever
 * changes those records calls this: a workout finished, reopened or removed, a check-in saved, a
 * night measured or taken back. Resolves to the points newly earned.
 */
export async function settleAutoHabits(userId: string, date: LocalDate, tx: Tx): Promise<number> {
  const automatic = await loadHabits(tx, userId, and(isNotNull(habits.auto), isNull(habits.archivedAt), lte(habits.startDate, date)))
  if (automatic.length === 0) return 0
  const day = (await loadDayFacts(tx, userId, date, date)).get(date) ?? NO_FACTS
  const byHand = new Set(
    (
      await tx
        .select({ habitId: habitLogs.habitId })
        .from(habitLogs)
        .where(
          and(
            eq(habitLogs.userId, userId),
            eq(habitLogs.localDate, date),
            inArray(
              habitLogs.habitId,
              automatic.map((habit) => habit.row.id)
            )
          )
        )
    ).map((row) => row.habitId)
  )
  let gained = 0
  for (const habit of automatic) {
    // Logged by hand: the points of that day were settled when it was logged.
    if (byHand.has(habit.row.id) || !habit.row.auto) continue
    const subject = `${habit.row.id}:${date}`
    if (keptByFacts(habit.row.auto, day)) {
      gained += (await recordActivity(userId, { type: 'habit_kept', subject, localDate: date, area: habit.row.area as Area }, tx)).xp
    } else {
      await revokeActivity(userId, 'habit_kept', subject, tx)
    }
  }
  return gained
}

function todayItem(habit: LoadedHabit, logs: Map<LocalDate, LogRow>, date: LocalDate): TodayHabit {
  const statuses = new Map([...logs].map(([day, row]) => [day, row.status as HabitLogStatus]))
  const log = logs.get(date)
  return {
    habit: toHabit(habit),
    due: isDueOn(versionOn(habit.versions, date).schedule, date),
    log: log ? toLog(log) : null,
    counted: null,
    stats: habitStats({ versions: habit.versions, startDate: habit.row.startDate, logs: statuses }, date)
  }
}

/** No day later than tomorrow by UTC exists yet anywhere on Earth. */
export function assertNotInFuture(date: LocalDate, now: Date = new Date(), path = 'date'): void {
  const latest = addDays(now.toISOString().slice(0, 10), 1)
  if (date > latest) throw new ApiError(422, 'validation_error', 'This day has not started yet.', [{ path, message: 'A day in the future' }])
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

    const versions = (await loadVersions(tx, userId, [id])).get(id) ?? []
    const latest = versions.length > 0 ? versionOn(versions, FAR_FUTURE) : null
    const rule = ruleToKeep(input, latest?.rule ?? null)
    // The request was checked with the rule it carried. This one may have been kept from before, by
    // an app that does not know rules and has changed the schedule under it.
    const problem = ruleProblem({ kind: input.kind, rule, schedule: input.schedule, minimalTarget: input.minimalTarget })
    if (problem) throw new ApiError(422, 'validation_error', 'The rule that keeps this habit does not go with the rest of it.', [problem])

    const fields = {
      name: input.name,
      area: input.area,
      unit: input.kind === 'boolean' ? null : input.unit,
      cue: input.cue,
      minimalLabel: input.minimalLabel,
      templateId: input.templateId,
      // Kept in step with the rule, so that a server from before rules would still find what it knew.
      auto: autoOfRule(input.kind, rule),
      time: input.time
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
        // It has no days from before rules were counted.
        countedAt: now,
        position: input.position ?? (last?.position ?? -1) + 1,
        archivedAt: input.archived ? now : null
      })
    }

    const rules = { schedule: normalised(input.schedule), target: input.target, minimalTarget: input.minimalTarget, rule }
    if (!latest || !sameRules(latest, rules)) {
      // A change dated before the latest version would be hidden behind it; it takes its place instead.
      const effectiveFrom = latest && latest.effectiveFrom > input.effectiveFrom ? latest.effectiveFrom : input.effectiveFrom
      await tx
        .insert(habitSchedules)
        .values({ id: newId(), userId, habitId: id, effectiveFrom, ...rules })
        .onConflictDoUpdate({ target: [habitSchedules.habitId, habitSchedules.effectiveFrom], set: rules })
    }

    // A workout done earlier today already keeps a habit that is switched to "by itself" now.
    await settleAutoHabits(userId, input.effectiveFrom, tx)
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

export interface HabitPeriod {
  habit: Habit
  /** Days kept between the two days, the minimal version included. */
  kept: number
  /** Days it was expected on; planned days off are left out, and the last day counts only once it is kept or over. */
  expected: number
  /** Every day between the two: what was logged, or else whether the habit waited on it (`open`) or not (`off`). */
  days: WeekDayMark[]
}

/**
 * How each active habit went between two days. `to` is the latest day the person has lived, so
 * it is expected of a habit only once the habit is kept on it, unless that day is `over` too.
 */
export async function getHabitsBetween(userId: string, from: LocalDate, to: LocalDate, over = false): Promise<HabitPeriod[]> {
  const loaded = await loadHabits(db, userId, and(isNull(habits.archivedAt), lte(habits.startDate, to)))
  const logs = await loadLogs(db, userId, loaded, to)
  return loaded.map((habit) => {
    const logged = logs.get(habit.row.id) ?? new Map<LocalDate, LogRow>()
    const days: WeekDayMark[] = []
    let kept = 0
    let expected = 0
    for (const date of dateRange(from, to)) {
      // Before its first day the habit was not there to be kept.
      if (date < habit.row.startDate) {
        days.push('off')
        continue
      }
      const status = logged.get(date)?.status as HabitLogStatus | undefined
      const { schedule } = versionOn(habit.versions, date)
      // "Three times a week" names no day of its own: a day without a log is not one it waited on.
      days.push(status ?? (schedule.type !== 'timesPerWeek' && isDueOn(schedule, date) ? 'open' : 'off'))
      if (isKept(status)) kept++
      if (status === 'skipped' || (date === to && !over && !isKept(status))) continue
      // It expects a share of each day; that adds up over the week.
      if (schedule.type === 'timesPerWeek') expected += schedule.times / 7
      else if (isDueOn(schedule, date)) expected++
    }
    // A share of a week rounds down to nothing on a single day; what was kept was never less than expected.
    return { habit: toHabit(habit), kept, expected: Math.max(kept, Math.round(expected)), days }
  })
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
    // Without a log by hand, the records of the day decide again for a habit kept by itself.
    await settleAutoHabits(userId, date, tx)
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
