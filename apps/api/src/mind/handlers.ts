import { JournalEntryListSchema, JournalEntrySavedSchema, JournalEntrySchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import { getProgress } from '../progress/service'
import type { deleteJournalEntryRoute, getJournalEntryRoute, listJournalRoute, putJournalEntryRoute } from './contract'
import { getJournalEntry, listJournal, removeJournalEntry, saveJournalEntry } from './service'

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
