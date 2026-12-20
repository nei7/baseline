/** Offers a person noted down. Which of them fit the shopping list is worked out by the app, also in a shop without a signal. */
import type { LocalDate, Offer, OffersInput } from '@baseline/shared'
import { and, asc, eq, gte, inArray, isNull, sql } from 'drizzle-orm'
import { db } from '../db/client'
import { offers } from '../db/schema'
import { ApiError } from '../http/errors'

type Row = typeof offers.$inferSelect

const toOffer = ({ userId: _, deletedAt: __, updatedAt: ___, createdAt, ...offer }: Row): Offer => ({ ...offer, createdAt: createdAt.toISOString() })

const own = (userId: string) => and(eq(offers.userId, userId), isNull(offers.deletedAt))

/** Those that still hold on the given day, and those that begin later. */
export async function listOffers(userId: string, date: LocalDate): Promise<Offer[]> {
  const rows = await db
    .select()
    .from(offers)
    .where(and(own(userId), gte(offers.validTo, date)))
    .orderBy(asc(offers.chain), asc(offers.validTo), asc(offers.createdAt), asc(offers.id))
  return rows.map(toOffer)
}

const incoming = (column: string) => sql.raw(`excluded.${column}`)

/** Creates offers or replaces them, all or none; the same request sent twice leaves the same offers. */
export async function saveOffers(userId: string, { items }: OffersInput): Promise<Offer[]> {
  return db.transaction(async (tx) => {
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
    const byId = new Map(rows.map((row) => [row.id, row]))
    return ids.map((id) => toOffer(byId.get(id)!))
  })
}

export async function removeOffer(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(offers)
    .set({ deletedAt: now })
    .where(and(eq(offers.id, id), own(userId)))
}
