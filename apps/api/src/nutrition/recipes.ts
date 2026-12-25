/** Recipes: a dish worked out from its ingredients and kept as a food, and how it is made. */
import { type DishScore, type DishToScore, type LocalDate, EXPENDITURE_DAYS, type Expenditure, type FoodCategory, type NutrientsInside, type ReadyRecipe, type Recipe, type RecipeInput, addDays, measuredExpenditure, pacePerWeek, portionOf } from '@baseline/shared'
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm'
import { listMeasurements } from '../body/service'
import { type Tx, db } from '../db/client'
import { foods, recipes } from '../db/schema'
import { ApiError } from '../http/errors'
import { forgetPictures, knownPictures } from '../pictures/service'
import { readRecipes } from './alike'
import { dishFields, saidInPart, weightOf } from './dish'
import { partsOfDishes, withProducts } from './dish-parts'
import { dishScores } from './dish-score'
import { heldByFood, heldInDish, toldTo } from './inside'
import { personAiming } from './nutrients'
import { listDiaryDays, toFood } from './service'

type RecipeRow = typeof recipes.$inferSelect
type FoodRow = typeof foods.$inferSelect

/** Recipes as they are sent. The shelf of an ingredient, what it does not say and the score of the dish come from the foods as they are now; an ingredient that is gone has no shelf. */
async function toRecipes(userId: string, rows: { recipe: RecipeRow, food: FoodRow }[], tx: Tx = db): Promise<Recipe[]> {
  const ids = [...new Set(rows.flatMap(({ recipe }) => recipe.ingredients.map(({ foodId }) => foodId)))]
  const { id, source, category, carbsG, fatG, fiberG, sugarsG, satFatG, saltG } = foods
  const known = new Map(ids.length === 0 ? [] : (await tx.select({ id, source, category, carbsG, fatG, fiberG, sugarsG, satFatG, saltG }).from(foods).where(inArray(foods.id, ids))).map((food) => [food.id, food]))
  const scores = await dishScores(tx, userId, rows.map(({ recipe }) => recipe.ingredients))
  return rows.map(({ recipe, food }, at) => ({
    id: recipe.id,
    name: food.name,
    ready: recipe.userId === null,
    ingredients: recipe.ingredients.map(({ foodId, name, grams, measure }) => ({ foodId, name, grams, measure: measure ?? null, category: (known.get(foodId)?.category ?? null) as FoodCategory | null })),
    steps: recipe.steps.map(({ text, timerMin, pictureId }) => ({ text, timerMin, pictureId: pictureId ?? null })),
    minutes: recipe.minutes,
    cookedG: recipe.cookedG,
    servings: recipe.servings,
    pictureId: recipe.pictureId,
    food: toFood(food),
    atLeast: saidInPart(recipe.ingredients.flatMap(({ foodId, grams }) => (known.has(foodId) ? [{ food: known.get(foodId)!, grams }] : [])), weightOf(recipe)),
    score: scores[at] ?? null
  }))
}

const withFood = () => db.select({ recipe: recipes, food: foods }).from(recipes).innerJoin(foods, eq(foods.id, recipes.id))

/** The person's own recipes. The ready-made ones have a list of their own. */
export async function listRecipes(userId: string): Promise<Recipe[]> {
  return toRecipes(userId, await withFood().where(and(eq(recipes.userId, userId), isNull(foods.deletedAt))).orderBy(asc(foods.name), asc(foods.id)))
}

/** The scores of the ready-made recipes: they are made of the catalogue, which changes only when the server starts, so each is counted once. */
const readyScores = new Map<string, DishScore | null>()
async function scoresOfReady(rows: readonly RecipeRow[]): Promise<(DishScore | null)[]> {
  const stamp = ({ id, updatedAt }: RecipeRow) => `${id}:${updatedAt.getTime()}`
  const fresh = rows.filter((recipe) => !readyScores.has(stamp(recipe)))
  if (fresh.length > 0) {
    const counted = await dishScores(db, null, fresh.map(({ ingredients }) => ingredients))
    if (readyScores.size > 2 * rows.length) readyScores.clear()
    for (const [at, recipe] of fresh.entries()) readyScores.set(stamp(recipe), counted[at] ?? null)
  }
  return rows.map((recipe) => readyScores.get(stamp(recipe)) ?? null)
}

/** The recipes that come with the app, with what a person chooses by. The same for everybody. */
export async function listReadyRecipes(): Promise<ReadyRecipe[]> {
  const rows = await withFood().where(isNull(recipes.userId)).orderBy(asc(foods.name), asc(foods.id))
  const scores = await scoresOfReady(rows.map(({ recipe }) => recipe))
  return rows.map(({ recipe, food }, at) => {
    const portionG = food.servingG ?? 100
    const { kcal, proteinG, fatG, carbsG } = portionOf(food, portionG)
    return { id: recipe.id, name: food.name, minutes: recipe.minutes ?? 0, servings: recipe.servings, meals: recipe.meals, meatless: recipe.meatless, ingredients: recipe.ingredients.map(({ name }) => name), portionG, kcal, proteinG, fatG, carbsG, score: scores[at] ?? null }
  })
}

/**
 * How a dish nobody has saved yet would score: for the form, where the score follows the
 * ingredients as they are picked. Nothing is saved.
 */
