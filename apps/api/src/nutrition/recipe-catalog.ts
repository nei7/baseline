/**
 * The ready-made recipes: data/recipe-catalog.json written to `foods` and `recipes`, the same way
 * and for the same reasons as the other catalogues (see training/catalog.ts). Runs after the food
 * catalogue: what a dish contains is worked out from its ingredients, as it is for a person's own
 * recipe, and never typed into the file. Nothing is ever deleted.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { MealSlot, Measure, RecipeStep } from '@baseline/shared'
import { inArray, sql } from 'drizzle-orm'
import { catalogId } from '../db/catalog-id'
import type { Tx } from '../db/client'
import { foods, recipes } from '../db/schema'
import { catalogFoodId, foodCatalog } from './catalog'
import { dishFields } from './dish'

export interface CatalogRecipe {
  key: string
  name: string
  meals: MealSlot[]
  /** Neither meat nor fish. */
  meatless: boolean
  minutes: number
  servings: number
  /** An estimate: nobody stood there with a scale. */
  cookedG: number
  /** By the NDB number of the food in food-catalog.json. */
  ingredients: { ndb: string, grams: number, measure?: Measure }[]
  steps: RecipeStep[]
}

let loaded: CatalogRecipe[] | undefined

export function recipeCatalog(): CatalogRecipe[] {
  loaded ??= (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/recipe-catalog.json'), 'utf8')) as { recipes: CatalogRecipe[] }).recipes
  return loaded
}

export const catalogRecipeId = (recipe: Pick<CatalogRecipe, 'key'>): string => catalogId(`recipe:${recipe.key}`)

export async function seedRecipeCatalog(tx: Tx): Promise<void> {
  const all = recipeCatalog()
  const idOf = new Map(foodCatalog().foods.map((food) => [food.ndb, catalogFoodId(food)]))
  const ids = [...new Set(all.flatMap((recipe) => recipe.ingredients.map(({ ndb }) => idOf.get(ndb) ?? '')))].filter(Boolean)
  const known = new Map((await tx.select().from(foods).where(inArray(foods.id, ids))).map((food) => [food.id, food]))

  const dishes = all.map((recipe) => {
    const ingredients = recipe.ingredients.map(({ ndb, grams, measure }) => {
      const food = known.get(idOf.get(ndb) ?? '')
      if (!food) throw new Error(`recipe-catalog.json: "${recipe.key}" names food ${ndb}, which is not in the food catalogue`)
      return { food, grams, measure: measure ?? null }
    })
    return { recipe, ingredients, id: catalogRecipeId(recipe) }
  })

  await tx
    .insert(foods)
    .values(dishes.map(({ recipe, ingredients, id }) => ({ id, userId: null, source: 'recipe', sourceId: recipe.key, name: recipe.name, ...dishFields(ingredients, recipe.cookedG, recipe.servings) })))
    .onConflictDoUpdate({
      target: foods.id,
      set: {
        name: sql`excluded.name`,
        kcal: sql`excluded.kcal`,
        proteinG: sql`excluded.protein_g`,
        fatG: sql`excluded.fat_g`,
        carbsG: sql`excluded.carbs_g`,
        fiberG: sql`excluded.fiber_g`,
        sugarsG: sql`excluded.sugars_g`,
        satFatG: sql`excluded.sat_fat_g`,
        saltG: sql`excluded.salt_g`,
        nutrients: sql`excluded.nutrients`,
        servingLabel: sql`excluded.serving_label`,
        servingG: sql`excluded.serving_g`
      },
      // Rows that are already right are left alone, so their updated_at keeps meaning something.
      setWhere: sql`(${foods.name}, ${foods.kcal}, ${foods.proteinG}, ${foods.fatG}, ${foods.carbsG}, ${foods.fiberG}, ${foods.sugarsG}, ${foods.satFatG}, ${foods.saltG}, ${foods.nutrients}, ${foods.servingLabel}, ${foods.servingG})
        is distinct from (excluded.name, excluded.kcal, excluded.protein_g, excluded.fat_g, excluded.carbs_g, excluded.fiber_g, excluded.sugars_g, excluded.sat_fat_g, excluded.salt_g, excluded.nutrients, excluded.serving_label, excluded.serving_g)`
    })

  await tx
    .insert(recipes)
    .values(
      dishes.map(({ recipe, ingredients, id }) => ({
        id,
        userId: null,
        ingredients: ingredients.map(({ food, grams, measure }) => ({ foodId: food.id, name: food.namePl ?? food.name, grams, measure })),
        steps: recipe.steps,
        minutes: recipe.minutes,
        meals: recipe.meals,
        meatless: recipe.meatless,
        cookedG: recipe.cookedG,
        servings: recipe.servings
      }))
    )
    .onConflictDoUpdate({
      target: recipes.id,
      set: {
        ingredients: sql`excluded.ingredients`,
        steps: sql`excluded.steps`,
        minutes: sql`excluded.minutes`,
        meals: sql`excluded.meals`,
        meatless: sql`excluded.meatless`,
        cookedG: sql`excluded.cooked_g`,
        servings: sql`excluded.servings`
      },
      setWhere: sql`(${recipes.ingredients}, ${recipes.steps}, ${recipes.minutes}, ${recipes.meals}, ${recipes.meatless}, ${recipes.cookedG}, ${recipes.servings})
        is distinct from (excluded.ingredients, excluded.steps, excluded.minutes, excluded.meals, excluded.meatless, excluded.cooked_g, excluded.servings)`
    })
}
