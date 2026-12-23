import { type DishScore, type Food, type MeasureUnit, type ReadyRecipe, type Recipe, portionOf } from '@baseline/shared'
import type { StepRow } from '~/components/RecipeSteps.vue'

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
  /** null where too little is known of what goes in, and for a copy kept before dishes had a score. */
  score: DishScore | null
}

/** The person's own recipes and those of the app as the same rows. Either may still be on its way. */
export const recipeRows = (own: readonly Recipe[] | null, ready: readonly ReadyRecipe[] | null): RecipeRow[] => [
  ...(own ?? []).map(({ id, name, minutes, ingredients, food, score }) => {
    const { kcal, proteinG } = portionOf(food, food.servingG ?? 100)
    return { id, name, minutes, own: true, ingredients: ingredients.map(ingredient => ingredient.name), kcal, proteinG, score: score ?? null }
  }),
  ...(ready ?? []).map(({ id, name, minutes, ingredients, kcal, proteinG, score }) => ({ id, name, minutes, own: false, ingredients, kcal, proteinG, score: score ?? null }))
]

/** An ingredient of a recipe being written. */
export interface IngredientRow {
  foodId: string
  name: string
  grams: number | null
  measure: { count: number | null, unit: MeasureUnit } | null
  /** null for one that came with the recipe: only its name is known. */
  food: Food | null
}

/** A recipe being written, before it is saved. */
export interface RecipeDraft {
  name: string
  servings: number | null
  minutes: number | null
  cookedG: number | null
  rows: IngredientRow[]
  steps: StepRow[]
  pictureId: string | null
}

/** Its own copy: the form and what is kept must not change each other. */
export const copyOf = (draft: RecipeDraft): RecipeDraft => JSON.parse(JSON.stringify(draft)) as RecipeDraft
