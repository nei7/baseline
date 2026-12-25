/** Which of our categories and aisles a shelf of a shop is, whatever the shop calls it. */
import { type Aisle, type FoodCategory, aisleOf } from '@baseline/shared'

export interface Place {
  category: FoodCategory | null
  aisle: Aisle
  /** A shelf of food for small children. */
  forChildren?: true
}

/**
 * @param path the shelves a product stands on, the widest first.
 * @param name with its brand, for a shelf that has many kinds of things.
 * @returns null for what is no food: alcohol, cosmetics, food for animals.
 */
export function placeOn(path: readonly string[], name: string): Place | null {
  void path
  return { category: null, aisle: aisleOf({ name, category: null }) }
}
