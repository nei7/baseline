/** The progress screen: the year, achievements, the challenges of the week and goals. */
import {
  CHALLENGE_RULES,
  type ChallengeKey,
  type GoalInput,
  type LedgerEntry,
  type LocalDate,
  type ProgressGoal,
  type ProgressOverview,
  achievementsOf,
  addDays,
  challengeProgress,
  challengesFor,
  forecast,
  goalFraction,
  goalReached,
  lowestWeightFor,
  pacePerWeek,
  startOfIsoWeek,
  weeklyRate,
  weightTrend,
  yearStart
} from '@baseline/shared'
import { and, asc, eq, gt, gte, isNull, lte, sql } from 'drizzle-orm'
import { getProfile } from '../account/service'
import { listMeasurements } from '../body/service'
import { db } from '../db/client'
import { activityEvents, goals, weeklyChallenges } from '../db/schema'
import { ApiError } from '../http/errors'
import { getExerciseProgress } from '../training/service'
import { getProgress, recordActivity, revokeActivity } from './service'

type GoalRow = typeof goals.$inferSelect

// ---- goals ------------------------------------------------------------------------------------

/** How long back the pace is measured. */
const PACE_DAYS = 56

interface Standing {
  name: string | null
  currentKg: number
  perWeekKg: number | null
}

/** Where the person is now on the way a goal is about; null when nothing was ever recorded. */
async function standing(userId: string, goal: { kind: string, exerciseId: string | null }, today: LocalDate): Promise<Standing | null> {
  if (goal.kind === 'weight' || goal.exerciseId === null) {
    const trend = weightTrend(await listMeasurements(userId, 'weight', addDays(today, -365), today))
    const latest = trend.at(-1)
    return latest ? { name: null, currentKg: latest.trend, perWeekKg: weeklyRate(trend, today)?.perWeek ?? null } : null
  }
  const { exercise, sessions, bests } = await getExerciseProgress(userId, goal.exerciseId)
  if (bests.e1rm === null) return null
  const recent = sessions.filter((session) => session.date >= addDays(today, -PACE_DAYS)).flatMap(({ date, bests: { e1rm } }) => (e1rm === null ? [] : [{ date, value: e1rm }]))
  return { name: exercise.namePl ?? exercise.name, currentKg: bests.e1rm, perWeekKg: pacePerWeek(recent) }
}

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits

function toGoal(row: GoalRow, now: Standing | null, today: LocalDate): ProgressGoal {
  const currentKg = now?.currentKg ?? row.startKg
  const perWeekKg = now?.perWeekKg ?? null
  const reached = goalReached(row.startKg, row.targetKg, currentKg)
  return {
    id: row.id,
    kind: row.kind as ProgressGoal['kind'],
    exerciseId: row.exerciseId,
    exerciseName: now?.name ?? null,
    startKg: round(row.startKg, 1),
    startDate: row.startDate,
    targetKg: row.targetKg,
    currentKg: round(currentKg, 1),
    fraction: goalFraction(row.startKg, row.targetKg, currentKg),
    reached,
    perWeekKg: perWeekKg === null ? null : round(perWeekKg, 2),
    forecast: reached || perWeekKg === null ? null : forecast(currentKg, row.targetKg, perWeekKg, today)
  }
}

const ownGoal = (userId: string) => and(eq(goals.userId, userId), isNull(goals.deletedAt))

