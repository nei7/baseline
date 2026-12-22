/** Routes of the prices outside offers. No logic here. */
import { IdSchema, LocalDateSchema, PriceHistorySchema, PriceInputSchema, PriceListSchema, PriceSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['prices'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

export const listPricesRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/prices',
  operationId: 'listPrices',
  summary: 'Prices outside offers: those paid, those before an offer in leaflets, and Open Prices of the chains of one\'s shops',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(PriceListSchema, 'The prices of the last half a year before the day'), ...sessionProblems }
})

export const priceHistoryRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/prices/history/{id}',
  operationId: 'getPriceHistory',
  summary: 'What one thing has cost: in its offers, also those long over, and outside them; named by a product of a shop or by an offer about it',
  request: { params: z.object({ id: z.string().regex(/^(?:[a-z]+-\d{1,20}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/) }), query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(PriceHistorySchema, 'All prices known up to the day, in no order'), 404: problem('There is no such product and no such offer'), ...sessionProblems }
})

export const putPriceRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/prices/{id}',
  operationId: 'putPrice',
  summary: 'Note down a price paid, or change it; the id is chosen by the client',
  request: { params: idParams, body: jsonBody(PriceInputSchema) },
  responses: {
    200: json(PriceSchema, 'The price as saved'),
    404: problem('The id belongs to a price of somebody else'),
    409: problem('The price was removed under this id'),
    ...sessionProblems
  }
})

export const deletePriceRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/prices/{id}',
  operationId: 'deletePrice',
  summary: 'Take a price paid off; answers the same whether or not it was there',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The price is gone'), ...sessionProblems }
})
