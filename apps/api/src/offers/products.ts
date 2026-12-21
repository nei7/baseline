/**
 * Which product an offer is about, with what 100 g of it has: one of Open Food Facts, from the copy
 * this server has (nothing is asked anywhere for it), or a food of the app, of the catalogue or the
 * person's own. Fruit, vegetables and meat have no barcode, so they are found among the foods of
 * the catalogue, by their Polish names.
 */
import { type FoodCategory, type OfferProductInput, type OfferUnit, type ProductFacts, type SimilarProductList, nameStems } from '@baseline/shared'
import { and, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { db } from '../db/client'
import { foods, offers } from '../db/schema'
import { ApiError } from '../http/errors'
import { type ProductRow, amountOf, productOf, productsAsOf, similarProducts } from '../nutrition/product-catalog'

export type FoodRow = typeof foods.$inferSelect

/** A drink is counted per 100 ml: the offer is in millilitres, the pack says so, or it is a drink. */
export const isLiquid = (unit: OfferUnit | null, quantity: string | null, category: string | null): boolean => unit === 'ml' || amountOf(quantity)?.unit === 'ml' || category === 'beverages'

export function factsOfRow([barcode, name, brand, quantity, kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG, picture]: ProductRow, foodId: string | null, unit: OfferUnit | null): ProductFacts {
  return { barcode, foodId, name, brand, quantity, hasPicture: picture !== null, liquid: isLiquid(unit, quantity, null), per100: { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG } }
}

export function factsOfFood(food: FoodRow, unit: OfferUnit | null): ProductFacts {
  const { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG } = food
  const row = food.barcode ? productOf(food.barcode) : undefined
  return {
    barcode: food.barcode,
    foodId: food.id,
    name: food.namePl ?? food.name,
    brand: food.brand,
    quantity: food.servingLabel && food.servingG ? `${food.servingLabel} (${food.servingG} g)` : null,
    hasPicture: Boolean(row?.[12]),
    liquid: isLiquid(unit, row?.[3] ?? null, food.category),
    per100: { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }
  }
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
