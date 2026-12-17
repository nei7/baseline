/**
 * The shopping list. How the ingredients of a recipe join what is already on it is worked out by
 * the app (`addToShopping` in the shared package), which has to do it without a connection; here
 * every item arrives as it should be.
 */
import type { ShoppingItem, ShoppingItemInput } from '@baseline/shared'
import { and, asc, eq, isNull, or } from 'drizzle-orm'
import { db } from '../db/client'
import { foods, shoppingItems } from '../db/schema'
import { ApiError } from '../http/errors'

type Row = typeof shoppingItems.$inferSelect

const toItem = (row: Row): ShoppingItem => ({
  id: row.id,
  name: row.name,
  foodId: row.foodId,
  category: row.category,
  grams: row.grams,
  measure: row.measure,
  done: row.done,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString()
})

const own = (userId: string) => and(eq(shoppingItems.userId, userId), isNull(shoppingItems.deletedAt))

export async function listShopping(userId: string): Promise<ShoppingItem[]> {
  const rows = await db.select().from(shoppingItems).where(own(userId)).orderBy(asc(shoppingItems.createdAt), asc(shoppingItems.id))
  return rows.map(toItem)
}

/** Creates an item or replaces it; the same request sent twice leaves one item. */
export async function saveShoppingItem(userId: string, id: string, input: ShoppingItemInput): Promise<ShoppingItem> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(shoppingItems).where(eq(shoppingItems.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No item with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This item was removed.')
    if (input.foodId !== null) {
      const [food] = await tx
        .select({ id: foods.id })
        .from(foods)
        .where(and(eq(foods.id, input.foodId), or(isNull(foods.userId), eq(foods.userId, userId))))
      if (!food) throw new ApiError(422, 'validation_error', 'The item names a food that does not exist.', [{ path: 'foodId', message: 'Unknown food' }])
    }
    const [row] = existing
      ? await tx.update(shoppingItems).set(input).where(eq(shoppingItems.id, id)).returning()
      : await tx
          .insert(shoppingItems)
          .values({ id, userId, ...input })
          .returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The item was not saved.')
    return toItem(row)
  })
}

export async function removeShoppingItem(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(shoppingItems)
    .set({ deletedAt: now })
    .where(and(eq(shoppingItems.id, id), own(userId)))
}
