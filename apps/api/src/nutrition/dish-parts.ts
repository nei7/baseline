/**
 * What goes into a dish, and what is known of it: for its score (dish-score.ts) and for its vitamins and
 * minerals (inside.ts). An ingredient is a food of the catalogue, a product of a shop, one the person
 * typed in, or another dish, which is its own ingredients.
 */
import { type FoodCategory, type Macros, normaliseText } from '@baseline/shared'
import { and, asc, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm'
import type { Tx } from '../db/client'
import { foods, recipes, shopProducts } from '../db/schema'
import { type KnownProduct, type ToKnow, rememberedProducts } from '../products/known'
import { knownOfRow, toProduct } from '../products/store'
import { CATALOGUE_WORDS } from './catalogue-words'
import { type Composition, COMPOSITION_KEYS, type CompositionKey, type Known, MICRONUTRIENTS, REFERENCE_OF, knownByNumber } from './composition'
import { ofFactories } from './food-processing'
import { plainFood } from './plain-food'
import { type Brought, examine } from './product-rating'
import { SHOP_SOURCE } from './shop-foods'

export type FoodRow = typeof foods.$inferSelect

/** A dish may go into a dish; further than this it is one thing nobody knows. */
const DEPTH = 3

/** What is known of an ingredient. */
export interface Told {
  brought: Brought
  /** Its values are an estimate, so the score of the dish is one too. */
  estimated: boolean
  /** What makes it ultra-processed, in the words of its label. */
  industrial: string[]
}

// ---- what a food of the app brings ------------------------------------------------------------

export const macrosOf = ({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }: FoodRow): Macros => ({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG })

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

interface Sold {
  product: ToKnow
  known: KnownProduct
}

const MOST_KEPT = 2000
const own = rememberedProducts(MOST_KEPT)

const isOfShop = ({ userId, source }: Pick<FoodRow, 'userId' | 'source'>) => userId === null && source === SHOP_SOURCE

/** The products that foods are, for as long as somebody holds the food. */
const sold = new WeakMap<FoodRow, Sold>()
/** The same object for the same product until something is said of it that was not before, so that it is looked at once. */
const kept = new Map<string, Sold>()

/**
 * Finds the products of the shops that some of the foods are. It has to be done before anything is counted of
 * them: what they are made of stands with the product. Of several that are one food, the one with a list tells the most.
 */
export async function withProducts(tx: Tx, rows: readonly FoodRow[]): Promise<void> {
  const ids = rows.filter(isOfShop).map(({ id }) => id)
  if (ids.length === 0) return
  const { id, foodId, goneOn, hasList, known } = shopProducts
  const found = await tx
    .selectDistinctOn([foodId])
    .from(shopProducts)
    .where(inArray(foodId, [...new Set(ids)]))
    .orderBy(asc(foodId), sql`${goneOn} is not null`, desc(hasList), sql`array_position(array['label', 'maker', 'elsewhere', 'barcode', 'same', 'table'], ${known} ->> 'per100From')`, asc(id))
  const byFood = new Map(found.map((row) => [row.foodId, row]))
  if (kept.size > MOST_KEPT) kept.clear()
  for (const food of rows) {
    const row = isOfShop(food) ? byFood.get(food.id) : undefined
    if (!row) continue
    const key = `${row.id} ${row.knownBy}`
    const its = kept.get(key) ?? { product: toProduct(row), known: knownOfRow(row) }
    kept.set(key, its)
    sold.set(food, its)
  }
}

/**
 * What products/known.ts has of a product: of one of a shop (withProducts), and of one the person typed in from a
 * label, whose barcode may tell what it is made of. null for one without a barcode: of that there is the label alone.
 */
export function knownOfFood(food: FoodRow): Sold | null {
  if (food.userId === null) return sold.get(food) ?? null
  if (food.barcode === null) return null
  const product: ToKnow = { name: food.name, brand: food.brand, category: food.category as FoodCategory | null, amount: null, unit: null, aisle: 'other', barcode: food.barcode, per100: macrosOf(food), ingredients: null }
  return { product, known: own.of(food.id, product) }
}

function ofLabelled(food: FoodRow): Told | null {
  const found = knownOfFood(food)
  return found ? ofKnown(found.known, found.product) : ofProduct({ name: food.name, category: food.category, ingredients: null, per100: macrosOf(food) })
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
  return food.userId !== null || isOfShop(food) ? ofLabelled(food) : ofCatalogue(food)
}

// ---- what goes into a dish --------------------------------------------------------------------

export interface DishPart {
  grams: number
  /** What the app says this much of it has; null for a food that is gone. */
  kcal: number | null
  told: Told | null
  /** The food itself, where it is there. */
  food?: FoodRow
}

/** An ingredient as the recipe names it. A dish that goes into the dish is all the parts of that one. */
export interface DishIngredient {
  name: string
  parts: DishPart[]
}

export type KnownPart = DishPart & { told: Told }
export const isKnown = (part: DishPart): part is KnownPart => part.told !== null

export const partOf = (food: FoodRow, grams: number): DishPart => ({ grams, kcal: (food.kcal * grams) / 100, told: toldOf(food), food })

/** An ingredient with less of the energy than this is left out without a word: a pinch of baking powder. */
const NEXT_TO_NOTHING = 0.01

export const energyOf = (parts: readonly DishPart[]): number => parts.reduce((sum, { kcal }) => sum + (kcal ?? 0), 0)

/** The ingredients a dish is counted without, by their names in the recipe: those of which more than next to nothing is not known, and those that are gone. */
export function leftOutOf(ingredients: readonly DishIngredient[], isKnown: (part: DishPart) => boolean): string[] {
  const least = NEXT_TO_NOTHING * energyOf(ingredients.flatMap(({ parts }) => parts))
  const isLeftOut = (missing: DishPart[]) => missing.length > 0 && (missing.some(({ kcal }) => kcal === null) || energyOf(missing) >= least)
  return [...new Set(ingredients.filter(({ parts }) => isLeftOut(parts.filter((part) => !isKnown(part)))).map(({ name }) => name))]
}

/** Two lines of one food are one ingredient. */
export function together<Line extends { foodId: string, grams: number }>(lines: readonly Line[]): Line[] {
  const byFood = new Map<string, Line>()
  for (const line of lines) {
    const before = byFood.get(line.foodId)
    byFood.set(line.foodId, before ? { ...before, grams: before.grams + line.grams } : line)
  }
  return [...byFood.values()]
}

/** A line of a recipe. */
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
  await withProducts(tx, [...rows.values()])
  return { rows, inside }
}

/** The ingredients of dishes, each by the lines of its recipe, in their order. */
export async function partsOfDishes(tx: Tx, userId: string | null, dishes: readonly (readonly DishLine[])[]): Promise<DishIngredient[][]> {
  const { rows, inside } = await gather(tx, userId, dishes.flatMap((lines) => lines.map(({ foodId }) => foodId)))
  const partsOf = (foodId: string, grams: number, within: readonly string[] = []): DishPart[] => {
    const food = rows.get(foodId)
    if (!food) return [{ grams, kcal: null, told: null }]
    const made = inside.get(foodId)
    if (made && made.weight > 0 && within.length < DEPTH && !within.includes(foodId)) return made.lines.flatMap((line) => partsOf(line.foodId, (line.grams * grams) / made.weight, [...within, foodId]))
    return [partOf(food, grams)]
  }
  return dishes.map((lines) => together(lines).map(({ foodId, name, grams }) => ({ name, parts: partsOf(foodId, grams) })))
}
