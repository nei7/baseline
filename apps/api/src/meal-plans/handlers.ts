import { MealPlanIngredientsSchema, MealPlanListSchema, MealPlanProposalSchema, MealPlanRatingSchema, MealPlanSchema } from '@baseline/shared'
import type { RouteHandler } from '@hono/zod-openapi'
import type { AppEnv } from '../context'
import { ok } from '../http/respond'
import { RemovedSchema } from '../http/schemas'
import type { deleteMealPlanRoute, listMealPlansRoute, mealPlanIngredientsRoute, proposeMealPlanRoute, putMealPlanRoute, rateMealPlanRoute } from './contract'
import { ingredientsOfDays, listMealPlans, proposeDays, rateDays, removeMealPlan, saveMealPlan } from './service'

export const listMealPlansHandler: RouteHandler<typeof listMealPlansRoute, AppEnv> = async (c) => ok(c, MealPlanListSchema, { items: await listMealPlans(c.get('user').id) })

export const putMealPlanHandler: RouteHandler<typeof putMealPlanRoute, AppEnv> = async (c) => ok(c, MealPlanSchema, await saveMealPlan(c.get('user').id, c.req.valid('param').id, c.req.valid('json')))

export const deleteMealPlanHandler: RouteHandler<typeof deleteMealPlanRoute, AppEnv> = async (c) => {
  const { id } = c.req.valid('param')
  await removeMealPlan(c.get('user').id, id)
  return ok(c, RemovedSchema, { id })
}

export const rateMealPlanHandler: RouteHandler<typeof rateMealPlanRoute, AppEnv> = async (c) => ok(c, MealPlanRatingSchema, await rateDays(c.get('user').id, c.req.valid('json')))

export const proposeMealPlanHandler: RouteHandler<typeof proposeMealPlanRoute, AppEnv> = async (c) => ok(c, MealPlanProposalSchema, await proposeDays(c.get('user').id, c.req.valid('json')))

export const mealPlanIngredientsHandler: RouteHandler<typeof mealPlanIngredientsRoute, AppEnv> = async (c) => ok(c, MealPlanIngredientsSchema, await ingredientsOfDays(c.get('user').id, c.req.valid('json')))
