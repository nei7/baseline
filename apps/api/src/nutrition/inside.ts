/**
 * The vitamins and minerals in a product or in a dish, worked out from what it is made of: labels do
 * not have them. How much there is of each ingredient is read from the list and the values of the
 * label (ingredient-shares.ts), as for the health score, and what an ingredient has is from USDA
 * (composition.ts). It is an estimate, and the screen says so:
 * - Things count as they go in. What cooking takes from the vitamins is not taken off.
 * - What the maker has added is told without an amount, for only the pack has it.
 * - Nothing is said of a vitamin that nobody has measured in what gives more than MOST_UNKNOWN of the energy.
 * - A product whose list nobody knows is told by those like it (alike.ts).
 *
 * Tried on 2026-12-24 on 3150 dishes of FNDDS, whose recipes are known: from the order of the
 * ingredients and a label alone half of the amounts came within 5 % of the recipe, and 92 in 100
 * within a quarter, where 100 g have at least a twentieth of what is enough for a day.
 */
import { KEYS_INSIDE, type NutrientsFrom, type NutrientsInside, type ReferenceKey, type ReferencePerson, type Substance, normaliseText, referenceFor, substancesOf } from '@baseline/shared'
import { type KnownProduct, type ToKnow, isUntold } from '../products/known'
import { amountsLike } from './alike'
import { MICRONUTRIENTS, type Micronutrient, REFERENCE_OF } from './composition'
import { type DishIngredient, type DishPart, type FoodRow, energyOf, knownOfFood, leftOutOf, macrosOf, partOf } from './dish-parts'
import { MIN_KCAL } from './food-score'
import { type Brought, examine } from './product-rating'
import { type ToRate, groundsOf } from './rated'

const MOST_UNKNOWN = 0.2

/** The energy of an average adult's day, for a person without a target: annex XIII to regulation (EU) No 1169/2011. */
export const USUAL_KCAL = 2000

type Amounts = Partial<Record<ReferenceKey, number>>
/** The amounts, and of each the share of the energy, 0 to 1, from what nobody has measured it in. */
type Measured = Pick<Brought, 'unknown'> & { composition: Record<Micronutrient, number> }

/** What is told of a product or a dish, before it is said to anybody. */
export interface Held {
  from: NutrientsFrom
  /** In 100 g of a product, in the whole of a dish. */
  amounts: Amounts
  /** The maker put them in. */
  added: ReferenceKey[]
  /** Ingredients it is told without. */
  leftOut: string[]
}

const amountsOf = ({ composition, unknown }: Measured, by = 1): Amounts =>
  Object.fromEntries(MICRONUTRIENTS.filter((key) => unknown[key] <= MOST_UNKNOWN).map((key) => [REFERENCE_OF[key], composition[key] * by]))

// ---- what the maker has added -----------------------------------------------------------------

/** Vitamins and their forms in lists, in small letters without Polish signs. Of niacin and biotin the app says nothing (domain/nutrients.ts). */
const VITAMINS: readonly (readonly [RegExp, ReferenceKey])[] = [
  [/ a$|^a$|retin|karoten/, 'vit_a'],
  [/ c$|^c$|askorb/, 'vit_c'],
  [/(^| )d ?\d?$|kalcyferol/, 'vit_d'],
  [/ e$|^e$|tokofer/, 'vit_e'],
  [/(^| )k ?\d?$|chinon|fitomenadion/, 'vit_k'],
  [/(^| )b[ -]?1$|tiamin/, 'b1'],
  [/(^| )b[ -]?2$|ryboflawin/, 'b2'],
  [/(^| )b[ -]?5$|pantoten|pantenol/, 'b5'],
  [/(^| )b[ -]?6$|pirydoks/, 'b6'],
  [/(^| )b[ -]?9$|foli|metylotetrahydro|pteroilo/, 'folate'],
  [/(^| )b[ -]?12$|kobalamin/, 'b12']
]
/** Potassium iodide is there for the iodine, and the like. */
const FOR_SOMETHING_ELSE = /jod|selen|fluor|molibden|chrom|bor/
const MINERALS: readonly (readonly [RegExp, ReferenceKey])[] = [[/wapn/, 'ca'], [/zelaz|zelez/, 'fe'], [/magnez/, 'mg'], [/^fosfor$/, 'p'], [/potas/, 'k'], [/cynk/, 'zn'], [/miedz/, 'cu'], [/mangan/, 'mn']]

