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
import { type DishScore, type FoodCategory, type Macros, normaliseText } from '@baseline/shared'
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import type { Tx } from '../db/client'
import { foods, recipes } from '../db/schema'
import { shopProducts } from '../products/file'
import { type KnownProduct, knownOf, rememberedProducts } from '../products/known'
import { CATALOGUE_WORDS } from './catalogue-words'
import { type Composition, COMPOSITION_KEYS, type CompositionKey, type Known, MICRONUTRIENTS, REFERENCE_OF, knownByNumber } from './composition'
import { ofFactories } from './food-processing'
import { type CountedScore, mixScore } from './food-score'
import { plainFood } from './plain-food'
import { type Brought, GROUP_KEYS, examine } from './product-rating'
import { shown, strongest } from './rated'
import { SHOP_SOURCES } from './shop-foods'

type FoodRow = typeof foods.$inferSelect

/** With less of the energy of a dish from ingredients that are known, it has no score. */
export const LEAST_KNOWN = 0.8
/** An ingredient with less of the energy than this is left out without a word: a pinch of baking powder. */
const NEXT_TO_NOTHING = 0.01
/** A dish may go into a dish; further than this it is one thing nobody knows. */
const DEPTH = 3

/** What is known of an ingredient. */
interface Told {
  brought: Brought
  /** Its values are an estimate, so the score of the dish is one too. */
  estimated: boolean
  /** What makes it ultra-processed, in the words of its label. */
  industrial: string[]
}

// ---- what a food of the app brings ------------------------------------------------------------

const macrosOf = ({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }: FoodRow): Macros => ({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG })

interface Product {
  name: string
  category: string | null
  ingredients: string | null
  per100: Macros | null
  amount?: number | null
  unit?: 'g' | 'ml' | 'piece' | null
}

/** A product with a list, or one that is all its name says: the same as for its own score (rated.ts), and an estimate where that one is. Products only called alike say nothing of what is in them. */
function ofProduct({ name, category, ingredients, per100, amount = null, unit = null }: Product): Told | null {
  const plain = ingredients === null ? plainFood({ name, category, ingredients, amount, unit }) : null
  if (ingredients === null && !plain) return null
  const brought = examine({ name: plain?.words ?? name, ingredients, per100 })?.brings
  return brought ? { brought, estimated: ingredients !== null && per100 === null, industrial: ingredients !== null && brought.processing === 4 ? ofFactories(ingredients) : [] } : null
}

/** Each product is looked at once, for as long as what is known of it stays. */
const looked = new WeakMap<KnownProduct, Told | null>()
function ofKnown(known: KnownProduct, product: Omit<Product, 'ingredients' | 'per100'>): Told | null {
  if (!looked.has(known)) {
    const told = ofProduct({ ...product, ingredients: known.ingredients, per100: known.per100 })
    looked.set(known, told && { ...told, estimated: told.estimated || known.per100From === 'alike' })
  }
  return looked.get(known)!
}

/** A product of a shop, by what products/known.ts has of it. One the shop no longer lists is known by its name alone. */
function ofShop(food: FoodRow): Told | null {
  const key = `${food.source}-${food.sourceId}`
  const product = shopProducts().byKey.get(key)
  if (!product) return ofProduct({ name: food.name, category: food.category, ingredients: null, per100: macrosOf(food) })
  return ofKnown(knownOf(key, product), product)
}

const own = rememberedProducts(2000)

/** A product the person typed in from a label: its barcode may tell what it is made of, by the same rules as for a product of a shop. */
function ofOwn(food: FoodRow): Told | null {
  const product = { name: food.name, category: food.category as FoodCategory | null }
  const per100 = macrosOf(food)
  if (food.barcode === null) return ofProduct({ ...product, ingredients: null, per100 })
  return ofKnown(own.of(food.id, { ...product, brand: food.brand, amount: null, unit: null, aisle: 'other', barcode: food.barcode, per100, ingredients: null }), product)
}

/** A thing the table of ingredients knows, as it is there. Rice, groats and pasta go into the pot, so what is refined in them takes nothing (product-rating.ts). */
const plainly = ({ composition, unknown, groups, industrial, culinary, whole, dairy, boiled }: Known): Brought => ({
  composition,
  unknown: Object.fromEntries(MICRONUTRIENTS.map((key) => [key, unknown.includes(key) ? 1 : 0])) as Brought['unknown'],
  groups: boiled ? { ...groups, refinedGrain: 0 } : groups,
  processing: industrial ? 4 : culinary ? 2 : whole ? 3 : 1,
  additives: [],
  milk: dairy ? 1 : 0,
  fermented: (groups.cheese ?? 0) + (groups.yoghurt ?? 0) > 0 ? 1 : 0,
  nitrites: (groups.curedMeat ?? 0) > 0 ? 1 : 0,
  fried: false
})

