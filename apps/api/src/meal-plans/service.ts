/**
 * Meal plans: days of eating under a name, without dates. A plan is one document that a device sends
 * whole, like a workout. What is in it, how good it is and what to buy for it are worked out from the
 * foods and recipes as they are now, and kept nowhere.
 */
import {
  type FoodCategory, KEYS_INSIDE, LOW_SHARE, MEAL_SLOTS, type MealPlan, type MealPlanDay, type MealPlanDayInput, type MealPlanDays, type MealPlanIngredients, type MealPlanInput, type MealPlanItem,
  type MealPlanProposal, type MealPlanProposalInput, type MealPlanRating, type PlanScore, newId, portionOf, sumMacros
} from '@baseline/shared'
import { and, asc, eq, inArray, isNull, or } from 'drizzle-orm'
import { type Tx, db } from '../db/client'
import { foods, mealPlans, recipes } from '../db/schema'
import { ApiError } from '../http/errors'
import { dishScores } from '../nutrition/dish-score'
import { partsOfDishes } from '../nutrition/dish-parts'
import { USUAL_KCAL, heldInDish, toldTo } from '../nutrition/inside'
import { personAiming, richFoods } from '../nutrition/nutrients'
import { type Candidate, fillDays } from '../nutrition/plan-proposal'
import { type PlanPart, planScore } from '../nutrition/plan-score'
import { listReadyRecipes, listRecipes } from '../nutrition/recipes'
import { getTargets } from '../nutrition/service'

type PlanRow = typeof mealPlans.$inferSelect
type FoodRow = typeof foods.$inferSelect

// ---- the days as they are read ----------------------------------------------------------------

/** The foods of the days, by their ids. A food that was removed still tells what it is. */
async function foodsOf(tx: Tx, userId: string, days: readonly MealPlanDayInput[]): Promise<Map<string, FoodRow>> {
  const ids = [...new Set(days.flatMap(({ items }) => items.map(({ foodId }) => foodId)))]
  if (ids.length === 0) return new Map()
  const rows = await tx.select().from(foods).where(and(inArray(foods.id, ids), or(isNull(foods.userId), eq(foods.userId, userId))))
  const known = new Map(rows.map((food) => [food.id, food]))
  days.forEach(({ items }, day) =>
    items.forEach(({ foodId }, item) => {
      if (!known.has(foodId)) throw new ApiError(422, 'validation_error', 'The plan names a food that does not exist.', [{ path: `days.${day}.items.${item}.foodId`, message: 'Unknown food' }])
    })
  )
  return known
}

function toDays(days: readonly MealPlanDayInput[], known: ReadonlyMap<string, FoodRow>): MealPlanDay[] {
  return days.map(({ id, items }) => ({
    id,
    items: items.map((item): MealPlanItem => {
      const food = known.get(item.foodId)!
      const grams = item.grams ?? Math.round(item.portions! * (food.servingG ?? 100) * 10) / 10
      return { id: item.id, meal: item.meal, foodId: food.id, name: food.namePl ?? food.name, portions: item.portions, grams, macros: portionOf(food, grams) }
    })
  }))
}

/** What each food scores by itself, as a product or as a dish. */
async function scoresOf(tx: Tx, userId: string, items: readonly MealPlanItem[]): Promise<Map<string, PlanPart['score']>> {
  const named = [...new Map(items.map(({ foodId, name }) => [foodId, name]))]
  if (named.length === 0) return new Map()
  // The score is of 100 kcal, so any weight tells it.
  const scores = await dishScores(tx, userId, named.map(([foodId, name]) => [{ foodId, name, grams: 100 }]))
  return new Map(named.map(([foodId], at) => [foodId, scores[at] ? { value: scores[at].value, estimated: scores[at].basis !== 'counted' } : null]))
}

const scoreOfItems = (items: readonly MealPlanItem[], scores: ReadonlyMap<string, PlanPart['score']>): PlanScore | null =>
  planScore(items.map(({ foodId, name, macros }) => ({ foodId, name, kcal: macros.kcal, score: scores.get(foodId) ?? null })))

