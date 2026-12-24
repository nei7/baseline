/**
 * What 100 g of an ingredient has: USDA SR Legacy (data/ingredient-catalog.json) for the numbers
 * in ingredient-table.ts, or what stands there where that has nothing alike.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { ReferenceKey } from '@baseline/shared'
import { type FoodGroups, INGREDIENTS, type Kind } from './ingredient-table'

/** Energy in kcal, the big ones in grams (carbohydrate with the fibre in it, as USDA has it and labels here do not), minerals and most vitamins in mg; selenium, A, D, K, B12, folate and carotenoids in µg, omega-3 (EPA and DHA) in mg. */
export const COMPOSITION_KEYS = [
  'kcal', 'protein', 'fat', 'satFat', 'unsatFat', 'carbs', 'sugars', 'fibre', 'water',
  'sodium', 'potassium', 'calcium', 'phosphorus', 'magnesium', 'iron', 'zinc', 'copper', 'manganese', 'selenium',
  'vitaminA', 'vitaminB1', 'vitaminB2', 'vitaminB3', 'vitaminB5', 'vitaminB6', 'folate', 'vitaminB12', 'vitaminC', 'vitaminD', 'vitaminE', 'vitaminK', 'choline',
  'omega3', 'carotenoids'
] as const
export type CompositionKey = (typeof COMPOSITION_KEYS)[number]
export type Composition = Record<CompositionKey, number>

/** The vitamins and minerals people are shown, by what domain/nutrients.ts calls them. */
export const REFERENCE_OF = {
  vitaminA: 'vit_a', vitaminC: 'vit_c', vitaminD: 'vit_d', vitaminE: 'vit_e', vitaminK: 'vit_k',
  vitaminB1: 'b1', vitaminB2: 'b2', vitaminB5: 'b5', vitaminB6: 'b6', folate: 'folate', vitaminB12: 'b12',
  calcium: 'ca', iron: 'fe', magnesium: 'mg', phosphorus: 'p', potassium: 'k', zinc: 'zn', copper: 'cu', manganese: 'mn', selenium: 'se'
} as const satisfies Partial<Record<CompositionKey, ReferenceKey>>
export type Micronutrient = keyof typeof REFERENCE_OF
export const MICRONUTRIENTS = Object.keys(REFERENCE_OF) as Micronutrient[]

export interface IngredientCatalog {
  meta: { source: string, license: string, url: string, columns: string[] }
  /** By NDB number: the name there, then the values in the order of COMPOSITION_KEYS; null for what nobody has measured. */
  foods: Record<string, [string, ...(number | null)[]]>
}

const NOTHING = Object.fromEntries(COMPOSITION_KEYS.map((key) => [key, 0])) as Composition

let catalog: IngredientCatalog['foods'] | null = null
const foods = () => (catalog ??= (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/ingredient-catalog.json'), 'utf8')) as IngredientCatalog).foods)

/** An ingredient the table knows, in the state the name gives it. */
export interface Known extends Pick<Kind, 'most' | 'industrial' | 'culinary' | 'whole' | 'pressed' | 'boiled'> {
  /** Two names of the same thing in the same state have it in common. */
  thing: string
  composition: Composition
  /** Of the vitamins and minerals, the ones nobody has measured in it: nothing in the composition. */
  unknown: readonly Micronutrient[]
  groups: FoodGroups
  /** Milk, or made of it. */
  dairy: boolean
}

/** Vegetables, fruit and milk as a powder or dried: the same without the water. */
const DRIED = /suszon|susz( |$)|proszk|sproszk|liofiliz|granulow|suszu/
/** What drying leaves of vitamin C nobody can tell from the fresh one: by USDA's own numbers all of it in onion, a fifth in tomatoes and apples, next to none in ground paprika. Dried frozen, peppers keep it. */
const FREEZE_DRIED = /liofiliz/
/** The juice of a fruit boiled down. "Sok z zageszczonego soku" has had its water given back. */
const CONCENTRATED = /zageszcz|koncentrat/
const GIVEN_BACK = /\bze? (sok\S* )?(zageszcz|koncentrat)|odtworz/
/** Lemon juice is there for its acid. */
const SOUR = /cytryn|limon|limet/
const JUICE = /(^| )(sok|soki|soku|sokow|nektar)( |$)/
const DRY_WATER = 5
/** Juices are thickened to about this much water, and milk far less. */
const CONCENTRATE_WATER = 33
const THICK_MILK_WATER = 70
/** Grain and pulses that were boiled before they went in: about this much water in all of them. */
const BOILED = /gotowan|konserwow|moczon|(^| )w zalewie/
const BOILED_WATER = 68
const DRY_SEED_WATER = 20
export const isDrySeed = ({ composition, groups: { legume, wholeGrain, refinedGrain } }: Pick<Known, 'composition' | 'groups'>) => composition.water < DRY_SEED_WATER && (legume ?? 0) + (wholeGrain ?? 0) + (refinedGrain ?? 0) > 0
/** The name of the same grain or pulses after boiling. */
export const boiledName = (name: string) => `${name} gotowane`
/** Of an extract there is a pinch, of whatever plant or meat it is. */
const EXTRACT = /^(\S+ )?(ekstrakt|wyciag|esencj)\S*( |$)/
const EXTRACT_MOST = 1

const scaled = <T extends object>(values: T, by: number): T => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, (value as number) * by])) as T