/** Where the row of a food has what the score counts, by the keys of domain/nutrition.ts. */
const IN_ROW: Partial<Record<CompositionKey, string>> = { ...REFERENCE_OF, water: 'water', sodium: 'na', vitaminB3: 'b3' }

/** Where fat gives more of the energy than this, protein and carbohydrate say little of how much of the thing there is. */
const MOSTLY_FAT = 0.5
const isMostlyFat = ({ kcal, fat }: { kcal: number, fat: number }) => fat * 9 > MOSTLY_FAT * kcal

/**
 * How much more of the thing itself there is in a food than in the one the table has: cooked rice
 * holds a third of what dry rice does, and roast meat more than raw. Told by the protein and the
 * carbohydrate, which water does not add to. Two tables seldom agree to the gram, so no more than
 * half as much again; and of nuts, cheese and bacon, which are mostly fat, it tells nothing.
 */
function thicker(food: FoodRow, like: Composition): number {
  const [here, there] = [food.proteinG + food.carbsG, like.protein + like.carbs]
  if (there < 1 || here <= 0 || (isMostlyFat({ kcal: food.kcal, fat: food.fatG }) && isMostlyFat(like))) return 1
  return Math.min(1.5, Math.max(0.2, here / there))
}

/** No 100 g of a food hold more of these: an ounce of meat or fish is 28.35 g of it, and one of nuts half of that. */
const AT_MOST: Partial<Record<keyof Brought['groups'], number>> = { redMeat: 3.53, curedMeat: 3.53, poultry: 3.53, seafood: 3.53, nuts: 7.05, plantOil: 100, addedSugar: 100 }

/** A name of the catalogue as the table reads names: "Por, surowy" is a leek to it only without the comma. */
const wordsOf = (name: string) => normaliseText(name).replace(/, |[()]/g, ' ').replace(/\s+/g, ' ').trim()

/** The thing of the table that words name, or that has the number. The table does not change while the server runs, so each is looked up once. */
const things = new Map<string, Brought | null>()
function thingOf(words: string | null, number: string | null): Brought | null {
  const key = `${number}:${words}`
  if (!things.has(key)) {
    const byNumber = () => {
      const known = knownByNumber(Number(number))
      return known && plainly(known)
    }
    things.set(key, (words === null ? null : examine({ name: words, ingredients: null, per100: null })?.brings) ?? byNumber())
  }
  return things.get(key)!
}

/**
 * A food of the catalogue. What 100 g of it has is in its own row, from USDA. Which group of food
 * it is, how far it is processed, and the three values its row lacks (choline, the fat of fish,
 * carotenoids) come from the thing of the table that its Polish name says it is, or that has its number.
 */
function ofCatalogue(food: FoodRow): Told | null {
  const as = CATALOGUE_WORDS[food.sourceId ?? '']
  if (as === null) return null
  const words = as === undefined ? (food.namePl === null ? null : wordsOf(food.namePl)) : typeof as === 'string' ? as : as.words
  const named = thingOf(words, food.sourceId)
  if (!named) return null
  const { refinedGrain, ...others } = named.groups
  const like = typeof as === 'object' ? { ...named, groups: { ...others, wholeGrain: refinedGrain ?? 0 } } : named
  const by = thicker(food, like.composition)
  const { nutrients } = food
  const fats = nutrients.mufa === undefined || nutrients.pufa === undefined ? undefined : nutrients.mufa + nutrients.pufa
  const said: Partial<Record<CompositionKey, number | null | undefined>> = {
    kcal: food.kcal, protein: food.proteinG, fat: food.fatG, carbs: food.carbsG, satFat: food.satFatG, unsatFat: fats, sugars: food.sugarsG, fibre: food.fiberG,
    ...Object.fromEntries(Object.entries(IN_ROW).map(([key, its]) => [key, nutrients[its]])),
    sodium: nutrients.na ?? (food.saltG === null ? undefined : food.saltG * 400)
  }
  const composition = Object.fromEntries(COMPOSITION_KEYS.map((key) => [key, said[key] ?? (key === 'water' ? like.composition.water : like.composition[key] * by)])) as Composition
  const unknown = Object.fromEntries(MICRONUTRIENTS.map((key) => [key, nutrients[REFERENCE_OF[key]] === undefined ? like.unknown[key] : 0])) as Brought['unknown']
  const groups = Object.fromEntries(Object.entries(like.groups).map(([key, value]) => [key, Math.min(value * by, AT_MOST[key as keyof typeof AT_MOST] ?? Infinity)]))
  return { brought: { ...like, composition, unknown, groups }, estimated: false, industrial: [] }
}

