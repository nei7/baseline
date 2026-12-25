/**
 * Routes of the products of the shops. No logic here. What is the same for everybody a browser may keep, and it asks
 * each time whether it has changed: that happens once a week.
 */
import { FoodIdsSchema, LocalDateSchema, ProductNutrientsSchema, ShopChainListSchema, ShopProductIdSchema, ShopProductListSchema, ShopProductQuerySchema, ShopProductSchema, ShopProductsLikeQuerySchema, ShopProductsLikeSchema, ShopProductsSchema, SimilarProductListSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { compress } from 'hono/compress'
import { etag } from 'hono/etag'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'

const guarded = { tags: ['shop products'], security: sessionSecurity }
const idParams = z.object({ id: ShopProductIdSchema })

export const listShopProductsRoute = createRoute({
  ...guarded,
  middleware: [requireUser, compress(), etag()],
  method: 'get',
  path: '/api/v1/shop-products',
  operationId: 'listShopProducts',
  summary: 'Food of the chains, on offer or not, with what is known of it, a part at a time; empty where nobody loaded it',
  request: { query: ShopProductQuerySchema },
  responses: { 200: json(ShopProductListSchema, 'As many of those wanted as were asked for, and how many there are in all'), ...sessionProblems }
})

export const listShopChainsRoute = createRoute({
  ...guarded,
  middleware: [requireUser, compress(), etag()],
  method: 'get',
  path: '/api/v1/shop-products/chains',
  operationId: 'listShopChains',
  summary: 'The chains there are products of',
  responses: { 200: json(ShopChainListSchema, 'The one with the most products first'), ...sessionProblems }
})

export const listMyShopProductsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shop-products/mine',
  operationId: 'listMyShopProducts',
  summary: "The products the person's offers of the last three months may be about, and the prices they have paid",
  middleware: [requireUser, compress()],
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(ShopProductsSchema, 'Which offer is about which of them says the app'), ...sessionProblems }
})

export const listProductsLikeRoute = createRoute({
  ...guarded,
  middleware: [requireUser, compress(), etag()],
  method: 'get',
  path: '/api/v1/shop-products/like',
  operationId: 'listShopProductsLike',
  summary: 'The same thing in other chains, what has the same name there, and what is of the same kind in any chain',
  request: { query: ShopProductsLikeQuerySchema },
  responses: { 200: json(ShopProductsLikeSchema, 'The most alike first'), ...sessionProblems }
})

export const findShopProductsOfFoodsRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/shop-products/of-foods',
  operationId: 'findShopProductsOfFoods',
  summary: 'The products of the shops that some foods of the app are. Nothing is saved: there are too many of them for an address',
  middleware: [requireUser, compress()],
  request: { body: jsonBody(FoodIdsSchema) },
  responses: { 200: json(ShopProductsSchema, 'In no order; several chains may have the same food'), ...sessionProblems }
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

export const getShopProductRoute = createRoute({
  ...guarded,
  middleware: [requireUser, compress(), etag()],
  method: 'get',
  path: '/api/v1/shop-products/{id}',
  operationId: 'getShopProduct',
  summary: 'One product, by any number its shop has it under',
  request: { params: idParams },
  responses: { 200: json(ShopProductSchema, 'The product'), 404: problem('There is no such product'), ...sessionProblems }
})

export const shopProductNutrientsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shop-products/{id}/nutrients',
  operationId: 'getShopProductNutrients',
  summary: 'The vitamins and minerals in 100 g of a product, worked out from its ingredients, next to what is enough for this person for a day',
  middleware: [requireUser],
  request: { params: idParams, query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(ProductNutrientsSchema, 'An estimate, or null where too little is known and for what nobody eats by the 100 g'), 404: problem('There is no such product'), ...sessionProblems }
})

export const shopProductPictureRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/shop-products/{id}/picture',
  operationId: 'getShopProductPicture',
  summary: 'The photograph of a product, kept on this server',
  middleware: [requireUser],
  request: { params: idParams },
  responses: { 200: { description: 'At most 480 pixels on a side', content: { 'image/webp': { schema: z.string().meta({ format: 'binary' }) } } }, 404: problem('There is no such product, or it has no picture'), 503: problem('The shop has not sent it yet: a moment later it may be here'), ...sessionProblems }
})
