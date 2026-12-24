/**
 * How good a food is for health, from 1 to 100: Food Compass 2.0 (Barrett and others, Nature Food
 * 2024, doi:10.1038/s43016-024-01053-3, CC BY 4.0). It looks at what 100 kcal of the food bring:
 * vitamins and minerals, fibre and protein, the kinds of fat, food groups, additives and how far
 * it has been processed.
 *
 * Changed against the paper: flavonoids are left out, since no list of ingredients tells them, and
 * the weights inside the domains are those that give back the published scores (6133 foods: 1.4
 * points apart on average, the same band for 97 of 100). The points for refined grain are the ones
 * of the paper too, but rice, light groats and pasta that go into the pot are not counted as it
 * (`refinedIn` in product-rating.ts, and why: content/food-score-sources.ts).
 */
import type { ScoreReason } from '@baseline/shared'
import type { Composition } from './composition'
import type { FoodGroups } from './ingredient-table'

/** NOVA: a food, something to cook with, a food made with those, ultra-processed. */
export type Processing = 1 | 2 | 3 | 4

export interface ScoredFood {
  per100: Composition
  groups: FoodGroups
  processing: Processing
  /** Of sweeteners, flavours, colours; hardened fats; syrup of glucose and fructose; glutamate: how many there are. */
  additives: number
  /** Milk and what is made of it: its saturated fat counts half. */
  dairy: boolean
  fried: boolean
  /** Share of the energy, 0 to 1: from cheese and yoghurt (1 for what is fermented itself), and from meat cured with nitrites. */
  fermented: number
  nitrites: number
}

/** A dish: what its ingredients have together (dish-score.ts). What a food is or is not, a dish is in part. */
export interface ScoredMix extends Omit<ScoredFood, 'processing' | 'fried'> {
  /** The group of NOVA of its ingredients, by their energy: 1 to 4, and seldom a whole number. */
  nova: number
  /** Share of the energy from what is fried, 0 to 1. */
  fried: number
}

export interface CountedScore {
  value: number
  /** The same before it is rounded: to tell what a dish would score without one of its ingredients. */
  exact: number
  /** Points of the score each thing gave or took. */
  points: Partial<Record<ScoreReason, number>>
}

/** Below this many kcal in 100 g nothing can be counted per 100 kcal: water, tea, drinks with sweeteners. */
export const MIN_KCAL = 5

/** The sum that scores 100, and how much below it scores 1. */
const BEST = 35
const RANGE = 47.1

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
/** 0 to 10, full at `full`. */
const up = (value: number, full: number) => between((value / full) * 10, 0, 10)
/** −10 to 10 on the logarithm of a ratio. */
function ratio(over: number, under: number, low: number, high: number): number {
  if (under <= 0) return over > 0 ? 10 : 0
  if (over <= 0) return -10
  return between(((Math.log(over / under) - low) / (high - low)) * 20 - 10, -10, 10)
}

const VITAMINS = { vitaminA: 225, vitaminB1: 0.3, vitaminB2: 0.325, vitaminB3: 4, vitaminB6: 0.325, folate: 100, vitaminB12: 0.6, vitaminC: 22.5, vitaminD: 3.75, vitaminE: 3.75, vitaminK: 30, choline: 137.5 } as const
const MINERALS = { calcium: 250, phosphorus: 175, magnesium: 105, iron: 4.5, zinc: 2.75, copper: 0.225, selenium: 13.75, potassium: 1175 } as const
const WORST_SODIUM = 575
/** Only the five strongest vitamins count, and the five strongest minerals. */
const TOP = 5

/** Cups, ounces or grams in 100 kcal that give all ten points. */
const GROUPS = {
  fruit: ['fruit', 1.75], driedFruit: ['fruit', 0.75], vegetable: ['vegetables', 4.77], driedVegetable: ['vegetables', 4.18], legume: ['legumes', 0.5],
  wholeGrain: ['wholeGrain', 1.12], nuts: ['nuts', 1.35], seafood: ['seafood', 3.86], yoghurt: ['yoghurt', 0.81], plantOil: ['plantOil', 11.31]
} as const satisfies Partial<Record<keyof FoodGroups, [ScoreReason, number]>>
const WORST_REFINED = 1.36
const WORST_MEAT = 2.69
const GRAMS_IN_OUNCE = 28.35

/** Percent of the energy from added sugar where the next point goes. */
const SUGAR_STEPS = [2.5, 5, 10, 15, 20, 30, 40, 50, 60]
/** The points of each group of NOVA. */
const PROCESSING: Record<Processing, number> = { 1: 10, 2: 7.5, 3: 5, 4: -10 }
const FRIED = -2.5

