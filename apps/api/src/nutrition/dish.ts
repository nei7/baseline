/** What a dish is as a food: the values of 100 g and the weight of a portion, worked out from its ingredients. */
import { type Ingredient, dishPer100, portionOf } from '@baseline/shared'
import type { foods } from '../db/schema'

type FoodRow = typeof foods.$inferSelect

/** One portion of a dish nobody has made yet, so that it weighs what goes in. */
export function proposedPortion(ingredients: readonly { food: Ingredient['per100'], grams: number }[], servings: number) {
  const weight = ingredients.reduce((sum, { grams }) => sum + grams, 0)
  const { kcal, proteinG, fatG, carbsG } = portionOf(dishPer100(ingredients.map(({ food, grams }) => ({ per100: food, grams })), weight), weight / servings)
  return { kcal, proteinG, fatG, carbsG }
}

/** `cookedG` is the weight of the finished dish; without one, what went in. */
export function dishFields(ingredients: readonly { food: FoodRow, grams: number }[], cookedG: number | null, servings: number) {
  const weight = cookedG ?? ingredients.reduce((sum, { grams }) => sum + grams, 0)
  return {
    ...dishPer100(ingredients.map(({ food, grams }) => ({ per100: food, grams })), weight),
    servingLabel: 'porcja',
    servingG: Math.max(1, Math.round(weight / servings))
  }
}
