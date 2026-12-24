/** Routes of the link with WakaTime. No logic here. Only a session opens them, and none of them answers with the token. */
import { CodingLinkInputSchema, CodingLinkSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['time'], security: sessionSecurity, middleware: [requireUser] }

export const getCodingLinkRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/coding/link',
  operationId: 'getCodingLink',
  summary: 'Whether the person linked WakaTime, how the last reading went, and how many days there are',
  responses: { 200: json(CodingLinkSchema, 'The link as it stands; `linked` is false when there is none'), ...sessionProblems }
})

export const putCodingLinkRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/coding/link',
  operationId: 'putCodingLink',
  summary: 'Link WakaTime with a token of the person, or replace the token',
  description:
    'The server asks WakaTime about the last days with the token before it keeps it. A token WakaTime does not take is not kept: the answer is then the link as it was (one made before stays as it is), with why this token was not taken in `problem`. A token that may read the totals of days but not their hours is kept, with `hours` false. The last week is read at once and older days afterwards, a week at a time, so the link read again a little later has more days.',
  request: { body: jsonBody(CodingLinkInputSchema) },
  responses: { 200: json(CodingLinkSchema, 'The link as it stands now'), ...sessionProblems }
})

export const removeCodingLinkRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/coding/link',
  operationId: 'removeCodingLink',
  summary: 'Forget the token, and with `days=true` the days read with it as well',
  description: 'Answers the same whether or not there was a link. Without `days` the days that were read stay.',
  request: { query: z.object({ days: z.enum(['true', 'false']).optional() }) },
  responses: { 200: json(CodingLinkSchema, 'The link as it stands now: none'), ...sessionProblems }
})

export const refreshCodingRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/coding/refresh',
  operationId: 'refreshCoding',
  summary: 'Read today and yesterday from WakaTime now instead of at the next hour',
  description: 'Without a link it answers with `linked` false and reads nothing.',
  responses: { 200: json(CodingLinkSchema, 'The link after the reading'), 429: problem('Asked for again too soon'), ...sessionProblems }
})
