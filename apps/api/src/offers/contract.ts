/** Routes of the offers. No logic here. */
import { EndedOffersSchema, IdSchema, LeafletPageInputSchema, LeafletPageSchema, LocalDateSchema, OfferListSchema, OfferProductInputSchema, OfferSchema, OffersInputSchema, ProductNutrientsSchema, SimilarProductListSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['offers'], security: sessionSecurity, middleware: [requireUser] }

/** A picture of a page does not fit into what every other request has to do with. */
export const LEAFLET_PATH = '/api/v1/offers/read'

export const readLeafletRoute = createRoute({
  ...guarded,
  method: 'post',
  path: LEAFLET_PATH,
  operationId: 'readLeaflet',
  summary: 'Read the offers on one page of a leaflet with the model; nothing is saved, and the picture is not kept',
  request: { body: jsonBody(LeafletPageInputSchema) },
  responses: {
    200: json(LeafletPageSchema, 'What the model read, for the person to check'),
    429: problem('The budget of this month is used up, or the model is busy'),
    503: problem('This server has no key to the model, or the model did not read the page'),
    ...sessionProblems
  }
})

export const listOffersRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/offers',
  operationId: 'listOffers',
  summary: 'The offers that hold on a day or begin later',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(OfferListSchema, 'The offers, by shop'), ...sessionProblems }
})

/** A route of its own, not a parameter of the list: copies of the app from before it never see an offer that is over. */
export const listEndedOffersRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/offers/ended',
  operationId: 'listEndedOffers',
  summary: 'Things that were on offer in the last 90 days: the last offer of each that is not on offer now, and the newest with a picture when the last one has none',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(EndedOffersSchema, 'The offers, by shop, and the ids of older ones of the same things'), ...sessionProblems }
})

export const offerPictureRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/offers/{id}/picture',
  operationId: 'getOfferPicture',
  summary: 'What an offer looks like: the place on the page of the leaflet where it stood',
  request: { params: z.object({ id: IdSchema }) },
  responses: { 200: { description: 'At most 480 pixels on a side', content: { 'image/webp': { schema: z.string().meta({ format: 'binary' }) } } }, 404: problem('There is no such offer, or it has no picture'), ...sessionProblems }
})

export const offerNutrientsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/offers/{id}/nutrients',
  operationId: 'getOfferNutrients',
  summary: 'The vitamins and minerals in 100 g of what an offer is about, by its product or else by its name, next to what is enough for this person for a day',
  request: { params: z.object({ id: IdSchema }), query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(ProductNutrientsSchema, 'An estimate, or null where too little is known, for what nobody eats by the 100 g and for what is no food'), 404: problem('No offer with this id'), ...sessionProblems }
})

export const similarProductsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/offers/{id}/products',
  operationId: 'listSimilarProducts',
  summary: 'Products an offer may be about, from Open Food Facts and the catalogue of foods, found by the name',
  request: { params: z.object({ id: IdSchema }) },
  responses: { 200: json(SimilarProductListSchema, 'A few at most, or none'), 404: problem('No offer with this id'), ...sessionProblems }
})

export const chooseProductRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/offers/{id}/product',
  operationId: 'chooseOfferProduct',
  summary: 'Say which product an offer is about, or that it is none of those found; the server does not change it afterwards',
  request: { params: z.object({ id: IdSchema }), body: jsonBody(OfferProductInputSchema) },
  responses: {
    200: json(OfferSchema, 'The offer with its product'),
    404: problem('No offer with this id, or no such product or food'),
    ...sessionProblems
  }
})

export const putOffersRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/offers',
  operationId: 'putOffers',
  summary: 'Save offers, all or none; the ids are chosen by the client',
  request: { body: jsonBody(OffersInputSchema) },
  responses: {
    200: json(OfferListSchema, 'The offers as saved, in the order they were sent'),
    404: problem('An id belongs to an offer of somebody else'),
    409: problem('An offer was removed'),
    ...sessionProblems
  }
})

export const deleteOfferRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/offers/{id}',
  operationId: 'deleteOffer',
  summary: 'Remove an offer; answers the same whether or not it was there',
  request: { params: z.object({ id: IdSchema }) },
  responses: { 200: json(RemovedSchema, 'The offer is gone'), ...sessionProblems }
})
