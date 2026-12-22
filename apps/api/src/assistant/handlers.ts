import {
  AssistantActionSchema,
  type AssistantEvent,
  AssistantEventSchema,
  AssistantStateSchema,
  AssistantSummariesSchema,
  AssistantSummarySchema,
  ConversationListSchema,
  ConversationViewSchema,
  WeekListSchema,
  WeekReviewSchema
} from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import { streamSSE } from 'hono/streaming'
import type { AppEnv } from '../context'
import { checked, ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import type {
  askAssistantRoute,
  decideActionRoute,
  deleteConversationRoute,
  getAssistantRoute,
  getConversationRoute,
  getSummariesRoute,
  getWeekRoute,
  listConversationsRoute,
  listWeeksRoute,
  putAssistantSettingsRoute,
  putAssistantWeeklyRoute,
  putSummaryRoute
} from './contract'
import { answer, ask, decideAction, getConversation, getState, getSummaries, getWeek, listConversations, listWeeks, removeConversation, saveSettings, saveWeekly, writeSummary } from './service'

/** A proxy closes a connection that says nothing; the model may think for longer than that. */
const HEARTBEAT_MS = 15_000

export const getAssistantHandler: RouteHandler<typeof getAssistantRoute, AppEnv> = async (c) => ok(c, AssistantStateSchema, await getState(c.get('user').id))

export const putAssistantSettingsHandler: RouteHandler<typeof putAssistantSettingsRoute, AppEnv> = async (c) =>
  ok(c, AssistantStateSchema, await saveSettings(c.get('user').id, c.req.valid('json')))

export const putAssistantWeeklyHandler: RouteHandler<typeof putAssistantWeeklyRoute, AppEnv> = async (c) => ok(c, AssistantStateSchema, await saveWeekly(c.get('user').id, c.req.valid('json')))

export const listWeeksHandler: RouteHandler<typeof listWeeksRoute, AppEnv> = async (c) => ok(c, WeekListSchema, await listWeeks(c.get('user').id))

export const getWeekHandler: RouteHandler<typeof getWeekRoute, AppEnv> = async (c) => ok(c, WeekReviewSchema, await getWeek(c.get('user').id, c.req.valid('param').date))

export const listConversationsHandler: RouteHandler<typeof listConversationsRoute, AppEnv> = async (c) =>
  ok(c, ConversationListSchema, { items: await listConversations(c.get('user').id) })

export const getConversationHandler: RouteHandler<typeof getConversationRoute, AppEnv> = async (c) =>
  ok(c, ConversationViewSchema, await getConversation(c.get('user').id, c.req.valid('param').id))

export const deleteConversationHandler: RouteHandler<typeof deleteConversationRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeConversation(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const askAssistantHandler: RouteHandler<typeof askAssistantRoute, AppEnv> = async (c) => {
  const turn = await ask(c.get('user').id, c.req.valid('param').id, c.req.valid('json'))
  // Nothing between the server and the screen may hold the pieces back.
  c.header('X-Accel-Buffering', 'no')
  const response = streamSSE(c, async (stream) => {
    const heartbeat = setInterval(() => void stream.write(': waiting\n\n'), HEARTBEAT_MS)
    // Pieces leave in the order they came. A reader who left is written to in vain, which is fine.
    let sent: Promise<unknown> = Promise.resolve()
    const emit = (event: AssistantEvent) => {
      const data = JSON.stringify(checked(c, AssistantEventSchema, event))
      sent = sent.then(() => stream.writeSSE({ data })).catch(() => undefined)
    }
    try {
      await answer(turn, emit)
      await sent
    } finally {
      clearInterval(heartbeat)
    }
  })
  // The contract describes the events one by one; the response is the stream of them.
  return response as never
}

export const decideActionHandler: RouteHandler<typeof decideActionRoute, AppEnv> = async (c) => {
  const { accept, date } = c.req.valid('json')
  return ok(c, AssistantActionSchema, await decideAction(c.get('user').id, c.req.valid('param').id, accept, date))
}

export const getSummariesHandler: RouteHandler<typeof getSummariesRoute, AppEnv> = async (c) =>
  ok(c, AssistantSummariesSchema, await getSummaries(c.get('user').id, c.req.valid('query').date))

export const putSummaryHandler: RouteHandler<typeof putSummaryRoute, AppEnv> = async (c) => {
  const { kind, date } = c.req.valid('param')
  return ok(c, AssistantSummarySchema, await writeSummary(c.get('user').id, kind, date))
}
