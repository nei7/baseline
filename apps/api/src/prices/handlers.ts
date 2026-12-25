import { PriceHistorySchema, PriceListSchema, PriceSchema, SitePricesSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import type { deletePriceRoute, findSitePricesRoute, listPricesRoute, priceHistoryRoute, putPriceRoute } from './contract'
import { findSitePrices, listPrices, pricesOfThing, removePrice, savePrice } from './service'

export const listPricesHandler: RouteHandler<typeof listPricesRoute, AppEnv> = async (c) => ok(c, PriceListSchema, await listPrices(c.get('user').id, c.req.valid('query').date))

export const findSitePricesHandler: RouteHandler<typeof findSitePricesRoute, AppEnv> = async (c) => ok(c, SitePricesSchema, await findSitePrices(c.get('user').id, c.req.valid('json')))

export const priceHistoryHandler: RouteHandler<typeof priceHistoryRoute, AppEnv> = async (c) => ok(c, PriceHistorySchema, await pricesOfThing(c.get('user').id, c.req.valid('param').id, c.req.valid('query').date))

export const putPriceHandler: RouteHandler<typeof putPriceRoute, AppEnv> = async (c) => ok(c, PriceSchema, await savePrice(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deletePriceHandler: RouteHandler<typeof deletePriceRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removePrice(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}
