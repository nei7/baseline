/** Routes of the assistant. No logic here. */
import {
  ActionDecisionSchema,
  AssistantActionSchema,
  AssistantAskSchema,
  AssistantEventSchema,
  AssistantSettingsInputSchema,
  AssistantStateSchema,
  AssistantSummariesSchema,
  AssistantSummarySchema,
  ConversationListSchema,
  ConversationViewSchema,
  IdSchema,
  LocalDateSchema,
  SUMMARY_KINDS
} from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['assistant'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

/** Why the model is not asked at all. */
const askProblems = {
  403: problem('The person has not switched the assistant on'),
  429: problem('The budget of this month is used up, or the model is busy'),
  503: problem('The server has no key to the model, or the model cannot be reached')
}

export const getAssistantRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/assistant',
  operationId: 'getAssistant',
  summary: 'Whether the assistant is there, what it may read, and what it cost this month',
  responses: { 200: json(AssistantStateSchema, 'The assistant as this person has it'), ...sessionProblems }
})

export const putAssistantSettingsRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/assistant/settings',
  operationId: 'putAssistantSettings',
  summary: 'Switch the assistant on or off and choose what it may read',
  request: { body: jsonBody(AssistantSettingsInputSchema) },
  responses: { 200: json(AssistantStateSchema, 'The assistant after the change'), ...sessionProblems }
})

export const listConversationsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/assistant/conversations',
  operationId: 'listConversations',
  summary: 'The latest conversations, newest first',
  responses: { 200: json(ConversationListSchema, 'Conversations without their messages'), ...sessionProblems }
})

export const getConversationRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/assistant/conversations/{id}',
  operationId: 'getConversation',
  summary: 'A conversation with its messages and proposals',
  request: { params: idParams },
  responses: { 200: json(ConversationViewSchema, 'The conversation'), 404: problem('No conversation with this id'), ...sessionProblems }
})

export const deleteConversationRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/assistant/conversations/{id}',
  operationId: 'deleteConversation',
  summary: 'Remove a conversation for good; what was accepted from it stays',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'Removed, or was not there'), ...sessionProblems }
})

export const askAssistantRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/assistant/conversations/{id}/messages',
  operationId: 'askAssistant',
  summary: 'Ask the assistant; the first question begins the conversation, whose id the client chooses',
  description:
    'The answer comes as server-sent events, one AssistantEvent in each `data` field, the last being `done` or `failed`. It is written to the end even when the connection is lost: read the conversation to get it. Sending the same message id again continues the same question.',
  request: { params: idParams, body: jsonBody(AssistantAskSchema) },
  responses: {
    200: { description: 'Events of the answer', content: { 'text/event-stream': { schema: AssistantEventSchema } } },
    404: problem('The conversation belongs to somebody else'),
    409: problem('The previous answer is still being written, or the conversation can no longer go on'),
    ...askProblems,
    ...sessionProblems
  }
})

export const decideActionRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/assistant/actions/{id}/decision',
  operationId: 'decideAssistantAction',
  summary: 'Accept or reject a proposal; accepting puts it into the app',
  request: { params: idParams, body: jsonBody(ActionDecisionSchema) },
  responses: { 200: json(AssistantActionSchema, 'The proposal with the decision; the first decision stays'), 404: problem('No proposal with this id'), ...sessionProblems }
})

export const getSummariesRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/assistant/summaries',
  operationId: 'getAssistantSummaries',
  summary: 'The summaries already written for a day and its week',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(AssistantSummariesSchema, 'Summaries; null where none was asked for'), ...sessionProblems }
})

export const putSummaryRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/assistant/summaries/{kind}/{date}',
  operationId: 'putAssistantSummary',
  summary: 'Write the summary of a day, or of its week up to that day, in place of an earlier one',
  request: { params: z.object({ kind: z.enum(SUMMARY_KINDS), date: LocalDateSchema }) },
  responses: { 200: json(AssistantSummarySchema, 'The summary, with the numbers it was written from'), 409: problem('There is nothing to write about yet'), ...askProblems, ...sessionProblems }
})
