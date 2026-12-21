/** Routes of the products of the shops. No logic here. */
import { ShopProductListSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { etag } from 'hono/etag'
import { requireUser } from '../auth/middleware'
import { json, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['shop products'], security: sessionSecurity }

export const listShopProductsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shop-products',
  operationId: 'listShopProducts',
  summary: 'Food from the sites of Biedronka and Lidl, on offer or not; the same for everybody, and empty where nobody loaded it',
  // Hundreds of kilobytes that change once a week: a browser that has them gets only a "not changed".
  middleware: [requireUser, etag()],
  responses: { 200: json(ShopProductListSchema, 'All of them'), ...sessionProblems }
})

export const shopProductPictureRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shop-products/{id}/picture',
  operationId: 'getShopProductPicture',
  summary: 'The photograph of a product, kept on this server',
  middleware: [requireUser],
  request: { params: z.object({ id: z.string().regex(/^[a-z]+-\d{1,20}$/) }) },
  responses: { 200: { description: 'At most 480 pixels on a side', content: { 'image/webp': { schema: z.string().meta({ format: 'binary' }) } } }, 404: problem('There is no such product, or it has no picture'), ...sessionProblems }
})
