/** Offers of shops, typed in by a person or read from a page of a leaflet they have. */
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
  .object({ id: IdSchema, chain: z.string(), ...offerFields, validFrom: LocalDateSchema, validTo: LocalDateSchema, createdAt: InstantSchema })
  .meta({ id: 'Offer' })
export type Offer = z.infer<typeof OfferSchema>

export const OfferListSchema = z.object({ items: z.array(OfferSchema) }).meta({ id: 'OfferList' })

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
