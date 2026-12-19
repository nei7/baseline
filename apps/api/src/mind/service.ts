/** The journal. */
import type { JournalEntry, JournalEntryInput, JournalKind, LocalDate } from '@baseline/shared'
import { and, desc, eq, gte, isNull, lte } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { journalEntries } from '../db/schema'
import { assertNotInFuture, settleAutoHabits } from '../habits/service'
import { ApiError } from '../http/errors'
import { recordActivity, revokeActivity } from '../progress/service'

type JournalRow = typeof journalEntries.$inferSelect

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
