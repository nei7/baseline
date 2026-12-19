/** The journal. */
import { z } from 'zod'
import { JOURNAL_KINDS } from '../content/journal-templates'
import { IdSchema, InstantSchema, LocalDateSchema } from './common'
import { ProgressSchema } from './progress'

export const JournalKindSchema = z.enum(JOURNAL_KINDS)

const journalFields = {
  /** The person's own day the entry belongs to. */
  date: LocalDateSchema,
  kind: JournalKindSchema,
  title: z.string().trim().max(120).nullable(),
  /** Free text. May be empty when the entry consists of answers. */
  body: z.string().max(20_000),
  /** Answers to the questions of the entry's kind, by the key of the question. */
  answers: z.record(z.string().min(1).max(40), z.string().max(5000))
}

const hasWords = (entry: { body: string, answers: Record<string, string> }) => entry.body.trim() !== '' || Object.values(entry.answers).some((answer) => answer.trim() !== '')

export const JournalEntryInputSchema = z
  .object(journalFields)
  .refine((entry) => Object.keys(entry.answers).length <= 12, { path: ['answers'], message: 'Too many answers' })
  .refine(hasWords, { path: ['body'], message: 'An entry needs at least a word' })
  .meta({ id: 'JournalEntryInput' })
export type JournalEntryInput = z.infer<typeof JournalEntryInputSchema>

export const JournalEntrySchema = z.object({ id: IdSchema, ...journalFields, createdAt: InstantSchema, updatedAt: InstantSchema }).meta({ id: 'JournalEntry' })
export type JournalEntry = z.infer<typeof JournalEntrySchema>

export const JournalEntryListSchema = z.object({ items: z.array(JournalEntrySchema) }).meta({ id: 'JournalEntryList' })

export const JournalEntrySavedSchema = z
  .object({ entry: JournalEntrySchema, xpGained: z.number().int(), progress: ProgressSchema })
  .meta({ id: 'JournalEntrySaved' })
