/** The products of the shops, as the app shows them. The same for everybody, but for which chains go first, and for those somebody's offers are about. */
import { BAND_FROM, LISTED_BY, type LocalDate, type NutrientsInside, type PictureFrom, type Price, type ProductOrder, type ShopChainList, type ShopProduct as ShownProduct, type ShopProductList, type ShopProductQuery, type ShopProducts, type ShopProductsLike, type SimilarProductList, type Twin, type WordCounts, addDays, areOfAKind, byStanding, calledBy, chainOfShop, firstIn, inCommon, kindIn, kitchenName, listName, nameFinder, nameHead, nameKey, normaliseText, typedWords } from '@baseline/shared'
import { type SQL, and, arrayContains, arrayOverlaps, asc, count, countDistinct, desc, eq, gte, inArray, isNotNull, isNull, ne, notExists, or, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { db } from '../db/client'
import { followedShops, offers, prices, shopLooks, shopProducts } from '../db/schema'
import { ApiError } from '../http/errors'
import { readRecipes } from '../nutrition/alike'
import { heldByKnown, toldTo } from '../nutrition/inside'
import { personAiming } from '../nutrition/nutrients'
import { picturedAt, productsAsOf, productsNamed } from '../nutrition/product-catalog'
import { factsOfRow, isLiquid } from '../offers/products'
import { type SeenPrice, sitePrices } from './facts'
import { readPicture } from './folder'
import { sizeIn } from './known'
import { isWithinReach, photographOf } from './photos'
import { type ProductRow, isListed, knownOfRow, rowAt, toProduct } from './store'

// ---- one product ------------------------------------------------------------------------------

/** The address of a photograph says whose it is, of one that is kept here and of one that comes when somebody looks. */
function pictureFrom({ chain, picture, photo, barcode }: ProductRow): PictureFrom | null {
  const address = picture ?? (isWithinReach({ chain, photo }) ? photo : null)
  if (address === null) return null
  const code = picturedAt(address)
  return code === null ? 'shop' : code === barcode?.padStart(13, '0') ? 'barcode' : 'same'
}

/** Who has its price, and of which day that is. */
function priceOf({ priceGr, glovo, listedBy, readOn }: Pick<ProductRow, 'priceGr' | 'glovo' | 'listedBy' | 'readOn'>): Pick<ShownProduct, 'pricedBy' | 'pricedOn'> {
  if (priceGr === null) return { pricedBy: null, pricedOn: null }
  if (glovo?.pricedOn) return { pricedBy: 'glovo', pricedOn: glovo.pricedOn }
  return { pricedBy: listedBy === 'brand' ? 'site' : listedBy, pricedOn: readOn }
}

function toShown(row: ProductRow, sameAs: Twin[]): ShownProduct {
  const { id, chain, shop, listedBy, photographedOn, name, brand, url, category, aisle, loose, barcode, priceGr, priceFrom, priceTo, readOn, foodId } = row
  const known = knownOfRow(row)
  const { per100, per100From, per100Page, ingredients, ingredientsFrom, ingredientsPage, score } = known
  const size = row.amount === null ? sizeIn(known) : null
  const unit = row.unit ?? size?.unit ?? null
  const from = pictureFrom(row)
  return {
    id,
    sameAs,
    chain,
    shop,
    listedBy,
    photographedOn,
    name,
    brand,
    url,
    category,
    aisle,
    amount: row.amount ?? size?.amount ?? null,
    unit,
    loose,
    barcode,
    priceGr,
    ...priceOf(row),
    priceFrom,
    priceTo,
    readOn,
    hasPicture: from !== null,
    pictureFrom: from,
    foodId,
    liquid: isLiquid(unit, known.quantity, category),
    per100,
    per100From,
    per100Page,
    ingredients,
    ingredientsFrom,
    ingredientsPage,
    score
  }
}

/** The rows with the other numbers their shops have them under. */
async function shown(rows: readonly ProductRow[]): Promise<ShownProduct[]> {
  if (rows.length === 0) return []
  const { id, name, brand, url, foodId, twinOf } = shopProducts
  const twins = await db.select({ id, name, brand, url, foodId, twinOf }).from(shopProducts).where(and(isListed, inArray(twinOf, rows.map((row) => row.id)))).orderBy(asc(id))
  return rows.map((row) => toShown(row, twins.flatMap(({ twinOf: stays, ...twin }) => (stays === row.id ? [twin] : []))))
}

/** All of them once more, to be compared with each other. */
const others = alias(shopProducts, 'others')
type Products = typeof shopProducts | typeof others

/** Not those that another number of the same shop stands for. */
const shownOf = ({ goneOn, twinOf }: Products) => and(isNull(goneOn), isNull(twinOf))
const isShown = shownOf(shopProducts)

/** By any number of it; null for one that is not there. */
async function shownAt(key: string): Promise<ProductRow | null> {
  const row = await rowAt(key)
  return row?.twinOf ? rowAt(row.twinOf) : row
}

/** A product at the number it has now, or had at a page that is gone. */
export async function getShopProduct(key: string): Promise<ShownProduct> {
  const row = await shownAt(key)
  if (!row) throw new ApiError(404, 'not_found', 'There is no such product.')
  return (await shown([row]))[0]!
}

// ---- all of them, a part at a time --------------------------------------------------------------

/** The signs that mean something to LIKE are taken as they are. */
const literally = (word: string) => word.replace(/[\\%_]/g, '\\$&')
const saysLike = (pattern: string, { searchText }: Products = shopProducts): SQL => sql`${searchText} like ${pattern}`
const namedWith = (query: string, products: Products): SQL[] => typedWords(query).map((word) => saysLike(`%${literally(word)}%`, products))

/** How well the name answers what was typed (fitOf). */
function fit(query: string): SQL[] {
  const words = typedWords(query).map(literally)
  if (words.length === 0) return []
  const beginWords = and(...words.map((word) => or(saysLike(`${word}%`), saysLike(`% ${word}%`))))
  return [sql`(case when ${beginWords} then 0 else 2 end) + (case when ${saysLike(`${words[0]}%`)} then 0 else 1 end)`]
}

const holdsOn = (date: LocalDate, { priceGr, priceFrom, priceTo }: Products = shopProducts): SQL =>
  sql`(${priceGr} is not null and (${priceFrom} is null or ${priceFrom} <= ${date}) and (${priceTo} is null or ${priceTo} >= ${date}))`

function chosen({ date, q, chains, aisle, claims, priced, confirmed, rated, withList }: ShopProductQuery, products: Products): SQL | undefined {
  return and(
    shownOf(products),
    ...namedWith(q, products),
    chains.length > 0 ? inArray(products.chain, chains) : undefined,
    aisle && eq(products.aisle, aisle),
    claims.length > 0 ? arrayContains(products.claims, claims) : undefined,
    priced ? holdsOn(date, products) : undefined,
    confirmed ? ne(products.listedBy, 'brand') : undefined,
    rated ? gte(products.score, BAND_FROM.often) : undefined,
    withList ? eq(products.hasList, true) : undefined
  )
}

/** The chains a person goes to. */
async function chainsNear(userId: string): Promise<string[]> {
  const rows = await db.selectDistinct({ chain: followedShops.chain }).from(followedShops).where(and(eq(followedShops.userId, userId), isNull(followedShops.deletedAt)))
  return [...new Set(rows.map(({ chain }) => chainOfShop(chain)))].sort()
}

/**
 * Of what several chains sell only the one that is of most use: from where the person shops anyway, with a price, one
 * of the shop before one of who delivers from it, and the lowest. Of those that were asked for, or there would be
 * nothing where the one that stands for it is of a chain that was not chosen.
 */
function standsForAll(query: ShopProductQuery, near: readonly string[]): SQL {
  const by = (products: Products) => {
    const { id, chain, listedBy, priceGr } = products
    const isNear = near.length > 0 ? inArray(chain, [...near]) : sql`false`
    const from = sql.join(LISTED_BY.map((who, at) => sql`when ${who} then ${sql.raw(String(at))}`), sql` `)
    return sql`(not ${isNear}, not ${holdsOn(query.date, products)}, case ${listedBy} ${from} end, coalesce(${priceGr}, 0), ${id} collate "C")`
  }
  return notExists(db.select({ one: sql`1` }).from(others).where(and(eq(others.thing, shopProducts.thing), chosen(query, others), sql`${by(others)} < ${by(shopProducts)}`)))
}

/** Equal ones by name, and what the order says nothing about comes last. */
function ordered({ order, date, q }: Pick<ShopProductQuery, 'order' | 'date' | 'q'>): SQL[] {
  const { sortName, name, id, foodId, listedBy, score, priceGr, proteinPerZloty } = shopProducts
  const first: Record<ProductOrder, SQL[]> = {
    shelf: [...fit(q), sql`case when ${holdsOn(date)} then 0 when ${listedBy} = 'brand' then 2 else 1 end`],
    match: [...fit(q), sql`${foodId} is null`, sql`length(${name})`],
    score: [sql`${score} desc nulls last`],
    price: [sql`case when ${holdsOn(date)} then ${priceGr} end nulls last`],
    name: [],
    protein: [sql`case when ${holdsOn(date)} then ${proteinPerZloty} end desc nulls last`]
  }
  return [...first[order], sql`${sortName} collate "C"`, sql`${id} collate "C"`]
}

/** In how many other chains each of them is. */
async function elsewhere(rows: readonly ProductRow[]): Promise<Record<string, number>> {
  const things = rows.flatMap((row) => row.thing ?? [])
  if (things.length === 0) return {}
  const { thing, chain } = shopProducts
  const chains = new Map((await db.select({ thing, chains: countDistinct(chain) }).from(shopProducts).where(and(isShown, inArray(thing, things))).groupBy(thing)).map((found) => [found.thing, found.chains]))
  return Object.fromEntries(rows.flatMap((row) => ((chains.get(row.thing) ?? 1) > 1 ? [[row.id, chains.get(row.thing)! - 1]] : [])))
}

export async function listShopProducts(userId: string, query: ShopProductQuery): Promise<ShopProductList> {
  const where = chosen(query, shopProducts)
  const things = db.select({ thing: sql`coalesce(${shopProducts.thing}, ${shopProducts.id})`.as('thing') }).from(shopProducts).where(where).groupBy(sql`1`).as('things')
  // Their numbers first: for those an index is enough.
  const [ids, [all]] = await Promise.all([
    db.select({ id: shopProducts.id }).from(shopProducts).where(and(where, query.once ? standsForAll(query, await chainsNear(userId)) : undefined)).orderBy(...ordered(query)).limit(query.limit).offset(query.offset),
    query.once ? db.select({ total: count() }).from(things) : db.select({ total: count() }).from(shopProducts).where(where)
  ])
  const found = ids.length === 0 ? [] : await db.select().from(shopProducts).where(inArray(shopProducts.id, ids.map(({ id }) => id)))
  const byId = new Map(found.map((row) => [row.id, row]))
  const rows = ids.flatMap(({ id }) => byId.get(id) ?? [])
  return { items: await shown(rows), total: all?.total ?? 0, elsewhere: await elsewhere(rows) }
}

/** Which chains there are products of, the one with the most first. */
export async function listShopChains(): Promise<ShopChainList> {
  const products = count()
  const rows = await db.select({ chain: shopProducts.chain, products, asOf: shopLooks.asOf }).from(shopProducts).leftJoin(shopLooks, eq(shopLooks.name, shopProducts.chain)).where(isShown).groupBy(shopProducts.chain, shopLooks.asOf).orderBy(desc(products), asc(shopProducts.chain))
  return { items: rows }
}

// ---- by what somebody asks about ----------------------------------------------------------------

/** Some chains have no shelf of their own here: then nothing is asked for them. */
const either = (...conditions: (SQL | undefined)[]): SQL | undefined => or(...conditions.filter((condition) => condition !== undefined))
const anyOf = <Item>(items: readonly Item[], is: (items: Item[]) => SQL): SQL | undefined => (items.length === 0 ? undefined : is([...new Set(items)]))

/** The rows that any of the conditions is true of, each at the number that stands for it. */
async function rowsWhere(where: SQL | undefined): Promise<ProductRow[]> {
  if (!where) return []
  const found = await db.select().from(shopProducts).where(and(isListed, where)).orderBy(asc(shopProducts.id))
  const there = new Set(found.map(({ id }) => id))
  const stay = [...new Set(found.flatMap(({ twinOf }) => (twinOf !== null && !there.has(twinOf) ? [twinOf] : [])))]
  const others = stay.length === 0 ? [] : await db.select().from(shopProducts).where(and(isListed, inArray(shopProducts.id, stay)))
  return [...found.filter(({ twinOf }) => twinOf === null), ...others]
}

/** The products that are these foods of the app. */
export async function shopProductsOf(foodIds: readonly string[]): Promise<ShopProducts> {
  return { items: await shown(await rowsWhere(anyOf(foodIds, (ids) => inArray(shopProducts.foodId, ids)))) }
}

/** How long an offer that is over still tells of a product, and a price the person paid (offers/service.ts, prices/service.ts). */
const SEEN_DAYS = 90
const PAID_DAYS = 180

/** What of an offer says which product it may be about. */
export interface AboutOffer {
  chain: string
  /** As in the leaflet. */
  name: string
  leafletUrl: string | null
  productUrl: string | null
  /** What somebody said it is. */
  foodId: string | null
}

const byChain = <Row extends { chain: string }>(rows: readonly Row[]) => [...new Set(rows.map(({ chain }) => chain))].map((chain) => [chain, rows.filter((row) => row.chain === chain)] as const)

/**
 * The products offers may be about: those on a page an offer was read from, the food somebody said it is, and those of
 * the chain with just the words of its name. Which of them it really is about says the rule the page has (shelf), so a
 * few more than that do no harm.
 */
const whatOffersMean = (theirs: readonly AboutOffer[]): (SQL | undefined)[] => [
  anyOf(theirs.flatMap(({ productUrl, leafletUrl }) => productUrl ?? leafletUrl ?? []), (urls) => inArray(shopProducts.url, urls)),
  anyOf(theirs.flatMap(({ foodId }) => foodId ?? []), (ids) => inArray(shopProducts.foodId, ids)),
  ...byChain(theirs.map((offer) => ({ ...offer, chain: chainOfShop(offer.chain) }))).map(([chain, rows]) => anyOf(rows.flatMap(({ name }) => nameKey(name) ?? []), (keys) => and(eq(shopProducts.chain, chain), inArray(shopProducts.nameKey, keys))!))
]

/** One product by any number of it, where it is there, with those the offers may be about. */
export async function shopProductsAbout(key: string | null, theirs: readonly AboutOffer[]): Promise<ShownProduct[]> {
  return shown(await rowsWhere(either(key === null ? undefined : eq(shopProducts.id, key), ...whatOffersMean(theirs))))
}

/** The products the offers of a person and the prices they have paid may be about. */
export async function shopProductsFor(userId: string, today: LocalDate): Promise<ShopProducts> {
  const [theirs, paid] = await Promise.all([
    db
      .select({ chain: offers.chain, name: offers.name, leafletUrl: offers.leafletUrl, productUrl: offers.productUrl, foodId: offers.productFoodId })
      .from(offers)
      .where(and(eq(offers.userId, userId), isNull(offers.deletedAt), gte(offers.validTo, addDays(today, -SEEN_DAYS)))),
    db
      .selectDistinct({ chain: prices.chain, name: prices.name })
      .from(prices)
      .where(and(eq(prices.userId, userId), isNull(prices.deletedAt), gte(prices.paidOn, addDays(today, -PAID_DAYS))))
  ])
  const boughtAs = byChain(paid).map(([chain, rows]) => anyOf(rows.map(({ name }) => normaliseText(name)), (names) => and(eq(shopProducts.chain, chainOfShop(chain)), inArray(shopProducts.listName, names))!))
  return { items: await shown(await rowsWhere(either(...whatOffersMean(theirs), ...boughtAs))) }
}

// ---- what is like a thing -----------------------------------------------------------------------

/** How long the count of all the words is good for: products come and go once a week. */
const COUNTED_MS = 60 * 60_000
let counted: { at: number, words: Promise<WordCounts> } | null = null

async function countAll(): Promise<WordCounts> {
  const { stems, category, first } = shopProducts
  const words = db.select({ word: sql<string>`unnest(${stems})`.as('word') }).from(shopProducts).where(isShown).as('words')
  const [holders, firsts, [all]] = await Promise.all([
    db.select({ word: words.word, times: count() }).from(words).groupBy(words.word),
    db.select({ category, first, times: count() }).from(shopProducts).where(and(isShown, isNotNull(first))).groupBy(category, first),
    db.select({ of: count() }).from(shopProducts).where(isShown)
  ])
  return { of: all!.of, holders: Object.fromEntries(holders.map(({ word, times }) => [word, times])), firsts: Object.fromEntries(firsts.map((row) => [firstIn(row.category, row.first!), row.times])) }
}

function wordCounts(now = Date.now()): Promise<WordCounts> {
  if (!counted || now - counted.at > COUNTED_MS) counted = { at: now, words: countAll().catch((error: unknown) => {
    counted = null
    throw error
  }) }
  return counted.words
}
/** After the products have changed. */
export const forgetWordCounts = (): void => void (counted = null)

export interface Asked {
  /** With the brand, as the shop or the leaflet has it. */
  name: string
  /** In plain words. */
  plain: string
  chain: string
  category: string | null
  /** Any number of it, where it is a product of a shop. */
  id: string | null
}

/** More than anybody looks at: the app leaves out those that differ in what they have, and puts offers between them. */
const MOST_ALIKE = 60
const MOST_ELSEWHERE = 60

/** The same in other chains, or what goes by the same name there, and what is of the same kind in any (domain/called.ts). */
export async function shopProductsLike({ name, plain, chain, category, id: number }: Asked): Promise<ShopProductsLike> {
  const { id, category: its, stems, first, nameKey: key, thing } = shopProducts
  const counts = await wordCounts()
  const mine = { called: calledBy(plain), kind: null as string | null }
  mine.kind = kindIn(category, mine.called, counts)
  const one = number === null ? null : ((await shownAt(number))?.thing ?? null)
  const [isOne, isNamedSo] = [one === null ? undefined : eq(thing, one), nameKey(name) === null ? undefined : eq(key, nameKey(name)!)]
  const same = either(isOne, isNamedSo)
  const [there, near] = await Promise.all([
    same === undefined ? [] : db.select().from(shopProducts).where(and(isShown, same, ne(shopProducts.chain, chain))).orderBy(...(isOne ? [sql`${isOne} is not true`] : []), asc(shopProducts.chain), asc(id)).limit(MOST_ELSEWHERE),
    // One of the two kinds stands among the words of the other name.
    category === null || mine.kind === null ? [] : db.select({ id, name: shopProducts.name }).from(shopProducts).where(and(isShown, eq(its, category as ProductRow['category'] & string), arrayOverlaps(stems, [...mine.called.itself])))
  ])
  const alike = near
    .map((other) => {
      const called = calledBy(other.name)
      return { id: other.id, called, kind: kindIn(category, called, counts) }
    })
    .filter((other) => areOfAKind(mine, other))
    .map((other) => ({ ...other, common: inCommon(mine.called, other.called, counts) }))
    .sort((a, b) => b.common - a.common || (a.id < b.id ? -1 : 1))
    .slice(0, MOST_ALIKE)
  const rows = alike.length === 0 ? [] : await db.select().from(shopProducts).where(inArray(id, alike.map((other) => other.id)))
  const byId = new Map(rows.map((row) => [row.id, row]))
  const words = new Set([mine, ...alike].flatMap(({ called }) => [...called.words]))
  const some = (all: Readonly<Record<string, number>>, isWanted: (key: string) => boolean) => Object.fromEntries(Object.entries(all).filter(([word]) => isWanted(word)))
  return {
    elsewhere: await shown(there),
    alike: await shown(alike.flatMap((other) => byId.get(other.id) ?? [])),
    words: { of: counts.of, holders: some(counts.holders, (word) => words.has(word)), firsts: some(counts.firsts, (place) => [...words].some((word) => place === firstIn(category, word))) }
  }
}

// ---- products of nobody's shelf -----------------------------------------------------------------

/** The most of them at once: whoever wants another one adds a word. */
const MOST_OTHERS = 24

/** Products of Open Food Facts with these words in their names, but for those the page of products has as those of a shop. */
export async function otherProducts(query: string): Promise<SimilarProductList> {
  const found = productsNamed(query, MOST_OTHERS * 4)
  const codes = found.map(([barcode]) => barcode)
  const there = codes.length === 0 ? [] : await db.selectDistinct({ barcode: sql<string>`lpad(${shopProducts.barcode}, 13, '0')` }).from(shopProducts).where(and(isListed, inArray(shopProducts.barcode, codes.flatMap((code) => [code, code.replace(/^0+/, '').padStart(8, '0')]))))
  const known = new Set(there.map(({ barcode }) => barcode))
  return { items: found.filter(([barcode]) => !known.has(barcode.padStart(13, '0'))).slice(0, MOST_OTHERS).map((row) => factsOfRow(row, null, null)), asOf: productsAsOf() }
}

// ---- more of one product ------------------------------------------------------------------------

/** The vitamins and minerals in 100 g of a product, next to what is enough for this person for a day. */
export async function nutrientsOfShopProduct(userId: string, key: string, date: LocalDate): Promise<NutrientsInside | null> {
  const row = await rowAt(key)
  if (!row) throw new ApiError(404, 'not_found', 'There is no such product.')
  await readRecipes()
  const held = heldByKnown(toProduct(row), knownOfRow(row))
  return held && toldTo(await personAiming(userId, date), held, 100)
}

/** @param signal says that nobody waits for it any more. */
export async function pictureOfShopProduct(key: string, signal?: AbortSignal): Promise<Buffer> {
  const row = await rowAt(key)
  const kept = row && row.picture !== null ? await readPicture(key) : null
  const webp = kept ?? (row && (await photographOf(row, signal)))
  if (!webp) throw new ApiError(404, 'not_found', 'There is no such product, or it has no picture.')
  return webp
}

// ---- prices -------------------------------------------------------------------------------------

/** The prices the site, or Glovo, had for one product, week by week. */
export async function sitePricesOfOne(key: string): Promise<SeenPrice[]> {
  const row = await rowAt(key)
  return row ? sitePrices(toProduct(row)) : []
}

/** The prices of who delivers are mostly higher than in the shop, so a list is not counted by them. Those of Biedronka at Glovo are the same: 36 of 37 compared on 2026-12-23. */
const isPriceOfShop = or(eq(shopProducts.listedBy, 'site'), eq(shopProducts.chain, 'Biedronka'))

/**
 * Prices on the sites of some chains, read on the day or later: of each chain and each name the one that counts, by the
 * rule the app has (byStanding), so that it is the same as if all of them were there. Under the name a product has on the
 * shopping list, and of the shop that was asked about. One whose last day is over is none any more.
 */
export async function sitePricesOf(shops: readonly string[], names: readonly string[], since: LocalDate, today: LocalDate): Promise<Price[]> {
  const heads = [...new Set(names.flatMap((name) => nameHead(kitchenName(name)) ?? []))]
  if (shops.length === 0 || heads.length === 0) return []
  const { id, chain, name, brand, priceGr, amount, unit, loose, glovo, listedBy, readOn, head } = shopProducts
  const rows = await db
    .select({ id, chain, name, brand, priceGr, amount, unit, loose, glovo, listedBy, readOn })
    .from(shopProducts)
    .where(and(isListed, isPriceOfShop, inArray(chain, [...new Set(shops.map(chainOfShop))]), inArray(head, heads), holdsOn(today)))
    .orderBy(asc(id))
  const found = new Map<string, Price>()
  for (const shop of new Set(shops)) {
    const its = rows.flatMap((row): Price[] => {
      const { pricedBy, pricedOn } = priceOf(row)
      if (row.chain !== chainOfShop(shop) || row.priceGr === null || pricedBy === null || pricedOn === null || pricedOn < since) return []
      return [{ id: `site:${row.id}${shop === row.chain ? '' : `:${normaliseText(shop)}`}`, chain: shop, name: listName(row), product: null, foodId: null, priceGr: row.priceGr, amount: row.amount, unit: row.unit, loose: row.loose, source: pricedBy, seenOn: pricedOn, shopId: null }]
    })
    const find = nameFinder(its, (price) => price.name)
    for (const wanted of names) {
      const [first] = find(kitchenName(wanted)).sort(byStanding(wanted))
      if (first) found.set(first.id, first)
    }
  }
  return [...found.values()]
}