function withWater(composition: Composition, water: number): { composition: Composition, by: number } {
  const by = (100 - water) / Math.max(1, 100 - composition.water)
  return { composition: { ...scaled(composition, by), water }, by }
}

/** Group 01 of SR Legacy is milk, what is made of it, and eggs. */
const EGGS = [1123, 1124, 1125, 1133, 1136, 1137]
const isDairy = ({ ndb, groups, dairy }: Kind) => dairy === true || (ndb !== null && ndb > 1000 && ndb < 1300 && !EGGS.includes(ndb)) || (groups.cheese ?? 0) + (groups.yoghurt ?? 0) > 0

/** Groups of SR Legacy that are plants and what is made of them. They have no vitamin D or B12, also where nobody has written it down. */
const PLANTS = new Set([2, 4, 8, 9, 11, 12, 14, 16, 19, 20])
const NOT_IN_PLANTS: readonly Micronutrient[] = ['vitaminD', 'vitaminB12']

function compositionOf({ ndb, made }: Kind): Pick<Known, 'composition' | 'unknown'> {
  const row = ndb === null ? null : foods()[ndb]
  const values = COMPOSITION_KEYS.map((key, at) => [key, row ? (row[at + 1] as number | null) : null] as const)
  const composition: Composition = { ...NOTHING, ...Object.fromEntries(values.filter(([, value]) => value !== null)), ...made }
  // Water, acids, sugars and syrups hold none of them. Of anything else that is made up here, only what stands there is known.
  if (ndb === null) return { composition, unknown: (made?.protein ?? 0) + (made?.fat ?? 0) > 0 ? MICRONUTRIENTS.filter((key) => !(key in made!)) : [] }
  const missing = new Set<CompositionKey>(values.filter(([, value]) => value === null).map(([key]) => key))
  return { composition, unknown: MICRONUTRIENTS.filter((key) => missing.has(key) && !(PLANTS.has(Math.floor(ndb / 1000)) && NOT_IN_PLANTS.includes(key))) }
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
  const { groups, industrial, culinary, whole, pressed, boiled } = kind
  const { composition, unknown } = compositionOf(kind)
  const most = kind.fresh && EXTRACT.test(name) ? Math.min(kind.most ?? 100, EXTRACT_MOST) : kind.most
  const plain = { composition, unknown, groups, most, industrial, culinary, whole, pressed, boiled, dairy: isDairy(kind) }
  if (BOILED.test(name) && isDrySeed(plain)) {
    const { composition: soft, by } = withWater(composition, BOILED_WATER)
    // "Ciecierzyca gotowana (ciecierzyca, woda)": the water is in it.
    return { ...plain, composition: soft, groups: scaled(groups, by), whole: true }
  }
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
    const lost: Partial<Known> = FREEZE_DRIED.test(name) ? {} : { composition: { ...dry, vitaminC: 0 }, unknown: [...new Set([...unknown, 'vitaminC' as const])] }
    return { ...plain, composition: dry, ...lost, groups: { ...scaled(rest, by), ...(fruit && { driedFruit: fruit * by }), ...(vegetable && { driedVegetable: vegetable * by }) }, most: most && Math.min(most, 6) }
  }
  if (CONCENTRATED.test(name)) {
    const { composition: thick, by } = withWater(composition, plain.dairy ? THICK_MILK_WATER : CONCENTRATE_WATER)
    return { ...plain, composition: thick, groups: scaled(groups, by) }
  }
  return plain
}
