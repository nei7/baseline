/**
 * Prices outside offers: the person's own, typed in at the shopping list; the prices before an
 * offer in their leaflets, worked out from the offers each time, so a corrected offer corrects
 * them too; and, of the chains of their shops, Open Prices and those on the site of the chain. Of the
 * last there are tens of thousands, so they are given for what somebody wants to buy, not all at once.
 */
import { IdSchema, type LocalDate, type NamesToPrice, type PastPrice, type Price, type PriceHistory, type PriceInput, type PriceList, type SitePrices, addDays, chainOfShop, listName, normaliseText, priceOfDay, pricesOfOffer, shelf, soldLoose } from '@baseline/shared'
import { and, asc, eq, gte, isNotNull, isNull, or } from 'drizzle-orm'
import { db } from '../db/client'
import { followedShops, foods, offers, prices } from '../db/schema'
import { ApiError } from '../http/errors'
import { sitePricesOf } from '../products/asked-prices'
import { shopProductsAbout, sitePricesOfOne } from '../products/service'
import { openPricesOf, openPricesOfProduct } from './open-prices'

type Row = typeof prices.$inferSelect

/** Older prices say little about today's. */
const KEPT_DAYS = 180

const toPrice = ({ id, chain, name, product, foodId, priceGr, amount, unit, loose, paidOn }: Row): Price => ({ id, chain, name, product, foodId, priceGr, amount, unit, loose, source: 'paid', seenOn: paidOn, shopId: null })

const own = (userId: string) => and(eq(prices.userId, userId), isNull(prices.deletedAt))

/** The chains of the shops a person goes to, as the map calls them. */
async function chainsOf(userId: string): Promise<string[]> {
  const rows = await db
    .selectDistinct({ chain: followedShops.chain })
    .from(followedShops)
    .where(and(eq(followedShops.userId, userId), isNull(followedShops.deletedAt)))
  return rows.map(({ chain }) => chain).sort()
}

export async function listPrices(userId: string, today: LocalDate): Promise<PriceList> {
  const since = addDays(today, -KEPT_DAYS)
  const paid = await db
    .select()
    .from(prices)
    .where(and(own(userId), gte(prices.paidOn, since)))
    .orderBy(asc(prices.paidOn), asc(prices.id))
  const before = await db
    .select()
    .from(offers)
    .where(and(eq(offers.userId, userId), isNull(offers.deletedAt), isNotNull(offers.regularPriceGr), gte(offers.validFrom, since)))
    .orderBy(asc(offers.validFrom), asc(offers.id))
  const open = openPricesOf(await chainsOf(userId))
  return {
    items: [
      ...paid.map(toPrice),
      ...before.map(
        (offer): Price => ({
          id: offer.id,
          chain: offer.chain,
          name: offer.product,
          product: null,
          foodId: offer.productFoodId,
          priceGr: offer.regularPriceGr!,
          amount: offer.amount,
          unit: offer.unit,
          loose: soldLoose(offer.name),
          source: 'leaflet',
          seenOn: offer.validFrom,
          shopId: null
        })
      ),
      ...open.items
    ],
    openPricesAsOf: open.asOf
  }
}

/** What the sites of the chains of a person's shops ask for some things now. */
export async function findSitePrices(userId: string, { date, names }: NamesToPrice): Promise<SitePrices> {
  return { items: await sitePricesOf(await chainsOf(userId), names, addDays(date, -KEPT_DAYS), date) }
}

/**
 * What one thing of the products page has cost: in all its offers, also those long over, before
 * them, on the site of its chain, in Open Prices by its barcode, and as the person typed it in.
 * It is named by the product of a shop or by any offer about it, and put together by the rule the
 * page has, so that what stands on one card has one history; a product the shop lists twice too.
 */
