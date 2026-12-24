/**
 * What is known of a product from its label and its list of ingredients, put together: what 100 g
 * of it has, also where the label says nothing, and how good it is for health (food-score.ts).
 */
import { type ListedIngredient, normaliseText, readIngredients } from '@baseline/shared'
import { type Composition, COMPOSITION_KEYS, type Known, MICRONUTRIENTS, type Micronutrient, boiledName, isDrySeed, knownAs } from './composition'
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
  /** Of each vitamin and mineral, the share of the energy, 0 to 1, from what nobody has measured it in: not in the composition. */
  unknown: Record<Micronutrient, number>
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

const weightOf = (shares: Share[]) => shares.reduce((sum, { grams }) => sum + grams, 0)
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

/** An ingredient the table does not know is taken to have as much energy as the whole. */
function unknownIn(shares: Share[], kcal: number): Brought['unknown'] {
  const energy = shares.map(({ known, grams }) => (known?.composition.kcal ?? kcal) * grams)
  const all = energy.reduce((sum, one) => sum + one, 0)
  const of = (key: Micronutrient) => energy.reduce((sum, one, at) => sum + (shares[at]!.known?.unknown.includes(key) === false ? 0 : one), 0)
  return Object.fromEntries(MICRONUTRIENTS.map((key) => [key, all > 0 ? of(key) / all : 0])) as Brought['unknown']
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

/** Boiled grain and pulses have more energy than this, and soup out of a packet has less. */
const LEAST_BOILED_KCAL = 80
/** They have taken up more than their own weight of water. */
const BOILED_PART = 0.6
/** Grams of things besides them that are no more than traces. */
const TRACES = 2
/** A tin of beans whose list says "fasola" and no more: the label is of boiled ones, and the table is of dry ones. */
function isBoiled(label: LabelValues, shares: Share[]): boolean {
  const seeds = shares.filter(({ known }) => known !== null && isDrySeed(known))
  const others = shares.filter(({ known }) => known === null || (!isDrySeed(known) && (known.most ?? 100) >= 5 && known.composition.water < 100))
  return seeds.length > 0 && weightOf(others) < TRACES && label.kcal >= LEAST_BOILED_KCAL && dryIn(label) < BOILED_PART * sumOf(shares, ({ composition }) => 100 - composition.water)
}

const isCheese = ({ known }: Share) => (known?.groups.cheese ?? 0) > 0
/** A name that says "ser" and nothing the table knows: hard cheese from this much protein on, and cream cheese below. */
const SAYS_CHEESE = /(^| )ser(y|ek|ki|owe)?( |$)/
const PROTEIN_OF_HARD_CHEESE = 12
/** So much of a list, water aside, has to be milk for the thing to be what is pressed out of it. */
const MOSTLY = 0.6
/** Grams of nuts, herbs and tomatoes in a cheese at the most. */
const MOST_ADDED = 15
/** Of what is mostly fat, as mascarpone is, protein tells little. */
const LEAST_PROTEIN = 5

/**
 * Cheese and tofu say what they were pressed out of, and most of the water went with the whey. By
 * their name it is known what came out, and by the protein on the label how wet it is. What was
 * added stays as the list has it. null for what is not pressed out of anything, or is only partly.
 */
function pressedOut(plain: string, itself: Known | null, list: Share[], label: LabelValues | null): Share[] | null {
  const byWord = () => (SAYS_CHEESE.test(plain) && !list.some(isCheese) ? knownAs(label && label.proteinG >= PROTEIN_OF_HARD_CHEESE ? 'ser' : 'serek smietankowy') : null)
  const known = itself?.pressed ? itself : byWord()
  if (!known) return null
  const isRaw = (share: Share) => share.known !== null && (known.dairy ? share.known.dairy : (share.known.groups.legume ?? 0) > 0)
  const dry = list.filter((share) => share.known === null || share.known.composition.water < 100)
  const added = dry.filter((share) => !isRaw(share))
  // Processed cheese is made of cheese, and its list says how much.
  if (weightOf(dry) - weightOf(added) < (known.industrial ? 0.95 : MOSTLY) * weightOf(dry)) return null
  const by = Math.min(1, MOST_ADDED / Math.max(1, weightOf(added)))
  const rest = added.map((share) => ({ ...share, grams: share.grams * by }))
  const left = 100 - weightOf(rest)
  const { protein } = known.composition
  const wet = label && protein >= LEAST_PROTEIN ? (label.proteinG - sumOf(rest, ({ composition }) => composition.protein)) / protein : left / 100
  return [{ name: plain, known, grams: Math.min(1.5 * left, Math.max(0.5 * left, 100 * wet)) }, ...rest]
}

/** Skimmed milk has next to none of these, and cream has as many times more of them as it has fat. */
const IN_MILK_FAT = ['vitaminA', 'vitaminD', 'vitaminE', 'vitaminK'] as const satisfies Micronutrient[]
/** What is made of milk is known by its name, and how fat it is by its label: yoghurt called Greek is made with cream here, and curd cheese comes with ten times as much fat as without. */
function asFatAs({ fatG }: LabelValues, shares: Share[]): Share[] {
  const [itself, ...rest] = shares as [Share, ...Share[]]
  if (!itself.known?.dairy) return shares
  const { composition } = itself.known
  const by = Math.max(0, fatG - sumOf(rest, ({ composition: { fat } }) => fat)) / Math.max(0.1, (composition.fat * itself.grams) / 100)
  return [{ ...itself, known: { ...itself.known, composition: { ...composition, ...Object.fromEntries(IN_MILK_FAT.map((key) => [key, composition[key] * by])) } } }, ...rest]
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
  return weightOf(dry.filter(({ known }) => (known!.most ?? 100) < PINCH)) > LEAST_SEASONING * weightOf(dry)
}

/** Dry grain has some 350 kcal in 100 g. What has less than this has taken up water, so the rice and the pasta in it were boiled. */
const MOIST_KCAL = 250
/** Puffed, flaked or baked: the rice and the groats in it never are. */
const NEVER_BOILED = /wafl|wafel|chrup|krazk|dmuch|prepar|ekspand|popcorn|platk|musl|granol|crunch|baton|pieczyw|chleb|krakers/
/**
 * How much refined grain in 100 g costs points. White rice, light groats and pasta that go into the
 * pot lose none here, by themselves or in a dish. This is ours: the authors take as many for them as
 * for white bread. Large studies of people found white rice neither good nor bad for the heart and
 * for how long they lived (content/food-score-sources.ts), and that is what no points say. Flour in
 * bread and cakes, puffed grain and breakfast cereals lose them as they do in the paper.
 */
function refinedIn(shares: Share[], { plain, itself, kcal, processing }: { plain: string, itself: Known | null, kcal: number, processing: Processing }): number {
  // Of pasta the list says flour.
  if (itself?.boiled && processing < 4) return 0
  const goesInThePot = kcal < MOIST_KCAL || (processing < 4 && !NEVER_BOILED.test(plain))
  return sumOf(shares, ({ groups, boiled }) => (goesInThePot && boiled ? 0 : (groups.refinedGrain ?? 0)))
}

/** null when nothing in the list is known. */
export function examine({ name, ingredients, per100 }: Described): Examined | null {
  const plain = normaliseText(name)
  let itself = knownAs(plain)
  let list: ListedIngredient[] = ingredients === null ? [] : readIngredients(ingredients)
  let guess = sharesOf(list)
  const alone = (): Share[] => [{ name: plain, grams: 100, known: itself }]
  if (!guess?.some(({ known }) => known !== null)) {
    if (!itself) return null
    guess = null
    list = [{ name: plain, percent: null, parts: [], additive: false }]
  }
  if (per100 && isBoiled(per100, guess ?? alone())) {
    itself = knownAs(boiledName(plain))
    list = list.map((item) => ({ ...item, name: boiledName(item.name) }))
    guess &&= sharesOf(list)
  }
  const label = per100 && isFilledIn(per100, guess ?? alone()) ? ofPowder(per100, guess ?? alone()) : null
  let shares = guess ? (label ? sharesOf(list, label)! : guess) : alone()
  const pressed = pressedOut(plain, itself, guess ?? alone(), label)
  if (pressed) shares = pressed
  // Yoghurt says it is made of milk: what became of it is known better by its name.
  else if (itself?.dairy && shares.every(({ known }) => known === null || known.dairy || (known.most ?? 100) < 5)) shares = alone()
  // So is whether the grain is whole: "mąka orkiszowa pełnoziarnista" is made of "mąka orkiszowa".
  if (itself?.groups.wholeGrain && shares.length === 1 && shares[0]!.known?.groups.refinedGrain) shares = alone()

  if (label && (pressed || shares.length === 1)) shares = asFatAs(label, shares)

  const composition = compositionOf(shares, label)
  const processing = processingOf(list)

  const groups: FoodGroups = Object.fromEntries(GROUP_KEYS.map((key) => [key, sumOf(shares, ({ groups: its }) => its[key] ?? 0)]))
  if (label?.sugarsG != null) groups.addedSugar = Math.min(groups.addedSugar ?? 0, label.sugarsG)
  groups.refinedGrain = refinedIn(shares, { plain, itself, kcal: composition.kcal, processing })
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
    unknown: unknownIn(shares, composition.kcal),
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
