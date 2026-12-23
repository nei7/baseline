/**
 * What is known of a product from its label and its list of ingredients, put together: what 100 g
 * of it has, also where the label says nothing, and how good it is for health (food-score.ts).
 */
import { type ListedIngredient, normaliseText, readIngredients } from '@baseline/shared'
import { type Composition, COMPOSITION_KEYS, type Known, knownAs } from './composition'
import { additiveKinds, hasNitrites, processingOf } from './food-processing'
import { type CountedScore, MIN_KCAL, type Processing, foodScore } from './food-score'
import { type LabelValues, type Share, sharesOf } from './ingredient-shares'
import type { FoodGroups } from './ingredient-table'

export interface Described {
  name: string
  /** As printed on the pack or the page; null where there is none. */
  ingredients: string | null
  per100: LabelValues | null
}

/**
 * What 100 g of a food bring into a dish it goes in (dish-score.ts): all that its own score is
 * counted from, before anything is rounded to a yes or a no.
 */
export interface Brought {
  composition: Composition
  groups: FoodGroups
  processing: Processing
  /** Which of the kinds of additives the score takes a point for are in it (food-processing.ts). */
  additives: number[]
  /** Shares of its energy, 0 to 1: from milk and what is made of it, from what is fermented, and from meat cured with nitrites. */
  milk: number
  fermented: number
  nitrites: number
  fried: boolean
}

export interface Examined {
  /** How far it has been processed. */
  processing: Processing
  /** In 100 g, or in as much as the powder of an instant dish weighs 100 g in. */
  composition: Composition
  /** null for what is not rated: water, drinks without energy, spices. */
  score: CountedScore | null
  /** Also of what is not rated by itself: the salt of a stock cube counts in the soup. */
  brings: Brought
}

/** Per 100 g of the product, each ingredient by its share. */
const sumOf = (shares: Share[], of: (known: Known) => number) => shares.reduce((sum, { known, grams }) => sum + (known ? (of(known) * grams) / 100 : 0), 0)

/** Unsaturated fat of a label: the fat without the saturated, and without the glycerol that holds both. */
const FATTY_ACIDS = 0.95

/** Everything in 100 g: the label where it speaks, the ingredients for the rest. */
function compositionOf(shares: Share[], label: LabelValues | null): Composition {
  const counted = Object.fromEntries(COMPOSITION_KEYS.map((key) => [key, sumOf(shares, ({ composition }) => composition[key])])) as Composition
  if (!label) return counted
  const satFat = label.satFatG ?? counted.satFat
  const fibre = label.fiberG ?? counted.fibre
  return {
    ...counted,
    kcal: label.kcal,
    protein: label.proteinG,
    fat: label.fatG,
    carbs: label.carbsG + fibre,
    satFat,
    unsatFat: Math.max(0, label.fatG * FATTY_ACIDS - satFat),
    sugars: label.sugarsG ?? counted.sugars,
    fibre,
    sodium: label.saltG === null ? counted.sodium : label.saltG * 400
  }
}

const dryIn = ({ proteinG, fatG, carbsG, fiberG, saltG }: LabelValues) => proteinG + fatG + carbsG + (fiberG ?? 0) + (saltG ?? 0)

/** Soups and desserts in powder print what the dish has when it is ready: less than this part of the driest the list can be. */
const READY_DISH = 0.5

/** The label of a dish to pour water on, for the powder its list is about. */
function ofPowder(label: LabelValues, shares: Share[]): LabelValues {
  if (shares.some(({ name }) => /^(woda|wody|wode)\b/.test(name))) return label
  // The most water the order allows: as much of the first ones as of each other.
  const water = shares.map(({ known }) => known?.composition.water ?? 100)
  const wettest = Math.max(...water.map((_, at) => water.slice(0, at + 1).reduce((sum, value) => sum + value, 0) / (at + 1)))
  const dry = dryIn(label)
  if (dry >= READY_DISH * (100 - wettest)) return label
  const thin = dry / sumOf(shares, ({ composition }) => 100 - composition.water)
  return Object.fromEntries(Object.entries(label).map(([key, value]) => [key, value === null ? null : (value as number) / thin])) as unknown as LabelValues
}

/** A label of zeros where the ingredients have energy is one nobody filled in. */
const isFilledIn = (label: LabelValues, shares: Share[]) => label.kcal > 0 || sumOf(shares, ({ composition: { kcal } }) => kcal) < 10 * MIN_KCAL

