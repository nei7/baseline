/**
 * What the chains sell, as their own sites and those who deliver from their shops have it
 * (src/products). The same for everybody on this server, like the catalogue of foods: there is no
 * `user_id`, and only the server writes it, when it looks at the shops.
 */
import { boolean, date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import type { Aisle, Claim, FoodCategory, ListedBy, OfferUnit } from '@baseline/shared'
import type { SeenPrice, ShopValues } from '../../products/facts'
import type { KnownProduct } from '../../products/known'

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()
const updatedAt = () => timestamp({ withTimezone: true }).notNull().defaultNow()

export const shopProducts = pgTable(
  'shop_products',
  {
    /** The chain in plain letters and the number: "biedronka-0000017529". */
    id: text().primaryKey(),
    /** As in the list of shops. */
    chain: text().notNull(),
    /** What it goes by in the shop, at whoever delivers from it, or its barcode: whoever lists it. */
    number: text().notNull(),
    listedBy: text().$type<ListedBy>().notNull().default('site'),
    /** Which shop of the chain it is from, where each has a range and prices of its own. */
    shop: text(),
    /** Of one only Open Food Facts knows of: the day of its last photograph there. */
    photographedOn: date({ mode: 'string' }),
    /** Without the brand. */
    name: text().notNull(),
    brand: text(),
    /** The page of the product, for a person to look at. */
    url: text().notNull(),
    /** Where the shop has its photograph, and the address of the one that is kept here. */
    photo: text(),
    picture: text(),
    category: text().$type<FoodCategory>(),
    aisle: text().$type<Aisle>().notNull(),
    amount: doublePrecision(),
    unit: text().$type<OfferUnit>(),
    loose: boolean().notNull().default(false),
    barcode: text(),
    /** Grosze, outside an offer, or one that holds only until `price_to`. */
    priceGr: integer(),
    priceFrom: date({ mode: 'string' }),
    priceTo: date({ mode: 'string' }),
    /** Its prices so far, the last one last. */
    prices: jsonb().$type<SeenPrice[]>().notNull().default([]),
    /** What the shop itself says 100 g of it has, and what it is made of. */
    label: jsonb().$type<ShopValues>(),
    ingredients: text(),
    forChildren: boolean().notNull().default(false),
    /** The number of the product on whose page it stands as one of its kinds. */
    kindOf: text(),
    /** Of a product of Biedronka that Glovo has: its number there, and the day of its price. */
    glovo: jsonb().$type<{ id: string, pricedOn: string | null }>(),
    readOn: date({ mode: 'string' }).notNull(),
    /** The day its own page was read, where the lists of the shop say almost all and the page adds what is in it. */
    pageReadOn: date({ mode: 'string' }),
    /** Since when nobody lists it any more. What it has cost stays, for many come back. */
    goneOn: date({ mode: 'string' }),

    // ---- worked out of the above (src/products/known.ts), by the server, in the background

    known: jsonb().$type<KnownProduct>(),
    /** What it was worked out of, and by which rules: another one is to be worked out again. Empty: never yet. */
    knownBy: text(),
    /** The food in the app that it is (nutrition/shop-foods.ts). Several products may be one food: the same barcode in several chains. */
    foodId: uuid(),
    /** The very same product under another number of the shop: that one is shown, and this one is not. */
    twinOf: text(),
    /** The same for all that is one thing, whichever chain has it: the barcode, or what products of one name and size have in common (products/things.ts). Empty where nothing says so. */
    thing: text(),
    /** How many chains have it, this one among them. */
    chains: integer().notNull().default(1),
    score: integer(),
    claims: text().array().$type<Claim[]>().notNull().default(sql`'{}'`),
    hasList: boolean().notNull().default(false),
    /** Grams of protein a złoty buys. */
    proteinPerZloty: doublePrecision(),

    // ---- what it is looked for by (src/products/words.ts)

    searchText: text().notNull(),
    /** By this names stand in the order of the Polish alphabet, compared byte by byte. */
    sortName: text().notNull(),
    /** What a thing under the same name has in common with it, in any chain (nameKey). */
    nameKey: text(),
    /** All the words and numbers of the name and the brand but for its size, for telling whether two are one thing. */
    wordsKey: text().notNull(),
    /** The word that says what it is, by which offers and prices are found for it (nameHead). */
    head: text(),
    /** The words of the name without the brand, and the first of those that say what it is (calledBy). */
    stems: text().array().notNull().default(sql`'{}'`),
    first: text(),
    /** Its name on the shopping list and in the price book, in small plain letters. */
    listName: text().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (table) => [
    index().on(table.chain, table.nameKey),
    index().on(table.nameKey),
    index().on(table.chain, table.head),
    index().on(table.chain, table.listName),
    index().on(table.barcode),
    index().on(table.foodId),
    index().on(table.thing),
    index().on(table.url),
    index().on(table.twinOf),
    // All that the long list is narrowed down and put in order by: a tenth of the table to read, and each thing of it once (service.ts).
    index('shop_products_shelf_index')
      .on(table.thing, table.chain, table.listedBy, table.priceGr, table.priceFrom, table.priceTo, table.id, table.sortName, table.aisle, table.score, table.claims, table.hasList, table.proteinPerZloty, table.chains)
      .where(sql`gone_on is null and twin_of is null`),
    index('shop_products_stems_index').using('gin', table.stems),
    index('shop_products_search_text_index').using('gin', sql`${table.searchText} gin_trgm_ops`)
  ]
)

/** Each that is asked, a chain or somebody who delivers from it: when it was last looked through, and whether it is being looked at now. And the work that follows. */
export const shopLooks = pgTable('shop_looks', {
  /** "Biedronka", "Glovo". */
  name: text().primaryKey(),
  /** The day it was last looked through to the end. */
  asOf: date({ mode: 'string' }),
  /** Somebody is at it until then. Renewed on the way, so one cut short by a restart is soon taken up again. */
  busyUntil: timestamp({ withTimezone: true }),
  /** Of what is worked out of all the products ('known'): by which rules and catalogues. Empty as soon as a product changes. */
  stamp: text(),
  createdAt: createdAt(),
  updatedAt: updatedAt()
})

/** Pages of products that had no food on them, or were not there any more: they are not asked for again every week. */
export const shopPagesWithout = pgTable(
  'shop_pages_without',
  {
    chain: text().notNull(),
    /** Of a page only its address is known of, the end of that. */
    number: text().notNull(),
    readOn: date({ mode: 'string' }).notNull()
  },
  (table) => [primaryKey({ columns: [table.chain, table.number] })]
)
