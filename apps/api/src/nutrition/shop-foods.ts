/**
 * Products of the shops about which it is known what 100 g of them has: they stand in `foods` next
 * to the catalogue, so that everybody on this server can find them, eat them and cook with them.
 * They come from the file with the products of the shops (products/file.ts); without it there are
 * none. What is known of a product, and from where, says products/known.ts. An estimate from
 * products alike is no food: a diary counted with it would look surer than it is.
 */
import { and, inArray, isNull, sql } from 'drizzle-orm'
import { catalogId } from '../db/catalog-id'
import type { Tx } from '../db/client'
import { foods } from '../db/schema'
import { SHOP_SITES, type ShopProduct, keyOf, shopProducts } from '../products/file'
import { type KnownProduct, knownOf } from '../products/known'
import { ownBrandBarcodes } from '../products/own-brand-products'

/** Of the products of Biedronka, whose offers are matched with them by name (leaflets/service.ts). */
export const SHOP_SOURCE = 'biedronka'
export const SHOP_SOURCES: readonly string[] = SHOP_SITES.map((chain) => chain.toLowerCase())

export const shopFoodId = ({ chain, id }: Pick<ShopProduct, 'chain' | 'id'>): string => catalogId(`${chain.toLowerCase()}:${id}`)

/** Not food for small children either, which the catalogue leaves out as well. */
export const isShopFood = ({ forChildren, per100From }: Pick<KnownProduct, 'forChildren' | 'per100From'>): boolean => !forChildren && per100From !== null && per100From !== 'alike'

const CHUNK = 500

/**
 * Writes them to `foods`. Nothing is ever deleted: somebody may have eaten it. But what was taken
 * before with values it cannot have, or as food for everybody, is found no more. Nor is one that only
 * Open Food Facts knew of, once a shop lists it: it is there under the number the shop gives it.
 */
export async function seedShopFoods(tx: Tx): Promise<number> {
  const { products, byKey } = shopProducts()
  const all = products.map((product) => ({ product, known: knownOf(keyOf(product), product) }))
  const listed = ownBrandBarcodes().filter((own) => !byKey.has(keyOf(own)))
  const wrong = [...all.filter(({ known }) => !isShopFood(known)).map(({ product }) => product), ...listed].map(shopFoodId)
  if (wrong.length > 0) await tx.update(foods).set({ deletedAt: new Date() }).where(and(inArray(foods.id, wrong), isNull(foods.deletedAt)))
  const right = all
    .filter(({ known }) => isShopFood(known))
    .map(({ product, known }) => ({ id: shopFoodId(product), userId: null, source: product.chain.toLowerCase(), sourceId: product.id, name: product.name, brand: product.brand, category: product.category, ...known.per100! }))
  for (let start = 0; start < right.length; start += CHUNK) {
    const rows = right.slice(start, start + CHUNK)
    await tx
      .insert(foods)
      .values(rows)
      .onConflictDoUpdate({
        target: foods.id,
        set: Object.fromEntries(['name', 'brand', 'category', 'kcal', 'proteinG', 'fatG', 'carbsG', 'fiberG', 'sugarsG', 'satFatG', 'saltG', 'deletedAt'].map((key) => [key, sql.raw(`excluded.${key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`)])),
        setWhere: sql`(${foods.name}, ${foods.brand}, ${foods.category}, ${foods.kcal}, ${foods.proteinG}, ${foods.fatG}, ${foods.carbsG}, ${foods.fiberG}, ${foods.sugarsG}, ${foods.satFatG}, ${foods.saltG}, ${foods.deletedAt})
          is distinct from (excluded.name, excluded.brand, excluded.category, excluded.kcal, excluded.protein_g, excluded.fat_g, excluded.carbs_g, excluded.fiber_g, excluded.sugars_g, excluded.sat_fat_g, excluded.salt_g, excluded.deleted_at)`
      })
  }
  return right.length
}
