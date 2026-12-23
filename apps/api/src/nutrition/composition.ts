/**
 * What 100 g of an ingredient has: USDA SR Legacy (data/ingredient-catalog.json) for the numbers
 * in ingredient-table.ts, or what stands there where that has nothing alike.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type FoodGroups, INGREDIENTS, type Kind } from './ingredient-table'

/** Energy in kcal, the big ones in grams (carbohydrate with the fibre in it, as USDA has it and labels here do not), minerals and most vitamins in mg; selenium, A, D, K, B12, folate and carotenoids in µg, omega-3 (EPA and DHA) in mg. */
export const COMPOSITION_KEYS = [
  'kcal', 'protein', 'fat', 'satFat', 'unsatFat', 'carbs', 'sugars', 'fibre', 'water',
  'sodium', 'potassium', 'calcium', 'phosphorus', 'magnesium', 'iron', 'zinc', 'copper', 'selenium',
  'vitaminA', 'vitaminB1', 'vitaminB2', 'vitaminB3', 'vitaminB6', 'folate', 'vitaminB12', 'vitaminC', 'vitaminD', 'vitaminE', 'vitaminK', 'choline',
  'omega3', 'carotenoids'
] as const
export type CompositionKey = (typeof COMPOSITION_KEYS)[number]
export type Composition = Record<CompositionKey, number>

export interface IngredientCatalog {
  meta: { source: string, license: string, url: string, columns: string[] }
  /** By NDB number: the name there, then the values in the order of COMPOSITION_KEYS. */
  foods: Record<string, [string, ...number[]]>
}

const NOTHING = Object.fromEntries(COMPOSITION_KEYS.map((key) => [key, 0])) as Composition

let catalog: IngredientCatalog['foods'] | null = null
const foods = () => (catalog ??= (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/ingredient-catalog.json'), 'utf8')) as IngredientCatalog).foods)

/** An ingredient the table knows, in the state the name gives it. */
export interface Known extends Pick<Kind, 'most' | 'industrial' | 'culinary' | 'whole'> {
  /** Two names of the same thing in the same state have it in common. */
  thing: string
  composition: Composition
  groups: FoodGroups
  /** Milk, or made of it. */
  dairy: boolean
}

/** Vegetables, fruit and milk as a powder or dried: the same without the water. */
const DRIED = /suszon|susz( |$)|proszk|sproszk|liofiliz|granulow|suszu/
/** The juice of a fruit boiled down. "Sok z zageszczonego soku" has had its water given back. */
const CONCENTRATED = /zageszcz|koncentrat/
const GIVEN_BACK = /\bze? (sok\S* )?(zageszcz|koncentrat)|odtworz/
/** Lemon juice is there for its acid. */
const SOUR = /cytryn|limon|limet/
const JUICE = /(^| )(sok|soki|soku|sokow|nektar)( |$)/
const DRY_WATER = 5
/** Juices are thickened to about this much water. */
const CONCENTRATE_WATER = 33

const scaled = <T extends object>(values: T, by: number): T => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, (value as number) * by])) as T

function withWater(composition: Composition, water: number): { composition: Composition, by: number } {
  const by = (100 - water) / Math.max(1, 100 - composition.water)
  return { composition: { ...scaled(composition, by), water }, by }
}

/** Group 01 of SR Legacy is milk, what is made of it, and eggs. */
const EGGS = [1123, 1124, 1125, 1133, 1136, 1137]
const isDairy = ({ ndb, groups }: Kind) => (ndb !== null && ndb > 1000 && ndb < 1300 && !EGGS.includes(ndb)) || (groups.cheese ?? 0) + (groups.yoghurt ?? 0) > 0

const compositionOf = ({ ndb, made }: Kind): Composition => {
  const row = ndb === null ? null : foods()[ndb]
  const known = row ? (Object.fromEntries(COMPOSITION_KEYS.map((key, at) => [key, row[at + 1] as number])) as Composition) : NOTHING
  return { ...known, ...made }
}

const found = new Map<string, Known | null>()

/** The first row of the table that fits the name; null when none does. */
export function knownAs(name: string): Known | null {
  const before = found.get(name)
  if (before !== undefined) return before
  const row = INGREDIENTS.findIndex(([names]) => names.test(name))
  const plain = row < 0 ? null : inState(INGREDIENTS[row]![1], name)
  const known = plain && { thing: `${row}:${Math.round(plain.composition.water)}`, ...plain }
  if (found.size < 20_000) found.set(name, known)
  return known
}

/** The row of the table that stands for a food of USDA, as it is there: for a food of the catalogue that has no Polish name to go by. */
export function knownByNumber(ndb: number): Known | null {
  const row = Number.isInteger(ndb) ? INGREDIENTS.findIndex(([, kind]) => kind.ndb === ndb) : -1
  if (row < 0) return null
  const plain = inState(INGREDIENTS[row]![1], '')
  return { thing: `${row}:${Math.round(plain.composition.water)}`, ...plain }
}

function inState(kind: Kind, name: string): Omit<Known, 'thing'> {
  const { groups, most, industrial, culinary, whole } = kind
  const composition = compositionOf(kind)
  const plain = { composition, groups, most, industrial, culinary, whole, dairy: isDairy(kind) }
  if (!kind.fresh || composition.water < 40) return plain
  if (JUICE.test(name)) {
    // Juice has no fibre and is not counted as fruit or vegetables.
    const juice = { ...composition, kcal: composition.kcal - 2 * composition.fibre, carbs: composition.carbs - composition.fibre, fibre: 0 }
    const thick = CONCENTRATED.test(name) && !GIVEN_BACK.test(name)
    if (!thick) return { ...plain, groups: {}, composition: juice }
    // Thickened, it is a sweetener of factories, and its sugar is added sugar (21 CFR 101.9).
    const syrup = withWater(juice, CONCENTRATE_WATER).composition
    return { ...plain, groups: { addedSugar: syrup.sugars }, composition: syrup, industrial: SOUR.test(name) ? undefined : true }
  }
  if (DRIED.test(name)) {
    const { composition: dry, by } = withWater(composition, DRY_WATER)
    const { fruit, vegetable, ...rest } = groups
    return { ...plain, composition: dry, groups: { ...scaled(rest, by), ...(fruit && { driedFruit: fruit * by }), ...(vegetable && { driedVegetable: vegetable * by }) }, most: most && Math.min(most, 6) }
  }
  if (CONCENTRATED.test(name)) {
    const { composition: thick, by } = withWater(composition, CONCENTRATE_WATER)
    return { ...plain, composition: thick, groups: scaled(groups, by) }
  }
  return plain
}
