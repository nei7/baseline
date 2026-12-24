import { EndedOffersSchema, LeafletPageSchema, OfferListSchema, OfferSchema, ProductNutrientsSchema, SimilarProductListSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import { ApiError } from '../http/errors'
import type { chooseProductRoute, deleteOfferRoute, listEndedOffersRoute, listOffersRoute, offerNutrientsRoute, offerPictureRoute, putOffersRoute, readLeafletRoute, similarProductsRoute } from './contract'
import { readLeafletPage } from './leaflet'
import { chooseProduct, productsLike } from './products'
import { endedOffers, listOffers, nutrientsOfOffer, offerById, pictureOf, removeOffer, saveOffers } from './service'

export const readLeafletHandler: RouteHandler<typeof readLeafletRoute, AppEnv> = async (c) => ok(c, LeafletPageSchema, { offers: await readLeafletPage(c.get('user').id, c.req.valid('json')) })

export const listOffersHandler: RouteHandler<typeof listOffersRoute, AppEnv> = async (c) => ok(c, OfferListSchema, { items: await listOffers(c.get('user').id, c.req.valid('query').date) })

export const listEndedOffersHandler: RouteHandler<typeof listEndedOffersRoute, AppEnv> = async (c) => ok(c, EndedOffersSchema, await endedOffers(c.get('user').id, c.req.valid('query').date))

/** The picture of an offer never changes, so a browser may keep it. Nothing in it is about the person. */
export const offerPictureHandler: RouteHandler<typeof offerPictureRoute, AppEnv> = async (c) =>
  c.body(new Uint8Array(await pictureOf(c.get('user').id, c.req.valid('param').id)), 200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=604800, immutable' })

export const offerNutrientsHandler: RouteHandler<typeof offerNutrientsRoute, AppEnv> = async (c) =>
  ok(c, ProductNutrientsSchema, { nutrients: await nutrientsOfOffer(c.get('user').id, c.req.valid('param').id, c.req.valid('query').date) })

export const similarProductsHandler: RouteHandler<typeof similarProductsRoute, AppEnv> = async (c) => ok(c, SimilarProductListSchema, await productsLike(c.get('user').id, c.req.valid('param').id))

export const chooseProductHandler: RouteHandler<typeof chooseProductRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const { id } = c.req.valid('param')
  const choice = c.req.valid('json')
  if (choice.barcode !== null && choice.foodId !== null) throw new ApiError(422, 'validation_error', 'A barcode or a food, not both.', [{ path: 'foodId', message: 'Give a barcode or a food' }])
  await chooseProduct(userId, id, choice)
  return ok(c, OfferSchema, await offerById(userId, id))
}

export const putOffersHandler: RouteHandler<typeof putOffersRoute, AppEnv> = async (c) => ok(c, OfferListSchema, { items: await saveOffers(c.get('user').id, c.req.valid('json')) })

export const deleteOfferHandler: RouteHandler<typeof deleteOfferRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeOffer(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}
