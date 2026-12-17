/** Routes of the shopping list. No logic here. */
import { IdSchema, ShoppingItemInputSchema, ShoppingItemSchema, ShoppingListSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['shopping'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

export const listShoppingRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shopping/items',
  operationId: 'listShopping',
  summary: 'The shopping list: what to buy, and what is in the basket already',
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
    409: problem('The item was removed'),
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
