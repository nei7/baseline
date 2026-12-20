import { LeafletPageSchema, OfferListSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import type { deleteOfferRoute, listOffersRoute, putOffersRoute, readLeafletRoute } from './contract'
import { readLeafletPage } from './leaflet'
import { listOffers, removeOffer, saveOffers } from './service'

export const readLeafletHandler: RouteHandler<typeof readLeafletRoute, AppEnv> = async (c) => ok(c, LeafletPageSchema, { offers: await readLeafletPage(c.get('user').id, c.req.valid('json')) })

export const listOffersHandler: RouteHandler<typeof listOffersRoute, AppEnv> = async (c) => ok(c, OfferListSchema, { items: await listOffers(c.get('user').id, c.req.valid('query').date) })

export const putOffersHandler: RouteHandler<typeof putOffersRoute, AppEnv> = async (c) => ok(c, OfferListSchema, { items: await saveOffers(c.get('user').id, c.req.valid('json')) })

export const deleteOfferHandler: RouteHandler<typeof deleteOfferRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeOffer(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}
