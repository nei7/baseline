/** Offers of shops: typed in by a person, read from a page of a leaflet they have, or from leaflets the server loads for them. */
import { z } from 'zod'
import { FOOD_CATEGORIES } from '../domain/nutrition'
import { OFFER_UNITS } from '../domain/offers'
import { IdSchema, InstantSchema, LocalDateSchema } from './common'

const price = z.number().int().min(1).max(1_000_000)

const offerFields = {
  /** As the leaflet says it. */
  name: z.string().trim().min(1).max(160),
  /** What it is in plain words ("marchew"): the shopping list and recipes find it by this. */
  product: z.string().trim().min(1).max(80),
  /** null for what is not food. */
  category: z.enum(FOOD_CATEGORIES).nullable(),
  /** How much the price is for, in `unit`: 1 kg is 1000 g. */
  amount: z.number().min(0.1).max(100_000).nullable(),
  unit: z.enum(OFFER_UNITS).nullable(),
  /** In grosze. null when there is only a condition. */
  priceGr: price.nullable(),
  regularPriceGr: price.nullable(),
  /** What has to be done for the price: "z aplikacją", "2 + 1 gratis". */
  condition: z.string().trim().min(1).max(120).nullable()
}

export const OfferInputSchema = z
  .object({ chain: z.string().trim().min(1).max(60), ...offerFields, validFrom: LocalDateSchema, validTo: LocalDateSchema })
  .refine((offer) => (offer.amount === null) === (offer.unit === null), { path: ['amount'], message: 'An amount needs a unit, and a unit an amount' })
  .refine((offer) => offer.priceGr !== null || offer.condition !== null, { path: ['priceGr'], message: 'An offer needs a price or a condition' })
  .refine((offer) => offer.validFrom <= offer.validTo, { path: ['validTo'], message: 'It ends before it begins' })
  .meta({ id: 'OfferInput' })
export type OfferInput = z.infer<typeof OfferInputSchema>

export const MAX_OFFERS_AT_ONCE = 200

export const OfferEntrySchema = z.object({ id: IdSchema, offer: OfferInputSchema }).meta({ id: 'OfferEntry' })

export const OffersInputSchema = z
  .object({ items: z.array(OfferEntrySchema).min(1).max(MAX_OFFERS_AT_ONCE) })
  .refine(({ items }) => new Set(items.map((item) => item.id)).size === items.length, { path: ['items'], message: 'An id is there twice' })
  .meta({ id: 'OffersInput' })
export type OffersInput = z.infer<typeof OffersInputSchema>

export const OfferSchema = z
  .object({
    id: IdSchema,
    chain: z.string(),
    ...offerFields,
    validFrom: LocalDateSchema,
    validTo: LocalDateSchema,
    /** The leaflet the server read it from on its own, which nobody has checked. null once the person saved it. */
    leafletUrl: z.string().nullable(),
    /** The place on the page of the leaflet where it stood: GET /offers/{id}/picture. */
    hasPicture: z.boolean(),
    createdAt: InstantSchema
  })
  .meta({ id: 'Offer' })
export type Offer = z.infer<typeof OfferSchema>

export const OfferListSchema = z.object({ items: z.array(OfferSchema) }).meta({ id: 'OfferList' })

/** A product Open Food Facts knows, with what 100 g of it has. Volunteers type it in: it is to be compared with the label. */
export const SimilarProductSchema = z
  .object({
    /** Its picture: GET /products/{barcode}/picture. */
    barcode: z.string(),
    name: z.string(),
    brand: z.string().nullable(),
    /** As printed: "200 g". */
    quantity: z.string().nullable(),
    kcal: z.number(),
    proteinG: z.number(),
    fatG: z.number(),
    carbsG: z.number(),
    fiberG: z.number().nullable(),
    sugarsG: z.number().nullable(),
    satFatG: z.number().nullable(),
    saltG: z.number().nullable(),
    /** The person's own product with this barcode. */
    foodId: IdSchema.nullable()
  })
  .meta({ id: 'SimilarProduct' })
export type SimilarProduct = z.infer<typeof SimilarProductSchema>