export async function pricesOfThing(userId: string, id: string, today: LocalDate): Promise<PriceHistory> {
  const isOffer = IdSchema.safeParse(id).success
  const isIt = (product: { id: string, sameAs: readonly { id: string }[] } | null) => product !== null && [product, ...product.sameAs].some((one) => one.id === id)
  const theirs = and(eq(offers.userId, userId), isNull(offers.deletedAt))
  const [named] = isOffer ? await db.select({ chain: offers.chain }).from(offers).where(and(theirs, eq(offers.id, id))) : await shopProductsAbout(id, [])
  const unknown = () => new ApiError(404, 'not_found', 'There is no such product and no such offer.')
  if (!named) throw unknown()
  const chain = chainOfShop(named.chain)
  // An offer somebody typed in may name the shop as the map does.
  const ofChain = (await db.select().from(offers).where(theirs)).filter((offer) => chainOfShop(offer.chain) === chain)
  const products = await shopProductsAbout(isOffer ? null : id, ofChain.map((offer) => ({ ...offer, foodId: offer.productFoodId })))
  const thing = shelf(
    products.filter((product) => product.chain === chain),
    ofChain.map((offer) => ({ ...offer, matched: { foodId: offer.productFoodId } }))
  ).find(({ offer, more, product }) => (isOffer ? [offer, ...more].some((each) => each?.id === id) : isIt(product)))
  // The offer was removed a moment ago.
  if (!thing) throw unknown()
  const { product } = thing
  const about = [thing.offer, ...thing.more].filter((offer) => offer !== null)
  const listed = product ? [product, ...product.sameAs] : []
  const names = new Set([...listed.map((one) => listName(one)), ...about.map(({ name }) => listName({ name, brand: null }))].map(normaliseText))
  const paid = (await db.select().from(prices).where(own(userId))).filter((entry) => normaliseText(chainOfShop(entry.chain)) === normaliseText(chain) && names.has(normaliseText(entry.name)))
  // The word of the chain or of the person counts: the model may have taken a product like it.
  const barcode = product?.barcode ?? about.find(({ productBarcode, productBy }) => productBarcode !== null && productBy !== 'model')?.productBarcode ?? null
  // One barcode is one pack, however much of it somebody has typed in there.
  const pack = product && product.barcode !== null && product.amount !== null && !product.loose ? { amount: product.amount, unit: product.unit } : {}
  const onSite = await Promise.all(
    listed.map(async ({ id: key }) => (await sitePricesOfOne(key)).map(({ onOffer, by, ...seen }): PastPrice => ({ id: `site:${key}:${seen.from}`, source: onOffer ? 'offer' : (by ?? 'site'), loose: product!.loose, condition: null, ...seen })))
  )
  const items = [
    ...about.flatMap((offer) => pricesOfOffer(offer, product?.loose)),
    ...onSite.flat(),
    ...paid.map((entry) => priceOfDay(toPrice(entry))),
    ...(barcode === null ? [] : openPricesOfProduct(chain, barcode)).map((price) => priceOfDay({ ...price, ...pack }))
  ]
  // As it was known on the day: an offer that had begun has its last day, and nothing else was seen later.
  return { items: items.flatMap((price) => (price.from > today ? [] : [price.source === 'offer' || price.to <= today ? price : { ...price, to: today }])) }
}

/** Notes down a price paid, or changes one; the same request sent twice leaves one. */
export async function savePrice(userId: string, id: string, input: PriceInput): Promise<Price> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(prices).where(eq(prices.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No price with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This price was removed.')
    if (input.foodId !== null) {
      const [food] = await tx
        .select({ id: foods.id })
        .from(foods)
        .where(and(eq(foods.id, input.foodId), or(isNull(foods.userId), eq(foods.userId, userId))))
      if (!food) throw new ApiError(422, 'validation_error', 'The price names a food that does not exist.', [{ path: 'foodId', message: 'Unknown food' }])
    }
    const [row] = existing
      ? await tx.update(prices).set(input).where(eq(prices.id, id)).returning()
      : await tx
          .insert(prices)
          .values({ id, userId, ...input })
          .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The price was not saved.')
    return toPrice(row)
  })
}

export async function removePrice(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(prices)
    .set({ deletedAt: now })
    .where(and(eq(prices.id, id), own(userId)))
}
