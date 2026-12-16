/** The journal, the questionnaires and the safety plan. */
import {
  type JournalEntry,
  type JournalEntryInput,
  type JournalKind,
  type LocalDate,
  QUESTIONNAIRES,
  type QuestionnaireId,
  type QuestionnaireResponse,
  type QuestionnaireResponseInput,
  type SafetyPlan,
  type SafetyPlanInput,
  answersFit,
  scoreAnswers
} from '@baseline/shared'
import { and, asc, desc, eq, gte, isNull, lte } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { journalEntries, questionnaireResponses, safetyPlans } from '../db/schema'
import { assertNotInFuture, settleAutoHabits } from '../habits/service'
import { ApiError } from '../http/errors'
import { recordActivity, revokeActivity } from '../progress/service'

type JournalRow = typeof journalEntries.$inferSelect
type ResponseRow = typeof questionnaireResponses.$inferSelect

// ---- journal ----------------------------------------------------------------------------------

const toEntry = (row: JournalRow): JournalEntry => ({
  id: row.id,
  date: row.localDate,
  kind: row.kind as JournalKind,
  title: row.title,
  body: row.body,
  answers: row.answers,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString()
})

const ownEntry = (userId: string) => and(eq(journalEntries.userId, userId), isNull(journalEntries.deletedAt))

export async function listJournal(userId: string, from: LocalDate, to: LocalDate): Promise<JournalEntry[]> {
  if (from > to) throw new ApiError(422, 'validation_error', '`from` is after `to`.', [{ path: 'from', message: 'Later than `to`' }])
  const rows = await db
    .select()
    .from(journalEntries)
    .where(and(ownEntry(userId), gte(journalEntries.localDate, from), lte(journalEntries.localDate, to)))
    .orderBy(desc(journalEntries.localDate), desc(journalEntries.createdAt), desc(journalEntries.id))
  return rows.map(toEntry)
}

export async function getJournalEntry(userId: string, id: string): Promise<JournalEntry> {
  const [row] = await db
    .select()
    .from(journalEntries)
    .where(and(eq(journalEntries.id, id), ownEntry(userId)))
  if (!row) throw new ApiError(404, 'not_found', 'No journal entry with this id.')
  return toEntry(row)
}

/**
 * The points of the journal for a day follow what is there: an entry on the day earns them,
 * a day left without entries gives them back. Also lets habits kept by the journal follow.
 */
async function settleJournalDay(userId: string, date: LocalDate, tx: Tx): Promise<number> {
  const [any] = await tx
    .select({ id: journalEntries.id })
    .from(journalEntries)
    .where(and(ownEntry(userId), eq(journalEntries.localDate, date)))
    .limit(1)
  let gained = 0
  if (any) gained += (await recordActivity(userId, { type: 'journal_entry', subject: date, localDate: date }, tx)).xp
  else await revokeActivity(userId, 'journal_entry', date, tx)
  return gained + (await settleAutoHabits(userId, date, tx))
}

export interface SavedEntry {
  entry: JournalEntry
  xpGained: number
}

/** Creates an entry or replaces it; the same request sent twice leaves one entry. */
export async function saveJournalEntry(userId: string, id: string, input: JournalEntryInput): Promise<SavedEntry> {
  assertNotInFuture(input.date)
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(journalEntries).where(eq(journalEntries.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No journal entry with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This entry was deleted.')
    // Empty answers are not kept: an untouched question is not an answer.
    const answers = Object.fromEntries(Object.entries(input.answers).filter(([, text]) => text.trim() !== ''))
    const fields = { localDate: input.date, kind: input.kind, title: input.title || null, body: input.body, answers }
    const [row] = existing
      ? await tx.update(journalEntries).set(fields).where(eq(journalEntries.id, id)).returning()
      : await tx
          .insert(journalEntries)
          .values({ id, userId, ...fields })
          .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The entry was not saved.')
    let xpGained = await settleJournalDay(userId, row.localDate, tx)
    // An entry moved to another day takes its points along.
    if (existing && existing.localDate !== row.localDate) xpGained += await settleJournalDay(userId, existing.localDate, tx)
    return { entry: toEntry(row), xpGained }
  })
}

