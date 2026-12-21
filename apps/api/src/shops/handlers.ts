import { NearbyShopsSchema, PlaceListSchema, ShopListSchema, ShopSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import { placesFor, shopsNear } from './catalog'
import type { deleteShopRoute, findPlacesRoute, findShopsRoute, listShopsRoute, putShopRoute } from './contract'
import { listShops, removeShop, saveShop } from './service'

export const findPlacesHandler: RouteHandler<typeof findPlacesRoute, AppEnv> = async (c) => ok(c, PlaceListSchema, { places: placesFor(c.req.valid('json').query) })

export const findShopsHandler: RouteHandler<typeof findShopsRoute, AppEnv> = async (c) => {
  const { lat, lon, radiusM } = c.req.valid('json')
  return ok(c, NearbyShopsSchema, shopsNear({ lat, lon }, radiusM))
}

export const listShopsHandler: RouteHandler<typeof listShopsRoute, AppEnv> = async (c) => ok(c, ShopListSchema, { items: await listShops(c.get('user').id) })

export const putShopHandler: RouteHandler<typeof putShopRoute, AppEnv> = async (c) => ok(c, ShopSchema, await saveShop(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deleteShopHandler: RouteHandler<typeof deleteShopRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeShop(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}
