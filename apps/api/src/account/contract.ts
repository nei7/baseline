/** Routes of the account: the logged-in person, their profile, their invitations. No logic here. */
import { AccountDeletionSchema, AccountExportSchema, CreatedInviteSchema, IdSchema, InviteCheckSchema, InviteInputSchema, InviteListSchema, MeSchema, ProfileSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, problems, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

export const getMeRoute = createRoute({
  method: 'get',
  path: '/api/v1/me',
  operationId: 'getMe',
  tags: ['account'],
  summary: 'The logged-in person and their profile',
  security: sessionSecurity,
  middleware: [requireUser] as const,
  responses: { 200: json(MeSchema, 'The person; `profile` is null until onboarding is finished'), ...sessionProblems }
})

export const putProfileRoute = createRoute({
  method: 'put',
  path: '/api/v1/me/profile',
  operationId: 'putProfile',
  tags: ['account'],
  summary: 'Save the whole profile (the first save finishes onboarding)',
  security: sessionSecurity,
  middleware: [requireUser] as const,
  request: { body: jsonBody(ProfileSchema) },
  responses: { 200: json(MeSchema, 'The person with the saved profile'), ...sessionProblems }
})

export const exportAccountRoute = createRoute({
  method: 'get',
  path: '/api/v1/me/export',
  operationId: 'exportAccount',
  tags: ['account'],
  summary: 'Everything the app keeps about the logged-in person, as a file',
  security: sessionSecurity,
  middleware: [requireUser] as const,
  responses: { 200: json(AccountExportSchema, 'All rows of the person, table by table'), ...sessionProblems }
})

export const deleteAccountRoute = createRoute({
  method: 'post',
  path: '/api/v1/me/delete',
  operationId: 'deleteAccount',
  tags: ['account'],
  summary: 'Remove the account and everything in it, for good; the password confirms it',
  security: sessionSecurity,
  middleware: [requireUser] as const,
  request: { body: jsonBody(AccountDeletionSchema) },
  responses: { 200: json(RemovedSchema, 'Nothing is left'), 403: problem('The password is wrong'), 429: problem('Too many wrong passwords'), ...sessionProblems }
})

export const listInvitesRoute = createRoute({
  method: 'get',
  path: '/api/v1/invites',
  operationId: 'listInvites',
  tags: ['account'],
  summary: 'Invitations the logged-in person created, newest first',
  security: sessionSecurity,
  middleware: [requireUser] as const,
  responses: { 200: json(InviteListSchema, 'Invitations, without their links'), ...sessionProblems }
})

export const createInviteRoute = createRoute({
  method: 'post',
  path: '/api/v1/invites',
  operationId: 'createInvite',
  tags: ['account'],
  summary: 'Create an invitation; its link is returned only by this call',
  security: sessionSecurity,
  middleware: [requireUser] as const,
  request: { body: jsonBody(InviteInputSchema) },
  responses: {
    200: json(CreatedInviteSchema, 'The invitation with its one-time link'),
    409: problem('An invitation with this id already exists'),
    ...sessionProblems
  }
})

export const InviteRemovedSchema = z.object({ id: IdSchema }).meta({ id: 'InviteRemoved' })

export const revokeInviteRoute = createRoute({
  method: 'delete',
  path: '/api/v1/invites/{id}',
  operationId: 'revokeInvite',
  tags: ['account'],
  summary: 'Remove an invitation that was not used yet',
  security: sessionSecurity,
  middleware: [requireUser] as const,
  request: { params: z.object({ id: IdSchema }) },
  responses: {
    200: json(InviteRemovedSchema, 'The invitation is gone'),
    404: problem('No invitation with this id'),
    409: problem('The invitation was already used'),
    ...sessionProblems
  }
})

export const checkInviteRoute = createRoute({
  method: 'get',
  path: '/api/v1/invites/check',
  operationId: 'checkInvite',
  tags: ['account'],
  summary: 'Whether a registration link can still be used (no login needed)',
  request: { query: z.object({ token: z.string().max(200) }) },
  responses: {
    200: json(InviteCheckSchema, 'Valid or not; never says why not'),
    429: problem('Too many checks from this address'),
    ...problems
  }
})
