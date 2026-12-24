/**
 * The food catalogue: data/food-catalog.json written to the `foods` table, the same way and for
 * the same reasons as the exercise catalogue (see training/catalog.ts). Nothing is ever deleted.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { sql } from 'drizzle-orm'
import { catalogId } from '../db/catalog-id'
import type { Tx } from '../db/client'
import { foods } from '../db/schema'

export interface CatalogFood {
  source: string
  /** The NDB number of the food at USDA: its key within the source. */
  ndb: string
  name: string
  namePl: string | null
  category: string | null
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  fiberG: number | null
  sugarsG: number | null
  satFatG: number | null
  saltG: number | null
  nutrients: Record<string, number>
}

export interface FoodCatalog {
  meta: { source: string, datasets: string[], license: string, citation: string, changes: string, per: string }
  foods: CatalogFood[]
}

let loaded: FoodCatalog | undefined

export function foodCatalog(): FoodCatalog {
  loaded ??= JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/food-catalog.json'), 'utf8')) as FoodCatalog
  return loaded
}

export const catalogFoodId = (food: Pick<CatalogFood, 'source' | 'ndb'>): string => catalogId(`${food.source}:${food.ndb}`)

const CHUNK = 500

export async function seedFoodCatalog(tx: Tx): Promise<void> {
  const all = foodCatalog().foods
  for (let start = 0; start < all.length; start += CHUNK) {
    const rows = all.slice(start, start + CHUNK).map((food) => ({
      id: catalogFoodId(food),
      userId: null,
      source: food.source,
      sourceId: food.ndb,
      name: food.name,
      namePl: food.namePl,
      category: food.category,
      kcal: food.kcal,
      proteinG: food.proteinG,
      fatG: food.fatG,
      carbsG: food.carbsG,
      fiberG: food.fiberG,
      sugarsG: food.sugarsG,
      satFatG: food.satFatG,
      saltG: food.saltG,
      nutrients: food.nutrients
    }))
    await tx
      .insert(foods)
      .values(rows)
      .onConflictDoUpdate({
        target: foods.id,
        set: {
          name: sql`excluded.name`,
          namePl: sql`excluded.name_pl`,
          category: sql`excluded.category`,
          kcal: sql`excluded.kcal`,
          proteinG: sql`excluded.protein_g`,
          fatG: sql`excluded.fat_g`,
          carbsG: sql`excluded.carbs_g`,
          fiberG: sql`excluded.fiber_g`,
          sugarsG: sql`excluded.sugars_g`,
          satFatG: sql`excluded.sat_fat_g`,
          saltG: sql`excluded.salt_g`,
          nutrients: sql`excluded.nutrients`
        },
        // Rows that are already right are left alone, so their updated_at keeps meaning something.
        setWhere: sql`(${foods.name}, ${foods.namePl}, ${foods.category}, ${foods.kcal}, ${foods.proteinG}, ${foods.fatG}, ${foods.carbsG}, ${foods.fiberG}, ${foods.sugarsG}, ${foods.satFatG}, ${foods.saltG}, ${foods.nutrients})
          is distinct from (excluded.name, excluded.name_pl, excluded.category, excluded.kcal, excluded.protein_g, excluded.fat_g, excluded.carbs_g, excluded.fiber_g, excluded.sugars_g, excluded.sat_fat_g, excluded.salt_g, excluded.nutrients)`
      })
  }
}
