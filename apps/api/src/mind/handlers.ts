import {
  JournalEntryListSchema,
  JournalEntrySavedSchema,
  JournalEntrySchema,
  QuestionnaireResponseListSchema,
  QuestionnaireResponseSavedSchema,
  SafetyPlanStateSchema
} from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import { getProgress } from '../progress/service'
import {
  QuestionnaireResponseRemovedSchema,
  SafetyPlanSavedSchema,
  type deleteJournalEntryRoute,
  type deleteQuestionnaireResponseRoute,
  type getJournalEntryRoute,
  type getSafetyPlanRoute,
  type listJournalRoute,
  type listQuestionnaireResponsesRoute,
  type putJournalEntryRoute,
  type putQuestionnaireResponseRoute,
  type putSafetyPlanRoute
} from './contract'
import { getJournalEntry, getSafetyPlan, listJournal, listResponses, removeJournalEntry, removeResponse, saveJournalEntry, saveResponse, saveSafetyPlan } from './service'

export const listJournalHandler: RouteHandler<typeof listJournalRoute, AppEnv> = async (c) => {
  const { from, to } = c.req.valid('query')
  return ok(c, JournalEntryListSchema, { items: await listJournal(c.get('user').id, from, to) })
}

export const getJournalEntryHandler: RouteHandler<typeof getJournalEntryRoute, AppEnv> = async (c) =>
  ok(c, JournalEntrySchema, await getJournalEntry(c.get('user').id, c.req.valid('param').id))

export const putJournalEntryHandler: RouteHandler<typeof putJournalEntryRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const saved = await saveJournalEntry(userId, c.req.valid('param').id, c.req.valid('json'))
  return ok(c, JournalEntrySavedSchema, { ...saved, progress: await getProgress(userId) })
}

export const deleteJournalEntryHandler: RouteHandler<typeof deleteJournalEntryRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeJournalEntry(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const listQuestionnaireResponsesHandler: RouteHandler<typeof listQuestionnaireResponsesRoute, AppEnv> = async (c) =>
  ok(c, QuestionnaireResponseListSchema, { items: await listResponses(c.get('user').id, c.req.valid('param').questionnaire) })

export const putQuestionnaireResponseHandler: RouteHandler<typeof putQuestionnaireResponseRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const { questionnaire, date } = c.req.valid('param')
  const saved = await saveResponse(userId, questionnaire, date, c.req.valid('json'))
  return ok(c, QuestionnaireResponseSavedSchema, { ...saved, progress: await getProgress(userId) })
}

export const deleteQuestionnaireResponseHandler: RouteHandler<typeof deleteQuestionnaireResponseRoute, AppEnv> = async (c) => {
  const { questionnaire, date } = c.req.valid('param')
  await removeResponse(c.get('user').id, questionnaire, date)
  return ok(c, QuestionnaireResponseRemovedSchema, { questionnaire, date })
}

export const getSafetyPlanHandler: RouteHandler<typeof getSafetyPlanRoute, AppEnv> = async (c) =>
  ok(c, SafetyPlanStateSchema, { plan: await getSafetyPlan(c.get('user').id) })

export const putSafetyPlanHandler: RouteHandler<typeof putSafetyPlanRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const saved = await saveSafetyPlan(userId, c.req.valid('json'), c.req.valid('query').date)
  return ok(c, SafetyPlanSavedSchema, { ...saved, progress: await getProgress(userId) })
}
