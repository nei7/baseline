/** What a dish is as a food: the values of 100 g and the weight of a portion, worked out from its ingredients. */
import { type Ingredient, OPTIONAL_MACROS, type OptionalMacro, dishPer100, portionOf } from '@baseline/shared'
import type { foods } from '../db/schema'

type FoodRow = typeof foods.$inferSelect

/** One portion of a dish nobody has made yet, so that it weighs what goes in. */
export function proposedPortion(ingredients: readonly { food: Ingredient['per100'], grams: number }[], servings: number) {
  const weight = ingredients.reduce((sum, { grams }) => sum + grams, 0)
  const { kcal, proteinG, fatG, carbsG } = portionOf(dishPer100(ingredients.map(({ food, grams }) => ({ per100: food, grams })), weight), weight / servings)
  return { kcal, proteinG, fatG, carbsG }
}

/** What the finished dish weighs; when nobody weighed it, what went in. */
export const weightOf = ({ ingredients, cookedG }: { ingredients: readonly { grams: number }[], cookedG: number | null }): number => cookedG ?? ingredients.reduce((sum, { grams }) => sum + grams, 0)

/** A label rounds this many grams in 100 g to nothing. What does not say how much of it there is has no more than all of its carbohydrate or fat. */
const NOTHING = { fiberG: ['carbsG', 0.5], sugarsG: ['carbsG', 0.5], satFatG: ['fatG', 0.1] } as const

/** The values some ingredients do not say, where that could matter: a sprig of dill without its sugars does not. Of what none of them says the dish says nothing either. */
export function saidInPart(ingredients: readonly { food: Pick<FoodRow, OptionalMacro | 'source' | 'carbsG' | 'fatG'>, grams: number }[], weight: number): OptionalMacro[] {
  return OPTIONAL_MACROS.filter((key) => {
    const silent = ingredients.filter(({ food }) => food[key] === null)
    if (silent.length === 0 || silent.length === ingredients.length) return false
    if (key === 'saltG') return true
    const [whole, nothing] = NOTHING[key]
    // The carbohydrate of USDA has the fibre in it, and that is no sugar: of chia it is nearly all.
    const most = (food: (typeof silent)[number]['food']) => (key === 'sugarsG' && food.source.startsWith('usda') ? Math.max(0, food.carbsG - (food.fiberG ?? 0)) : food[whole])
    return silent.reduce((sum, { food, grams }) => sum + most(food) * grams, 0) / weight > nothing
  })
}

export function dishFields(ingredients: readonly { food: FoodRow, grams: number }[], cookedG: number | null, servings: number) {
  const weight = weightOf({ ingredients, cookedG })
  return {
    ...dishPer100(ingredients.map(({ food, grams }) => ({ per100: food, grams })), weight),
    servingLabel: 'porcja',
    servingG: Math.max(1, Math.round(weight / servings))
  }
}
