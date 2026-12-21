/**
 * The meal creator: which recipes use the things a person picked, and what else they need. Pure
 * functions, web only for now, like offers.ts: there is no version in Dart yet.
 */
import { type OnHand, goesInto, isOfferFor } from './offers'
import { kitchenName } from './recipes'
import { TAP_WATER } from './shopping'

/** What every kitchen has, so nobody is told to get it. */
const isAtHand = (ingredient: string): boolean => ingredient === TAP_WATER || isOfferFor(ingredient, 'sól') || isOfferFor(ingredient, 'pieprz')

/** Which of the ingredients somebody without them has to get, as they are called at the stove. */
export const namesToGet = (ingredients: readonly string[]): string[] => [...new Set(ingredients.filter((name) => !isAtHand(name)).map(kitchenName))]

export interface Meal<Recipe> {
  recipe: Recipe
  /** The names of the picked things that go into it. */
  uses: string[]
  /** What else it needs, without salt, pepper and water. */
  needs: string[]
}

/**
 * The recipes that use at least one of the picked things: those that use the most of them first,
 * and of these the ones that need the least besides. Two picked cheeses do not both go into a dish
 * that asks for one.
 */
export function mealsFrom<Recipe extends { name: string }>(recipes: readonly Recipe[], ingredientsOf: (recipe: Recipe) => readonly string[], picked: readonly OnHand[]): Meal<Recipe>[] {
  return recipes
    .map((recipe) => {
      const uses = new Set<OnHand>()
      const others: string[] = []
      for (const ingredient of new Set(ingredientsOf(recipe))) {
        const fitting = picked.filter((thing) => goesInto(ingredient, thing))
        const next = fitting.find((thing) => !uses.has(thing))
        if (next) uses.add(next)
        else if (fitting.length === 0) others.push(ingredient)
      }
      return { recipe, uses: [...uses].map(({ name }) => name), needs: namesToGet(others) }
    })
    .filter(({ uses }) => uses.length > 0)
    .sort((a, b) => b.uses.length - a.uses.length || a.needs.length - b.needs.length || a.recipe.name.localeCompare(b.recipe.name, 'pl'))
}
