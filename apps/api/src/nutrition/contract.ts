/** Routes of foods, the meal diary and daily targets. No logic here. */
import {
  BarcodeLookupSchema,
  DiaryEntryInputSchema,
  DiaryEntrySavedSchema,
  DishScoredSchema,
  DishToScoreSchema,
  FoodInputSchema,
  FoodListSchema,
  FoodSchema,
  IdSchema,
  LocalDateSchema,
  ExpenditureSchema,
  NutrientReportSchema,
  NutrientsInsideSchema,
  ProductNutrientsSchema,
  ReadyRecipeListSchema,
  RecipeIdeaListSchema,
  RecipeIdeasInputSchema,
  RecipeInputSchema,
  RecipeListSchema,
  RecipeSchema,
  NutritionDaySchema,
  NutritionTargetsInputSchema,
  NutritionTargetsSchema,
  orNull
} from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['nutrition'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

// ---- foods ------------------------------------------------------------------------------------

export const searchFoodsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/foods',
  operationId: 'searchFoods',
  summary: 'Foods matching what was typed; with nothing typed, the foods logged most recently',
  request: { query: z.object({ q: z.string().max(80).default(''), shops: z.enum(['true', 'false']).default('true') }) },
  responses: { 200: json(FoodListSchema, 'At most 30 foods, the likeliest first, each with its values per 100 g; with shops=false without what only shops sell and the person has never eaten'), ...sessionProblems }
})

export const lookUpBarcodeRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/foods/barcode/{barcode}',
  operationId: 'lookUpBarcode',
  summary: "The product behind a barcode: the person's own, or what Open Food Facts says about it",
  request: { params: z.object({ barcode: z.string().regex(/^\d{8,14}$/) }) },
  responses: { 200: json(BarcodeLookupSchema, 'What is known; nothing is saved'), ...sessionProblems }
})

export const productPictureRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/products/{barcode}/picture',
  operationId: 'getProductPicture',
  summary: 'The front of a product from Open Food Facts; only of products this server has a copy of',
  request: { params: z.object({ barcode: z.string().regex(/^(\d{8}|\d{13})$/) }) },
  responses: { 200: { description: 'At most 200 pixels on a side', content: { 'image/jpeg': { schema: z.string().meta({ format: 'binary' }) } } }, 404: problem('No product with this barcode'), 503: problem('Open Food Facts did not answer'), ...sessionProblems }
})

export const getFoodRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/foods/{id}',
  operationId: 'getFood',
  summary: 'One food with everything known about 100 g of it',
  request: { params: idParams },
  responses: { 200: json(FoodSchema, 'The food'), 404: problem('No food with this id'), ...sessionProblems }
})

export const foodNutrientsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/foods/{id}/nutrients',
  operationId: 'getFoodNutrients',
  summary: 'The vitamins and minerals in 100 g of a food, next to what is enough for this person for a day',
  request: { params: idParams, query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(ProductNutrientsSchema, 'Measured, or an estimate; null where too little is known'), 404: problem('No food with this id'), ...sessionProblems }
})

export const putFoodRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/foods/{id}',
  operationId: 'putFood',
  summary: "Create one of the person's own products or change it; the id is chosen by the client",
  request: { params: idParams, body: jsonBody(FoodInputSchema) },
  responses: { 200: json(FoodSchema, 'The product as saved'), 404: problem('The id belongs to a catalogue food or to somebody else'), ...sessionProblems }
})

export const deleteFoodRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/foods/{id}',
  operationId: 'deleteFood',
  summary: "Remove one of the person's own products; answers the same whether or not there was one",
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The product is no longer offered'), ...sessionProblems }
})

// ---- the meal diary ---------------------------------------------------------------------------

export const getNutritionDayRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/nutrition/days/{date}',
  operationId: 'getNutritionDay',
  summary: 'What was eaten on a day, what it adds up to, and the targets in force on that day',
  request: { params: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(NutritionDaySchema, 'The day'), ...sessionProblems }
})

export const putDiaryEntryRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/diary/{id}',
  operationId: 'putDiaryEntry',
  summary: 'Log something eaten, or change the entry; the id is chosen by the client',
  request: { params: idParams, body: jsonBody(DiaryEntryInputSchema) },
  responses: {
    200: json(DiaryEntrySavedSchema, 'The entry with its numbers worked out, the day it belongs to, and the new level'),
    404: problem('The id belongs to an entry of somebody else'),
    409: problem('The entry was deleted'),
    ...sessionProblems
  }
})

