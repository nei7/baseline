/** Routes of the connections of other assistants: their switches, their keys, and what they did. No logic here. */
import { ConnectionChangeListSchema, ConnectionChangeSchema, ConnectionInputSchema, ConnectionKeySchema, ConnectionListSchema, ConnectionSchema, IdSchema, NewConnectionSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['connections'], security: sessionSecurity, middleware: [requireUser] }
const connectionParams = z.object({ id: IdSchema })

export const listConnectionsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/connections',
  operationId: 'listConnections',
  summary: 'The assistants the person connected, in the order they were added',
  responses: { 200: json(ConnectionListSchema, 'The connections, without their keys'), ...sessionProblems }
})

export const addConnectionRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/connections',
  operationId: 'addConnection',
  summary: 'Connect another assistant; its key is in this answer only',
  description: [
    'The key lets an assistant into the MCP server at `/api/mcp` and into nothing else. What it reads there leaves this server for the assistant the person connected,',
    'so every part has a switch. Adding and changing have one each, and are off unless the person says otherwise.'
  ].join('\n'),
  request: { body: jsonBody(NewConnectionSchema) },
  responses: { 200: json(ConnectionKeySchema, 'The connection and its key'), 409: problem('A connection with this id exists already'), ...sessionProblems }
})

export const saveConnectionRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/connections/{id}',
  operationId: 'saveConnection',
  summary: 'Change what a connection is called and what it may read, add and change; its key stays',
  request: { params: connectionParams, body: jsonBody(ConnectionInputSchema) },
  responses: { 200: json(ConnectionSchema, 'The connection as it is now'), 404: problem('No such connection'), ...sessionProblems }
})

export const renewConnectionKeyRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/connections/{id}/key',
  operationId: 'renewConnectionKey',
  summary: 'Give a connection a new key; the one before it stops working at once',
  request: { params: connectionParams },
  responses: { 200: json(ConnectionKeySchema, 'The connection and its new key'), 404: problem('No such connection'), ...sessionProblems }
})

export const ConnectionRemovedSchema = connectionParams.meta({ id: 'ConnectionRemoved' })

export const removeConnectionRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/connections/{id}',
  operationId: 'removeConnection',
  summary: 'Remove a connection with its key and the list of what it did; answers the same whether or not there was one',
  description: 'What the assistant added and changed stays in the app as it is. What was there before its changes can no longer be put back.',
  request: { params: connectionParams },
  responses: { 200: json(ConnectionRemovedSchema, 'The connection is gone'), ...sessionProblems }
})

export const listConnectionChangesRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/connections/{id}/changes',
  operationId: 'listConnectionChanges',
  summary: 'What a connection added and changed, the latest first, at most a hundred',
  request: { params: connectionParams },
  responses: { 200: json(ConnectionChangeListSchema, 'The additions and the changes'), 404: problem('No such connection'), ...sessionProblems }
})

export const restoreConnectionChangeRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/connections/{id}/changes/{changeId}/restore',
  operationId: 'restoreConnectionChange',
  summary: 'Put back what was there before a change',
  description: 'Only the last change of a thing, and only while the thing is as that change left it: what happened to it later is never written over. Asked twice, it is done once.',
  request: { params: z.object({ id: IdSchema, changeId: IdSchema }) },
  responses: {
    200: json(ConnectionChangeSchema, 'The change, now put back'),
    404: problem('No such connection or change'),
    409: problem('The thing was changed since or is gone, or this was an addition'),
    ...sessionProblems
  }
})
