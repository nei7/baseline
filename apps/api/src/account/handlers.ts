import { AccountExportSchema, CreatedInviteSchema, InviteCheckSchema, InviteListSchema, MeSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import { checkInvite, createInvite, listInvites, revokeInvite } from '../auth/invites'
import type { AppEnv } from '../context'
import { clientIp } from '../http/client-ip'
import { ApiError } from '../http/errors'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import { throttle } from '../http/throttle'
import {
  InviteRemovedSchema,
  type checkInviteRoute,
  type createInviteRoute,
  type deleteAccountRoute,
  type exportAccountRoute,
  type getMeRoute,
  type listInvitesRoute,
  type putProfileRoute,
  type revokeInviteRoute
} from './contract'
import { deleteAccount, exportAccount } from './data'
import { getMe, saveProfile } from './service'

export const getMeHandler: RouteHandler<typeof getMeRoute, AppEnv> = async (c) => ok(c, MeSchema, await getMe(c.get('user')))

export const putProfileHandler: RouteHandler<typeof putProfileRoute, AppEnv> = async (c) => ok(c, MeSchema, await saveProfile(c.get('user'), c.req.valid('json')))

export const exportAccountHandler: RouteHandler<typeof exportAccountRoute, AppEnv> = async (c) => {
  c.header('Content-Disposition', `attachment; filename="baseline-${new Date().toISOString().slice(0, 10)}.json"`)
  c.header('Cache-Control', 'no-store')
  return ok(c, AccountExportSchema, await exportAccount(c.get('user')))
}

export const deleteAccountHandler: RouteHandler<typeof deleteAccountRoute, AppEnv> = async (c) => {
  const { id } = c.get('user')
  await deleteAccount(id, c.req.valid('json').password, c.req.raw.headers)
  return ok(c, RemovedSchema, { id })
}

export const listInvitesHandler: RouteHandler<typeof listInvitesRoute, AppEnv> = async (c) =>
  ok(c, InviteListSchema, { items: await listInvites(c.get('user').id) })

export const createInviteHandler: RouteHandler<typeof createInviteRoute, AppEnv> = async (c) =>
  ok(c, CreatedInviteSchema, await createInvite(c.get('user').id, c.req.valid('json')))

export const revokeInviteHandler: RouteHandler<typeof revokeInviteRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await revokeInvite(c.get('user').id, id)
  return ok(c, InviteRemovedSchema, { id })
}

// A link is 256 bits of randomness, so guessing is hopeless; the limit only keeps the endpoint
// from being used to load the database.
const checkAllowed = throttle(30, 60_000)

export const checkInviteHandler: RouteHandler<typeof checkInviteRoute, AppEnv> = async (c) => {
  if (!checkAllowed(clientIp(c))) throw new ApiError(429, 'rate_limited', 'Too many checks from this address. Try again in a minute.')
  return ok(c, InviteCheckSchema, await checkInvite(c.req.valid('query').token))
}
