/** Routes of the shopping lists. No logic here. */
import { IdSchema, NamedListInputSchema, NamedListSchema, ShoppingItemInputSchema, ShoppingItemSchema, ShoppingListSchema, ShoppingSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['shopping'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

export const getShoppingRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shopping',
  operationId: 'getShopping',
  summary: 'All the shopping lists: what to buy on each, and what is in the basket already',
  responses: { 200: json(ShoppingSchema, 'The lists with a name, and the things on them and on the main one, in the order they were added'), ...sessionProblems }
})

export const putShoppingListRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/shopping/lists/{id}',
  operationId: 'putShoppingList',
  summary: 'Begin a list or rename it; the id is chosen by the client',
  request: { params: idParams, body: jsonBody(NamedListInputSchema) },
  responses: {
    200: json(NamedListSchema, 'The list as saved'),
    404: problem('The id belongs to a list of somebody else'),
    409: problem('The list was removed'),
    ...sessionProblems
  }
})

export const deleteShoppingListRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/shopping/lists/{id}',
  operationId: 'deleteShoppingList',
  summary: 'Remove a list with everything on it; answers the same whether or not it was there',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The list is gone'), ...sessionProblems }
})

export const listShoppingRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shopping/items',
  operationId: 'listShopping',
  summary: 'The main shopping list alone, for an app from before there were many',
  responses: { 200: json(ShoppingListSchema, 'The list, in the order things were added'), ...sessionProblems }
})

export const putShoppingItemRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/shopping/items/{id}',
  operationId: 'putShoppingItem',
  summary: 'Put something on the list, change it or tick it off; the id is chosen by the client',
  request: { params: idParams, body: jsonBody(ShoppingItemInputSchema) },
  responses: {
    200: json(ShoppingItemSchema, 'The item as saved'),
    404: problem('The id belongs to an item of somebody else'),
    409: problem('The item or its list was removed'),
    ...sessionProblems
  }
})

export const deleteShoppingItemRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/shopping/items/{id}',
  operationId: 'deleteShoppingItem',
  summary: 'Take something off the list; answers the same whether or not it was there',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The item is gone'), ...sessionProblems }
})
