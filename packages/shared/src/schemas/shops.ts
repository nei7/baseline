/** Shops: the ones nearby, from OpenStreetMap, and the ones a person goes to. */
import { z } from 'zod'
import { IdSchema, InstantSchema, LocalDateSchema } from './common'

export const SHOP_KINDS = ['supermarket', 'convenience'] as const

const shopFields = {
  /** The object of OpenStreetMap it comes from: node/123, way/123 or relation/123. */
  sourceId: z.string(),
  name: z.string(),
  /** What its offers are found by: the brand, or the name of a shop without one. */
  chain: z.string(),
  address: z.string().nullable(),
  lat: z.number(),
  lon: z.number(),
  /** As OpenStreetMap writes them; `readOpeningHours` reads the simple ones. */
  openingHours: z.string().nullable()
}

export const PlaceQuerySchema = z
  .object({
    /** A town, a town and a street, or a postcode. */
    query: z.string().trim().min(2).max(80)
  })
  .meta({ id: 'PlaceQuery' })

export const PlaceSchema = z.object({ label: z.string(), lat: z.number(), lon: z.number() }).meta({ id: 'Place' })
export type Place = z.infer<typeof PlaceSchema>

export const PlaceListSchema = z
  .object({
    /** The best first. Places are known by the addresses of the shops there. */
    places: z.array(PlaceSchema)
  })
  .meta({ id: 'PlaceList' })
export type PlaceList = z.infer<typeof PlaceListSchema>

export const NearbyQuerySchema = z
  .object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180), radiusM: z.number().int().min(100).max(20_000) })
  .meta({ id: 'NearbyQuery' })
export type NearbyQuery = z.infer<typeof NearbyQuerySchema>

export const NearbyShopSchema = z.object({ ...shopFields, kind: z.enum(SHOP_KINDS), distanceM: z.number().int() }).meta({ id: 'NearbyShop' })
export type NearbyShop = z.infer<typeof NearbyShopSchema>

export const NearbyShopsSchema = z
  .object({
    /** The nearest first. */
    items: z.array(NearbyShopSchema),
    /** The day the list of shops was taken from OpenStreetMap. */
    asOf: LocalDateSchema
  })
  .meta({ id: 'NearbyShops' })
export type NearbyShops = z.infer<typeof NearbyShopsSchema>

/** The rest is copied from the list of shops. */
export const ShopInputSchema = z.object({ sourceId: z.string().regex(/^(?:node|way|relation)\/\d{1,20}$/) }).meta({ id: 'ShopInput' })
export type ShopInput = z.infer<typeof ShopInputSchema>

export const ShopSchema = z.object({ id: IdSchema, ...shopFields, createdAt: InstantSchema }).meta({ id: 'Shop' })
export type Shop = z.infer<typeof ShopSchema>

export const ShopListSchema = z.object({ items: z.array(ShopSchema) }).meta({ id: 'ShopList' })