const itemsOf = (days: readonly MealPlanDay[]): MealPlanItem[] => days.flatMap(({ items }) => items)

// ---- plans ------------------------------------------------------------------------------------

async function toPlans(tx: Tx, userId: string, rows: readonly PlanRow[]): Promise<MealPlan[]> {
  const known = await foodsOf(tx, userId, rows.flatMap(({ days }) => days))
  const plans = rows.map((row) => ({ row, days: toDays(row.days, known) }))
  const scores = await scoresOf(tx, userId, plans.flatMap(({ days }) => itemsOf(days)))
  return plans.map(({ row, days }) => ({ id: row.id, rev: row.rev, name: row.name, days, score: scoreOfItems(itemsOf(days), scores), updatedAt: row.updatedAt.toISOString() }))
}

export async function listMealPlans(userId: string): Promise<MealPlan[]> {
  return toPlans(db, userId, await db.select().from(mealPlans).where(and(eq(mealPlans.userId, userId), isNull(mealPlans.deletedAt))).orderBy(asc(mealPlans.createdAt), asc(mealPlans.id)))
}

/** Saves a plan as the device has it. One not newer than what is stored changes nothing, and gets the stored one back. */
export async function saveMealPlan(userId: string, id: string, { rev, name, days }: MealPlanInput): Promise<MealPlan> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(mealPlans).where(eq(mealPlans.id, id)).for('update')
    if (existing && existing.userId !== userId) throw new ApiError(404, 'not_found', 'No meal plan with this id.')
    if (existing?.deletedAt) throw new ApiError(409, 'conflict', 'This meal plan was removed.')
    let row = existing
    if (!existing || rev > existing.rev) {
      await foodsOf(tx, userId, days)
      const fields = { rev, name, days }
      ;[row] = existing ? await tx.update(mealPlans).set(fields).where(eq(mealPlans.id, id)).returning() : await tx.insert(mealPlans).values({ id, userId, ...fields }).returning()
    }
    const [plan] = row ? await toPlans(tx, userId, [row]) : []
    if (!plan) throw new ApiError(500, 'internal_error', 'The meal plan was not saved.')
    return plan
  })
}

export async function removeMealPlan(userId: string, id: string, now: Date = new Date()): Promise<void> {
  await db.update(mealPlans).set({ deletedAt: now }).where(and(eq(mealPlans.id, id), eq(mealPlans.userId, userId), isNull(mealPlans.deletedAt)))
}

// ---- how good the days are --------------------------------------------------------------------

/** The scores of the days and of all of them, what each brings next to the targets, and the vitamins there are few of. Nothing is saved. */
export async function rateDays(userId: string, { date, days: input }: MealPlanDays): Promise<MealPlanRating> {
  const days = toDays(input, await foodsOf(db, userId, input))
  const items = itemsOf(days)
  const [scores, targets] = await Promise.all([scoresOf(db, userId, items), getTargets(userId, date)])
  const filled = days.filter(({ items }) => items.length > 0).length
  return {
    score: scoreOfItems(items, scores),
    days: days.map(({ id, items }) => ({ id, totals: sumMacros(items.map(({ macros }) => macros)), score: scoreOfItems(items, scores) })),
    targets,
    nutrients: filled === 0 ? null : await nutrientsOf(userId, date, items, filled)
  }
}

async function nutrientsOf(userId: string, date: string, items: readonly MealPlanItem[], days: number): Promise<MealPlanRating['nutrients']> {
  const [[parts], person] = await Promise.all([partsOfDishes(db, userId, [items]), personAiming(userId, date)])
  const { nutrients, unknown, leftOut } = toldTo(person, heldInDish(parts!), 100, 1 / days)
  const low = nutrients.filter(({ amount, reference }) => amount < LOW_SHARE * reference)
  return {
    low: await Promise.all(low.map(async (one) => ({ ...one, richIn: await richFoods(one.key) }))),
    enough: KEYS_INSIDE.length - low.length - unknown.length,
    unknown,
    leftOut
  }
}

