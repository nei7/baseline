/** The planner: tasks and events, the next round of a repeating task, and what other modules put on a calendar. */
import {
  type EnergyLevel,
  type LocalDate,
  type PlannerItem,
  type PlannerItemInput,
  type PlannerKind,
  type PlannerLayers,
  type Priority,
  QUESTIONNAIRES,
  type QuestionnaireId,
  type Repeat,
  dateRange,
  diffDays,
  isoWeekday,
  nextDue,
  nextRound
} from '@baseline/shared'
import { and, asc, desc, eq, gte, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import { derivedId } from '../db/catalog-id'
import { type Tx, db } from '../db/client'
import { plannerItems, programs, questionnaireResponses, workouts } from '../db/schema'
import { assertNotInFuture } from '../habits/service'
import { ApiError } from '../http/errors'
import { recordActivity, revokeActivity } from '../progress/service'

type Row = typeof plannerItems.$inferSelect

/** The longest stretch of days one request may ask about: a month of a calendar with the weeks around it, and then some. */
export const MAX_RANGE_DAYS = 100

function assertRange(from: LocalDate, to: LocalDate): void {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  if (diffDays(from, to) >= MAX_RANGE_DAYS) throw new ApiError(422, 'validation_error', `At most ${MAX_RANGE_DAYS} days at a time.`, [{ path: 'to', message: 'Too far from `from`' }])
}

const toItem = (row: Row): PlannerItem => ({
  id: row.id,
  kind: row.kind as PlannerKind,
  title: row.title,
  notes: row.notes,
  date: row.localDate,
  time: row.startTime,
  durationMin: row.durationMin,
  priority: row.priority as Priority,
  energy: row.energy as EnergyLevel | null,
  repeat: row.repeat ? { every: row.repeat.every, interval: row.repeat.interval, weekdays: [...row.repeat.weekdays], until: row.repeat.until } : null,
  doneDate: row.doneDate,
  activity: row.activity,
  seriesId: row.seriesId,
  doneAt: row.doneAt?.toISOString() ?? null,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString()
})

const own = (userId: string) => and(eq(plannerItems.userId, userId), isNull(plannerItems.deletedAt))

/**
 * What the plan has between two days: tasks planned for them or done on them, events on them,
 * and repeating events that may fall on them. With `open`, also every task still to do, whatever
 * its day: the ones from earlier days, later ones, and the ones not yet put on a day.
 */
export async function listPlanner(userId: string, from: LocalDate, to: LocalDate, open: boolean): Promise<PlannerItem[]> {
  assertRange(from, to)
  const between = or(
    and(gte(plannerItems.localDate, from), lte(plannerItems.localDate, to)),
    and(gte(plannerItems.doneDate, from), lte(plannerItems.doneDate, to)),
    and(eq(plannerItems.kind, 'event'), isNotNull(plannerItems.repeat), lte(plannerItems.localDate, to), sql`coalesce(${plannerItems.repeat}->>'until', '9999-12-31') >= ${from}`)
  )
  const wanted = open ? or(between, and(eq(plannerItems.kind, 'task'), isNull(plannerItems.doneAt))) : between
  const rows = await db
    .select()
    .from(plannerItems)
    .where(and(own(userId), wanted))
    .orderBy(asc(plannerItems.localDate), asc(plannerItems.startTime), asc(plannerItems.createdAt), asc(plannerItems.id))
  return rows.map(toItem)
}

// ---- rounds of a repeating task ---------------------------------------------------------------

/** The rule in one spelling, so two rules can be compared. */
const ruleKey = (repeat: Repeat | null): string => (repeat ? JSON.stringify([repeat.every, repeat.interval, [...repeat.weekdays].sort(), repeat.until]) : '')

/** The id of the round of a task on a day: always the same, so a request sent twice makes one round. */
const roundId = (row: Row, date: LocalDate): string => derivedId(`planner-round:${row.seriesId ?? row.id}:${date}`)

const nextRoundDate = (row: Row): LocalDate | null =>
  row.repeat && row.localDate && row.doneDate ? nextRound(row.repeatFrom ?? row.localDate, row.repeat, row.roundDate ?? row.localDate, row.doneDate) : null

/** Makes the next round of a repeating task that was just done. Nothing when the rule has ended or the round is already there. */
async function makeNextRound(tx: Tx, row: Row): Promise<Row | null> {
  const date = nextRoundDate(row)
  if (date === null) return null
  const fields = {
    kind: 'task',
    title: row.title,
    notes: row.notes,
    localDate: date,
    startTime: row.startTime,
    durationMin: row.durationMin,
    priority: row.priority,
    energy: row.energy,
    repeat: row.repeat,
    repeatFrom: row.repeatFrom ?? row.localDate,
    roundDate: date,
    seriesId: row.seriesId ?? row.id,
    doneAt: null,
    doneDate: null,
    // What to expect of an activity is asked again each time.
    activity: row.activity ? { expectPleasure: null, expectMastery: null, gotPleasure: null, gotMastery: null } : null
  }
  const [made] = await tx
    .insert(plannerItems)
    .values({ id: roundId(row, date), userId: row.userId, ...fields })
    // A round taken back earlier (the task was opened again) comes back as new.
    .onConflictDoUpdate({
      target: plannerItems.id,
      set: { ...fields, deletedAt: null, createdAt: sql`now()` },
      setWhere: and(eq(plannerItems.userId, row.userId), isNotNull(plannerItems.deletedAt))
    })
    .returning()
  return made ?? null
}

/**
 * Takes back the round that was made when `row` was done, now that the task is open again. Only
 * a round nobody touched: one that was changed or done since is the person's own by now.
 */
async function takeBackNextRound(tx: Tx, row: Row, now: Date): Promise<string | null> {
  const date = nextRoundDate(row)
  if (date === null) return null
  const [gone] = await tx
    .update(plannerItems)
    .set({ deletedAt: now })
    .where(and(eq(plannerItems.id, roundId(row, date)), own(row.userId), isNull(plannerItems.doneAt), sql`${plannerItems.updatedAt} = ${plannerItems.createdAt}`))
    .returning({ id: plannerItems.id })
  return gone?.id ?? null
}

// ---- saving -----------------------------------------------------------------------------------

export interface SavedItem {
  item: PlannerItem
  next: PlannerItem | null
  removedId: string | null
  xpGained: number
}

/**
 * Creates an item or replaces it; the same request sent twice leaves one item. Ticking a task
 * off earns its points for that day and, when the task repeats, makes its next round; opening it
 * again gives the points back and takes the untouched round away.
 */
export async function savePlannerItem(userId: string, id: string, input: PlannerItemInput, now: Date = new Date()): Promise<SavedItem> {
  if (input.doneDate !== null) assertNotInFuture(input.doneDate, now)
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(plannerItems).where(eq(plannerItems.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No planner item with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This item was deleted.')

    const doneDate = input.kind === 'task' ? input.doneDate : null
    // A rule that stays keeps counting from where it started, also when this round moves to another day.
    const sameRule = existing !== undefined && ruleKey(existing.repeat) === ruleKey(input.repeat)
    const fields = {
      kind: input.kind,
      title: input.title,
      notes: input.notes,
      localDate: input.date,
      startTime: input.time,
      durationMin: input.durationMin,
      priority: input.priority,
      energy: input.energy,
      repeat: input.repeat,
      repeatFrom: input.repeat === null ? null : sameRule ? existing.repeatFrom : input.date,
      roundDate: input.repeat === null ? null : sameRule ? existing.roundDate : input.date,
      doneDate,
      // The moment it was first ticked off stays when the task is changed afterwards.
      doneAt: doneDate === null ? null : (existing?.doneAt ?? now),
      activity: input.kind === 'task' ? input.activity : null
    }
    const [row] = existing
      ? await tx.update(plannerItems).set(fields).where(eq(plannerItems.id, id)).returning()
      : await tx
          .insert(plannerItems)
          .values({ id, userId, seriesId: null, ...fields })
          .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The item was not saved.')

    let xpGained = 0
    const was = existing?.doneDate ?? null
    if (was !== null && was !== row.doneDate) await revokeActivity(userId, 'task_done', id, tx)
    if (row.doneDate !== null && was !== row.doneDate) xpGained = (await recordActivity(userId, { type: 'task_done', subject: id, localDate: row.doneDate }, tx)).xp

    let next: Row | null = null
    let removedId: string | null = null
    if (was === null && row.doneDate !== null) next = await makeNextRound(tx, row)
    else if (was !== null && row.doneDate === null && existing) removedId = await takeBackNextRound(tx, existing, now)

    return { item: toItem(row), next: next ? toItem(next) : null, removedId, xpGained }
  })
}

/** Removes an item. A repeating task removed while open has no further rounds. Points earned by doing it stay: it was done. */
export async function removePlannerItem(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(plannerItems)
    .set({ deletedAt: now })
    .where(and(eq(plannerItems.id, id), own(userId)))
}

// ---- what else is on the days -----------------------------------------------------------------

/**
 * What training and the questionnaires put on the days between `from` and `to`: workouts done,
 * the days from `today` on that the active plan has a workout for, and the day a questionnaire
 * answered before comes round again (waiting on `today` once that day has passed).
 */
export async function getPlannerLayers(userId: string, from: LocalDate, to: LocalDate, today: LocalDate): Promise<PlannerLayers> {
  assertRange(from, to)

  const done = await db
    .select({ workoutId: workouts.id, date: workouts.localDate, name: workouts.name })
    .from(workouts)
    .where(and(eq(workouts.userId, userId), isNull(workouts.deletedAt), isNotNull(workouts.finishedAt), gte(workouts.localDate, from), lte(workouts.localDate, to)))
    .orderBy(asc(workouts.localDate), asc(workouts.startedAt))
  const trained = new Set(done.map((workout) => workout.date))

  const [program] = await db
    .select({ days: programs.days })
    .from(programs)
    .where(and(eq(programs.userId, userId), eq(programs.active, true), isNull(programs.deletedAt)))
  const planned: PlannerLayers['workouts'] = []
  if (program) {
    for (const date of dateRange(from > today ? from : today, to)) {
      // A day with a workout done already shows that one.
      if (trained.has(date)) continue
      const day = program.days.find((candidate) => candidate.weekdays.includes(isoWeekday(date)))
      if (day) planned.push({ date, name: day.name, done: false, workoutId: null })
    }
  }

  const answered = await db
    .select({ questionnaire: questionnaireResponses.questionnaire, date: questionnaireResponses.localDate })
    .from(questionnaireResponses)
    .where(eq(questionnaireResponses.userId, userId))
    .orderBy(desc(questionnaireResponses.localDate))
  const questionnaires: PlannerLayers['questionnaires'] = []
  const seen = new Set<string>()
  for (const row of answered) {
    // Newest first: the first row of a questionnaire is its last answer.
    if (seen.has(row.questionnaire)) continue
    seen.add(row.questionnaire)
    const questionnaire = QUESTIONNAIRES[row.questionnaire as QuestionnaireId]
    const due = questionnaire ? nextDue(questionnaire, row.date) : null
    if (due === null) continue
    const date = due < today ? today : due
    if (date >= from && date <= to) questionnaires.push({ date, questionnaire: row.questionnaire as QuestionnaireId })
  }

  const workoutsOnDays = [...done.map((workout) => ({ ...workout, done: true })), ...planned].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return { workouts: workoutsOnDays, questionnaires: questionnaires.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.questionnaire < b.questionnaire ? -1 : 1)) }
}
