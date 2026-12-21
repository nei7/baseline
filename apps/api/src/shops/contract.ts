/** Routes of the shops. No logic here. */
import { IdSchema, NearbyQuerySchema, NearbyShopsSchema, PlaceListSchema, PlaceQuerySchema, ShopInputSchema, ShopListSchema, ShopSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['shops'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

// These two only read, but where somebody is does not belong in an address: addresses end up in
// the logs of every proxy on the way.
export const findPlacesRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/shops/places',
  operationId: 'findPlaces',
  summary: 'Places for a town, a street or a postcode somebody typed; nothing is kept',
  request: { body: jsonBody(PlaceQuerySchema) },
  responses: { 200: json(PlaceListSchema, 'The places, the best first; empty when there are none'), ...sessionProblems }
})

export const findShopsRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/shops/nearby',
  operationId: 'findShops',
  summary: 'Supermarkets and convenience stores around a point; the point is not kept',
  request: { body: jsonBody(NearbyQuerySchema) },
  responses: { 200: json(NearbyShopsSchema, 'The shops, the nearest first, from OpenStreetMap'), ...sessionProblems }
})

export const listShopsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shops',
  operationId: 'listShops',
  summary: 'The shops the person goes to',
  responses: { 200: json(ShopListSchema, 'The shops, in the order they were added'), ...sessionProblems }
})

export const putShopRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/shops/{id}',
  operationId: 'putShop',
  summary: 'Add a shop to one\'s own; the id is chosen by the client',
  request: { params: idParams, body: jsonBody(ShopInputSchema) },
  responses: {
    200: json(ShopSchema, 'The shop. One that was added before keeps the id it has'),
    404: problem('The id belongs to a shop of somebody else'),
    409: problem('The shop was removed under this id'),
    ...sessionProblems
  }
})

export const deleteShopRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/shops/{id}',
  operationId: 'deleteShop',
  summary: 'Take a shop off one\'s own; answers the same whether or not it was there',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The shop is gone'), ...sessionProblems }
})
