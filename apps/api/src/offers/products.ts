/** Products an offer may be about, from the copy of Open Food Facts this server has. Nothing is asked anywhere for it. */
import type { SimilarProductList } from '@baseline/shared'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { db } from '../db/client'
import { foods } from '../db/schema'
import { productsAsOf, similarProducts } from '../nutrition/product-catalog'
import { offerOf } from './service'

export async function productsLike(userId: string, offerId: string): Promise<SimilarProductList> {
  const found = similarProducts(await offerOf(userId, offerId))
  const barcodes = found.map(([barcode]) => barcode)
  const own = barcodes.length > 0 ? await db.select({ id: foods.id, barcode: foods.barcode }).from(foods).where(and(eq(foods.userId, userId), inArray(foods.barcode, barcodes), isNull(foods.deletedAt))) : []
  const foodIds = new Map(own.map(({ id, barcode }) => [barcode, id]))
  return {
    items: found.map(([barcode, name, brand, quantity, kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG]) => ({ barcode, name, brand, quantity, kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG, foodId: foodIds.get(barcode) ?? null })),
    asOf: productsAsOf()
  }
}