/** Sets a goal or changes its target. The way is measured from where the person was when it was set. */
export async function saveGoal(userId: string, id: string, input: GoalInput): Promise<ProgressGoal> {
  const now = await standing(userId, input, input.date)
  if (!now) throw new ApiError(422, 'validation_error', 'A goal starts from a number, and there is none yet.', [{ path: 'targetKg', message: 'Nothing recorded yet' }])
  if (input.kind === 'weight') {
    const height = (await getProfile(userId))?.heightCm
    if (height && input.targetKg < lowestWeightFor(height)) throw new ApiError(422, 'validation_error', 'This weight is below what the WHO calls underweight for the height.', [{ path: 'targetKg', message: 'underweight' }])
  }
  const row = await db.transaction(async (tx) => {
    const [existing] = await tx.select().from(goals).where(eq(goals.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No goal with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This goal was removed.')
    if (existing && (existing.kind !== input.kind || existing.exerciseId !== input.exerciseId)) throw new ApiError(409, 'conflict', 'A goal stays about the same thing; set a new one.')
    const [saved] = existing
      ? await tx.update(goals).set({ targetKg: input.targetKg }).where(eq(goals.id, id)).returning()
      : await tx.insert(goals).values({ id, userId, kind: input.kind, exerciseId: input.exerciseId, startKg: now.currentKg, startDate: input.date, targetKg: input.targetKg }).returning()
    return saved
  })
  if (!row) throw new ApiError(500, 'internal_error', 'The goal was not saved.')
  return toGoal(row, now, input.date)
}

export async function removeGoal(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(goals)
    .set({ deletedAt: now })
    .where(and(eq(goals.id, id), ownGoal(userId)))
}

async function listGoals(userId: string, today: LocalDate): Promise<ProgressGoal[]> {
  const rows = await db.select().from(goals).where(ownGoal(userId)).orderBy(asc(goals.createdAt), asc(goals.id))
  return Promise.all(rows.map(async (row) => toGoal(row, await standing(userId, row, today), today)))
}

// ---- the challenges of the week ---------------------------------------------------------------

/**
 * The challenges of the week of `today`: chosen when the week is first looked at, then fixed. One
 * that is reached earns its points; undone within the week, it gives them back.
 */
async function weekChallenges(userId: string, today: LocalDate, entries: LedgerEntry[]): Promise<ProgressOverview['challenges']> {
  const monday = startOfIsoWeek(today)
  const chosen = challengesFor(monday, entries).map((challenge, position) => ({ userId, weekStart: monday, position, ...challenge }))
  const ofWeek = () =>
    db
      .select()
      .from(weeklyChallenges)
      .where(and(eq(weeklyChallenges.userId, userId), eq(weeklyChallenges.weekStart, monday)))
      .orderBy(asc(weeklyChallenges.position))
  let rows = await ofWeek()
  if (rows.length === 0) {
    await db.insert(weeklyChallenges).values(chosen).onConflictDoNothing()
    rows = await ofWeek()
  }
  const challenges = rows.map((row) => {
    const key = row.key as ChallengeKey
    return { key, area: CHALLENGE_RULES[key].area, target: row.target, done: challengeProgress(key, monday, entries) }
  })
  for (const { key, area, target, done } of challenges) {
    const subject = `${monday}:${key}`
    if (done >= target) await recordActivity(userId, { type: 'challenge_done', subject, area, localDate: today })
    else await revokeActivity(userId, 'challenge_done', subject)
  }
  return challenges
}

// ---- everything at once -----------------------------------------------------------------------

export async function getOverview(userId: string, today: LocalDate): Promise<ProgressOverview> {
  const entries = await db
    .select({ type: activityEvents.type, subject: activityEvents.subject, date: activityEvents.localDate })
    .from(activityEvents)
    .where(eq(activityEvents.userId, userId))
    .orderBy(asc(activityEvents.localDate))
  // First the challenges: one that was just reached belongs to the level shown with it.
  const challenges = await weekChallenges(userId, today, entries)
  const [progress, days, goalList] = await Promise.all([
    getProgress(userId),
    db
      .select({ date: activityEvents.localDate, xp: sql<number>`sum(${activityEvents.xp})::int` })
      .from(activityEvents)
      .where(and(eq(activityEvents.userId, userId), gte(activityEvents.localDate, yearStart(today)), lte(activityEvents.localDate, today)))
      .groupBy(activityEvents.localDate)
      .having(gt(sql`sum(${activityEvents.xp})`, 0))
      .orderBy(asc(activityEvents.localDate)),
    listGoals(userId, today)
  ])
  return { progress, days, achievements: achievementsOf(entries), challenges, goals: goalList }
}