/** "Substancje wzbogacające", or nothing at all: any other role says that it is there for something else, as ascorbic acid is in ham. */
const isToEnrich = (role: string | null) => role === null || /wzbogac/i.test(role)
const A_MIX = /witamin|mineral/

/**
 * The vitamins and minerals the maker has put into a product. Those of an ingredient, such as of the
 * flour in a bun or the margarine in a cake, are not told: of them the pack says no amount.
 */
export function addedIn(ingredients: string): ReferenceKey[] {
  const found = new Set<ReferenceKey>()
  const read = ({ name, kind, role, parts }: Substance): void => {
    const plain = normaliseText(name.normalize('NFKC'))
    if (!isToEnrich(role) || (kind !== 'vitamin' && kind !== 'mineral' && !A_MIX.test(plain))) return
    const key = (kind === 'vitamin' ? VITAMINS : kind === 'mineral' && !FOR_SOMETHING_ELSE.test(plain) ? MINERALS : []).find(([names]) => names.test(plain))?.[1]
    if (key) found.add(key)
    parts.forEach(read)
  }
  substancesOf(ingredients).items.forEach(read)
  return KEYS_INSIDE.filter((key) => found.has(key))
}

// ---- a product --------------------------------------------------------------------------------

/** Next to nothing of each: a twentieth of what is enough for a day. */
const LITTLE = Object.fromEntries(KEYS_INSIDE.map((key) => [key, 0.05 * referenceFor(key, { sex: null, ageYears: null, kcal: USUAL_KCAL })])) as Record<ReferenceKey, number>

/** What a product with a list has by itself. Of what its maker added there is more than that, so of one like it nothing can be told by it: energy drinks do have vitamin B12. */
function amountsOfListed(product: Pick<ToRate, 'name' | 'ingredients' | 'per100'>): Amounts | null {
  const brought = examine(product)?.brings
  if (!brought) return null
  const added = new Set(product.ingredients === null ? [] : addedIn(product.ingredients))
  return Object.fromEntries(Object.entries(amountsOf(brought)).filter(([key]) => !added.has(key as ReferenceKey)))
}

/** What 100 g of a product has. null for what nobody eats by the 100 g, and where too little is known. */
export function heldIn({ estimated, ...product }: ToRate): Held | null {
  const grounds = groundsOf(product)
  if (!grounds) return null
  if (grounds.from === 'alike') {
    const amounts = amountsLike(product, estimated, amountsOfListed, LITTLE)
    return amounts && { from: 'alike', amounts, added: [], leftOut: [] }
  }
  const { from, examined: { score, brings } } = grounds
  const added = product.ingredients === null ? [] : addedIn(product.ingredients)
  const { kcal } = brings.composition
  // Without a score are drinks with no energy, of which only what was added is worth a word, and what is used by the pinch.
  if (score === null && !(kcal < MIN_KCAL && added.length > 0)) return null
  // The label of a soup in powder is of the soup, and the powder is what was counted.
  const by = product.per100 && product.per100.kcal > 0 && kcal > 0 ? product.per100.kcal / kcal : 1
  const amounts = amountsOf(brings, by)
  return Object.keys(amounts).length === 0 && added.length === 0 ? null : { from, amounts, added, leftOut: [] }
}