export const SimilarProductListSchema = z
  .object({
    /** The most alike first. They are found by the name, so none of them has to be the one on offer. */
    items: z.array(SimilarProductSchema),
    /** The day of the copy of Open Food Facts they come from. */
    asOf: LocalDateSchema
  })
  .meta({ id: 'SimilarProductList' })
export type SimilarProductList = z.infer<typeof SimilarProductListSchema>

// ---- a page of a leaflet ----------------------------------------------------------------------

/** The longest a picture of a page may be, in base64. */
export const MAX_PAGE_LENGTH = 3_500_000

export const LeafletPageInputSchema = z
  .object({
    /** One page as a JPEG, in base64. It goes to the model and is kept nowhere. */
    jpeg: z.string().min(100).max(MAX_PAGE_LENGTH),
    /** The person's today, to know the year of "od 21.12". */
    date: LocalDateSchema
  })
  .meta({ id: 'LeafletPageInput' })
export type LeafletPageInput = z.infer<typeof LeafletPageInputSchema>

/** An offer as the model read it: for the person to check. What it was not sure of is null. */
export const OfferDraftSchema = z.object({ ...offerFields, validFrom: LocalDateSchema.nullable(), validTo: LocalDateSchema.nullable() }).meta({ id: 'OfferDraft' })
export type OfferDraft = z.infer<typeof OfferDraftSchema>

export const LeafletPageSchema = z.object({ offers: z.array(OfferDraftSchema) }).meta({ id: 'LeafletPage' })
export type LeafletPage = z.infer<typeof LeafletPageSchema>

// ---- leaflets the server loads by itself ------------------------------------------------------

/** The chains whose leaflets the server can load, named as in the list of shops. */
export const LEAFLET_CHAINS = ['Biedronka', 'Dino', 'Netto', 'Stokrotka', 'Aldi', 'POLOmarket', 'Lidl'] as const
export const LeafletChainSchema = z.enum(LEAFLET_CHAINS)
export type LeafletChain = z.infer<typeof LeafletChainSchema>

export const LeafletSettingsSchema = z
  .object({
    on: z.boolean(),
    /** How many days from one look at the shops to the next. */
    everyDays: z.number().int().min(1).max(14),
    chains: z.array(LeafletChainSchema).max(LEAFLET_CHAINS.length)
  })
  .refine(({ chains }) => new Set(chains).size === chains.length, { path: ['chains'], message: 'A chain is there twice' })
  .refine(({ on, chains }) => !on || chains.length > 0, { path: ['chains'], message: 'Choose a chain' })
  .meta({ id: 'LeafletSettings' })
export type LeafletSettings = z.infer<typeof LeafletSettingsSchema>

/** Why a round ended early: the share of the budget is used up, or the model did not answer. */
export const LeafletProblemSchema = z.enum(['budget', 'model'])
export type LeafletProblem = z.infer<typeof LeafletProblemSchema>

export const LoadedLeafletSchema = z
  .object({
    id: IdSchema,
    chain: z.string(),
    title: z.string(),
    url: z.string(),
    validFrom: LocalDateSchema.nullable(),
    validTo: LocalDateSchema.nullable(),
    pages: z.number().int(),
    /** Pages dealt with, those the model could not read included. */
    pagesDone: z.number().int(),
    pagesFailed: z.number().int(),
    offers: z.number().int()
  })
  .meta({ id: 'LoadedLeaflet' })
export type LoadedLeaflet = z.infer<typeof LoadedLeafletSchema>

export const LeafletsSchema = z
  .object({
    /** false when this server has no key to the model. */
    available: z.boolean(),
    settings: LeafletSettingsSchema,
    /** A round is going on right now. */
    working: z.boolean(),
    lastAt: InstantSchema.nullable(),
    nextAt: InstantSchema.nullable(),
    problem: LeafletProblemSchema.nullable(),
    /** Chains whose page did not answer, or looks different than it used to. */
    unreachable: z.array(z.string()),
    /** What reading by itself cost this month, and the most it may, in US dollars. */
    spentUsd: z.number(),
    limitUsd: z.number(),
    /** Those that have not ended, with what was read from them. */
    items: z.array(LoadedLeafletSchema)
  })
  .meta({ id: 'Leaflets' })
export type Leaflets = z.infer<typeof LeafletsSchema>
