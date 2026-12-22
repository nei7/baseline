/** What the shops of a chain sell, on offer or not, as their own sites have it. The same for everybody on a server. */
import { z } from 'zod'
import { FOOD_CATEGORIES } from '../domain/nutrition'
import { OFFER_UNITS } from '../domain/offers'
import { INGREDIENTS_FROM, LISTED_BY, PICTURES_FROM, type Twin, VALUES_FROM } from '../domain/shop-products'
import { AISLES } from '../domain/shopping'
import { IdSchema, LocalDateSchema, orNull } from './common'
import { FoodScoreSchema } from './food-score'
import { MacrosSchema } from './nutrition'

/** What a product that is listed twice is known by where it is left out. */
export const ShopProductTwinSchema = z.object({ id: z.string(), name: z.string(), brand: z.string().nullable(), url: z.string(), foodId: IdSchema.nullable() }).meta({ id: 'ShopProductTwin' }) satisfies z.ZodType<Twin>

/** Who has the price of a product outside an offer: the site of the chain, or Glovo, which delivers from its shops. */
export const PRICED_BY = ['site', 'glovo'] as const

/** The page of a maker or of another shop that says what a product is made of or what 100 g of it has, for a person to look at. */
export const SourcePageSchema = z.object({ name: z.string(), url: z.string() }).meta({ id: 'SourcePage' })
export type SourcePage = z.infer<typeof SourcePageSchema>

export const ShopProductSchema = z
  .object({
    /** "biedronka-0000017529": GET /shop-products/{id}/picture. */
    id: z.string(),
    /** The very same product under other numbers of the shop. They are not in the list, but an address, an offer or a price typed in may have one. */
    sameAs: z.array(ShopProductTwinSchema),
    chain: z.string(),
    /** Who says that the chain has it. */
    listedBy: z.enum(LISTED_BY),
    /** The day of its last photograph in Open Food Facts, for one that only they know of: it was sold then. null for the others. */
    photographedOn: LocalDateSchema.nullable(),
    /** Without the brand. */
    name: z.string(),
    brand: z.string().nullable(),
    /** Its page on the site of the chain; where that does not list it, the shop at Glovo, or its page in Open Food Facts. */
    url: z.string(),
    category: z.enum(FOOD_CATEGORIES).nullable(),
    aisle: z.enum(AISLES),
    /** What the price is for or, without a price, how much is in a pack: 1 kg is 1000 g. */
    amount: z.number().nullable(),
    unit: z.enum(OFFER_UNITS).nullable(),
    /** Sold by weight: a pack has about that much, or the price is for that much. */
    loose: z.boolean(),
    /** As the site of the chain says it; for Biedronka, whose site never does, as Glovo does. */
    barcode: z.string().nullable(),
    /** In grosze, outside an offer. null where nobody says. */
    priceGr: z.number().int().nullable(),
    /** null without a price. */
    pricedBy: z.enum(PRICED_BY).nullable(),
    /** The day the price was read; null without one. */
    pricedOn: LocalDateSchema.nullable(),
    /** The last day of the price, where the site names one, as that of Lidl does: what it costs after that nobody knows yet. */
    priceTo: LocalDateSchema.nullable(),
    /** The day its page was read, or the list it stands in. */
    readOn: LocalDateSchema,
    hasPicture: z.boolean(),
    /** Whose picture that is; null without one. That of Open Food Facts is shown with a word about them (CC BY-SA). */
    pictureFrom: z.enum(PICTURES_FROM).nullable(),
    /** The food in the app that is this product. */
    foodId: IdSchema.nullable(),
    /** A drink: its values are for 100 ml, and so are the conditions of the claims (domain/claims.ts). */
    liquid: z.boolean(),
    /** null when nobody says, and there is nothing to make an estimate from. */
    per100: orNull(MacrosSchema),
    per100From: z.enum(VALUES_FROM).nullable(),
    /** The page of its maker, or of another shop, where they are from one. */
    per100Page: orNull(SourcePageSchema),
    /** As the page of the product has them, that of its maker or of another shop, or Open Food Facts for the same product. */
    ingredients: z.string().nullable(),
    ingredientsFrom: z.enum(INGREDIENTS_FROM).nullable(),
    /** As `per100Page`, for the ingredients. */
    ingredientsPage: orNull(SourcePageSchema),
    /** null for what is not rated (water, coffee, spices, food for babies), and where too little is known. */
    score: orNull(FoodScoreSchema)
  })
  .meta({ id: 'ShopProduct' })
export type ShopProduct = z.infer<typeof ShopProductSchema>

export const ShopProductListSchema = z
  .object({
    items: z.array(ShopProductSchema),
    /** The day the sites were last looked through; null while this server has no products, or not all of them. */
    asOf: LocalDateSchema.nullable()
  })
  .meta({ id: 'ShopProductList' })
export type ShopProductList = z.infer<typeof ShopProductListSchema>
