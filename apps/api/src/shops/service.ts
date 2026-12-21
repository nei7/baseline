/** The shops a person goes to: copies from the catalogue, so a new version of it changes none of them. */
import type { Shop, ShopInput } from '@baseline/shared'
import { and, asc, eq, isNull } from 'drizzle-orm'
import { db } from '../db/client'
import { followedShops } from '../db/schema'
import { ApiError } from '../http/errors'
import { shopOf } from './catalog'

type Row = typeof followedShops.$inferSelect

const toShop = ({ id, sourceId, name, chain, address, lat, lon, openingHours, createdAt }: Row): Shop => ({ id, sourceId, name, chain, address, lat, lon, openingHours, createdAt: createdAt.toISOString() })

const own = (userId: string) => and(eq(followedShops.userId, userId), isNull(followedShops.deletedAt))

export async function listShops(userId: string): Promise<Shop[]> {
  const rows = await db.select().from(followedShops).where(own(userId)).orderBy(asc(followedShops.createdAt), asc(followedShops.id))
  return rows.map(toShop)
}

/** Adds a shop. The same request sent twice, or the same shop added on two devices, leaves one. */
export async function saveShop(userId: string, id: string, { sourceId }: ShopInput): Promise<Shop> {
  const [existing] = await db.select().from(followedShops).where(eq(followedShops.id, id))
  if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No shop with this id.')
  if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This shop was removed.')

  const shop = shopOf(sourceId)
  if (!shop) throw new ApiError(422, 'validation_error', 'There is no such shop.', [{ path: 'sourceId', message: 'Unknown shop' }])
  const { name, chain, address, lat, lon, openingHours } = shop
  await db.insert(followedShops).values({ id, userId, sourceId, name, chain, address, lat, lon, openingHours }).onConflictDoNothing()
  const [row] = await db.select().from(followedShops).where(and(own(userId), eq(followedShops.sourceId, sourceId)))
  if (!row) throw new ApiError(409, 'conflict', 'This id belongs to another shop.')
  return toShop(row)
}

export async function removeShop(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db
    .update(followedShops)
    .set({ deletedAt: now })
    .where(and(eq(followedShops.id, id), own(userId)))
}
