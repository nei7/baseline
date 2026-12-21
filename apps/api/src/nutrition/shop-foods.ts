/**
 * Products from the online shop of Biedronka, with what 100 g of them has as the shop prints it.
 * They stand in `foods` next to the catalogue. The file is made by scripts/build-shop-foods.ts,
 * by hand, by whoever runs the server. It is not in the repository: the shop lets its content be
 * kept for one's own use, not passed on. Without the file the app works as before.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { FoodCategory, LocalDate } from '@baseline/shared'
import { sql } from 'drizzle-orm'
import { config } from '../config'
import { catalogId } from '../db/catalog-id'
import type { Tx } from '../db/client'
import { foods } from '../db/schema'

export const SHOP_SOURCE = 'biedronka'
export const SHOP_FOODS = resolve(config.dataDir, 'biedronka-foods.json')

/** Per 100 g, or 100 ml of a drink. */
export interface ShopValues {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  fiberG: number | null
  sugarsG: number | null
  satFatG: number | null
  saltG: number | null
}

export interface ShopFood extends ShopValues {
  id: string
  name: string
  brand: string | null
  category: FoodCategory | null
}

export interface ShopFoodFile {
  meta: { source: string, asOf: LocalDate }
  foods: ShopFood[]
}

const plain = (html: string) => html.replace(/<[^>]*>/g, ' ').replaceAll('&nbsp;', ' ').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim()

/** The first that fits a row. The parts of fat and carbohydrate stand before the whole. */
const ROWS: [RegExp, keyof ShopValues][] = [
  [/nasycone/i, 'satFatG'],
  [/cukry/i, 'sugarsG'],
  [/błonnik/i, 'fiberG'],
  [/białk|białek/i, 'proteinG'],
  [/^(zawartość )?(soli|sól)/i, 'saltG'],
  [/węglowodan/i, 'carbsG'],
  [/^(zawartość )?tłuszcz/i, 'fatG']
]

/** What the page of a product says 100 g of it has. null when it does not say, or says something impossible. */
export function valuesOf(html: string): ShopValues | null {
  const table = [...html.matchAll(/<table class="product-description__table[\s\S]*?<\/table>/g)].map(([text]) => text).find((text) => /energetyczna/i.test(text))
  if (!table || !/100\s*(g|ml)/i.test(plain(/<thead>[\s\S]*?<\/thead>/.exec(table)?.[0] ?? ''))) return null
  const read: Partial<Record<keyof ShopValues, number>> = {}
  for (const [, row] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const [label = '', value = ''] = [...row!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, cell]) => plain(cell!))
    if (/energetyczna/i.test(label)) {
      const kcal = /(\d+(?:[.,]\d+)?)\s*kcal/i.exec(value)?.[1]
      if (kcal) read.kcal ??= Number(kcal.replace(',', '.'))
      continue
    }
    const grams = /^<?\s*(\d+(?:[.,]\d+)?)\s*g\b/i.exec(value)?.[1]
    const field = ROWS.find(([name]) => name.test(label))?.[1]
    if (grams && field) read[field] ??= Number(grams.replace(',', '.'))
  }
  const { kcal, proteinG, fatG, carbsG, fiberG = null, sugarsG = null, satFatG = null, saltG = null } = read
  if (kcal === undefined || proteinG === undefined || fatG === undefined || carbsG === undefined) return null
  if (kcal > 905 || proteinG + fatG + carbsG > 101.5) return null
  // A slipped decimal point: far more or far less energy than its parts have. Fibre and alcohol explain the rest.
  const parts = 4 * proteinG + 9 * fatG + 4 * carbsG
  if (Math.abs(kcal - parts) > Math.max(60, 0.35 * parts)) return null
  return { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }
}

export const shopFoodId = (id: string): string => catalogId(`${SHOP_SOURCE}:${id}`)

const CHUNK = 500

/** Writes the file to `foods`, when there is one. Nothing is ever deleted: somebody may have eaten it. */
export async function seedShopFoods(tx: Tx, path: string = SHOP_FOODS): Promise<number> {
  if (!existsSync(path)) return 0
  const { foods: all } = JSON.parse(readFileSync(path, 'utf8')) as ShopFoodFile
  for (let start = 0; start < all.length; start += CHUNK) {
    const rows = all.slice(start, start + CHUNK).map(({ id, ...food }) => ({ id: shopFoodId(id), userId: null, source: SHOP_SOURCE, sourceId: id, ...food }))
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
