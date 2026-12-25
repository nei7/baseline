/** Prices outside offers: those the person typed in, those on the site of a chain, the prices before an offer in their leaflets, and Open Prices. */
import { z } from 'zod'
import type { LocalDate } from '../dates'
import { OFFER_UNITS } from '../domain/offers'
import { PAST_PRICE_SOURCES, type PastPrice } from '../domain/price-history'
import { PRICE_SOURCES } from '../domain/shopping-cost'
import { IdSchema, LocalDateSchema } from './common'

const price = z.number().int().min(1).max(1_000_000)

const priceFields = {
  chain: z.string().trim().min(1).max(60),
  /** What it is, as on the shopping list: offers and the list find it by this. */
  name: z.string().trim().min(1).max(120),
  /** In grosze, for `amount` of `unit`; without them for one pack or piece. */
  priceGr: price,
  amount: z.number().min(0.1).max(100_000).nullable(),
  unit: z.enum(OFFER_UNITS).nullable(),
  /** Sold by weight: the price is for `amount` and any weight can be bought, as carrots are. */
  loose: z.boolean()
}

/** What it is in plain words, where the name is that of one product: "Masło" for "Masło ekstra (Pilos)". The list finds the price by either. */
const plainName = z.string().trim().min(1).max(120).nullable()

/** Nobody types in older ones: a day before it is a slip, as the year 226 is. */
export const FIRST_PRICE_DAY: LocalDate = '2000-01-01'

/** A price the person paid. */
export const PriceInputSchema = z
  .object({
    ...priceFields,
    /** Left out, it stays as it was. */
    product: plainName.optional(),
    foodId: IdSchema.nullable(),
    paidOn: LocalDateSchema.refine((day) => day >= FIRST_PRICE_DAY, 'Too long ago')
  })
  .refine((entry) => (entry.amount === null) === (entry.unit === null), { path: ['amount'], message: 'An amount needs a unit, and a unit an amount' })
  .meta({ id: 'PriceInput' })
export type PriceInput = z.infer<typeof PriceInputSchema>

export const PriceSchema = z
  .object({
    /** Of the person's own entry; for the others one that follows from where they come from. */
    id: z.string(),
    ...priceFields,
    /** Only of what the person typed in. */
    product: plainName,
    foodId: IdSchema.nullable(),
    source: z.enum(PRICE_SOURCES),
    /** The day it was paid, the day the site was read, the first day of the offer it stood next to, or the day of Open Prices. */
    seenOn: LocalDateSchema,
    /** The shop of OpenStreetMap, for Open Prices: "node/123". */
    shopId: z.string().nullable()
  })
  .meta({ id: 'Price' })
export type Price = z.infer<typeof PriceSchema>

export const PriceListSchema = z
  .object({
    items: z.array(PriceSchema),
    /** The day of the copy of Open Prices this server has; null without one. */
    openPricesAsOf: LocalDateSchema.nullable()
  })
  .meta({ id: 'PriceList' })
export type PriceList = z.infer<typeof PriceListSchema>

/** The most things on a list, or in a recipe, to be asked about at once. */
export const MOST_NAMES = 200
/** What somebody wants to buy, as it stands on their list or in a recipe. */
export const NamesToPriceSchema = z.object({ date: LocalDateSchema, names: z.array(z.string().trim().min(1).max(120)).min(1).max(MOST_NAMES) }).meta({ id: 'NamesToPrice' })
export type NamesToPrice = z.infer<typeof NamesToPriceSchema>

/** What a chain asks for something somebody wants to buy. */
export const SitePriceSchema = PriceSchema.extend({
  /** The name it was asked for by. Which of a hundred things is meant by it says the server, so it is no price for another name. */
  askedAs: z.string()
}).meta({ id: 'SitePrice' })
export type SitePrice = z.infer<typeof SitePriceSchema>

/** Prices the chains have for things: there are too many of them for a list of all. */
export const SitePricesSchema = z.object({ items: z.array(SitePriceSchema) }).meta({ id: 'SitePrices' })
export type SitePrices = z.infer<typeof SitePricesSchema>

export const PastPriceSchema = z
  .object({
    id: z.string(),
    source: z.enum(PAST_PRICE_SOURCES),
    priceGr: price,
    amount: priceFields.amount,
    unit: priceFields.unit,
    loose: z.boolean(),
    /** The days of the offer; of any other price the first and the last day it was seen. */
    from: LocalDateSchema,
    to: LocalDateSchema,
    condition: z.string().nullable()
  })
  .meta({ id: 'PastPrice' }) satisfies z.ZodType<PastPrice>

/** Everything known of what one thing has cost, in no order: `priceHistory` makes a history of it. */
export const PriceHistorySchema = z.object({ items: z.array(PastPriceSchema) }).meta({ id: 'PriceHistory' })
export type PriceHistory = z.infer<typeof PriceHistorySchema>