/** What is known of a food as an ingredient; null for one nobody knows enough of, and for a dish, which is its own ingredients. */
export function toldOf(food: FoodRow): Told | null {
  if (food.source === 'recipe') return null
  if (food.userId !== null) return ofOwn(food)
  return SHOP_SOURCES.includes(food.source) ? ofShop(food) : ofCatalogue(food)
}

// ---- the dish ---------------------------------------------------------------------------------

export interface DishPart {
  grams: number
  /** What the app says this much of it has; null for a food that is gone. */
  kcal: number | null
  told: Told | null
}

/** An ingredient as the recipe names it. A dish that goes into the dish is all the parts of that one. */
export interface DishIngredient {
  name: string
  parts: DishPart[]
}

type KnownPart = DishPart & { told: Told }
const isKnown = (part: DishPart): part is KnownPart => part.told !== null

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
  const energy = (some: readonly DishPart[]) => some.reduce((sum, { kcal }) => sum + kcal!, 0)
  const total = energy(parts)
  const known = parts.filter(isKnown)
  if (total <= 0 || energy(known) < LEAST_KNOWN * total) return null
  const whole = scoreOfMix(known)
  if (!whole) return null

  const leftOut = [...new Set(ingredients.filter(({ parts: its }) => energy(its.filter((part) => !isKnown(part))) >= NEXT_TO_NOTHING * total).map(({ name }) => name))]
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

/** Two lines of one food are one ingredient. */
function together<Line extends { foodId: string, grams: number }>(lines: readonly Line[]): Line[] {
  const byFood = new Map<string, Line>()
  for (const line of lines) {
    const before = byFood.get(line.foodId)
    byFood.set(line.foodId, before ? { ...before, grams: before.grams + line.grams } : line)
  }
  return [...byFood.values()]
}

/** Of foods that are at hand, as when the model has just composed a dish. A dish among them is one thing nobody knows. */
export const scoreOfFoods = (lines: readonly { food: FoodRow, grams: number }[]): DishScore | null =>
  dishScore(together(lines.map(({ food, grams }) => ({ foodId: food.id, food, grams }))).map(({ food, grams }) => ({ name: food.namePl ?? food.name, parts: [{ grams, kcal: (food.kcal * grams) / 100, told: toldOf(food) }] })))

export interface DishLine {
  foodId: string
  name: string
  grams: number
}

interface Gathered {
  rows: Map<string, FoodRow>
  /** What the dishes among them are made of, and what the finished dish weighs. */
  inside: Map<string, { lines: readonly { foodId: string, grams: number }[], weight: number }>
}

/** The foods named, with those inside the dishes among them. `userId` null: only what everybody has. A food that was removed still tells what it was. */
async function gather(tx: Tx, userId: string | null, ids: readonly string[]): Promise<Gathered> {
  const rows: Gathered['rows'] = new Map()
  const inside: Gathered['inside'] = new Map()
  const visible = userId === null ? isNull(foods.userId) : or(isNull(foods.userId), eq(foods.userId, userId))
  let wanted = [...new Set(ids)]
  for (let level = 0; level <= DEPTH && wanted.length > 0; level++) {
    const found = await tx.select().from(foods).where(and(inArray(foods.id, wanted), visible))
    for (const food of found) rows.set(food.id, food)
    const dishes = found.filter(({ source }) => source === 'recipe').map(({ id }) => id)
    const made = dishes.length === 0 ? [] : await tx.select({ id: recipes.id, lines: recipes.ingredients, cookedG: recipes.cookedG }).from(recipes).where(inArray(recipes.id, dishes))
    for (const { id, lines, cookedG } of made) inside.set(id, { lines, weight: cookedG ?? lines.reduce((sum, { grams }) => sum + grams, 0) })
    wanted = [...new Set(made.flatMap(({ lines }) => lines.map(({ foodId }) => foodId)))].filter((id) => !rows.has(id))
  }
  return { rows, inside }
}

/** The scores of dishes, each by the lines of its recipe, in their order. */
export async function dishScores(tx: Tx, userId: string | null, dishes: readonly (readonly DishLine[])[]): Promise<(DishScore | null)[]> {
  const { rows, inside } = await gather(tx, userId, dishes.flatMap((lines) => lines.map(({ foodId }) => foodId)))
  const partsOf = (foodId: string, grams: number, within: readonly string[] = []): DishPart[] => {
    const food = rows.get(foodId)
    if (!food) return [{ grams, kcal: null, told: null }]
    const made = inside.get(foodId)
    if (made && made.weight > 0 && within.length < DEPTH && !within.includes(foodId)) return made.lines.flatMap((line) => partsOf(line.foodId, (line.grams * grams) / made.weight, [...within, foodId]))
    return [{ grams, kcal: (food.kcal * grams) / 100, told: toldOf(food) }]
  }
  return dishes.map((lines) => dishScore(together(lines).map(({ foodId, name, grams }) => ({ name, parts: partsOf(foodId, grams) }))))
}