// ---- filling the empty meals ------------------------------------------------------------------

/** An own recipe says neither when it is eaten nor whether it is a meal at all: a sauce is not. */
const OWN_MEAL_KCAL = { least: 250, most: 1200 }

async function candidates(userId: string, meatless: boolean): Promise<Candidate[]> {
  const ready = (await listReadyRecipes()).filter((recipe) => !meatless || recipe.meatless).map(({ id, meals, kcal, proteinG, score }): Candidate => ({ id, meals, kcal, proteinG, score: score?.value ?? null }))
  // Nor does it say whether there is meat in it.
  if (meatless) return ready
  const own = (await listRecipes(userId)).flatMap(({ id, food, score }): Candidate[] => {
    const { kcal, proteinG } = portionOf(food, food.servingG ?? 100)
    return kcal >= OWN_MEAL_KCAL.least && kcal <= OWN_MEAL_KCAL.most ? [{ id, meals: ['lunch', 'dinner'], kcal, proteinG, score: score?.value ?? null }] : []
  })
  return [...ready, ...own]
}

/** Dishes for the meals that have nothing. What the person picked stays as it is, and nothing is saved. */
export async function proposeDays(userId: string, { date, days: input, meatless, seed }: MealPlanProposalInput): Promise<MealPlanProposal> {
  const days = toDays(input, await foodsOf(db, userId, input))
  const [dishes, targets] = await Promise.all([candidates(userId, meatless), getTargets(userId, date)])
  const aim = { kcal: targets?.kcal ?? USUAL_KCAL, proteinG: targets?.proteinG ?? 0 }
  const picked = fillDays(
    days.map(({ items }) => {
      const { kcal, proteinG } = sumMacros(items.map(({ macros }) => macros))
      return { kcal, proteinG, dishes: items.map(({ foodId }) => foodId), empty: MEAL_SLOTS.filter((slot) => !items.some(({ meal }) => meal === slot)) }
    }),
    dishes,
    aim,
    seed
  )
  const added = days.map(({ id }, at): MealPlanDayInput => ({ id, items: picked[at]!.map(({ meal, id: foodId, portions }) => ({ id: newId(), meal, foodId, portions, grams: null })) }))
  return { days: toDays(added, await foodsOf(db, userId, added)).filter(({ items }) => items.length > 0), kcal: aim.kcal, ownTargets: targets !== null }
}

// ---- buying for them --------------------------------------------------------------------------

/** What goes into the dishes of each day, with how much of the recipe the day needs. A food that is no dish is bought as it is. */
export async function ingredientsOfDays(userId: string, { days: input }: MealPlanDays): Promise<MealPlanIngredients> {
  const known = await foodsOf(db, userId, input)
  const dishIds = [...known.values()].filter(({ source }) => source === 'recipe').map(({ id }) => id)
  const made = new Map(dishIds.length === 0 ? [] : (await db.select().from(recipes).where(inArray(recipes.id, dishIds))).map((recipe) => [recipe.id, recipe]))
  const inside = [...new Set([...made.values()].flatMap(({ ingredients }) => ingredients.map(({ foodId }) => foodId)))]
  const shelves = new Map(inside.length === 0 ? [] : (await db.select({ id: foods.id, category: foods.category }).from(foods).where(inArray(foods.id, inside))).map(({ id, category }) => [id, category]))
  return {
    days: toDays(input, known).map(({ id, items }) => ({
      id,
      lines: items.flatMap(({ foodId, name, portions, grams }) => {
        const recipe = made.get(foodId)
        if (!recipe) return [{ foodId, name, category: (known.get(foodId)!.category ?? null) as FoodCategory | null, grams, measure: null, factor: 1 }]
        const factor = (portions ?? grams / (known.get(foodId)!.servingG ?? 100)) / recipe.servings
        return recipe.ingredients.map((line) => ({ foodId: line.foodId, name: line.name, category: (shelves.get(line.foodId) ?? null) as FoodCategory | null, grams: line.grams, measure: line.measure ?? null, factor }))
      })
    }))
  }
}
