/** Recipes: a dish worked out from its ingredients and kept as a food of the person's own. */
import { type LocalDate, EXPENDITURE_DAYS, type Expenditure, type Recipe, type RecipeInput, addDays, dishPer100, measuredExpenditure, pacePerWeek } from '@baseline/shared'
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm'
import { listMeasurements } from '../body/service'
import { db } from '../db/client'
import { foods, recipes } from '../db/schema'
import { ApiError } from '../http/errors'
import { listDiaryDays, toFood } from './service'

type RecipeRow = typeof recipes.$inferSelect
type FoodRow = typeof foods.$inferSelect

const toRecipe = (row: RecipeRow, food: FoodRow): Recipe => ({ id: row.id, name: food.name, ingredients: row.ingredients, cookedG: row.cookedG, servings: row.servings, food: toFood(food) })

export async function listRecipes(userId: string): Promise<Recipe[]> {
  const rows = await db
    .select({ recipe: recipes, food: foods })
    .from(recipes)
    .innerJoin(foods, eq(foods.id, recipes.id))
    .where(and(eq(recipes.userId, userId), isNull(foods.deletedAt)))
    .orderBy(asc(foods.name), asc(foods.id))
  return rows.map(({ recipe, food }) => toRecipe(recipe, food))
}

/**
 * Saves a recipe and works out what 100 g and one portion of the dish contain, from the
 * ingredients as they are now. Meals already logged from it keep their numbers.
 */
export async function saveRecipe(userId: string, id: string, input: RecipeInput): Promise<Recipe> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(foods).where(eq(foods.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No recipe of yours with this id.')
    if (existing && existing.source !== 'recipe') throw new ApiError(409, 'conflict', 'This id belongs to a product, not to a recipe.')
    if (input.ingredients.some((ingredient) => ingredient.foodId === id)) throw new ApiError(422, 'validation_error', 'A dish cannot be its own ingredient.', [{ path: 'ingredients', message: 'The dish itself' }])

    const ids = [...new Set(input.ingredients.map((ingredient) => ingredient.foodId))]
    const known = new Map((await tx.select().from(foods).where(and(inArray(foods.id, ids), or(isNull(foods.userId), eq(foods.userId, userId))))).map((food) => [food.id, food]))
    const ingredients = input.ingredients.map(({ foodId, grams }, index) => {
      const food = known.get(foodId)
      if (!food) throw new ApiError(422, 'validation_error', 'The recipe names a food that does not exist.', [{ path: `ingredients.${index}.foodId`, message: 'Unknown food' }])
      return { food, grams }
    })

    const cookedG = input.cookedG ?? ingredients.reduce((sum, { grams }) => sum + grams, 0)
    const per100 = dishPer100(ingredients.map(({ food, grams }) => ({ per100: food, grams })), cookedG)
    const fields = { name: input.name, ...per100, servingLabel: 'porcja', servingG: Math.max(1, Math.round(cookedG / input.servings)), deletedAt: null }
    const [food] = existing
      ? await tx.update(foods).set(fields).where(eq(foods.id, id)).returning()
      : await tx.insert(foods).values({ id, userId, source: 'recipe', ...fields }).returning()
    const values = { ingredients: ingredients.map(({ food: { id: foodId, namePl, name }, grams }) => ({ foodId, name: namePl ?? name, grams })), cookedG: input.cookedG, servings: input.servings }
    const [row] = await tx.insert(recipes).values({ id, userId, ...values }).onConflictDoUpdate({ target: recipes.id, set: values }).returning()
    if (!food || !row) throw new ApiError(500, 'internal_error', 'The recipe was not saved.')
    return toRecipe(row, food)
  })
}

/** The energy the person really uses, from four weeks of their own diary and weighings up to yesterday. */
export async function getExpenditure(userId: string, today: LocalDate): Promise<Expenditure> {
  const from = addDays(today, -EXPENDITURE_DAYS)
  const to = addDays(today, -1)
  const [diary, weighings] = await Promise.all([listDiaryDays(userId, from, to), listMeasurements(userId, 'weight', from, to)])
  return measuredExpenditure(diary, weighings, pacePerWeek(weighings))
}
