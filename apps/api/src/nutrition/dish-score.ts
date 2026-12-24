/**
 * How good a dish is for health, from 1 to 100, counted from what goes into it. A dish is a food
 * like any other: what its ingredients have together goes through the same score as a product
 * (food-score.ts). It is the score of the whole and not the middle of the scores of its
 * ingredients: a spoon of oil in a pot of lentils counts by what it adds to 100 kcal of the pot.
 *
 * The authors of the score rate mixed dishes too (Barrett and others 2024, the paper and its
 * supplement read on 2026-12-23), and their table 10 says how a dish differs from a food:
 * - How far it is processed is the group of NOVA of its ingredients, by their energy, and the
 *   points lie on the line between two groups (food-score.ts). A spoon of mustard does not make a
 *   soup ultra-processed.
 * - Fermented is the share of its energy from cheese and yoghurt, and nitrites the share from cured
 *   meat. An additive is in it or is not.
 *
 * The rest they do not say, so these are ours, and the screen says so:
 * - The ingredients count as they go in. What cooking takes from the vitamins nobody knows.
 * - Fried is the share of the energy from what is fried by its name. The authors go by the name of
 *   the dish; the steps of a recipe do not tell frying from browning an onion.
 * - An ingredient nobody knows enough of is left out and named. With less than LEAST_KNOWN of the
 *   energy from the others there is no score at all.
 * - What an ingredient does to the score is told by counting the dish without it.
 * - Rice, light groats and pasta lose nothing for refined grain, as by themselves (product-rating.ts).
 */
import type { DishScore } from '@baseline/shared'
import type { Tx } from '../db/client'
import { type Composition, COMPOSITION_KEYS } from './composition'
import { type DishIngredient, type DishLine, type FoodRow, type KnownPart, energyOf, isKnown, leftOutOf, partOf, partsOfDishes, together } from './dish-parts'
import { type CountedScore, mixScore } from './food-score'
import { type Brought, GROUP_KEYS } from './product-rating'
import { shown, strongest } from './rated'

/** With less of the energy of a dish from ingredients that are known, it has no score. */
export const LEAST_KNOWN = 0.8

/** What some foods have together, scored as one. */
function scoreOfMix(parts: readonly KnownPart[]): CountedScore | null {
  const all = (of: (brought: Brought) => number) => parts.reduce((sum, { grams, told }) => sum + (of(told.brought) * grams) / 100, 0)
  const weight = parts.reduce((sum, { grams }) => sum + grams, 0)
  const energy = all(({ composition }) => composition.kcal)
  if (weight <= 0 || energy <= 0) return null
  const in100 = (of: (brought: Brought) => number) => (all(of) * 100) / weight
  const share = (of: (brought: Brought) => number) => all((brought) => of(brought) * brought.composition.kcal) / energy
  return mixScore({
    per100: Object.fromEntries(COMPOSITION_KEYS.map((key) => [key, in100(({ composition }) => composition[key])])) as Composition,
    groups: Object.fromEntries(GROUP_KEYS.map((key) => [key, in100(({ groups }) => groups[key] ?? 0)])),
    nova: share(({ processing }) => processing),
    additives: new Set(parts.flatMap(({ told }) => told.brought.additives)).size,
    dairy: share(({ milk }) => milk) >= 0.5,
    fried: share(({ fried }) => (fried ? 1 : 0)),
    fermented: share(({ fermented }) => fermented),
    nitrites: share(({ nitrites }) => nitrites)
  })
}

/** null where too little is known, and for what has hardly any energy. */
export function dishScore(ingredients: readonly DishIngredient[]): DishScore | null {
  const parts = ingredients.flatMap((ingredient) => ingredient.parts)
  if (parts.some(({ kcal }) => kcal === null)) return null
  const total = energyOf(parts)
  const known = parts.filter(isKnown)
  if (total <= 0 || energyOf(known) < LEAST_KNOWN * total) return null
  const whole = scoreOfMix(known)
  if (!whole) return null

  const leftOut = leftOutOf(ingredients, isKnown)
  const effects = ingredients.flatMap(({ name, parts: its }): [string, number][] => {
    if (!its.some(isKnown)) return []
    const without = scoreOfMix(known.filter((part) => !its.includes(part)))
    return without ? [[name, whole.exact - without.exact]] : []
  })
  const { raises: raisedBy, lowers: loweredBy } = strongest(effects)
  const industrial = [...new Set(known.flatMap(({ told }) => told.industrial))]
  const estimated = leftOut.length > 0 || known.some(({ told }) => told.estimated)
  return { ...shown(whole, industrial, estimated ? 'estimated' : 'counted'), raisedBy, loweredBy, leftOut }
}

/** Of foods that are at hand, as when the model has just composed a dish. A dish among them is one thing nobody knows. */
export const scoreOfFoods = (lines: readonly { food: FoodRow, grams: number }[]): DishScore | null =>
  dishScore(together(lines.map(({ food, grams }) => ({ foodId: food.id, food, grams }))).map(({ food, grams }) => ({ name: food.namePl ?? food.name, parts: [partOf(food, grams)] })))

/** The scores of dishes, each by the lines of its recipe, in their order. */
export const dishScores = async (tx: Tx, userId: string | null, dishes: readonly (readonly DishLine[])[]): Promise<(DishScore | null)[]> => (await partsOfDishes(tx, userId, dishes)).map(dishScore)
