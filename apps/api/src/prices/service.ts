/**
 * Prices outside offers: the person's own, typed in at the shopping list; the prices before an
 * offer in their leaflets, worked out from the offers each time, so a corrected offer corrects
 * them too; and, of the chains of their shops, those on the site of the chain and Open Prices.
 */
import { type LocalDate, type Price, type PriceInput, type PriceList, addDays, soldLoose } from '@baseline/shared'
import { and, asc, eq, gte, isNotNull, isNull, or } from 'drizzle-orm'
import { db } from '../db/client'
import { followedShops, foods, offers, prices } from '../db/schema'
import { ApiError } from '../http/errors'
import { sitePricesOf } from '../products/service'
import { openPricesOf } from './open-prices'

type Row = typeof prices.$inferSelect

/** Older prices say little about today's. */
const KEPT_DAYS = 180

const toPrice = ({ id, chain, name, foodId, priceGr, amount, unit, loose, paidOn }: Row): Price => ({ id, chain, name, foodId, priceGr, amount, unit, loose, source: 'paid', seenOn: paidOn, shopId: null })

const own = (userId: string) => and(eq(prices.userId, userId), isNull(prices.deletedAt))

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
  const chains = await db
    .selectDistinct({ chain: followedShops.chain })
    .from(followedShops)
    .where(and(eq(followedShops.userId, userId), isNull(followedShops.deletedAt)))
  const theirs = chains.map(({ chain }) => chain)
  const open = openPricesOf(theirs)
  return {
    items: [
      ...paid.map(toPrice),
      ...before.map(
        (offer): Price => ({
          id: offer.id,
          chain: offer.chain,
          name: offer.product,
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
      ...sitePricesOf(theirs, since),
      ...open.items
    ],
    openPricesAsOf: open.asOf
  }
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
