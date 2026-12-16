/** The journal, the questionnaires and the safety plan. */
import { z } from 'zod'
import { JOURNAL_KINDS } from '../content/journal-templates'
import { QUESTIONNAIRE_IDS, SEVERITIES } from '../content/questionnaires'
import { IdSchema, InstantSchema, LocalDateSchema } from './common'
import { ProgressSchema } from './progress'

// ---- journal ----------------------------------------------------------------------------------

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

// ---- questionnaires ---------------------------------------------------------------------------

export const QuestionnaireIdSchema = z.enum(QUESTIONNAIRE_IDS)

export const QuestionnaireResponseInputSchema = z
  .object({
    /** One answer per item, 0 (not at all) to 3 (nearly every day). */
    answers: z.array(z.number().int().min(0).max(3)).min(1).max(20),
    /** The extra question about everyday life, 0 to 3; null when the questionnaire has none or it was left out. */
    difficulty: z.number().int().min(0).max(3).nullable()
  })
  .meta({ id: 'QuestionnaireResponseInput' })
export type QuestionnaireResponseInput = z.infer<typeof QuestionnaireResponseInputSchema>

export const QuestionnaireResponseSchema = z
  .object({
    questionnaire: QuestionnaireIdSchema,
    date: LocalDateSchema,
    answers: z.array(z.number().int()),
    difficulty: z.number().int().nullable(),
    // Worked out by the server from the answers; never taken from the client.
    score: z.number().int(),
    severity: z.enum(SEVERITIES),
    followUp: z.boolean(),
    selfHarm: z.boolean(),
    updatedAt: InstantSchema
  })
  .meta({ id: 'QuestionnaireResponse' })
export type QuestionnaireResponse = z.infer<typeof QuestionnaireResponseSchema>

export const QuestionnaireResponseListSchema = z.object({ items: z.array(QuestionnaireResponseSchema) }).meta({ id: 'QuestionnaireResponseList' })

export const QuestionnaireResponseSavedSchema = z
  .object({ response: QuestionnaireResponseSchema, xpGained: z.number().int(), progress: ProgressSchema })
  .meta({ id: 'QuestionnaireResponseSaved' })

// ---- safety plan ------------------------------------------------------------------------------

const lines = z.array(z.string().trim().min(1).max(200)).max(12)
const contacts = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(80),
      phone: z.string().trim().min(1).max(30).nullable()
    })
  )
  .max(8)

const safetyPlanFields = {
  /** Thoughts, moods, situations that tell a crisis may be starting. */
  warningSigns: lines,
  /** Things to do alone that take the mind off it. */
  coping: lines,
  /** People and places that are a distraction, without talking about the crisis. */
  distractions: lines,
  /** People to ask for help. */
  supporters: contacts,
  /** Professionals and services to contact. */
  professionals: contacts,
  /** How to make the surroundings safer. */
  safePlace: lines,
  /** What is worth getting through this for. */
  reasons: lines
}

/**
 * A safety plan: a list made in a calmer moment of what to do, in order, when a crisis comes.
 * The sections follow the Safety Planning Intervention of Stanley and Brown (2012).
 */
export const SafetyPlanInputSchema = z.object(safetyPlanFields).meta({ id: 'SafetyPlanInput' })
export type SafetyPlanInput = z.infer<typeof SafetyPlanInputSchema>

export const SafetyPlanSchema = z.object({ ...safetyPlanFields, updatedAt: InstantSchema }).meta({ id: 'SafetyPlan' })
export type SafetyPlan = z.infer<typeof SafetyPlanSchema>

/** `plan` is null until the person writes one. */
export const SafetyPlanStateSchema = z.object({ plan: z.union([SafetyPlanSchema, z.null()]) }).meta({ id: 'SafetyPlanState' })
