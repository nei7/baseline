/** Routes of the products of the shops. No logic here. */
import { ShopProductListSchema, SimilarProductListSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { compress } from 'hono/compress'
import { etag } from 'hono/etag'
import { requireUser } from '../auth/middleware'
import { json, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['shop products'], security: sessionSecurity }

export const listShopProductsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shop-products',
  operationId: 'listShopProducts',
  summary: 'Food from the sites of Biedronka, Lidl and Dino, on offer or not, with what is known of it; the same for everybody, and empty where nobody loaded it',
  // About a megabyte, a fifth of that when squeezed, that changes once a week: a browser that has it gets only a "not changed".
  middleware: [requireUser, compress(), etag()],
  responses: { 200: json(ShopProductListSchema, 'All of them'), ...sessionProblems }
})

export const otherProductsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shop-products/others',
  operationId: 'listOtherProducts',
  summary: 'Products of Open Food Facts by the words of their names, without those among the products of the shops: nobody knows who sells them, nor for how much',
  middleware: [requireUser],
  request: { query: z.object({ q: z.string().max(80).default('') }) },
  responses: { 200: json(SimilarProductListSchema, 'At most 24, the closest first; none for fewer than three letters'), ...sessionProblems }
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
