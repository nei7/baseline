/**
 * Which product an offer is about, with what 100 g of it has: one of Open Food Facts, from the copy
 * this server has (nothing is asked anywhere for it), or a food of the app, of the catalogue or the
 * person's own. Fruit, vegetables and meat have no barcode, so they are found among the foods of
 * the catalogue, by their Polish names.
 */
import { type FoodCategory, type FoodScore, type Macros, type Offer, type OfferKnown, type OfferProductInput, type OfferUnit, type ProductFacts, type SimilarProductList, aisleOf, nameStems } from '@baseline/shared'
import { and, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { db } from '../db/client'
import { foods, offers } from '../db/schema'
import { ApiError } from '../http/errors'
import { inParts, readRecipes } from '../nutrition/alike'
import { type Held, heldByKnown, heldIn, heldInCatalogue } from '../nutrition/inside'
import { type ProductRow, amountOf, ingredientsOf, listedProducts, productOf, productsAsOf, similarProducts } from '../nutrition/product-catalog'
import { scoreOf } from '../nutrition/rated'
import { type ToKnow, rememberedProducts } from '../products/known'

export type FoodRow = typeof foods.$inferSelect

/** A drink is counted per 100 ml: the offer is in millilitres, the pack says so, or it is a drink. */
export const isLiquid = (unit: OfferUnit | null, quantity: string | null, category: string | null): boolean => unit === 'ml' || amountOf(quantity)?.unit === 'ml' || category === 'beverages'

/** Scores of the last products asked for: a list of offers names the same ones each time. */
let scores: { by: Map<string, string>, of: Map<string, FoodScore | null> } | null = null
/** Room for the products of the offers that hold and of those over in the last 90 days, of a few people: a fuller one starts anew, and then every list is counted again. */
const MOST_SCORES = 10_000

function scoreFor(food: { name: string, brand: string | null, category: string | null, barcode: string | null, per100: Macros }): FoodScore | null {
  const by = listedProducts()
  if (scores?.by !== by || scores.of.size >= MOST_SCORES) scores = { by, of: new Map() }
  const asked = JSON.stringify(food)
  const before = scores.of.get(asked)
  if (before !== undefined) return before
  const { barcode, ...rest } = food
  const score = scoreOf({ ...rest, ingredients: barcode && ingredientsOf(barcode), estimated: false })
  scores.of.set(asked, score)
  return score
}

export function factsOfRow([barcode, name, brand, quantity, kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG, picture]: ProductRow, foodId: string | null, unit: OfferUnit | null): ProductFacts {
  const per100 = { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }
  return { barcode, foodId, name, brand, quantity, hasPicture: picture !== null, liquid: isLiquid(unit, quantity, null), per100, score: scoreFor({ name, brand, category: null, barcode, per100 }) }
}

export function factsOfFood(food: FoodRow, unit: OfferUnit | null): ProductFacts {
  const { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG } = food
  const row = food.barcode ? productOf(food.barcode) : undefined
  const per100 = { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }
  const name = food.namePl ?? food.name
  return {
    barcode: food.barcode,
    foodId: food.id,
    name,
    brand: food.brand,
    quantity: food.servingLabel && food.servingG ? `${food.servingLabel} (${food.servingG} g)` : null,
    hasPicture: Boolean(row?.[12]),
    liquid: isLiquid(unit, row?.[3] ?? null, food.category),
    per100,
    score: scoreFor({ name, brand: food.brand, category: food.category, barcode: food.barcode, per100 })
  }
}

// ---- what the name tells ----------------------------------------------------------------------

type Named = Pick<typeof offers.$inferSelect, 'name' | 'product' | 'category' | 'amount' | 'unit'>

/** Offers come and go: now and then the answers start anew. Those over in the last 90 days are asked for too, so there is room for some thousands a person, a few hundred bytes each. */
const MOST_NAMED = 20_000
const named = rememberedProducts(MOST_NAMED)

const askedOf = ({ name, product, category, amount, unit }: Named) => JSON.stringify([name, product, category, amount, unit])

/** An offer as a product of a shop whose page says nothing. */
const asProduct = ({ name, product, amount, unit, category }: Named & { category: string }): ToKnow =>
  ({ name, what: product, brand: null, amount, unit: unit as OfferUnit | null, category: category as FoodCategory, aisle: aisleOf({ name: product, category: category as FoodCategory }), barcode: null, per100: null, ingredients: null })
const isFood = (offer: Named): offer is Named & { category: string } => offer.category !== null

/**
 * What the name of an offer alone tells, as for a product of a shop whose page says nothing: what
 * it is in plain words first, then the whole name, brand and all. null for what is not food.
 */
export function knownByName(offer: Named): OfferKnown | null {
  if (!isFood(offer)) return null
  const { quantity: _, forChildren: __, ...known } = named.of(askedOf(offer), asProduct(offer))
  return { liquid: isLiquid(offer.unit as OfferUnit | null, null, offer.category), ...known }
}

/** The vitamins and minerals of what an offer is about: of the product somebody has pointed at, and by the name of the offer without one. */
export async function heldByOffer(userId: string, { matched, ...offer }: Offer): Promise<Held | null> {
  if (!matched) return isFood(offer) ? heldByKnown(asProduct(offer), named.of(askedOf(offer), asProduct(offer))) : null
  const [food] = matched.foodId === null ? [] : await visibleFoods(userId, [matched.foodId])
  const { name, brand, per100, ingredients } = matched
  return (food && heldInCatalogue(food)) ?? heldIn({ name, brand, category: food?.category ?? offer.category, ingredients, per100, estimated: false })
}

/** Works out a little at a time what is not known yet: the first time, with the lists of thousands of products to read, it takes a few seconds. */
export async function workOutByName(offers: readonly Named[]): Promise<void> {
  const todo = offers.filter((offer) => offer.category !== null && !named.has(askedOf(offer)))
  if (todo.length === 0) return
  await readRecipes()
  await inParts(
    (function* () {
      for (const offer of todo) yield knownByName(offer)
    })()
  )
}

// ---- foods of the catalogue -------------------------------------------------------------------

export interface GenericFood {
  id: string
  name: string
  category: FoodCategory | null
}

let given: GenericFood[] | null = null

/** Tests, which share one database, choose their own. null: those of the catalogue again. */
export function replaceGenericFoods(foods: GenericFood[] | null): void {
  given = foods
}

/** The foods of the catalogue with a Polish name: a few hundred, so they are asked for whole. */
export async function genericFoods(): Promise<GenericFood[]> {
  if (given) return given
  const rows = await db
    .select({ id: foods.id, name: foods.namePl, category: foods.category })
    .from(foods)
    .where(and(isNull(foods.userId), isNotNull(foods.namePl), isNull(foods.deletedAt)))
  return rows.map(({ id, name, category }) => ({ id, name: name!, category: category as FoodCategory | null }))
}

/** Less alike than this is another food. "Pierś z kurczaka" and "Pierś z kurczaka bez skóry, surowa" share 0.8. */
const GENERIC_ALIKE = 0.5

/** Foods of the catalogue that may be what an offer is, the most alike first. Compared only by what it is: its brand is not in their names. */
export function genericLike(product: string, generic: GenericFood[], most = 2): GenericFood[] {
  const wanted = nameStems(product)
  if (wanted.size === 0) return []
  return generic
    .map((food) => {
      const words = nameStems(food.name)
      const shared = [...wanted].filter((word) => words.has(word)).length
      return { food, alike: shared / Math.sqrt(wanted.size * Math.max(1, words.size)) }
    })
    .filter(({ alike }) => alike >= GENERIC_ALIKE)
    .sort((a, b) => b.alike - a.alike || a.food.name.length - b.food.name.length)
    .slice(0, most)
    .map(({ food }) => food)
}

// ---- for the person ---------------------------------------------------------------------------

async function ownOf(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(offers)
    .where(and(eq(offers.userId, userId), eq(offers.id, id), isNull(offers.deletedAt)))
  if (!row) throw new ApiError(404, 'not_found', 'No offer with this id.')
  return row
}

const visibleFoods = (userId: string, ids: string[]) =>
  ids.length === 0
    ? Promise.resolve([])
    : db
        .select()
        .from(foods)
        .where(and(inArray(foods.id, ids), or(isNull(foods.userId), eq(foods.userId, userId)), isNull(foods.deletedAt)))

/** Products an offer may be about: those of Open Food Facts first, then foods of the catalogue. */
export async function productsLike(userId: string, offerId: string): Promise<SimilarProductList> {
  const offer = await ownOf(userId, offerId)
  const found = similarProducts(offer)
  const barcodes = found.map(([barcode]) => barcode)
  const own = barcodes.length > 0 ? await db.select({ id: foods.id, barcode: foods.barcode }).from(foods).where(and(eq(foods.userId, userId), inArray(foods.barcode, barcodes), isNull(foods.deletedAt))) : []
  const foodIds = new Map(own.map(({ id, barcode }) => [barcode, id]))
  const generic = await visibleFoods(
    userId,
    genericLike(offer.product, await genericFoods()).map(({ id }) => id)
  )
  return {
    items: [...found.map((row) => factsOfRow(row, foodIds.get(row[0]) ?? null, offer.unit)), ...generic.map((food) => factsOfFood(food, offer.unit))],
    asOf: productsAsOf()
  }
}

/** The person says which product it is, or that it is none of those found. What the person said is not changed by the server. */
export async function chooseProduct(userId: string, offerId: string, { barcode, foodId }: OfferProductInput, now: Date = new Date()): Promise<void> {
  await ownOf(userId, offerId)
  if (barcode !== null && !productOf(barcode)) throw new ApiError(404, 'not_found', 'No product with this barcode in the copy of Open Food Facts.')
  if (foodId !== null && (await visibleFoods(userId, [foodId])).length === 0) throw new ApiError(404, 'not_found', 'No food with this id.')
  await db
    .update(offers)
    .set({ productBarcode: barcode, productFoodId: foodId, productBy: barcode === null && foodId === null ? null : 'person', productTriedAt: now })
    .where(and(eq(offers.userId, userId), eq(offers.id, offerId)))
}
