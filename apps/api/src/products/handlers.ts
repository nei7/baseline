import { ProductNutrientsSchema, ShopProductListSchema, SimilarProductListSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import type { listShopProductsRoute, otherProductsRoute, shopProductNutrientsRoute, shopProductPictureRoute } from './contract'
import { listShopProducts, nutrientsOfShopProduct, otherProducts, pictureOfShopProduct } from './service'

/** A browser may keep the list, and asks each time whether it has changed. Nothing in it is about the person. */
export const listShopProductsHandler: RouteHandler<typeof listShopProductsRoute, AppEnv> = async (c) => {
  c.header('Cache-Control', 'private, no-cache')
  return ok(c, ShopProductListSchema, await listShopProducts())
}

export const otherProductsHandler: RouteHandler<typeof otherProductsRoute, AppEnv> = async (c) => ok(c, SimilarProductListSchema, otherProducts(c.req.valid('query').q))

export const shopProductNutrientsHandler: RouteHandler<typeof shopProductNutrientsRoute, AppEnv> = async (c) =>
  ok(c, ProductNutrientsSchema, { nutrients: await nutrientsOfShopProduct(c.get('user').id, c.req.valid('param').id, c.req.valid('query').date) })

export const shopProductPictureHandler: RouteHandler<typeof shopProductPictureRoute, AppEnv> = async (c) =>
  c.body(new Uint8Array(await pictureOfShopProduct(c.req.valid('param').id)), 200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=604800' })
