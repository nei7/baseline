/** Routes of the journal, the questionnaires and the safety plan. No logic here. */
import {
  IdSchema,
  JournalEntryInputSchema,
  JournalEntryListSchema,
  JournalEntrySavedSchema,
  JournalEntrySchema,
  LocalDateSchema,
  ProgressSchema,
  QuestionnaireIdSchema,
  QuestionnaireResponseInputSchema,
  QuestionnaireResponseListSchema,
  QuestionnaireResponseSavedSchema,
  SafetyPlanInputSchema,
  SafetyPlanSchema,
  SafetyPlanStateSchema
} from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['mind'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })
const responseParams = z.object({ questionnaire: QuestionnaireIdSchema, date: LocalDateSchema })

// ---- journal ----------------------------------------------------------------------------------

export const listJournalRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/journal',
  operationId: 'listJournal',
  summary: 'Journal entries between two days, newest first',
  request: { query: z.object({ from: LocalDateSchema, to: LocalDateSchema }) },
  responses: { 200: json(JournalEntryListSchema, 'Entries with their text'), ...sessionProblems }
})

export const getJournalEntryRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/journal/{id}',
  operationId: 'getJournalEntry',
  summary: 'One journal entry',
  request: { params: idParams },
  responses: { 200: json(JournalEntrySchema, 'The entry'), 404: problem('No entry with this id'), ...sessionProblems }
})

export const putJournalEntryRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/journal/{id}',
  operationId: 'putJournalEntry',
  summary: 'Create a journal entry or replace it; the id is chosen by the client',
  request: { params: idParams, body: jsonBody(JournalEntryInputSchema) },
  responses: {
    200: json(JournalEntrySavedSchema, 'The entry as saved, and the new level'),
    404: problem('The id belongs to an entry of somebody else'),
    409: problem('The entry was deleted'),
    ...sessionProblems
  }
})

export const deleteJournalEntryRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/journal/{id}',
  operationId: 'deleteJournalEntry',
  summary: 'Remove a journal entry; answers the same whether or not there was one',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The entry is gone'), ...sessionProblems }
})

// ---- questionnaires ---------------------------------------------------------------------------

export const listQuestionnaireResponsesRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/questionnaires/{questionnaire}/responses',
  operationId: 'listQuestionnaireResponses',
  summary: 'Every time the person filled in a questionnaire, oldest first, each with its score',
  request: { params: z.object({ questionnaire: QuestionnaireIdSchema }) },
  responses: { 200: json(QuestionnaireResponseListSchema, 'Answers with the score and the severity band worked out from them'), ...sessionProblems }
})

export const putQuestionnaireResponseRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/questionnaires/{questionnaire}/responses/{date}',
  operationId: 'putQuestionnaireResponse',
  summary: 'Save the answers of a day; sending them again replaces them',
  request: { params: responseParams, body: jsonBody(QuestionnaireResponseInputSchema) },
  responses: { 200: json(QuestionnaireResponseSavedSchema, 'The answers with their score, and the new level'), ...sessionProblems }
})

export const QuestionnaireResponseRemovedSchema = z.object({ questionnaire: QuestionnaireIdSchema, date: LocalDateSchema }).meta({ id: 'QuestionnaireResponseRemoved' })

export const deleteQuestionnaireResponseRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/questionnaires/{questionnaire}/responses/{date}',
  operationId: 'deleteQuestionnaireResponse',
  summary: 'Remove the answers of a day; answers the same whether or not there were any',
  request: { params: responseParams },
  responses: { 200: json(QuestionnaireResponseRemovedSchema, 'The answers are gone'), ...sessionProblems }
})

// ---- safety plan ------------------------------------------------------------------------------

export const getSafetyPlanRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/safety-plan',
  operationId: 'getSafetyPlan',
  summary: "The person's safety plan, or null when they have not written one",
  responses: { 200: json(SafetyPlanStateSchema, 'The plan'), ...sessionProblems }
})

export const SafetyPlanSavedSchema = z.object({ plan: SafetyPlanSchema, xpGained: z.number().int(), progress: ProgressSchema }).meta({ id: 'SafetyPlanSaved' })

export const putSafetyPlanRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/safety-plan',
  operationId: 'putSafetyPlan',
  summary: 'Write the safety plan, or replace it whole',
  request: { query: z.object({ date: LocalDateSchema }), body: jsonBody(SafetyPlanInputSchema) },
  responses: { 200: json(SafetyPlanSavedSchema, 'The plan as saved, and the new level'), ...sessionProblems }
})
