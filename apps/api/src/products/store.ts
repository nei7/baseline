/**
 * The products of the shops in the database: written when the shops are looked at (refresh.ts,
 * lists.ts), and read a few at a time, as there are tens of thousands of them. Nothing here is
 * about a person. A product the shop does not list any more stays with the day it went, for the sake of
 * what it has cost, and is not shown.
 */
import { randomUUID } from 'node:crypto'
import { type LocalDate, addDays, nameKey } from '@baseline/shared'
import { type SQL, and, asc, eq, getTableColumns, gt, inArray, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { shopLooks, shopPagesWithout, shopProducts } from '../db/schema'
import { eachInParts } from '../in-parts'
import { type SeenPrice, type ShopProduct, keyOf } from './facts'
import type { KnownProduct } from './known'
import { wordsOf } from './words'

export type ProductRow = typeof shopProducts.$inferSelect

/** The columns with what the shop says, without what is worked out of it. */
const { known: _, knownBy: __, foodId: ___, twinOf: ____, score: _____, claims: ______, hasList: _______, proteinPerZloty: ________, thing: _________, chains: __________, ...told } = getTableColumns(shopProducts)
type ToldRow = Pick<ProductRow, keyof typeof told>

export function toProduct(row: ToldRow): ShopProduct {
  return {
    id: row.number,
    chain: row.chain,
    ...(row.listedBy !== 'site' && { listedBy: row.listedBy }),
    ...(row.photographedOn !== null && { photographedOn: row.photographedOn }),
    ...(row.shop !== null && { shop: row.shop }),
    name: row.name,
    brand: row.brand,
    url: row.url,
    photo: row.photo,
    category: row.category,
    aisle: row.aisle,
    amount: row.amount,
    unit: row.unit,
    loose: row.loose,
    barcode: row.barcode,
    priceGr: row.priceGr,
    ...(row.priceFrom !== null && { priceFrom: row.priceFrom }),
    ...(row.priceTo !== null && { priceTo: row.priceTo }),
    per100: row.label,
    ingredients: row.ingredients,
    ...(row.forChildren && { forChildren: true as const }),
    ...(row.kindOf !== null && { kindOf: row.kindOf }),
    readOn: row.readOn,
    ...(row.pageReadOn !== null && { pageReadOn: row.pageReadOn }),
    ...(row.glovo !== null && { glovo: row.glovo }),
    picture: row.picture,
    ...(row.prices.length > 0 && { prices: row.prices })
  }
}

/** Until the server has got to a product (worked.ts), what its shop says is all that is known of it. */
export const knownOfRow = ({ known, label, ingredients, forChildren }: ProductRow): KnownProduct =>
  known ?? { per100: label, per100From: label && 'label', per100Page: null, ingredients, ingredientsFrom: ingredients === null ? null : 'label', ingredientsPage: null, score: null, quantity: null, forChildren }

const toRow = (product: ShopProduct): typeof shopProducts.$inferInsert => ({
  id: keyOf(product),
  chain: product.chain,
  number: product.id,
  listedBy: product.listedBy ?? 'site',
  photographedOn: product.photographedOn ?? null,
  shop: product.shop ?? null,
  name: product.name,
  brand: product.brand,
  url: product.url,
  photo: product.photo,
  picture: product.picture,
  category: product.category,
  aisle: product.aisle,
  amount: product.amount,
  unit: product.unit,
  loose: product.loose,
  barcode: product.barcode,
  priceGr: product.priceGr,
  priceFrom: product.priceFrom ?? null,
  priceTo: product.priceTo ?? null,
  prices: product.prices ?? [],
  label: product.per100,
  ingredients: product.ingredients,
  forChildren: product.forChildren === true,
  kindOf: product.kindOf ?? null,
  glovo: product.glovo ?? null,
  readOn: product.readOn,
  pageReadOn: product.pageReadOn ?? null,
  goneOn: null,
  ...wordsOf(product)
})

const CHUNK = 500
const inChunks = <T>(items: readonly T[], size = CHUNK): T[][] => Array.from({ length: Math.ceil(items.length / size) }, (_, at) => items.slice(at * size, (at + 1) * size))
/** Whole products, whose statement alone takes a while to be put together. */
const WRITTEN_AT_ONCE = 100

const snake = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`).replace(/(?<=[a-z])(?=\d)/g, '')
const written = Object.keys(told).filter((name) => !['id', 'createdAt', 'updatedAt'].includes(name))
const asWritten = Object.fromEntries(written.map((name) => [name, sql.raw(`excluded.${snake(name)}`)]))

// What is worked out of the products (worked.ts) stands among the looks as one more thing that is done now and then.
const KNOWN = 'known'
/** That is not so of all of them any more. */
const isStale = (tx: Tx) => tx.update(shopLooks).set({ stamp: null }).where(eq(shopLooks.name, KNOWN))

/** The mark of the work that begins; null where all of it is done, by these rules. */
export async function beginWork(stamp: string): Promise<string | null> {
  const mark = `begun ${randomUUID()}`
  const mine = await db
    .insert(shopLooks)
    .values({ name: KNOWN, stamp: mark })
    .onConflictDoUpdate({ target: shopLooks.name, set: { stamp: mark }, setWhere: sql`${shopLooks.stamp} is distinct from ${stamp}` })
    .returning({ name: shopLooks.name })
  return mine.length > 0 ? mark : null
}
/** Where a product has changed meanwhile, there is more to do the next time. */
export async function endWork(mark: string, stamp: string): Promise<void> {
  await db.update(shopLooks).set({ stamp }).where(and(eq(shopLooks.name, KNOWN), eq(shopLooks.stamp, mark)))
}

/** Puts products in, or in place of what was known of them. What was worked out of them stays until it is worked out again (worked.ts). */
export async function putProducts(products: readonly ShopProduct[], tx: Tx = db): Promise<void> {
  if (products.length === 0) return
  await isStale(tx)
  // The last word on each: one statement cannot write a row twice.
  const last = [...new Map(products.map((product) => [keyOf(product), product])).values()]
  for (const some of inChunks(last, WRITTEN_AT_ONCE)) {
    const rows: (typeof shopProducts.$inferInsert)[] = []
    await eachInParts(some, (product) => void rows.push(toRow(product)))
    await tx.insert(shopProducts).values(rows).onConflictDoUpdate({ target: shopProducts.id, set: asWritten })
  }
}

/** Notes on which day the pages of products were read, where somebody else has read them. */
export async function putPageDays(chain: string, days: ReadonlyMap<string, LocalDate>): Promise<void> {
  const rows = [...days].map(([id, day]) => ({ id: keyOf({ chain, id }), day }))
  for (const some of inChunks(rows)) await db.execute(sql`update shop_products set page_read_on = w.day from jsonb_to_recordset(${JSON.stringify(some)}::jsonb) as w(id text, day date) where shop_products.id = w.id`)
}

/** Nobody lists these any more. What only Open Food Facts knew of is no food of its own then: a shop lists it by now, under a number of the shop. */
export async function leaveProducts(keys: readonly string[], today: LocalDate, tx: Tx = db): Promise<void> {
  if (keys.length === 0) return
  await isStale(tx)
  const foodId = sql`case when ${shopProducts.listedBy} = 'brand' then null else ${shopProducts.foodId} end`
  for (const some of inChunks(keys)) await tx.update(shopProducts).set({ goneOn: today, twinOf: null, foodId }).where(and(inArray(shopProducts.id, some), isNull(shopProducts.goneOn)))
}

/** How long what a product has cost is kept after it went: as long as any price (facts.ts). */
const GONE_DAYS = 730
export async function forgetLongGone(today: LocalDate): Promise<void> {
  await db.delete(shopProducts).where(lte(shopProducts.goneOn, addDays(today, -GONE_DAYS)))
}

export const isListed = isNull(shopProducts.goneOn)

/** Listed ones, by any condition, in the order of their numbers. */
export async function productsWhere(where: SQL | undefined, tx: Tx = db): Promise<ShopProduct[]> {
  return (await tx.select(told).from(shopProducts).where(and(isListed, where)).orderBy(asc(shopProducts.id))).map(toProduct)
}

export const productsOf = (chains: readonly string[]): Promise<ShopProduct[]> => productsWhere(inArray(shopProducts.chain, [...chains]))

/** What tells the listed products of a chain apart, and who lists each. No more is read of them, as there may be tens of thousands. */
export async function namesIn(chain: string) {
  const { number, name, brand, barcode, amount, unit, loose, listedBy } = shopProducts
  return db.select({ id: number, name, brand, barcode, amount, unit, loose, listedBy }).from(shopProducts).where(and(isListed, eq(shopProducts.chain, chain)))
}

/** The chains with products that only Open Food Facts knows of. */
export async function chainsWithBrands(): Promise<string[]> {
  return (await db.selectDistinct({ chain: shopProducts.chain }).from(shopProducts).where(and(isListed, eq(shopProducts.listedBy, 'brand')))).map(({ chain }) => chain)
}

/** Looks up the listed products of a chain with just the words of a name (nameKey), of the names that are given. */
export async function namesakesIn(chain: string, names: readonly string[]): Promise<(name: string) => ProductRow[]> {
  const keys = [...new Set(names.flatMap((name) => nameKey(name) ?? []))]
  const rows = keys.length === 0 ? [] : await db.select().from(shopProducts).where(and(isListed, eq(shopProducts.chain, chain), inArray(shopProducts.nameKey, keys))).orderBy(asc(shopProducts.id))
  return (name) => {
    const key = nameKey(name)
    return rows.filter((row) => row.nameKey === key)
  }
}

/** A product with what tells whether all is worked out of it. */
export interface ToWorkOut {
  product: ShopProduct
  knownBy: string | null
  /** Which thing it is, in any chain (things.ts). */
  thing: string | null
}

/** Those of a chain, a few hundred at a time, in the order of their keys. */
async function* rowsOf(chain: string, where: SQL | undefined): AsyncGenerator<(ToldRow & Pick<ProductRow, 'knownBy' | 'thing'>)[]> {
  // The beginning of all its keys: those of other chains are not gone through.
  for (let after = keyOf({ chain, id: '' }); ; ) {
    const rows = await db.select({ ...told, knownBy: shopProducts.knownBy, thing: shopProducts.thing }).from(shopProducts).where(and(eq(shopProducts.chain, chain), where, gt(shopProducts.id, after))).orderBy(asc(shopProducts.id)).limit(CHUNK)
    if (rows.length === 0) return
    yield rows
    after = rows.at(-1)!.id
  }
}

/** The listed products of a chain, a few hundred at a time. */
export async function* toWorkOut(chain: string): AsyncGenerator<ToWorkOut[]> {
  for await (const rows of rowsOf(chain, isListed)) yield rows.map((row) => ({ product: toProduct(row), knownBy: row.knownBy, thing: row.thing }))
}

/** A listed product with all that is worked out of it. */
export async function rowAt(key: string): Promise<ProductRow | null> {
  const [row] = await db.select().from(shopProducts).where(and(eq(shopProducts.id, key), isListed))
  return row ?? null
}

// ---- when they were looked at -------------------------------------------------------------------

export interface Look {
  /** The day it was last looked through to the end; null when that has not happened yet. */
  asOf: LocalDate | null
  busy: boolean
}

export async function looks(now: Date = new Date()): Promise<Map<string, Look>> {
  const rows = await db.select().from(shopLooks)
  return new Map(rows.map(({ name, asOf, busyUntil }) => [name, { asOf, busy: busyUntil !== null && busyUntil > now }]))
}

/** Longer than it takes from one writing to the next. */
const BUSY_MS = 15 * 60_000
const busyFrom = (now: Date) => new Date(now.getTime() + BUSY_MS)

/** Says that somebody begins to look at them. false when somebody else is at one of them already: the script, or another server. */
export async function beginLooks(names: readonly string[], now: Date = new Date()): Promise<boolean> {
  const mine = await db
    .insert(shopLooks)
    .values(names.map((name) => ({ name, busyUntil: busyFrom(now) })))
    .onConflictDoUpdate({ target: shopLooks.name, set: { busyUntil: busyFrom(now) }, setWhere: or(isNull(shopLooks.busyUntil), lt(shopLooks.busyUntil, now)) })
    .returning({ name: shopLooks.name })
  if (mine.length === names.length) return true
  await endLooks(mine.map(({ name }) => name), null)
  return false
}

export async function goOnLooking(names: readonly string[], now: Date = new Date()): Promise<void> {
  await db.update(shopLooks).set({ busyUntil: busyFrom(now) }).where(inArray(shopLooks.name, [...names]))
}

/** Notes when they were looked at before this database was there. */
export async function noteLooks(seen: readonly { name: string, asOf: LocalDate | null }[]): Promise<void> {
  await db.insert(shopLooks).values([...seen]).onConflictDoNothing()
}

/** @param asOf null where it did not come to an end: the day of the last time stays. */
export async function endLooks(names: readonly string[], asOf: LocalDate | null): Promise<void> {
  if (names.length > 0) await db.update(shopLooks).set({ busyUntil: null, ...(asOf !== null && { asOf }) }).where(inArray(shopLooks.name, [...names]))
}

// ---- all that is known of some chains -----------------------------------------------------------

/**
 * Every product a chain has had, by its key, with the day it went where it is gone: it may come back, and what is known of it holds.
 * @param keys only these.
 */
export async function everyOne(chain: string, keys?: readonly string[]): Promise<Map<string, { product: ShopProduct, goneOn: LocalDate | null }>> {
  const all = new Map<string, { product: ShopProduct, goneOn: LocalDate | null }>()
  for await (const rows of rowsOf(chain, keys && inArray(shopProducts.id, [...keys]))) for (const row of rows) all.set(row.id, { product: toProduct(row), goneOn: row.goneOn })
  return all
}

/** A page of a product that had no food on it, or was not there any more. */
export interface PageWithout {
  chain: string
  /** Of a page only its address is known of, the end of that. */
  id: string
  readOn: LocalDate
}

export interface Shelf {
  products: ShopProduct[]
  /** What products that are not listed any more have cost, by their keys. */
  past: Map<string, SeenPrice[]>
  /** So that they are not asked for again every week. */
  notFood: PageWithout[]
}

/** Everything of a few chains, for whoever looks at them again. */
export async function shelfOf(chains: readonly string[]): Promise<Shelf> {
  const theirs = inArray(shopProducts.chain, [...chains])
  const [products, gone, pages] = await Promise.all([
    productsWhere(theirs),
    db.select({ id: shopProducts.id, prices: shopProducts.prices }).from(shopProducts).where(and(theirs, isNotNull(shopProducts.goneOn))),
    db.select().from(shopPagesWithout).where(inArray(shopPagesWithout.chain, [...chains])).orderBy(asc(shopPagesWithout.chain), asc(shopPagesWithout.number))
  ])
  return {
    products,
    past: new Map(gone.flatMap(({ id, prices }) => (prices.length === 0 ? [] : [[id, prices] as const]))),
    notFood: pages.map(({ chain, number, readOn }) => ({ chain, id: number, readOn }))
  }
}

/** The pages without food of a chain, in place of those known before. */
export async function putPagesWithout(chain: string, pages: readonly PageWithout[]): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(shopPagesWithout).where(eq(shopPagesWithout.chain, chain))
    for (const some of inChunks(pages)) await tx.insert(shopPagesWithout).values(some.map(({ id, readOn }) => ({ chain, number: id, readOn })))
  })
}