/**
 * Between two groups, the points on the line between theirs. This is how the authors score a mixed
 * dish: "an energy-weighted score of the constituent ingredients' NOVA classification, leading to
 * non-integer NOVA classification values", with the points "linearly scaled between the integer
 * NOVA classes 1-4" (supplementary table 10 of the paper, read on 2026-12-23).
 */
function processingPoints(nova: number): number {
  const group = between(nova, 1, 4)
  const below = Math.min(3, Math.floor(group)) as 1 | 2 | 3
  return PROCESSING[below] + (group - below) * (PROCESSING[(below + 1) as Processing] - PROCESSING[below])
}

/** null for what has hardly any energy. */
export const foodScore = ({ processing, fried, ...food }: ScoredFood): CountedScore | null => mixScore({ ...food, nova: processing, fried: fried ? 1 : 0 })

/** The same for what is made of several foods. */
export function mixScore({ per100, groups, nova, additives, dairy, fried, fermented, nitrites }: ScoredMix): CountedScore | null {
  if (per100.kcal < MIN_KCAL) return null
  const per = 100 / per100.kcal
  const inside = (key: keyof Composition) => per100[key] * per
  const group = (key: keyof FoodGroups) => (groups[key] ?? 0) * per

  const points: Partial<Record<ScoreReason, number>> = {}
  let sum = 0
  const add = (reason: ScoreReason, value: number) => {
    sum += value
    points[reason] = (points[reason] ?? 0) + (value * 99) / RANGE
  }
  const addEither = (good: ScoreReason, bad: ScoreReason, value: number) => add(value < 0 ? bad : good, value)

  // The three ratios count as one, made of those that mean something for this food.
  const ratios: [good: ScoreReason, bad: ScoreReason, value: number][] = []
  if (inside('fat') * 9 >= 10) ratios.push(['unsaturated', 'saturated', ratio(inside('unsatFat'), inside('satFat'), -0.66, 1.77) * (dairy ? 0.5 : 1)])
  if (inside('carbs') * 4 >= 10) ratios.push(['fibre', 'fewFibre', ratio(inside('fibre'), inside('carbs'), -7.02, -0.78)])
  if (inside('potassium') >= 10 || inside('sodium') >= 10) ratios.push(['minerals', 'salt', ratio(inside('potassium'), inside('sodium'), -2.02, 3.3)])
  for (const [good, bad, value] of ratios) addEither(good, bad, value / ratios.length)

  const strongest = (values: number[]) => values.toSorted((a, b) => Math.abs(b) - Math.abs(a)).slice(0, TOP)
  const vitamins = Object.entries(VITAMINS).map(([key, full]) => up(inside(key as keyof typeof VITAMINS), full))
  const minerals = Object.entries(MINERALS).map(([key, full]) => up(inside(key as keyof typeof MINERALS), full))
  for (const value of strongest(vitamins)) add('vitamins', value / TOP)
  for (const value of strongest([...minerals, -up(inside('sodium'), WORST_SODIUM)])) addEither('minerals', 'salt', value / TOP)

  for (const [key, [reason, full]] of Object.entries(GROUPS)) add(reason, up(group(key as keyof typeof GROUPS), full))
  const sugar = group('addedSugar')
  const refined = group('refinedGrain')
  const both = refined + sugar / GRAMS_IN_OUNCE
  if (both > 0) {
    const lost = -up(both, WORST_REFINED)
    add('refined', (lost * refined) / both)
    add('sugar', lost - (lost * refined) / both)
  }
  add('meat', -up(group('redMeat') + group('curedMeat'), WORST_MEAT))

  if (sugar > 0) add('sugar', -0.5 * (1 + SUGAR_STEPS.filter((step) => sugar * 4 >= step).length))
  add('nitrites', -0.5 * up(nitrites, 0.25))
  add('additives', -0.5 * Math.min(TOP, additives))
  addEither('simple', 'processed', 0.5 * processingPoints(nova))
  add('fermented', 0.25 * up(fermented, 0.5))
  if (fried > 0) add('fried', FRIED * fried)

  add('omega3', 0.5 * up(inside('omega3'), 62.5))
  add('fibre', (2 / 3) * up(inside('fibre'), 9.5))
  add('protein', (1 / 3) * up(inside('protein'), 14))
  add('vitamins', 0.25 * up(inside('carotenoids'), 8747))

  const exact = between(100 - ((BEST - sum) / RANGE) * 99, 1, 100)
  return { value: Math.round(exact), exact, points }
}
