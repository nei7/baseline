/**
 * The shopping list: where in a shop a thing is found, and how the ingredients of a recipe join
 * what is already on the list. Pure functions: the app works with them without a connection.
 */
import type { FoodCategory } from './nutrition'
import type { Amount, Measure } from './recipes'

/** The parts of a shop, in the order a list shows them. */
export const AISLES = ['produce', 'bakery', 'dairy', 'meat', 'fish', 'dry', 'canned', 'seasoning', 'sweets', 'drinks', 'frozen', 'other'] as const
export type Aisle = (typeof AISLES)[number]

const AISLE_OF: Record<FoodCategory, Aisle> = {
  vegetables: 'produce',
  fruits: 'produce',
  baked: 'bakery',
  dairy_eggs: 'dairy',
  poultry: 'meat',
  beef: 'meat',
  pork: 'meat',
  lamb_game: 'meat',
  sausages: 'meat',
  fish: 'fish',
  grains: 'dry',
  legumes: 'dry',
  nuts_seeds: 'dry',
  fats_oils: 'seasoning',
  spices: 'seasoning',
  soups_sauces: 'seasoning',
  sweets: 'sweets',
  snacks: 'sweets',
  beverages: 'drinks',
  meals: 'other'
}

/**
 * A category says what a food is, and its catalogue name says when it is sold in a tin, a jar or
 * frozen: those have shelves of their own. Things typed in by hand have no category: they come
 * last, together.
 */
export function aisleOf({ name, category }: { name: string, category: FoodCategory | null }): Aisle {
  if (category === null) return 'other'
  if (/ (?:z puszki|ze słoika)(?:,|$)/u.test(name)) return 'canned'
  if (/ mrożon[aey](?:,|$)/u.test(name)) return 'frozen'
  return AISLE_OF[category]
}

export interface ShoppingEntry {
  name: string
  foodId: string | null
  category: FoodCategory | null
  /** null for something typed in by hand. */
  grams: number | null
  measure: Measure | null
  done: boolean
}

export interface WantedFood extends Amount {
  foodId: string
  name: string
  category: FoodCategory | null
}

/** Grams add up; spoons and pieces only with their own kind, otherwise the weight alone is true. */
function add(entry: ShoppingEntry, wanted: WantedFood): ShoppingEntry {
  const same = entry.measure !== null && entry.measure.unit === wanted.measure?.unit
  return {
    ...entry,
    grams: Math.round(((entry.grams ?? 0) + wanted.grams) * 10) / 10,
    measure: same ? { unit: entry.measure!.unit, count: Math.round((entry.measure!.count + wanted.measure!.count) * 100) / 100 } : null
  }
}

/**
 * What the list has to become to hold the wanted foods too: only the rows that are new or that
 * changed. A food that still waits to be bought gets more of it. One that is already in the
 * basket stays as it is, and the food is listed again. Amounts come out whole, not as
 * differences, so the same change sent twice is the same list.
 */
export function addToShopping<Item extends ShoppingEntry & { id: string }>(list: readonly Item[], wanted: readonly WantedFood[], makeId: () => string): (ShoppingEntry & { id: string })[] {
  const changed = new Map<string, ShoppingEntry & { id: string }>()
  const open = new Map<string, ShoppingEntry & { id: string }>()
  for (const item of list) if (item.foodId !== null && !item.done) open.set(item.foodId, item)
  for (const food of wanted) {
    const there = open.get(food.foodId)
    const next = there
      ? { ...add(there, food), id: there.id }
      : { id: makeId(), name: food.name, foodId: food.foodId, category: food.category, grams: food.grams, measure: food.measure, done: false }
    open.set(food.foodId, next)
    changed.set(next.id, next)
  }
  return [...changed.values()]
}

/** What comes out of the tap (its name in the food catalogue): an ingredient, but nothing to buy. */
export const TAP_WATER = 'Woda z kranu'
