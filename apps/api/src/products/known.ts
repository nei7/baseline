/**
 * What is known of a product of a shop beyond its name and price: what 100 g of it has, what it is
 * made of, and how good it is for health. The page of the shop has the last word. Where it is
 * silent, the copy of Open Food Facts may know the very same product: by its barcode, by all the
 * words of its name, or by all of its ingredients. An apple is what every apple is. Only then come
 * estimates, and they say so.
 */
import { type FoodCategory, type FoodScore, type IngredientsFrom, type Macros, type ValuesFrom, normaliseText } from '@baseline/shared'
import { sameRecipe, valuesLike } from '../nutrition/alike'
import { asOnLabel } from '../nutrition/ingredient-shares'
import { isNotRated, plainFood } from '../nutrition/plain-food'
import { type ProductRow, amountOf, ingredientsOf, listedProducts, productOf, sameProducts } from '../nutrition/product-catalog'
import { BY_THE_SPOON, scoreOf } from '../nutrition/rated'
import type { ShopProduct } from './file'

export interface KnownProduct {
  per100: Macros | null
  per100From: ValuesFrom | null
  ingredients: string | null
  ingredientsFrom: IngredientsFrom | null
  score: FoodScore | null
  /** The same product in the copy of Open Food Facts. */
  row: ProductRow | null
}

const macrosOf = ([, , , , kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG]: ProductRow): Macros => ({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG })

/** Of several entries of one product the one in the middle: some have a slip of the pen. Those with a list first, for it says more. */
function typical(rows: ProductRow[]): ProductRow | null {
  const listed = rows.filter(([barcode]) => ingredientsOf(barcode) !== null)
  const some = (listed.length > 0 ? listed : rows).toSorted((a, b) => a[4] - b[4] || a[0].localeCompare(b[0]))
  return some[Math.floor((some.length - 1) / 2)] ?? null
}

const tenth = (value: number) => Math.round(value * 10) / 10
const rounded = ({ kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }: Macros): Macros => {
  const part = (value: number | null) => value === null ? null : tenth(value)
  return { kcal: Math.round(kcal), proteinG: tenth(proteinG), fatG: tenth(fatG), carbsG: tenth(carbsG), fiberG: part(fiberG), sugarsG: part(sugarsG), satFatG: part(satFatG), saltG: saltG === null ? null : Math.round(saltG * 100) / 100 }
}

/** All that goes into the working out. */
export interface ToKnow extends Pick<ShopProduct, 'name' | 'brand' | 'amount' | 'unit' | 'category' | 'aisle' | 'barcode' | 'per100' | 'ingredients' | 'forChildren'> {
  /** What it is in plain words, where the name has the brand in it. */
  what?: string
}

/** An entry without energy is one nobody has filled in, unless it is of a drink, of salt or of a sweetener. */
const MAY_BE_ZERO: ReadonlySet<string | null> = new Set<FoodCategory>(['beverages', 'spices'])

export function workedOut({ name, what, brand, amount, unit, category, aisle, barcode, per100: printed, ingredients: listed = null, forChildren }: ToKnow): KnownProduct {
  const isFilledIn = ([, , , , kcal]: ProductRow) => kcal > 0 || MAY_BE_ZERO.has(category)
  const found = barcode === null ? undefined : productOf(barcode)
  const byBarcode = found && isFilledIn(found) ? found : null
  // Where the shop sells it as food for small children, its name need not say so: on 2026-12-21 those of 3 of the 51 on that shelf of Biedronka did not.
  const notRated = forChildren === true || isNotRated({ name, brand })
  const plain = notRated ? null : plainFood({ name, category, ingredients: listed })
  const same = () => typical(sameProducts({ name, brand, amount, unit }).filter(isFilledIn)) ?? (listed === null ? null : typical(sameRecipe(listed, name).filter(isFilledIn)))
  const row = byBarcode ?? (plain?.fresh ? null : same())
  const ingredients = listed ?? (row && ingredientsOf(row[0]))
  const ingredientsFrom = ingredients === null ? null : listed !== null ? 'label' : byBarcode ? 'barcode' : 'same'
  const whole = (per100: Macros | null, from: ValuesFrom): KnownProduct => ({
    per100,
    per100From: per100 && from,
    ingredients,
    ingredientsFrom,
    score: notRated ? null : scoreOf({ name, what, brand, ingredients, per100, category, estimated: from === 'alike' }),
    row
  })
  if (printed) return whole(printed, 'label')
  if (row) return whole(macrosOf(row), byBarcode ? 'barcode' : 'same')
  if (plain) return whole(rounded(asOnLabel(plain.known.composition)), 'table')
  // Too few of what is on these shelves are in the copy, and their names are also those of crisps, seeds and drinks.
  const saysEnough = listed !== null || (aisle !== 'produce' && category !== 'spices')
  const guess = saysEnough && !notRated && !BY_THE_SPOON.test(normaliseText(name)) ? valuesLike({ name, what, brand, category, ingredients }) : null
  return whole(guess && rounded(guess), 'alike')
}

/** The same again needs no working out. */
const askedOf = ({ name, brand, amount, unit, category, barcode, per100, ingredients, forChildren }: ToKnow) => JSON.stringify([name, brand, amount, unit, category, barcode, per100, ingredients, forChildren])

let known: { by: Map<string, string>, answers: Map<string, { asked: string, answer: KnownProduct }> } | null = null

/** Worked out once, and again only when the shop says something else, or there is another catalogue to look in. */
export function knownOf(key: string, product: ShopProduct): KnownProduct {
  const by = listedProducts()
  if (known?.by !== by) known = { by, answers: new Map() }
  const asked = askedOf(product)
  const before = known.answers.get(key)
  if (before?.asked === asked) return before.answer
  const answer = workedOut(product)
  known.answers.set(key, { asked, answer })
  return answer
}

/** The size of a pack, where the shop does not give it. */
export const sizeIn = ({ row }: KnownProduct): { amount: number, unit: 'g' | 'ml' } | null => (row ? amountOf(row[3]) : null)