/** The same for a product of a shop, or for what an offer is called, by what products/known.ts has of it. */
export const heldByKnown = (product: ToKnow, known: KnownProduct): Held | null => {
  const { name, what, brand, category, amount, unit } = product
  const { per100, per100From, ingredients } = known
  return isUntold(product, known) ? null : heldIn({ name, what, brand, category, amount, unit, ingredients, per100, estimated: per100From === 'alike' })
}

// ---- a food of the catalogue and a dish -------------------------------------------------------

/** What is measured of a food of the catalogue is in its row, also where nobody knows what else to take it for (catalogue-words.ts). A vitamin the row does not have may be one with none in it. */
function inItsRow({ source, nutrients }: FoodRow): Measured | null {
  if (!source.startsWith('usda')) return null
  const of = (value: (amount: number | undefined) => number) => Object.fromEntries(MICRONUTRIENTS.map((key) => [key, value(nutrients[REFERENCE_OF[key]])])) as Record<Micronutrient, number>
  return { composition: of((amount) => amount ?? 0), unknown: of((amount) => (amount === undefined ? 1 : 0)) }
}

const measuredIn = ({ told, food }: DishPart): Measured | null => told?.brought ?? (food ? inItsRow(food) : null)

/** What 100 g of a food of the catalogue has; null for any other food. */
export function heldInCatalogue(food: FoodRow): Held | null {
  const measured = food.source.startsWith('usda') ? measuredIn(partOf(food, 100)) : null
  return measured && { from: 'table', amounts: amountsOf(measured), added: [], leftOut: [] }
}

/** What 100 g of any food of the app has: of the catalogue, of a shop, or typed in from a label. A dish is its ingredients: heldInDish. */
export function heldByFood(food: FoodRow): Held | null {
  if (food.source.startsWith('usda')) return heldInCatalogue(food)
  const found = knownOfFood(food)
  if (found) return heldByKnown(found.product, found.known)
  const { name, brand, category } = food
  const per100 = macrosOf(food)
  return isUntold({ name, brand }, { forChildren: false, per100, ingredients: null }) ? null : heldIn({ name, brand, category, ingredients: null, per100, estimated: false })
}

/** What is in the whole of a dish. */
export function heldInDish(ingredients: readonly DishIngredient[]): Held {
  const parts = ingredients.flatMap((ingredient) => ingredient.parts)
  const measured = new Map(parts.map((part) => [part, measuredIn(part)]))
  const isMeasured = (part: DishPart) => measured.get(part) !== null
  const energy = energyOf(parts)
  // Of a food that is gone nobody knows even the energy.
  const isGone = parts.some(({ kcal }) => kcal === null)
  const amounts = MICRONUTRIENTS.flatMap((key): [ReferenceKey, number][] => {
    const unknown = parts.reduce((sum, part) => sum + (part.kcal ?? 0) * (measured.get(part)?.unknown[key] ?? 1), 0)
    if (isGone || unknown > MOST_UNKNOWN * energy) return []
    return [[REFERENCE_OF[key], parts.reduce((sum, part) => sum + ((measured.get(part)?.composition[key] ?? 0) * part.grams) / 100, 0)]]
  })
  return { from: 'ingredients', amounts: Object.fromEntries(amounts), added: [], leftOut: leftOutOf(ingredients, isMeasured) }
}

// ---- to a person ------------------------------------------------------------------------------

/** Three figures are more than an estimate deserves. */
const rounded = (value: number) => Number(value.toPrecision(3))

/** What is in `grams` of it, which is `by` of what is held, next to what is enough for this person for a day. */
export function toldTo(person: ReferencePerson, { from, amounts, added, leftOut }: Held, grams: number, by = 1): NutrientsInside {
  const others = KEYS_INSIDE.filter((key) => !added.includes(key))
  return {
    from,
    grams,
    nutrients: others.flatMap((key) => (amounts[key] === undefined ? [] : [{ key, amount: rounded(amounts[key] * by), reference: referenceFor(key, person) }])),
    added,
    unknown: others.filter((key) => amounts[key] === undefined),
    leftOut
  }
}
