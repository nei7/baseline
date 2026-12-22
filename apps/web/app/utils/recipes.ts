import { type ReadyRecipe, type Recipe, portionOf } from '@baseline/shared'

/** A recipe in a list of them, whoever wrote it down. */
export interface RecipeRow {
  id: string
  name: string
  /** null when nobody said. */
  minutes: number | null
  /** The person's own, not one that comes with the app. */
  own: boolean
  /** By their names in the catalogue. */
  ingredients: string[]
  /** Of a portion, as is the protein. */
  kcal: number
  proteinG: number
}

/** The person's own recipes and those of the app as the same rows. Either may still be on its way. */
export const recipeRows = (own: readonly Recipe[] | null, ready: readonly ReadyRecipe[] | null): RecipeRow[] => [
  ...(own ?? []).map(({ id, name, minutes, ingredients, food }) => {
    const { kcal, proteinG } = portionOf(food, food.servingG ?? 100)
    return { id, name, minutes, own: true, ingredients: ingredients.map(ingredient => ingredient.name), kcal, proteinG }
  }),
  ...(ready ?? []).map(({ id, name, minutes, ingredients, kcal, proteinG }) => ({ id, name, minutes, own: false, ingredients, kcal, proteinG }))
]
