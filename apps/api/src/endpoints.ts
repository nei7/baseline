/**
 * The one table that says, for every route of the contract, which handler serves it.
 * Each module keeps its routes in `contract.ts` and its handlers in `handlers.ts`; this file only
 * lists them. After adding a row run `pnpm contract`.
 */
import type { RouteConfig, RouteHandler } from '@hono/zod-openapi'
import { checkInviteRoute, createInviteRoute, getMeRoute, listInvitesRoute, putProfileRoute, revokeInviteRoute } from './account/contract'
import { checkInviteHandler, createInviteHandler, getMeHandler, listInvitesHandler, putProfileHandler, revokeInviteHandler } from './account/handlers'
import type { AppEnv } from './context'
import { healthRoute } from './meta/contract'
import { healthHandler } from './meta/handlers'
import { getProgressRoute } from './progress/contract'
import { getProgressHandler } from './progress/handlers'

export interface Endpoint {
  route: RouteConfig
  // Handlers are typed against their own route where they are defined; the table itself is heterogeneous.
  handler: RouteHandler<any, AppEnv>
}

const endpoint = (route: RouteConfig, handler: RouteHandler<any, AppEnv>): Endpoint => ({ route, handler })

export const endpointId = (entry: Endpoint): string => entry.route.operationId ?? `${entry.route.method.toUpperCase()} ${entry.route.path}`

/** Whether the route lets a request in only with a session (its contract says so with `security`). */
export const needsSession = (entry: Endpoint): boolean => (entry.route.security ?? []).length > 0

export const endpoints: Endpoint[] = [
  endpoint(healthRoute, healthHandler),

  endpoint(getMeRoute, getMeHandler),
  endpoint(putProfileRoute, putProfileHandler),
  // Registered before /api/v1/invites/{id}, which would otherwise read "check" as an id.
  endpoint(checkInviteRoute, checkInviteHandler),
  endpoint(listInvitesRoute, listInvitesHandler),
  endpoint(createInviteRoute, createInviteHandler),
  endpoint(revokeInviteRoute, revokeInviteHandler),

  endpoint(getProgressRoute, getProgressHandler)
]
