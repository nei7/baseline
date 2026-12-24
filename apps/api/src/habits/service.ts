/**
 * Habits: definitions with their schedule history, daily logs, what their rules counted for each
 * day, and the statistics computed from all of it.
 */
import {
  type Area,
  type Habit,
  type HabitInputSchema,
  type HabitKind,
  type HabitLog,
  type HabitLogInput,
  type HabitLogStatus,
  type HabitRule,
  type HabitSchedule,
  type LocalDate,
  type RuleDay,
  type ScheduleVersion,
  type TodayHabit,
  type WeekDayMark,
  addDays,
  autoOfRule,
  dateRange,
  habitStats,
  isDueOn,
  isKept,
  looksBack,
  newId,
  normalRule,
  resolveLog,
  ruleOfAuto,
  ruleProblem,
  sameRule,
  startOfIsoWeek,
  statsWindowStart,
  versionOn
} from '@baseline/shared'
import type { z } from '@hono/zod-openapi'
import { type SQL, and, asc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { activityEvents, habitCounts, habitLogs, habitSchedules, habits, users } from '../db/schema'
import { ApiError } from '../http/errors'
import { recordActivity, revokeActivity } from '../progress/service'
import { type PersonClock, clockOf, ruleDays, standingOn } from './days'

type HabitRow = typeof habits.$inferSelect

type CountRow = typeof habitCounts.$inferSelect

/** What a rule counted for a day, as it is kept. */
type Count = Pick<CountRow, 'status' | 'value' | 'final' | 'parts'>

/** The log of a day: what the person logged, or else what the rule of the habit counted, once that says anything of the day. */
interface LogRow {
  habitId: string
  localDate: LocalDate
  status: string
  value: number | null
  updatedAt: Date
  /** Counted by the rule, not logged by hand. */
  auto: boolean
}

/** What is known of the days of a habit. */
interface HabitDays {
  logs: Map<LocalDate, LogRow>
  /** What the rule counted, also for a day that was logged by hand. */
  counts: Map<LocalDate, CountRow>
}

const noDays = (): HabitDays => ({ logs: new Map(), counts: new Map() })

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

/** A habit that some version of its schedule has a rule for. */
const withRule = sql`exists (select 1 from ${habitSchedules} where ${habitSchedules.habitId} = ${habits.id} and ${habitSchedules.rule} is not null)`

const hasRule = (habit: LoadedHabit): boolean => habit.versions.some((version) => version.rule !== null)

/** What the ledger calls a day on which a habit was kept. */
const subjectOf = (habitId: string, date: LocalDate): string => `${habitId}:${date}`

/**
 * What changes the days of the habits of a person goes one at a time: a day is counted from
 * everything recorded for it, and of two counts side by side each would keep an answer made without
 * what the other had just written. The same lock as `oneAtATime` of nights/trackers.ts, which cannot
 * be imported here: it settles days, so it imports this file.
 */
async function oneAtATime(tx: Tx, userId: string): Promise<void> {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('no key update')
}

/** The days of the given habits, from the earliest day their statistics need up to `to`. */
async function loadLogs(tx: Tx, userId: string, loaded: LoadedHabit[], today: LocalDate, to: LocalDate = today): Promise<Map<string, HabitDays>> {
  const byHabit = new Map<string, HabitDays>(loaded.map((habit) => [habit.row.id, noDays()]))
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
  for (const row of rows) byHabit.get(row.habitId)?.logs.set(row.localDate, { ...row, auto: false })

  // A day the person did not log is as the rule of the habit counted it, once that says anything of
  // the day. What they logged by hand has the last word, and the count stays beside it.
  const ruled = loaded.filter(hasRule)
  if (ruled.length === 0) return byHabit
  const kinds = new Map(ruled.map((habit) => [habit.row.id, habit.row.kind]))
  const counts = await tx
    .select()
    .from(habitCounts)
    .where(and(eq(habitCounts.userId, userId), inArray(habitCounts.habitId, [...kinds.keys()]), gte(habitCounts.localDate, from), lte(habitCounts.localDate, to)))
  for (const row of counts) {
    const days = byHabit.get(row.habitId)
    if (!days) continue
    days.counts.set(row.localDate, row)
    if (row.status === null || days.logs.has(row.localDate)) continue
    // A yes/no habit has no amount, whatever its conditions counted.
    const value = kinds.get(row.habitId) === 'boolean' ? null : row.value
    days.logs.set(row.localDate, { habitId: row.habitId, localDate: row.localDate, status: row.status, value, updatedAt: row.updatedAt, auto: true })
  }
  return byHabit
}

/** What to count again. */
interface Asked {
  /** Which habits of the person, among those that are not deleted. */
  habits: SQL | undefined
  /** The days of a habit on which something its rule counts may be different now. */
  changed: (habit: LoadedHabit, clock: PersonClock) => readonly LocalDate[]
  /** Whether the points follow the counts. false leaves the ledger as it is. */
  points: boolean
}

/**
 * The days of a habit to count again when what is recorded changed on some days. Those days; the day
 * after one of them, when the rule in force there reaches back into the day before (a window over
 * midnight, the evening before a night); and under a rule over a week every later day of the week,
 * because its sum from Monday is different too. Of the days that follow, only those that have begun.
 */
function daysToCount(habit: LoadedHabit, changed: readonly LocalDate[], today: LocalDate): LocalDate[] {
  const ruleOn = (date: LocalDate): HabitRule | null => versionOn(habit.versions, date).rule
  const days = new Set(changed)
  for (const date of changed) {
    const next = addDays(date, 1)
    const rule = next <= today ? ruleOn(next) : null
    if (rule !== null && looksBack(rule)) days.add(next)
  }
  for (const date of [...days]) {
    const sunday = addDays(startOfIsoWeek(date), 6)
    for (const later of dateRange(addDays(date, 1), sunday < today ? sunday : today)) {
      if (ruleOn(later)?.weekly) days.add(later)
    }
  }
  // Before its first day the habit was not there to be kept.
  return [...days].filter((date) => date >= habit.row.startDate).sort()
}

/** What the rule in force on a day counted for it. null: no rule that day, or nothing any of its conditions could go by. */
function countOn(habit: LoadedHabit, date: LocalDate, dayOf: (date: LocalDate) => RuleDay): Count | null {
  const { rule, target, minimalTarget } = versionOn(habit.versions, date)
  if (rule === null) return null
  const { status, value, final, parts } = standingOn(dayOf, { kind: habit.row.kind as HabitKind, target, minimalTarget, rule }, date)
  return parts.some((part) => part.value !== null) ? { status, value, final, parts } : null
}

function sameCount(a: Count, b: Count): boolean {
  if (a.status !== b.status || a.value !== b.value || a.final !== b.final || a.parts.length !== b.parts.length) return false
  return a.parts.every((part, index) => part.value === b.parts[index]?.value && part.final === b.parts[index]?.final)
}

/** How many counts go into one statement: seven values each, well below what a statement can carry. */
const COUNTS_AT_ONCE = 1000

/**
 * Counts days of habits by their rules and keeps the answers (`habit_counts`): a row for a day on
 * which a condition has a number, none otherwise. Each day is counted by the version of the habit in
 * force on it. What has not changed is not written again.
 *
 * With `points`, the ledger follows: a day the rule calls kept earns its points and any other day
 * gives them back, unless the person logged that day by hand, which has the last word.
 *
 * Resolves to the points newly earned.
 */
async function countDays(userId: string, tx: Tx, now: Date, asked: Asked): Promise<number> {
  // Most people have no such habit, and they wait for nobody.
  const [any] = await tx
    .select({ id: habits.id })
    .from(habits)
    .where(and(eq(habits.userId, userId), isNull(habits.deletedAt), asked.habits))
    .limit(1)
  if (!any) return 0
  await oneAtATime(tx, userId)
  const loaded = await loadHabits(tx, userId, asked.habits)
  const clock = await clockOf(tx, userId, now)
  const wanted = loaded.map((habit) => ({ habit, days: daysToCount(habit, asked.changed(habit, clock), clock.today) })).filter(({ days }) => days.length > 0)
  const all = wanted.flatMap(({ days }) => days).sort()
  const [first, last] = [all[0], all.at(-1)]
  if (first === undefined || last === undefined) return 0

  const dayOf = await ruleDays(tx, userId, clock, first, last)
  const ids = wanted.map(({ habit }) => habit.row.id)
  const kept = await tx
    .select()
    .from(habitCounts)
    .where(and(eq(habitCounts.userId, userId), inArray(habitCounts.habitId, ids), gte(habitCounts.localDate, first), lte(habitCounts.localDate, last)))
  const before = new Map(kept.map((row) => [subjectOf(row.habitId, row.localDate), row]))

  const statuses = new Map<string, string | null>()
  const changed: (typeof habitCounts.$inferInsert)[] = []
  for (const { habit, days } of wanted) {
    const gone: LocalDate[] = []
    for (const date of days) {
      const subject = subjectOf(habit.row.id, date)
      const count = countOn(habit, date, dayOf)
      const was = before.get(subject)
      statuses.set(subject, count?.status ?? null)
      if (count === null) {
        if (was) gone.push(date)
      } else if (!was || !sameCount(was, count)) {
        changed.push({ habitId: habit.row.id, localDate: date, userId, ...count })
      }
    }
    if (gone.length > 0) await tx.delete(habitCounts).where(and(eq(habitCounts.userId, userId), eq(habitCounts.habitId, habit.row.id), inArray(habitCounts.localDate, gone)))
  }
  for (let at = 0; at < changed.length; at += COUNTS_AT_ONCE) {
    await tx
      .insert(habitCounts)
      .values(changed.slice(at, at + COUNTS_AT_ONCE))
      .onConflictDoUpdate({
        target: [habitCounts.habitId, habitCounts.localDate],
        set: { status: sql`excluded.status`, value: sql`excluded.value`, final: sql`excluded.final`, parts: sql`excluded.parts` }
      })
  }
  if (!asked.points) return 0

  const logged = await tx
    .select({ habitId: habitLogs.habitId, date: habitLogs.localDate })
    .from(habitLogs)
    .where(and(eq(habitLogs.userId, userId), inArray(habitLogs.habitId, ids), gte(habitLogs.localDate, first), lte(habitLogs.localDate, last)))
  const byHand = new Set(logged.map((row) => subjectOf(row.habitId, row.date)))
  const events = await tx
    .select({ subject: activityEvents.subject })
    .from(activityEvents)
    .where(and(eq(activityEvents.userId, userId), eq(activityEvents.type, 'habit_kept'), gte(activityEvents.localDate, first), lte(activityEvents.localDate, last)))
  const earned = new Set(events.map((row) => row.subject))
  let xp = 0
  for (const { habit, days } of wanted) {
    for (const date of days) {
      const subject = subjectOf(habit.row.id, date)
      // Logged by hand: the points of that day were settled when it was logged.
      if (byHand.has(subject)) continue
      const keeps = isKept((statuses.get(subject) ?? undefined) as HabitLogStatus | undefined)
      if (keeps && !earned.has(subject)) xp += (await recordActivity(userId, { type: 'habit_kept', subject, localDate: date, area: habit.row.area as Area }, tx)).xp
      else if (!keeps && earned.has(subject)) await revokeActivity(userId, 'habit_kept', subject, tx)
    }
  }
  return xp
}

/**
 * Brings what the rules of habits counted, and the points that follow from it, in line with what is
 * recorded for some days. Whatever changes those records calls this, in the same transaction: a
 * workout finished, reopened or removed, a check-in saved, a night measured or taken back, a journal
 * entry, steps, the phone, coding, the food diary and its targets. Reading a day calls it too,
 * because what a rule can say changes with the clock: a day ends, and only then is "at most" kept.
 * It counts the habits that have a rule and are neither archived nor deleted. Resolves to the points
 * newly earned.
 */
export async function settleHabits(userId: string, dates: readonly LocalDate[], tx: Tx, now: Date = new Date()): Promise<number> {
  if (dates.length === 0) return 0
  return countDays(userId, tx, now, { habits: and(isNull(habits.archivedAt), withRule), changed: () => dates, points: true })
}

/** The same for one day. */
export async function settleAutoHabits(userId: string, date: LocalDate, tx: Tx, now: Date = new Date()): Promise<number> {
  return settleHabits(userId, [date], tx, now)
}

/**
 * Counts the days of one habit again, whatever became of it: archived or not, and also when its
 * rule has just been taken away, which takes the counts of those days and their points with it.
 */
async function settleHabit(userId: string, habitId: string, changed: Asked['changed'], tx: Tx, now: Date): Promise<number> {
  return countDays(userId, tx, now, { habits: eq(habits.id, habitId), changed, points: true })
}

/**
 * Counts the days lived before habits had counts, for the habits of a person that were never
 * counted (backfill.ts), the archived ones too: one that comes back has its history. Until then a
 * habit that kept itself had its days worked out on every read. The ledger stays as it is, because
 * the points of those days were settled when they were lived. A habit without a rule has nothing to
 * count, and is done with as well.
 */
export async function countDaysLived(userId: string, tx: Tx, now: Date = new Date()): Promise<void> {
  const never = isNull(habits.countedAt)
  await countDays(userId, tx, now, { habits: and(never, withRule), changed: (habit, clock) => dateRange(habit.row.startDate, clock.today), points: false })
  await tx
    .update(habits)
    .set({ countedAt: now })
    .where(and(eq(habits.userId, userId), never, isNull(habits.deletedAt)))
}

function todayItem(habit: LoadedHabit, days: HabitDays, date: LocalDate): TodayHabit {
  const statuses = new Map([...days.logs].map(([day, row]) => [day, row.status as HabitLogStatus]))
  const log = days.logs.get(date)
  const count = days.counts.get(date)
  return {
    habit: toHabit(habit),
    due: isDueOn(versionOn(habit.versions, date).schedule, date),
    log: log ? toLog(log) : null,
    counted: count ? { value: count.value, final: count.final, parts: count.parts } : null,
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
    // Before the habit itself: its days are counted again at the end, and whoever counts days waits here first.
    await oneAtATime(tx, userId)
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

    // The days the change applies to are counted by the rule in force on them now. A workout done
    // earlier today already keeps a habit that is switched to "by itself" now, and a rule that is
    // taken away takes the counts of those days and their points with it.
    if (rule !== null || versions.some((version) => version.rule !== null)) {
      const archivedAt = existing?.archivedAt ?? null
      await settleHabit(
        userId,
        id,
        (_, clock) => {
          // In the archive a habit is not counted. One that comes back has the days it was away
          // counted as well, and one that is changed there only the days up to the one it left on.
          const left = archivedAt ? clock.dayOf(archivedAt) : null
          const from = left !== null && left < input.effectiveFrom ? left : input.effectiveFrom
          const to = left !== null && input.archived ? left : clock.today < input.effectiveFrom ? input.effectiveFrom : clock.today
          return dateRange(from, to)
        },
        tx,
        now
      )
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
  const days = await loadLogs(tx, userId, loaded, date)
  return loaded.map((habit) => todayItem(habit, days.get(habit.row.id) ?? noDays(), date))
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
  const known = await loadLogs(db, userId, loaded, to)
  return loaded.map((habit) => {
    const logged = (known.get(habit.row.id) ?? noDays()).logs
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
export async function logHabit(userId: string, habitId: string, date: LocalDate, input: HabitLogInput, today: LocalDate = date, now: Date = new Date()): Promise<LoggedHabit> {
  assertNotInFuture(date, now)
  return db.transaction(async (tx) => {
    // The points of the day are written here and where days are counted: one at a time.
    await oneAtATime(tx, userId)
    const habit = await loadHabit(tx, userId, habitId)
    const began = habit.row.startDate
    // Filling in a day before the habit's first day moves the first day back: the person had the habit then.
    if (date < began) {
      await tx.update(habits).set({ startDate: date }).where(eq(habits.id, habitId))
      habit.row.startDate = date
    }

    const resolved = resolveLog(habit.row.kind as HabitKind, versionOn(habit.versions, date), input)
    await tx
      .insert(habitLogs)
      .values({ habitId, localDate: date, userId, status: resolved.status, value: resolved.value })
      .onConflictDoUpdate({ target: [habitLogs.habitId, habitLogs.localDate], set: { status: resolved.status, value: resolved.value } })

    const subject = subjectOf(habitId, date)
    let xpGained = 0
    if (isKept(resolved.status)) {
      xpGained = (await recordActivity(userId, { type: 'habit_kept', subject, localDate: date, area: habit.row.area as Area }, tx)).xp
    } else {
      await revokeActivity(userId, 'habit_kept', subject, tx)
    }
    // The days the habit has now had before its first one are counted by its rule, like all its days.
    if (date < began && hasRule(habit)) await settleHabit(userId, habitId, () => dateRange(date, addDays(began, -1)), tx, now)

    const viewDay = today < date ? date : today
    const days = await loadLogs(tx, userId, [habit], viewDay)
    return { item: todayItem(habit, days.get(habitId) ?? noDays(), viewDay), xpGained }
  })
}

/** Takes back the log of a day (a mis-tap), and the points it earned. */
export async function clearHabitLog(userId: string, habitId: string, date: LocalDate, today: LocalDate = date, now: Date = new Date()): Promise<TodayHabit> {
  return db.transaction(async (tx) => {
    await oneAtATime(tx, userId)
    const habit = await loadHabit(tx, userId, habitId)
    await tx.delete(habitLogs).where(and(eq(habitLogs.habitId, habitId), eq(habitLogs.localDate, date), eq(habitLogs.userId, userId)))
    await revokeActivity(userId, 'habit_kept', subjectOf(habitId, date), tx)
    // Without a log by hand the day is the rule's again: what it counted decides, the points too.
    if (hasRule(habit)) await settleHabit(userId, habitId, () => [date], tx, now)
    const viewDay = today < date ? date : today
    const days = await loadLogs(tx, userId, [habit], viewDay)
    return todayItem(habit, days.get(habitId) ?? noDays(), viewDay)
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
  const days = (await loadLogs(db, userId, [habit], to)).get(habitId) ?? noDays()
  const item = todayItem(habit, days, to)
  const shown = [...days.logs.values()].filter((row) => row.localDate >= from).sort((a, b) => (a.localDate < b.localDate ? -1 : 1))
  return { habit: item.habit, from, to, logs: shown.map(toLog), stats: item.stats }
}
