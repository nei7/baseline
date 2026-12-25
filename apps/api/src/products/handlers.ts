import { ProductNutrientsSchema, ShopChainListSchema, ShopProductListSchema, ShopProductSchema, ShopProductsLikeSchema, ShopProductsSchema, SimilarProductListSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { findShopProductsOfFoodsRoute, getShopProductRoute, listMyShopProductsRoute, listProductsLikeRoute, listShopChainsRoute, listShopProductsRoute, otherProductsRoute, shopProductNutrientsRoute, shopProductPictureRoute } from './contract'
import { getShopProduct, listShopChains, listShopProducts, nutrientsOfShopProduct, otherProducts, pictureOfShopProduct, shopProductsFor, shopProductsLike, shopProductsOf } from './service'

/** It says nothing of the person but which chains go first, so a browser may keep it, and asks each time whether it has changed. */
const FOR_EVERYBODY = 'private, no-cache'

export const listShopProductsHandler: RouteHandler<typeof listShopProductsRoute, AppEnv> = async (c) => {
  c.header('Cache-Control', FOR_EVERYBODY)
  return ok(c, ShopProductListSchema, await listShopProducts(c.get('user').id, c.req.valid('query')))
}

export const listShopChainsHandler: RouteHandler<typeof listShopChainsRoute, AppEnv> = async (c) => {
  c.header('Cache-Control', FOR_EVERYBODY)
  return ok(c, ShopChainListSchema, await listShopChains())
}

export const listMyShopProductsHandler: RouteHandler<typeof listMyShopProductsRoute, AppEnv> = async (c) => ok(c, ShopProductsSchema, await shopProductsFor(c.get('user').id, c.req.valid('query').date))

export const listProductsLikeHandler: RouteHandler<typeof listProductsLikeRoute, AppEnv> = async (c) => {
  c.header('Cache-Control', FOR_EVERYBODY)
  const { category = null, id = null, ...asked } = c.req.valid('query')
  return ok(c, ShopProductsLikeSchema, await shopProductsLike({ ...asked, category, id }))
}

export const findShopProductsOfFoodsHandler: RouteHandler<typeof findShopProductsOfFoodsRoute, AppEnv> = async (c) => ok(c, ShopProductsSchema, await shopProductsOf(c.req.valid('json').foodIds))

export const otherProductsHandler: RouteHandler<typeof otherProductsRoute, AppEnv> = async (c) => ok(c, SimilarProductListSchema, await otherProducts(c.req.valid('query').q))

export const getShopProductHandler: RouteHandler<typeof getShopProductRoute, AppEnv> = async (c) => {
  c.header('Cache-Control', FOR_EVERYBODY)
  return ok(c, ShopProductSchema, await getShopProduct(c.req.valid('param').id))
}

export const shopProductNutrientsHandler: RouteHandler<typeof shopProductNutrientsRoute, AppEnv> = async (c) =>
  ok(c, ProductNutrientsSchema, { nutrients: await nutrientsOfShopProduct(c.get('user').id, c.req.valid('param').id, c.req.valid('query').date) })

export const shopProductPictureHandler: RouteHandler<typeof shopProductPictureRoute, AppEnv> = async (c) =>
  c.body(new Uint8Array(await pictureOfShopProduct(c.req.valid('param').id, c.req.raw.signal)), 200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=604800' })
