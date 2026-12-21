/**
 * Products of the shop of Biedronka whose page says what 100 g of them has: they stand in `foods`
 * next to the catalogue, so that everybody on this server can find and eat them. They come from
 * the file with the products of the shops (products/file.ts); without it there are none.
 */
import { sql } from 'drizzle-orm'
import { catalogId } from '../db/catalog-id'
import type { Tx } from '../db/client'
import { foods } from '../db/schema'
import { type ShopProduct, shopProducts } from '../products/file'

export const SHOP_SOURCE = 'biedronka'

export const shopFoodId = (id: string): string => catalogId(`${SHOP_SOURCE}:${id}`)

/** Those of Biedronka with values, but for food for small children, which the catalogue leaves out as well. */
export const isShopFood = ({ chain, per100, forChildren }: Pick<ShopProduct, 'chain' | 'per100' | 'forChildren'>): boolean => chain === 'Biedronka' && per100 !== null && forChildren !== true

const CHUNK = 500

/** Writes them to `foods`. Nothing is ever deleted: somebody may have eaten it. */
export async function seedShopFoods(tx: Tx): Promise<number> {
  const all = shopProducts()
    .products.filter(isShopFood)
    .map(({ id, name, brand, category, per100 }) => ({ id: shopFoodId(id), userId: null, source: SHOP_SOURCE, sourceId: id, name, brand, category, ...per100! }))
  for (let start = 0; start < all.length; start += CHUNK) {
    const rows = all.slice(start, start + CHUNK)
    await tx
      .insert(foods)
      .values(rows)
      .onConflictDoUpdate({
        target: foods.id,
        set: Object.fromEntries(['name', 'brand', 'category', 'kcal', 'proteinG', 'fatG', 'carbsG', 'fiberG', 'sugarsG', 'satFatG', 'saltG'].map((key) => [key, sql.raw(`excluded.${key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`)])),
        setWhere: sql`(${foods.name}, ${foods.brand}, ${foods.category}, ${foods.kcal}, ${foods.proteinG}, ${foods.fatG}, ${foods.carbsG}, ${foods.fiberG}, ${foods.sugarsG}, ${foods.satFatG}, ${foods.saltG})
          is distinct from (excluded.name, excluded.brand, excluded.category, excluded.kcal, excluded.protein_g, excluded.fat_g, excluded.carbs_g, excluded.fiber_g, excluded.sugars_g, excluded.sat_fat_g, excluded.salt_g)`
      })
  }
  return all.length
}
