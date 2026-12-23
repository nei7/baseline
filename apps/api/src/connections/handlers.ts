import { ConnectionChangeListSchema, ConnectionChangeSchema, ConnectionKeySchema, ConnectionListSchema, ConnectionSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import {
  ConnectionRemovedSchema,
  type addConnectionRoute,
  type listConnectionChangesRoute,
  type listConnectionsRoute,
  type removeConnectionRoute,
  type renewConnectionKeyRoute,
  type restoreConnectionChangeRoute,
  type saveConnectionRoute
} from './contract'
import { listConnectionChanges, restoreConnectionChange } from './edits'
import { addConnection, listConnections, ownConnection, removeConnection, renewConnectionKey, saveConnection } from './service'

export const listConnectionsHandler: RouteHandler<typeof listConnectionsRoute, AppEnv> = async (c) => ok(c, ConnectionListSchema, { items: await listConnections(c.get('user').id) })

export const addConnectionHandler: RouteHandler<typeof addConnectionRoute, AppEnv> = async (c) => ok(c, ConnectionKeySchema, await addConnection(c.get('user').id, c.req.valid('json')))

export const saveConnectionHandler: RouteHandler<typeof saveConnectionRoute, AppEnv> = async (c) =>
  ok(c, ConnectionSchema, await saveConnection(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const renewConnectionKeyHandler: RouteHandler<typeof renewConnectionKeyRoute, AppEnv> = async (c) =>
  ok(c, ConnectionKeySchema, await renewConnectionKey(c.get('user').id, c.req.valid('param').id))

export const removeConnectionHandler: RouteHandler<typeof removeConnectionRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeConnection(c.get('user').id, id)
  return ok(c, ConnectionRemovedSchema, { id })
}

export const listConnectionChangesHandler: RouteHandler<typeof listConnectionChangesRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const { id } = await ownConnection(userId, c.req.valid('param').id)
  return ok(c, ConnectionChangeListSchema, { items: await listConnectionChanges(userId, id) })
}

export const restoreConnectionChangeHandler: RouteHandler<typeof restoreConnectionChangeRoute, AppEnv> = async (c) => {
  const { id, changeId } = c.req.valid('param')
  return ok(c, ConnectionChangeSchema, await restoreConnectionChange(c.get('user').id, id, changeId))
}
