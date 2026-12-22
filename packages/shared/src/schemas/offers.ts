/** Offers of shops: typed in by a person, read from a page of a leaflet they have, or from leaflets the server loads for them. */
import { z } from 'zod'
import { barcodeOf } from '../domain/barcode'
import { FOOD_CATEGORIES } from '../domain/nutrition'
import { OFFER_UNITS } from '../domain/offers'
import { INGREDIENTS_FROM, VALUES_FROM } from '../domain/shop-products'
import { IdSchema, InstantSchema, LocalDateSchema, orNull } from './common'
import { FoodScoreSchema } from './food-score'
import { MacrosSchema } from './nutrition'
import { SourcePageSchema } from './shop-products'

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

/** A product with what 100 g of it has: of Open Food Facts, from the copy this server has, of the catalogue, or the person's own. */
export const ProductFactsSchema = z
  .object({
    /** Of Open Food Facts. null for a food without a barcode, as the catalogue's are. */
    barcode: z.string().nullable(),
    /** The food in the app that is this product: one of the catalogue, or the person's own product with this barcode. */
    foodId: IdSchema.nullable(),
    name: z.string(),
    brand: z.string().nullable(),
    /** As printed: "200 g". */
    quantity: z.string().nullable(),
    /** GET /products/{barcode}/picture. */
    hasPicture: z.boolean(),
    /** A drink: its values are for 100 ml, and so are the conditions of the claims (domain/claims.ts). */
    liquid: z.boolean(),
    per100: MacrosSchema,
    /** null for what is not rated, and where too little is known. */
    score: orNull(FoodScoreSchema)
  })
  .meta({ id: 'ProductFacts' })
export type ProductFacts = z.infer<typeof ProductFactsSchema>

/** Who said which product an offer is about: the chain in its own data, the model among a few found by the name, or the person. */
export const OFFER_PRODUCT_SOURCES = ['chain', 'model', 'person'] as const
export type OfferProductSource = (typeof OFFER_PRODUCT_SOURCES)[number]

/** Another size of the same product counts as the same: what 100 g of it has does not change. */
export const OfferProductSchema = ProductFactsSchema.extend({
  by: z.enum(OFFER_PRODUCT_SOURCES),
  /** As printed on the pack, where the copy of Open Food Facts has them under its barcode. */
  ingredients: z.string().nullable()
}).meta({ id: 'OfferProduct' })
export type OfferProduct = z.infer<typeof OfferProductSchema>

/** What the name of an offer alone tells: worked out as for a product of a shop whose page says nothing of it. */
export const OfferKnownSchema = z
  .object({
    /** A drink: its values are for 100 ml. */
    liquid: z.boolean(),
    /** null where there is nothing to make an estimate from. */
    per100: orNull(MacrosSchema),
    per100From: z.enum(VALUES_FROM).nullable(),
    /** The page of its maker, or of another shop, where they are from one. */
    per100Page: orNull(SourcePageSchema),
    /** Of the same product on the page of its maker or of another shop, or in Open Food Facts. */
    ingredients: z.string().nullable(),
    ingredientsFrom: z.enum(INGREDIENTS_FROM).nullable(),
    /** As `per100Page`, for the ingredients. */
    ingredientsPage: orNull(SourcePageSchema),
    /** null for what is not rated, and where too little is known. */
    score: orNull(FoodScoreSchema)
  })
  .meta({ id: 'OfferKnown' })
export type OfferKnown = z.infer<typeof OfferKnownSchema>

/** One of the products GET /offers/{id}/products gave: a barcode of Open Food Facts or a food of the app. Both null: none of them. */
export const OfferProductInputSchema = z
  .object({
    barcode: z.string().refine((code) => barcodeOf(code) === code, 'Not a barcode').nullable(),
    foodId: IdSchema.nullable()
  })
  .meta({ id: 'OfferProductInput' })
export type OfferProductInput = z.infer<typeof OfferProductInputSchema>

export const OfferSchema = z
  .object({
    id: IdSchema,
    chain: z.string(),
    ...offerFields,
    validFrom: LocalDateSchema,
    validTo: LocalDateSchema,
    /** The leaflet, or the page of the product, the server read it from on its own, which nobody has checked. null once the person saved it. */
    leafletUrl: z.string().nullable(),
    /** The page of the product it is about on the site of its chain, where that is known. It stays when the person saves the offer. */
    productUrl: z.string().nullable(),
    /** The place on the page of the leaflet where it stood, or a photograph from the site of the chain: GET /offers/{id}/picture. */
    hasPicture: z.boolean(),
    /** The product it is about with what 100 g of it has, when that is known. */
    matched: orNull(OfferProductSchema),
    /** What its name alone tells, while nobody has said which product it is. null for what is not food, and once a product is matched. */
    known: orNull(OfferKnownSchema),
    createdAt: InstantSchema
  })
  .meta({ id: 'Offer' })
export type Offer = z.infer<typeof OfferSchema>

export const OfferListSchema = z.object({ items: z.array(OfferSchema) }).meta({ id: 'OfferList' })

/** The ids of the older offers of one thing, and that of its last one. */
export const EarlierOffersSchema = z.object({ last: IdSchema, ids: z.array(IdSchema) }).meta({ id: 'EarlierOffers' })
export type EarlierOffers = z.infer<typeof EarlierOffersSchema>

export const EndedOffersSchema = z
  .object({
    items: z.array(OfferSchema),
    /** Of what is on offer and of what is here: whoever has the address of an older offer finds the thing at its last one. */
    earlier: z.array(EarlierOffersSchema)
  })
  .meta({ id: 'EndedOffers' })
export type EndedOffers = z.infer<typeof EndedOffersSchema>

export const SimilarProductListSchema = z
  .object({
    /** The most alike first: of Open Food Facts, then foods of the catalogue. They are found by the name, so none of them has to be the one on offer. Volunteers type in those of Open Food Facts: they are to be compared with the label. */
    items: z.array(ProductFactsSchema),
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