export const deleteDiaryEntryRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/diary/{id}',
  operationId: 'deleteDiaryEntry',
  summary: 'Remove a diary entry; answers the same whether or not there was one',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The entry is gone'), ...sessionProblems }
})

export const getNutrientReportRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/nutrition/nutrients',
  operationId: 'getNutrientReport',
  summary: 'Average vitamins and minerals over the last days, next to reference values for adults',
  request: { query: z.object({ date: LocalDateSchema, days: z.enum(['7', '28']).optional() }) },
  responses: { 200: json(NutrientReportSchema, 'The averages over the days with a diary'), ...sessionProblems }
})

// ---- recipes ----------------------------------------------------------------------------------

export const listRecipesRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/recipes',
  operationId: 'listRecipes',
  summary: "The person's own recipes, by name",
  responses: { 200: json(RecipeListSchema, 'Recipes with what a portion contains'), ...sessionProblems }
})

export const listReadyRecipesRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/recipes/ready',
  operationId: 'listReadyRecipes',
  summary: 'The recipes that come with the app, by name; the steps are in the recipe itself',
  responses: { 200: json(ReadyRecipeListSchema, 'Recipes with what to choose by'), ...sessionProblems }
})

export const composeRecipesRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/recipes/ideas',
  operationId: 'composeRecipes',
  summary: 'Have the model compose new recipes out of picked products; nothing is saved',
  request: { body: jsonBody(RecipeIdeasInputSchema) },
  responses: {
    200: json(RecipeIdeaListSchema, 'At most three recipes made of foods of the app, or none when the products make no dish'),
    429: problem('The budget of this month is used up, or the model is busy'),
    503: problem('This server has no key to the model, or the model did not compose any'),
    ...sessionProblems
  }
})

export const scoreDishRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/recipes/score',
  operationId: 'scoreDish',
  summary: 'How good for health a dish of these ingredients would be; nothing is saved',
  request: { body: jsonBody(DishToScoreSchema) },
  responses: { 200: json(DishScoredSchema, 'The score, or null where too little is known of the ingredients'), ...sessionProblems }
})

export const getRecipeRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/recipes/{id}',
  operationId: 'getRecipe',
  summary: "One recipe, the person's own or a ready-made one",
  request: { params: idParams },
  responses: { 200: json(RecipeSchema, 'The recipe with its steps'), 404: problem('No recipe with this id'), ...sessionProblems }
})

export const recipeNutrientsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/recipes/{id}/nutrients',
  operationId: 'getRecipeNutrients',
  summary: 'The vitamins and minerals in a portion of a dish, worked out from its ingredients, next to what is enough for this person for a day',
  request: { params: idParams, query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(NutrientsInsideSchema, 'An estimate: the ingredients as they go in, before cooking'), 404: problem('No recipe with this id'), ...sessionProblems }
})

export const putRecipeRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/recipes/{id}',
  operationId: 'putRecipe',
  summary: 'Save a recipe; the dish becomes a food with the same id. Remove it as a food',
  request: { params: z.object({ id: IdSchema }), body: jsonBody(RecipeInputSchema) },
  responses: {
    200: json(RecipeSchema, 'The recipe with what 100 g of the dish contain'),
    404: problem('The id belongs to a ready-made recipe or to a food of somebody else'),
    409: problem('The id belongs to a product'),
    ...sessionProblems
  }
})

export const getExpenditureRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/nutrition/expenditure',
  operationId: 'getExpenditure',
  summary: 'The energy the person uses a day, worked out from four weeks of their diary and weighings',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(ExpenditureSchema, 'The estimate, or how much is still missing for one'), ...sessionProblems }
})

// ---- targets ----------------------------------------------------------------------------------

export const NutritionTargetsStateSchema = z.object({ targets: orNull(NutritionTargetsSchema) }).meta({ id: 'NutritionTargetsState' })

export const getNutritionTargetsRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/nutrition/targets',
  operationId: 'getNutritionTargets',
  summary: 'The daily targets in force on a day, or null when none were ever set',
  request: { query: z.object({ date: LocalDateSchema }) },
  responses: { 200: json(NutritionTargetsStateSchema, 'The targets'), ...sessionProblems }
})

export const putNutritionTargetsRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/nutrition/targets',
  operationId: 'putNutritionTargets',
  summary: 'Set the daily targets from a day on; earlier days keep theirs',
  request: { body: jsonBody(NutritionTargetsInputSchema) },
  responses: { 200: json(NutritionTargetsSchema, 'The targets as saved'), ...sessionProblems }
})
