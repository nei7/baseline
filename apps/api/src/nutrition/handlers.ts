import { BarcodeLookupSchema, DishScoredSchema, ExpenditureSchema, NutrientReportSchema, NutrientsInsideSchema, ProductNutrientsSchema, ReadyRecipeListSchema, RecipeIdeaListSchema, RecipeListSchema, RecipeSchema, DiaryEntrySavedSchema, FoodListSchema, FoodSchema, NutritionDaySchema, NutritionTargetsSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import { getProgress } from '../progress/service'
import {
  NutritionTargetsStateSchema,
  type composeRecipesRoute,
  type deleteDiaryEntryRoute,
  type deleteFoodRoute,
  type foodNutrientsRoute,
  type getExpenditureRoute,
  type getFoodRoute,
  type getNutrientReportRoute,
  type getNutritionDayRoute,
  type getNutritionTargetsRoute,
  type putDiaryEntryRoute,
  type putFoodRoute,
  type getRecipeRoute,
  type recipeNutrientsRoute,
  type lookUpBarcodeRoute,
  type productPictureRoute,
  type listReadyRecipesRoute,
  type listRecipesRoute,
  type putNutritionTargetsRoute,
  type putRecipeRoute,
  type scoreDishRoute,
  type searchFoodsRoute
} from './contract'
import { lookUpBarcode, pictureOfProduct } from './barcodes'
import { composeRecipes } from './ideas'
import { getNutrientReport } from './nutrients'
import { getExpenditure, getRecipe, listReadyRecipes, listRecipes, nutrientsOfFood, nutrientsOfRecipe, saveRecipe, scoreDish } from './recipes'
import { getDay, getFood, getTargets, removeEntry, removeFood, saveEntry, saveFood, saveTargets, searchFoods } from './service'

export const searchFoodsHandler: RouteHandler<typeof searchFoodsRoute, AppEnv> = async (c) =>
  ok(c, FoodListSchema, { items: await searchFoods(c.get('user').id, c.req.valid('query').q, c.req.valid('query').shops === 'true') })

export const lookUpBarcodeHandler: RouteHandler<typeof lookUpBarcodeRoute, AppEnv> = async (c) =>
  ok(c, BarcodeLookupSchema, await lookUpBarcode(c.get('user').id, c.req.valid('param').barcode))

export const productPictureHandler: RouteHandler<typeof productPictureRoute, AppEnv> = async (c) =>
  c.body(await pictureOfProduct(c.req.valid('param').barcode), 200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=604800' })

export const getFoodHandler: RouteHandler<typeof getFoodRoute, AppEnv> = async (c) => ok(c, FoodSchema, await getFood(c.get('user').id, c.req.valid('param').id))

export const foodNutrientsHandler: RouteHandler<typeof foodNutrientsRoute, AppEnv> = async (c) =>
  ok(c, ProductNutrientsSchema, { nutrients: await nutrientsOfFood(c.get('user').id, c.req.valid('param').id, c.req.valid('query').date) })

export const putFoodHandler: RouteHandler<typeof putFoodRoute, AppEnv> = async (c) =>
  ok(c, FoodSchema, await saveFood(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deleteFoodHandler: RouteHandler<typeof deleteFoodRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeFood(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const getNutritionDayHandler: RouteHandler<typeof getNutritionDayRoute, AppEnv> = async (c) =>
  ok(c, NutritionDaySchema, await getDay(c.get('user').id, c.req.valid('param').date))

export const putDiaryEntryHandler: RouteHandler<typeof putDiaryEntryRoute, AppEnv> = async (c) => {
  const userId = c.get('user').id
  const saved = await saveEntry(userId, c.req.valid('param').id, c.req.valid('json'))
  return ok(c, DiaryEntrySavedSchema, { ...saved, progress: await getProgress(userId) })
}

export const deleteDiaryEntryHandler: RouteHandler<typeof deleteDiaryEntryRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeEntry(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const getNutritionTargetsHandler: RouteHandler<typeof getNutritionTargetsRoute, AppEnv> = async (c) =>
  ok(c, NutritionTargetsStateSchema, { targets: await getTargets(c.get('user').id, c.req.valid('query').date) })

export const putNutritionTargetsHandler: RouteHandler<typeof putNutritionTargetsRoute, AppEnv> = async (c) =>
  ok(c, NutritionTargetsSchema, await saveTargets(c.get('user').id, c.req.valid('json')))

export const getNutrientReportHandler: RouteHandler<typeof getNutrientReportRoute, AppEnv> = async (c) => {
  const { date, days } = c.req.valid('query')
  return ok(c, NutrientReportSchema, await getNutrientReport(c.get('user').id, date, Number(days ?? 7)))
}

export const listRecipesHandler: RouteHandler<typeof listRecipesRoute, AppEnv> = async (c) => ok(c, RecipeListSchema, { items: await listRecipes(c.get('user').id) })

export const listReadyRecipesHandler: RouteHandler<typeof listReadyRecipesRoute, AppEnv> = async (c) => ok(c, ReadyRecipeListSchema, { items: await listReadyRecipes() })

export const composeRecipesHandler: RouteHandler<typeof composeRecipesRoute, AppEnv> = async (c) =>
  ok(c, RecipeIdeaListSchema, { items: await composeRecipes(c.get('user').id, c.req.valid('json')) })

export const scoreDishHandler: RouteHandler<typeof scoreDishRoute, AppEnv> = async (c) => ok(c, DishScoredSchema, { score: await scoreDish(c.get('user').id, c.req.valid('json')) })

export const getRecipeHandler: RouteHandler<typeof getRecipeRoute, AppEnv> = async (c) => ok(c, RecipeSchema, await getRecipe(c.get('user').id, c.req.valid('param').id))

export const recipeNutrientsHandler: RouteHandler<typeof recipeNutrientsRoute, AppEnv> = async (c) =>
  ok(c, NutrientsInsideSchema, await nutrientsOfRecipe(c.get('user').id, c.req.valid('param').id, c.req.valid('query').date))

export const putRecipeHandler: RouteHandler<typeof putRecipeRoute, AppEnv> = async (c) =>
  ok(c, RecipeSchema, await saveRecipe(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const getExpenditureHandler: RouteHandler<typeof getExpenditureRoute, AppEnv> = async (c) =>
  ok(c, ExpenditureSchema, await getExpenditure(c.get('user').id, c.req.valid('query').date))