export async function scoreDish(userId: string, { ingredients }: DishToScore): Promise<DishScore | null> {
  const ids = [...new Set(ingredients.map(({ foodId }) => foodId))]
  const known = new Map((await db.select({ id: foods.id, name: foods.name, namePl: foods.namePl }).from(foods).where(and(inArray(foods.id, ids), or(isNull(foods.userId), eq(foods.userId, userId))))).map((food) => [food.id, food]))
  const lines = ingredients.map(({ foodId, grams }, index) => {
    const food = known.get(foodId)
    if (!food) throw new ApiError(422, 'validation_error', 'The dish names a food that does not exist.', [{ path: `ingredients.${index}.foodId`, message: 'Unknown food' }])
    return { foodId, name: food.namePl ?? food.name, grams }
  })
  const [score] = await dishScores(db, userId, [lines])
  return score ?? null
}

/** One recipe, the person's own or a ready-made one. */
async function oneOf(userId: string, id: string): Promise<{ recipe: RecipeRow, food: FoodRow }> {
  const [row] = await withFood().where(and(eq(recipes.id, id), or(isNull(recipes.userId), eq(recipes.userId, userId)), isNull(foods.deletedAt)))
  if (!row) throw new ApiError(404, 'not_found', 'No recipe with this id.')
  return row
}

export async function getRecipe(userId: string, id: string): Promise<Recipe> {
  const [recipe] = await toRecipes(userId, [await oneOf(userId, id)])
  return recipe!
}

/** The vitamins and minerals in a portion of a dish, next to what is enough for this person for a day. */
export async function nutrientsOfRecipe(userId: string, id: string, date: LocalDate): Promise<NutrientsInside> {
  const { recipe, food } = await oneOf(userId, id)
  const [parts] = await partsOfDishes(db, userId, [recipe.ingredients])
  const portionG = food.servingG ?? 100
  return toldTo(await personAiming(userId, date), heldInDish(parts!), portionG, portionG / weightOf(recipe))
}

/** The same in 100 g of any food: null for what nobody eats by the 100 g, and where too little is known. */
export async function nutrientsOfFood(userId: string, id: string, date: LocalDate): Promise<NutrientsInside | null> {
  const [row] = await db.select({ food: foods, recipe: recipes }).from(foods).leftJoin(recipes, eq(recipes.id, foods.id)).where(and(eq(foods.id, id), or(isNull(foods.userId), eq(foods.userId, userId))))
  if (!row) throw new ApiError(404, 'not_found', 'No food with this id.')
  await readRecipes()
  const person = await personAiming(userId, date)
  if (row.recipe) {
    const [parts] = await partsOfDishes(db, userId, [row.recipe.ingredients])
    return toldTo(person, heldInDish(parts!), 100, 100 / weightOf(row.recipe))
  }
  await withProducts(db, [row.food])
  const held = heldByFood(row.food)
  return held && toldTo(person, held, 100)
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
    const ingredients = input.ingredients.map(({ foodId, grams, measure }, index) => {
      const food = known.get(foodId)
      if (!food) throw new ApiError(422, 'validation_error', 'The recipe names a food that does not exist.', [{ path: `ingredients.${index}.foodId`, message: 'Unknown food' }])
      return { food, grams, measure }
    })

    const [before] = await tx.select({ steps: recipes.steps, pictureId: recipes.pictureId }).from(recipes).where(eq(recipes.id, id))
    // An app from before photographs does not say which step has one: the words of a step tell.
    const picturedStep = (text: string) => before?.steps.find((step) => step.text === text)?.pictureId
    const steps = input.steps.map((step) => ({ ...step, pictureId: step.pictureId === undefined ? picturedStep(step.text) : step.pictureId }))
    const dishPicture = input.pictureId === undefined ? before?.pictureId : input.pictureId
    const kept = await knownPictures(tx, userId, [dishPicture, ...steps.map(({ pictureId }) => pictureId)])

    const fields = { name: input.name, ...dishFields(ingredients, input.cookedG, input.servings), deletedAt: null }
    const [food] = existing
      ? await tx.update(foods).set(fields).where(eq(foods.id, id)).returning()
      : await tx.insert(foods).values({ id, userId, source: 'recipe', ...fields }).returning()
    const values = {
      ingredients: ingredients.map(({ food: { id: foodId, namePl, name }, grams, measure }) => ({ foodId, name: namePl ?? name, grams, measure })),
      steps: steps.map(({ text, timerMin, pictureId }) => ({ text, timerMin, pictureId: kept(pictureId) })),
      minutes: input.minutes,
      cookedG: input.cookedG,
      servings: input.servings,
      pictureId: kept(dishPicture)
    }
    const [row] = await tx.insert(recipes).values({ id, userId, ...values }).onConflictDoUpdate({ target: recipes.id, set: values }).returning()
    const [recipe] = food && row ? await toRecipes(userId, [{ recipe: row, food }], tx) : []
    if (!recipe) throw new ApiError(500, 'internal_error', 'The recipe was not saved.')
    // Those taken out of it.
    if (before) await forgetPictures(tx, userId, [before.pictureId, ...before.steps.map(({ pictureId }) => pictureId)])
    return recipe
  })
}

/** The energy the person really uses, from four weeks of their own diary and weighings up to yesterday. */
export async function getExpenditure(userId: string, today: LocalDate): Promise<Expenditure> {
  const from = addDays(today, -EXPENDITURE_DAYS)
  const to = addDays(today, -1)
  const [diary, weighings] = await Promise.all([listDiaryDays(userId, from, to), listMeasurements(userId, 'weight', from, to)])
  return measuredExpenditure(diary, weighings, pacePerWeek(weighings))
}
