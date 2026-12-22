/** The shops a person goes to, the offers they noted down, and the leaflets the server loads for them. */
import { boolean, customType, date, doublePrecision, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import type { FoodCategory, LeafletChain, LeafletProblem, OfferProductSource, OfferUnit } from '@baseline/shared'
import { users } from './auth'
import { foods } from './nutrition'

const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' })

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

/** Copied from data/shops-pl.json when the shop is added. Where the person was looking from is kept nowhere. */
export const followedShops = pgTable(
  'followed_shops',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    /** The object of OpenStreetMap: node/123. */
    sourceId: text().notNull(),
    name: text().notNull(),
    chain: text().notNull(),
    address: text(),
    lat: doublePrecision().notNull(),
    lon: doublePrecision().notNull(),
    openingHours: text(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [uniqueIndex('followed_shops_user_id_source_id_unique').on(table.userId, table.sourceId).where(sql`deleted_at is null`)]
)

/** Offers of shops. Each is seen only by the person who typed it in, read it from a leaflet, or had the server do so. */
export const offers = pgTable(
  'offers',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    chain: text().notNull(),
    /** As in the leaflet. */
    name: text().notNull(),
    /** In plain words, to be found by the shopping list and recipes. */
    product: text().notNull(),
    category: text().$type<FoodCategory>(),
    amount: doublePrecision(),
    unit: text().$type<OfferUnit>(),
    /** Grosze. */
    priceGr: integer(),
    regularPriceGr: integer(),
    condition: text(),
    validFrom: date({ mode: 'string' }).notNull(),
    validTo: date({ mode: 'string' }).notNull(),
    /** The leaflet the server read it from on its own, or the page of the product. Empty once the person saved it: they have checked it. */
    leafletUrl: text(),
    /** The page of the product on the site of the chain: the offer stands with that product, also once it was saved. */
    productUrl: text(),
    /** The product of the copy of Open Food Facts it is about. Another size of the same product counts: what 100 g of it has is the same. */
    productBarcode: text(),
    /** Or a food of the catalogue, or the person's own: fruit, vegetables and meat have no barcode. */
    productFoodId: uuid().references(() => foods.id, { onDelete: 'set null' }),
    productBy: text().$type<OfferProductSource>(),
    /** When it was looked for, found or not: the model is asked once. */
    productTriedAt: timestamp({ withTimezone: true }),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId, table.validTo)]
)

const bytes = customType<{ data: Buffer }>({ dataType: () => 'bytea' })

/**
 * What an offer looks like: the place on the page of a leaflet where it stood, or a photograph of
 * the site of the chain, as a small WebP. Kept as long as the offer holds; after that only that of
 * the newest offer of each thing, for as long as the thing stands among the products (`forgetPictures`).
 */
export const offerPictures = pgTable(
  'offer_pictures',
  {
    offerId: uuid()
      .primaryKey()
      .references(() => offers.id, { onDelete: 'cascade' }),
    userId: owner(),
    webp: bytes().notNull(),
    createdAt: createdAt()
  },
  (table) => [index().on(table.userId)]
)

/** Whether the server loads leaflets for a person, whose, and how often. */
export const leafletSettings = pgTable('leaflet_settings', {
  userId: owner().primaryKey(),
  on: boolean().notNull().default(false),
  everyDays: integer().notNull(),
  chains: text().array().$type<LeafletChain[]>().notNull(),
  nextAt: timestamp({ withTimezone: true }),
  lastAt: timestamp({ withTimezone: true }),
  /** A round is going on until then. Renewed at every page, so one cut short by a restart is soon taken up again. */
  leaseUntil: timestamp({ withTimezone: true }),
  problem: text().$type<LeafletProblem>(),
  unreachable: text().array().notNull().default(sql`'{}'`),
  createdAt: createdAt(),
  updatedAt: updatedAt()
})

/** Leaflets the server has begun to read for a person: no page is paid for twice. */
export const leaflets = pgTable(
  'leaflets',
  {
    /** Follows from the person and the leaflet. */
    id: uuid().primaryKey(),
    userId: owner(),
    chain: text().notNull(),
    title: text().notNull(),
    url: text().notNull(),
    validFrom: date({ mode: 'string' }),
    validTo: date({ mode: 'string' }),
    pages: integer().notNull(),
    /** The keys of the pages dealt with. */
    pagesDone: text().array().notNull().default(sql`'{}'`),
    pagesFailed: integer().notNull().default(0),
    offers: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId)]
)

/** Prices the person paid, typed in at the shopping list: the list counts with them where there is no offer. */
export const prices = pgTable(
  'prices',
  {
    id: uuid().primaryKey(),
    userId: owner(),
    chain: text().notNull(),
    /** As on the shopping list, or that of one product. */
    name: text().notNull(),
    /** Then in plain words, as the thing is put on the list from its card. */
    product: text(),
    foodId: uuid().references(() => foods.id, { onDelete: 'set null' }),
    /** Grosze, for `amount` of `unit`; without them for one pack or piece. */
    priceGr: integer().notNull(),
    amount: doublePrecision(),
    unit: text().$type<OfferUnit>(),
    loose: boolean().notNull().default(false),
    paidOn: date({ mode: 'string' }).notNull(),
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId, table.paidOn)]
)
