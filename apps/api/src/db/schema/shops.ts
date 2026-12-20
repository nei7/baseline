/** The shops a person goes to, and the offers they noted down. */
import { date, doublePrecision, index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import type { FoodCategory, OfferUnit } from '@baseline/shared'
import { users } from './auth'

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

/** Offers of shops. Each is seen only by the person who typed it in or read it from a leaflet. */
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
    deletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [index().on(table.userId, table.validTo)]
)
