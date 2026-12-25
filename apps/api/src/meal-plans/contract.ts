/** Routes of the meal plans. No logic here. */
import { IdSchema, MealPlanDaysSchema, MealPlanIngredientsSchema, MealPlanInputSchema, MealPlanListSchema, MealPlanProposalInputSchema, MealPlanProposalSchema, MealPlanRatingSchema, MealPlanSchema } from '@baseline/shared'
import { createRoute, z } from '@hono/zod-openapi'
import { requireUser } from '../auth/middleware'
import { json, jsonBody, problem, sessionProblems, sessionSecurity } from '../http/contract'
import { RemovedSchema } from '../http/schemas'

const guarded = { tags: ['meal plans'], security: sessionSecurity, middleware: [requireUser] }
const idParams = z.object({ id: IdSchema })

export const listMealPlansRoute = createRoute({
  ...guarded,
  method: 'get',
  path: '/api/v1/meal-plans',
  operationId: 'listMealPlans',
  summary: "The person's meal plans, with what is in them and how good each is for health",
  responses: { 200: json(MealPlanListSchema, 'The plans, in the order they were begun'), ...sessionProblems }
})

export const putMealPlanRoute = createRoute({
  ...guarded,
  method: 'put',
  path: '/api/v1/meal-plans/{id}',
  operationId: 'putMealPlan',
  summary: 'Save a plan whole, as the device has it; one that is not newer than what is stored changes nothing',
  request: { params: idParams, body: jsonBody(MealPlanInputSchema) },
  responses: { 200: json(MealPlanSchema, 'The plan as stored'), 404: problem('The id belongs to a plan of somebody else'), 409: problem('The plan was removed'), ...sessionProblems }
})

export const deleteMealPlanRoute = createRoute({
  ...guarded,
  method: 'delete',
  path: '/api/v1/meal-plans/{id}',
  operationId: 'deleteMealPlan',
  summary: 'Remove a plan; answers the same whether or not there was one',
  request: { params: idParams },
  responses: { 200: json(RemovedSchema, 'The plan is gone'), ...sessionProblems }
})

export const rateMealPlanRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/meal-plans/rating',
  operationId: 'rateMealPlan',
  summary: 'How good days of eating are for health, and how they fit the targets of the person; nothing is saved',
  request: { body: jsonBody(MealPlanDaysSchema) },
  responses: { 200: json(MealPlanRatingSchema, 'The scores, the sums and the vitamins there are few of'), ...sessionProblems }
})

export const proposeMealPlanRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/meal-plans/proposal',
  operationId: 'proposeMealPlan',
  summary: 'Dishes for the empty meals, picked from recipes by the targets of the person, without any model; nothing is saved',
  request: { body: jsonBody(MealPlanProposalInputSchema) },
  responses: { 200: json(MealPlanProposalSchema, 'What to add to the days'), ...sessionProblems }
})

export const mealPlanIngredientsRoute = createRoute({
  ...guarded,
  method: 'post',
  path: '/api/v1/meal-plans/ingredients',
  operationId: 'getMealPlanIngredients',
  summary: 'What goes into the dishes of the days, for the shopping list; nothing is saved',
  request: { body: jsonBody(MealPlanDaysSchema) },
  responses: { 200: json(MealPlanIngredientsSchema, 'The ingredients of each day'), ...sessionProblems }
})
