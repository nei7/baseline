/** What the shops of the chains sell, on offer or not, as their own sites and those who deliver from them have it. The same for everybody on a server. */
import { z } from 'zod'
import { CLAIMS } from '../domain/claims'
import { FOOD_CATEGORIES } from '../domain/nutrition'
import { OFFER_UNITS } from '../domain/offers'
import { DELIVERERS, INGREDIENTS_FROM, LISTED_BY, PICTURES_FROM, type Twin, VALUES_FROM } from '../domain/shop-products'
import { AISLES } from '../domain/shopping'
import { IdSchema, LocalDateSchema, orNull } from './common'
import { FoodScoreSchema } from './food-score'
import { MacrosSchema } from './nutrition'

/** What a product that is listed twice is known by where it is left out. */
export const ShopProductTwinSchema = z.object({ id: z.string(), name: z.string(), brand: z.string().nullable(), url: z.string(), foodId: IdSchema.nullable() }).meta({ id: 'ShopProductTwin' }) satisfies z.ZodType<Twin>

/** Who has the price of a product outside an offer: the site of the chain, or Glovo, which delivers from its shops. */
export const PRICED_BY = ['site', ...DELIVERERS] as const

/** "biedronka-0000017529": the chain in plain letters and the number of the product there. An id of an offer is never one: that begins with eight digits or letters up to f. */
export const ShopProductIdSchema = z.string().regex(/^(?![0-9a-f]{8}-)[a-z][a-z0-9]*-[\w-]{1,80}$/)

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
    /** Which of its shops the price is of, where each has a range and prices of its own: "Warszawa, Bielany". null where they are the chain's. */
    shop: z.string().nullable(),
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
    /** How many chains have the very same thing, this one among them. */
    chains: z.number().int(),
    /** In grosze, outside an offer. null where nobody says. */
    priceGr: z.number().int().nullable(),
    /** null without a price. */
    pricedBy: z.enum(PRICED_BY).nullable(),
    /** The day the price was read; null without one. */
    pricedOn: LocalDateSchema.nullable(),
    /** The first day of the price, where the site names one. It may be still to come. */
    priceFrom: LocalDateSchema.nullable(),
    /** The last day of the price, where the site names one, as that of Lidl does: what it costs after that nobody knows yet. */
    priceTo: LocalDateSchema.nullable(),
    /** The day its page was read, or the list it stands in. */
    readOn: LocalDateSchema,
    /** One is kept here, or the shop has one that is fetched when somebody first looks. */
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

/**
 * By what the list may be ordered. `shelf`: those with a price first, then the rest, and last those nobody has seen in
 * a shop. `match`: for somebody who looks for something to eat, those with known values first, and short names. In
 * both, what is called as was typed goes before what only has the words somewhere (fitOf). Of equal ones, in all orders
 * but that by name, what many chains have goes first: that is what people buy.
 */
export const PRODUCT_ORDERS = ['shelf', 'match', 'score', 'price', 'name', 'protein'] as const
export type ProductOrder = (typeof PRODUCT_ORDERS)[number]

/** The most of them in one answer. */
export const MOST_PRODUCTS = 100

/** In an address there are only texts: "Lidl,Dino", "true". */
const listOf = <Item extends z.ZodType<string, string>>(item: Item) => z.string().max(400).optional().transform((text) => (text ?? '').split(',').map((part) => part.trim()).filter(Boolean)).pipe(z.array(item))
const flag = z.enum(['true', 'false']).default('false').transform((text) => text === 'true')

/** What of all the products is wanted. All of it at once: each condition narrows the others down. */
export const ShopProductQuerySchema = z.object({
  /** The day of the person: a price may hold only until a day. */
  date: LocalDateSchema,
  /** All these words, or parts of words, in the name, the brand or the chain. */
  q: z.string().trim().max(100).default(''),
  /** Chains, with commas between. None: all of them. */
  chains: listOf(z.string().max(60)),
  aisle: z.enum(AISLES).optional(),
  /** Claims, with commas between: all of them have to hold. */
  claims: listOf(z.enum(CLAIMS)),
  /** Only with a price on that day. */
  priced: flag,
  /** Not those only Open Food Facts knows of. */
  confirmed: flag,
  /** Only what the authors of the score would have people eat often. */
  rated: flag,
  /** Only what the ingredients are known of. */
  withList: flag,
  /** Of what several chains sell only one: of a chain the person goes to, then one with a price, then the cheapest. */
  once: flag,
  order: z.enum(PRODUCT_ORDERS).default('shelf'),
  offset: z.coerce.number().int().min(0).max(1_000_000).default(0),
  limit: z.coerce.number().int().min(1).max(MOST_PRODUCTS).default(48)
})
export type ShopProductQuery = z.output<typeof ShopProductQuerySchema>

export const ShopProductListSchema = z
  .object({
    items: z.array(ShopProductSchema),
    /** How many there are in all. */
    total: z.number().int()
  })
  .meta({ id: 'ShopProductList' })
export type ShopProductList = z.infer<typeof ShopProductListSchema>

/** The most foods to be asked about at once. */
export const MOST_FOODS = 200
export const FoodIdsSchema = z.object({ foodIds: z.array(IdSchema).min(1).max(MOST_FOODS) }).meta({ id: 'FoodIds' })
export type FoodIds = z.infer<typeof FoodIdsSchema>

/** Of what somebody wants to see the like. */
export const ShopProductsLikeQuerySchema = z.object({
  /** As a leaflet has it: with the brand. */
  name: z.string().trim().min(1).max(300),
  /** In plain words. */
  plain: z.string().trim().min(1).max(300),
  chain: z.string().max(60),
  category: z.enum(FOOD_CATEGORIES).optional(),
  /** The number of the product, where it is one: the very same thing may be called otherwise in another chain. */
  id: ShopProductIdSchema.optional()
})

/** Some products by what somebody asked about: not a part of a longer list. */
export const ShopProductsSchema = z.object({ items: z.array(ShopProductSchema) }).meta({ id: 'ShopProducts' })
export type ShopProducts = z.infer<typeof ShopProductsSchema>

export const ShopChainListSchema = z
  .object({
    /** The one with the most products first. */
    items: z.array(
      z.object({
        chain: z.string(),
        products: z.number().int(),
        /** The day its list was last looked through to the end; null where that has not happened yet. */
        asOf: LocalDateSchema.nullable()
      })
    )
  })
  .meta({ id: 'ShopChainList' })
export type ShopChainList = z.infer<typeof ShopChainListSchema>

/** What is like a thing: a product, or what an offer names. */
export const ShopProductsLikeSchema = z
  .object({
    /** The very same thing in other chains, whatever they call it. */
    same: z.array(ShopProductSchema),
    /** What else has just the same name there: mostly the same in another size. */
    namesakes: z.array(ShopProductSchema),
    /** What may be of the same kind in any chain, the most alike in name first. */
    alike: z.array(ShopProductSchema),
    /** How all the products are called, as far as the words above go (domain/called.ts). */
    words: z.object({ of: z.number().int(), holders: z.record(z.string(), z.number().int()), firsts: z.record(z.string(), z.number().int()) })
  })
  .meta({ id: 'ShopProductsLike' })
export type ShopProductsLike = z.infer<typeof ShopProductsLikeSchema>