export const GROUP_KEYS = ['fruit', 'driedFruit', 'vegetable', 'driedVegetable', 'legume', 'wholeGrain', 'refinedGrain', 'nuts', 'seafood', 'yoghurt', 'plantOil', 'redMeat', 'curedMeat', 'poultry', 'addedSugar'] as const satisfies (keyof FoodGroups)[]

/** Yoghurt, whose list says milk and cultures, and foods fermented as a whole. */
const YOGHURT = /jogurt|kefir|skyr|zsiadl/
const FERMENTED = /kefir|kimchi|kisz(on|ona|one|onk)|kwaszon|\bmiso\b|tempeh|zsiadl|maslank|kombucha/
const FRIED = /smazon/
/** A cup of yoghurt weighs 245 g. */
const CUPS_OF_YOGHURT = 0.41

/** Salt, spices and yeast: used by the pinch, so what 100 kcal of them have says nothing. */
const SALTY = 20
const PINCH = 3
/** So much of a product has to be of them for it to be one itself. */
const LEAST_SEASONING = 0.35
function isSeasoning(shares: Share[], label: LabelValues | null): boolean {
  if ((label?.saltG ?? 0) >= SALTY) return true
  const dry = shares.filter(({ known }) => known !== null && known.composition.water < 100)
  const weight = (some: Share[]) => some.reduce((sum, { grams }) => sum + grams, 0)
  return weight(dry.filter(({ known }) => (known!.most ?? 100) < PINCH)) > LEAST_SEASONING * weight(dry)
}

/** null when nothing in the list is known. */
export function examine({ name, ingredients, per100 }: Described): Examined | null {
  const plain = normaliseText(name)
  const itself = knownAs(plain)
  let list: ListedIngredient[] = ingredients === null ? [] : readIngredients(ingredients)
  let guess = sharesOf(list)
  const alone = (): Share[] => [{ name: plain, grams: 100, known: itself }]
  if (!guess?.some(({ known }) => known !== null)) {
    if (!itself) return null
    guess = null
    list = [{ name: plain, percent: null, parts: [], additive: false }]
  }
  const label = per100 && isFilledIn(per100, guess ?? alone()) ? ofPowder(per100, guess ?? alone()) : null
  let shares = guess ? (label ? sharesOf(list, label)! : guess) : alone()
  // Cheese and yoghurt say they are made of milk: what became of it is known better by their name.
  if (itself?.dairy && shares.every(({ known }) => known === null || known.dairy || (known.most ?? 100) < 5)) shares = alone()

  const composition = compositionOf(shares, label)
  const processing = processingOf(list)

  const groups: FoodGroups = Object.fromEntries(GROUP_KEYS.map((key) => [key, sumOf(shares, ({ groups: its }) => its[key] ?? 0)]))
  if (label?.sugarsG != null) groups.addedSugar = Math.min(groups.addedSugar ?? 0, label.sugarsG)
  const energy = Math.max(1, sumOf(shares, (known) => known.composition.kcal))
  const shareOf = (which: (known: Known) => boolean) => sumOf(shares, (known) => (which(known) ? known.composition.kcal : 0)) / energy
  const milk = shareOf(({ dairy }) => dairy)
  const isYoghurt = YOGHURT.test(plain)
  if (isYoghurt && !groups.yoghurt) groups.yoghurt = CUPS_OF_YOGHURT * Math.min(1, sumOf(shares, ({ dairy }) => (dairy ? 1 : 0)))
  // Meat with nitrites is cured, also when it is of poultry.
  const nitrites = hasNitrites(list)
  if (nitrites) groups.curedMeat = (groups.curedMeat ?? 0) + (groups.poultry ?? 0)
  const isMeat = ({ groups: { redMeat, poultry, curedMeat } }: Known) => (redMeat ?? 0) + (poultry ?? 0) + (curedMeat ?? 0) > 0

  const brings: Brought = {
    composition,
    groups,
    processing,
    additives: additiveKinds(list),
    milk,
    fermented: FERMENTED.test(plain) ? 1 : isYoghurt ? milk : shareOf(({ groups: { cheese, yoghurt } }) => (cheese ?? 0) + (yoghurt ?? 0) > 0),
    nitrites: shareOf(nitrites ? isMeat : ({ groups: { curedMeat } }) => (curedMeat ?? 0) > 0),
    fried: FRIED.test(plain)
  }
  if (isSeasoning(shares, label) || (per100 && label && per100.kcal < MIN_KCAL)) return { composition, processing, score: null, brings }
  const score = foodScore({ per100: composition, groups, processing, additives: brings.additives.length, dairy: milk >= 0.5, fried: brings.fried, fermented: brings.fermented, nitrites: brings.nitrites })
  return { composition, processing, score, brings }
}
