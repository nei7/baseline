/** Routes of the journal. No logic here. */
import { IdSchema, JournalEntryInputSchema, JournalEntryListSchema, JournalEntrySavedSchema, JournalEntrySchema, LocalDateSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['mind'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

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
