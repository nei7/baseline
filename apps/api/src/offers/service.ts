/** Offers a person noted down. Which of them fit the shopping list is worked out by the app, also in a shop without a signal. */
import { type LocalDate, type Offer, type OfferProduct, type OffersInput, addDays, kindOf } from '@baseline/shared'
import { type SQL, and, asc, desc, eq, getTableColumns, gte, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { foods, offerPictures, offers } from '../db/schema'
import { ApiError } from '../http/errors'
import { productOf } from '../nutrition/product-catalog'
import { type FoodRow, factsOfFood, factsOfRow, knownByName, workOutByName } from './products'

type Row = typeof offers.$inferSelect

/** The person's own product or one of the catalogue first, then the copy of Open Food Facts: a product that left the copy is no longer shown. */
function productOfOffer({ productBarcode, productFoodId, productBy, unit }: Row, food: FoodRow | null): OfferProduct | null {
  if (productBy === null) return null
  if (productFoodId !== null && food) return { ...factsOfFood(food, unit), by: productBy }
  const row = productBarcode === null ? undefined : productOf(productBarcode)
  return row ? { ...factsOfRow(row, null, unit), by: productBy } : null
}

const toOffer = (row: Row, hasPicture: boolean, food: FoodRow | null): Offer => {
  const { userId: _, deletedAt: __, updatedAt: ___, productBarcode: ____, productFoodId: _____, productBy: ______, productTriedAt: _______, createdAt, ...offer } = row
  const matched = productOfOffer(row, food)
  return { ...offer, hasPicture, matched, known: matched ? null : knownByName(row), createdAt: createdAt.toISOString() }
}

const own = (userId: string) => and(eq(offers.userId, userId), isNull(offers.deletedAt))

async function select(where: SQL | undefined): Promise<Offer[]> {
  const rows = await db
    .select({ offer: getTableColumns(offers), hasPicture: sql<boolean>`${isNotNull(offerPictures.offerId)}`, food: getTableColumns(foods) })
    .from(offers)
    .leftJoin(offerPictures, eq(offerPictures.offerId, offers.id))
    .leftJoin(foods, eq(foods.id, offers.productFoodId))
    .where(where)
    .orderBy(asc(offers.chain), asc(offers.validTo), asc(offers.createdAt), asc(offers.id))
  await workOutByName(rows.flatMap(({ offer }) => (offer.productBy === null ? [offer] : [])))
  return rows.map(({ offer, hasPicture, food }) => toOffer(offer, hasPicture, food))
}

/** Those that still hold on the given day, and those that begin later. */
export const listOffers = (userId: string, date: LocalDate): Promise<Offer[]> => select(and(own(userId), gte(offers.validTo, date)))

/** How long a thing stays among the products after its last offer: as long as a product of Dino its site does not name any more. */
export const SEEN_DAYS = 90

/**
 * Things that were on offer and are not now, as the products page tells them apart (`kindOf`):
 * the last offer of each, and the newest one with a picture when the last has none. A thing whose
 * last offer the person removed is left out: they removed the thing. One on offer now, or soon, is
 * in `listOffers`; of it comes only an earlier offer with a picture, when the current one has none.
 */
export async function endedOffers(userId: string, date: LocalDate): Promise<Offer[]> {
  const rows = await db
    .select({
      id: offers.id,
      chain: offers.chain,
      name: offers.name,
      amount: offers.amount,
      unit: offers.unit,
      validTo: offers.validTo,
      removed: sql<boolean>`${isNotNull(offers.deletedAt)}`,
      hasPicture: sql<boolean>`${isNotNull(offerPictures.offerId)}`
    })
    .from(offers)
    .leftJoin(offerPictures, eq(offerPictures.offerId, offers.id))
    .where(and(eq(offers.userId, userId), gte(offers.validTo, addDays(date, -SEEN_DAYS))))
    .orderBy(desc(offers.validTo), desc(offers.createdAt), desc(offers.id))
  const kinds = new Map<string, typeof rows>()
  for (const row of rows) {
    const kind = kindOf(row)
    const known = kinds.get(kind)
    if (known) known.push(row)
    else kinds.set(kind, [row])
  }
  const chosen: string[] = []
  for (const [last, ...before] of kinds.values()) {
    if (last!.removed) continue
    if (last!.validTo < date) chosen.push(last!.id)
    const pictured = last!.hasPicture ? undefined : before.find(({ removed, hasPicture }) => !removed && hasPicture)
    if (pictured && pictured.validTo < date) chosen.push(pictured.id)
  }
  return chosen.length === 0 ? [] : select(and(own(userId), inArray(offers.id, chosen)))
}

export async function offerById(userId: string, id: string): Promise<Offer> {
  const [offer] = await select(and(own(userId), eq(offers.id, id)))
  if (!offer) throw new ApiError(404, 'not_found', 'No offer with this id.')
  return offer
}

/** What an offer looks like in its leaflet, as a WebP. */
export async function pictureOf(userId: string, id: string): Promise<Buffer> {
  const [row] = await db
    .select({ webp: offerPictures.webp })
    .from(offerPictures)
    .innerJoin(offers, eq(offers.id, offerPictures.offerId))
    .where(and(own(userId), eq(offers.id, id)))
  if (!row) throw new ApiError(404, 'not_found', 'This offer has no picture.')
  return row.webp
}

const incoming = (column: string) => sql.raw(`excluded.${column}`)

/** Creates offers or replaces them, all or none; the same request sent twice leaves the same offers. */
export async function saveOffers(userId: string, { items }: OffersInput): Promise<Offer[]> {
  await db.transaction(async (tx) => {
    const ids = items.map(({ id }) => id)
    const rows = await tx
      .insert(offers)
      // Saved by a person is checked by a person, also when the server read it first.
      .values(items.map(({ id, offer }) => ({ id, userId, ...offer, leafletUrl: null })))
      .onConflictDoUpdate({
        target: offers.id,
        set: {
          chain: incoming('chain'),
          name: incoming('name'),
          product: incoming('product'),
          category: incoming('category'),
          amount: incoming('amount'),
          unit: incoming('unit'),
          priceGr: incoming('price_gr'),
          regularPriceGr: incoming('regular_price_gr'),
          condition: incoming('condition'),
          validFrom: incoming('valid_from'),
          validTo: incoming('valid_to'),
          leafletUrl: incoming('leaflet_url')
        },
        setWhere: own(userId)
      })
      .returning()
    if (rows.length < ids.length) {
      const saved = new Set(rows.map((row) => row.id))
      const left = await tx.select({ userId: offers.userId }).from(offers).where(inArray(offers.id, ids.filter((id) => !saved.has(id))))
      if (left.some((row) => row.userId !== userId)) throw new ApiError(404, 'not_found', 'No offer with this id.')
      throw new ApiError(409, 'conflict', 'This offer was removed.')
    }
  })
  return select(and(own(userId), inArray(offers.id, items.map(({ id }) => id)))).then((saved) => {
    const byId = new Map(saved.map((offer) => [offer.id, offer]))
    return items.map(({ id }) => byId.get(id)!)
  })
}

export async function removeOffer(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(offers)
    .set({ deletedAt: now })
    .where(and(eq(offers.id, id), own(userId)))
}
