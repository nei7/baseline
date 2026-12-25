/**
 * The shopping lists. How the ingredients of a recipe join what is already on it is worked out by
 * the app (`addToShopping` in the shared package), which has to do it without a connection; here
 * every item arrives as it should be.
 */
import type { NamedList, NamedListInput, Shopping, ShoppingItem, ShoppingItemInput } from '@baseline/shared'
import { and, asc, eq, isNull, or } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { foods, shoppingItems, shoppingLists } from '../db/schema'
import { ApiError } from '../http/errors'

type Row = typeof shoppingItems.$inferSelect

const toItem = (row: Row): ShoppingItem => ({
  id: row.id,
  listId: row.listId,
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

const toList = ({ id, name, createdAt, updatedAt }: typeof shoppingLists.$inferSelect): NamedList => ({ id, name, createdAt: createdAt.toISOString(), updatedAt: updatedAt.toISOString() })

/** Everything to buy, on all lists. */
async function listAll(userId: string): Promise<ShoppingItem[]> {
  const rows = await db.select().from(shoppingItems).where(own(userId)).orderBy(asc(shoppingItems.createdAt), asc(shoppingItems.id))
  return rows.map(toItem)
}

/** All the lists, with what is on them. */
export async function getShopping(userId: string): Promise<Shopping> {
  const [lists, items] = await Promise.all([
    db.select().from(shoppingLists).where(and(eq(shoppingLists.userId, userId), isNull(shoppingLists.deletedAt))).orderBy(asc(shoppingLists.createdAt), asc(shoppingLists.id)),
    listAll(userId)
  ])
  // A list removed between the two questions takes its things with it.
  const there = new Set(lists.map(({ id }) => id))
  return { lists: lists.map(toList), items: items.filter(({ listId }) => listId === null || there.has(listId)) }
}

/**
 * What is on the main list. An app from before there were many asks for this one alone: it adds
 * amounts of one food up, and would do so across lists.
 */
export const listShopping = async (userId: string): Promise<ShoppingItem[]> => (await listAll(userId)).filter(({ listId }) => listId === null)

/** Creates a list or renames it. */
export async function saveShoppingList(userId: string, id: string, { name }: NamedListInput): Promise<NamedList> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(shoppingLists).where(eq(shoppingLists.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No list with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This list was removed.')
    const [row] = existing ? await tx.update(shoppingLists).set({ name }).where(eq(shoppingLists.id, id)).returning() : await tx.insert(shoppingLists).values({ id, userId, name }).returning()
    if (!row) throw new ApiError(500, 'internal_error', 'The list was not saved.')
    return toList(row)
  })
}

/** Removes a list with everything on it. */
export async function removeShoppingList(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db.transaction(async (tx) => {
    const gone = await tx.update(shoppingLists).set({ deletedAt: now }).where(and(eq(shoppingLists.id, id), eq(shoppingLists.userId, userId), isNull(shoppingLists.deletedAt))).returning({ id: shoppingLists.id })
    if (gone.length > 0) await tx.update(shoppingItems).set({ deletedAt: now }).where(and(eq(shoppingItems.listId, id), own(userId)))
  })
}

/** Refuses a list that is not there. Locked, so that it is not removed while something is being put on it. */
async function assertList(tx: Tx, userId: string, id: string): Promise<void> {
  const [list] = await tx.select({ deletedAt: shoppingLists.deletedAt }).from(shoppingLists).where(and(eq(shoppingLists.id, id), eq(shoppingLists.userId, userId))).for('share')
  if (!list) throw new ApiError(422, 'validation_error', 'The item names a list that does not exist.', [{ path: 'listId', message: 'Unknown list' }])
  if (list.deletedAt) throw new ApiError(409, 'conflict', 'The list was removed.')
}

/** Creates an item or replaces it; the same request sent twice leaves one item. */
export async function saveShoppingItem(userId: string, id: string, input: ShoppingItemInput): Promise<ShoppingItem> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(shoppingItems).where(eq(shoppingItems.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No item with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This item was removed.')
    if (input.listId) await assertList(tx, userId, input.listId)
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