export async function removeJournalEntry(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const [gone] = await tx
      .update(journalEntries)
      .set({ deletedAt: now })
      .where(and(eq(journalEntries.id, id), ownEntry(userId)))
      .returning({ localDate: journalEntries.localDate })
    if (gone) await settleJournalDay(userId, gone.localDate, tx)
  })
}

// ---- questionnaires ---------------------------------------------------------------------------

function toResponse(row: ResponseRow): QuestionnaireResponse {
  const id = row.questionnaire as QuestionnaireId
  // The score is worked out here every time, from the answers and the rules in the code.
  return { questionnaire: id, date: row.localDate, answers: row.answers, difficulty: row.difficulty, ...scoreAnswers(QUESTIONNAIRES[id], row.answers), updatedAt: row.updatedAt.toISOString() }
}

export async function listResponses(userId: string, questionnaire: QuestionnaireId): Promise<QuestionnaireResponse[]> {
  const rows = await db
    .select()
    .from(questionnaireResponses)
    .where(and(eq(questionnaireResponses.userId, userId), eq(questionnaireResponses.questionnaire, questionnaire)))
    .orderBy(asc(questionnaireResponses.localDate))
  return rows.map(toResponse)
}

export interface SavedResponse {
  response: QuestionnaireResponse
  xpGained: number
}

/** Saves the answers of a day; saving again replaces them. The points are for answering, not for the score. */
export async function saveResponse(userId: string, questionnaire: QuestionnaireId, date: LocalDate, input: QuestionnaireResponseInput): Promise<SavedResponse> {
  assertNotInFuture(date)
  const definition = QUESTIONNAIRES[questionnaire]
  if (!answersFit(definition, input.answers)) {
    throw new ApiError(422, 'validation_error', `This questionnaire takes ${definition.items.length} answers from 0 to 3.`, [{ path: 'answers', message: 'Wrong number of answers' }])
  }
  return db.transaction(async (tx) => {
    const values = { answers: input.answers, difficulty: definition.difficulty ? input.difficulty : null }
    const [row] = await tx
      .insert(questionnaireResponses)
      .values({ userId, questionnaire, localDate: date, ...values })
      .onConflictDoUpdate({ target: [questionnaireResponses.userId, questionnaireResponses.questionnaire, questionnaireResponses.localDate], set: values })
      .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The answers were not saved.')
    const { xp } = await recordActivity(userId, { type: 'questionnaire_done', subject: `${questionnaire}:${date}`, localDate: date }, tx)
    return { response: toResponse(row), xpGained: xp }
  })
}

export async function removeResponse(userId: string, questionnaire: QuestionnaireId, date: LocalDate): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .delete(questionnaireResponses)
      .where(and(eq(questionnaireResponses.userId, userId), eq(questionnaireResponses.questionnaire, questionnaire), eq(questionnaireResponses.localDate, date)))
    await revokeActivity(userId, 'questionnaire_done', `${questionnaire}:${date}`, tx)
  })
}

// ---- safety plan ------------------------------------------------------------------------------

export async function getSafetyPlan(userId: string): Promise<SafetyPlan | null> {
  const [row] = await db.select().from(safetyPlans).where(eq(safetyPlans.userId, userId))
  return row ? { ...row.plan, updatedAt: row.updatedAt.toISOString() } : null
}

export interface SavedPlan {
  plan: SafetyPlan
  xpGained: number
}

export async function saveSafetyPlan(userId: string, input: SafetyPlanInput, today: LocalDate): Promise<SavedPlan> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(safetyPlans)
      .values({ userId, plan: input })
      .onConflictDoUpdate({ target: safetyPlans.userId, set: { plan: input } })
      .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The plan was not saved.')
    const hasContent = Object.values(input).some((section) => section.length > 0)
    // Once, for writing it down the first time. The subject never changes, so it cannot repeat.
    const xpGained = hasContent ? (await recordActivity(userId, { type: 'safety_plan_written', subject: 'safety-plan', localDate: today }, tx)).xp : 0
    return { plan: { ...row.plan, updatedAt: row.updatedAt.toISOString() }, xpGained }
  })
}
