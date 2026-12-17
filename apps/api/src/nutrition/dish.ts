/** What a dish is as a food: the values of 100 g and the weight of a portion, worked out from its ingredients. */
import { dishPer100 } from '@baseline/shared'
import type { foods } from '../db/schema'

type FoodRow = typeof foods.$inferSelect

/** `cookedG` is the weight of the finished dish; without one, what went in. */
export function dishFields(ingredients: readonly { food: FoodRow, grams: number }[], cookedG: number | null, servings: number) {
  const weight = cookedG ?? ingredients.reduce((sum, { grams }) => sum + grams, 0)
  return {
    ...dishPer100(ingredients.map(({ food, grams }) => ({ per100: food, grams })), weight),
    servingLabel: 'porcja',
    servingG: Math.max(1, Math.round(weight / servings))
  }
}
