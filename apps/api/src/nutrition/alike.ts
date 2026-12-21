/**
 * Products like one of which something is not known, among those of Open Food Facts that have
 * their values and mostly their ingredients there. Like it means made of the same things in about
 * the same shares, and called by the same words. What their labels say, the most alike counting
 * the most, is the estimate, and how far they are from each other tells how much it is worth.
 *
 * Tried on 2026-12-21 on 346 products of Biedronka whose page has both the values and the
 * ingredients, without the products that have just the same values: the energy was off by 6 % in
 * the middle, and by less than 20 % for 77 in 100. Counted from the ingredients alone it was off by
 * 21 %, and by less than 20 % for 49 in 100.
 *
 * Their scores are the estimate of a score too, for a product whose ingredients nobody says
 * (food-score.ts). Tried on 679 products, half of them of Biedronka: from those with nearly the
 * same values it was off by 4 points in the middle and by 9 on average, and in the right band for
 * 80 in 100. Without the values, from those called alike, by 6 and by 11, and for 76 in 100.
 */
import { nameStems } from '@baseline/shared'
import { type Ingredient, readIngredients } from './ingredient-list'
import { type LabelValues, type Share, roughSharesOf } from './ingredient-shares'
import { isMade, isStaple } from './plain-food'
import { type ProductRow, alikeInWords, listedProducts, productOf, similarProducts } from './product-catalog'

interface Recipe {
  row: ProductRow
  list: string
  words: Set<string>
  /** Grams in 100 g of each thing the table of ingredients knows, by what it is there. */
  grams: Map<string, number>
  total: number
}

interface Recipes {
  /** The lists they were made of. */
  of: Map<string, string>
  all: Recipe[]
  byThing: Map<string, number[]>
  byWord: Map<string, number[]>
  byRecipe: Map<string, number[]>
}

/** Lists shorter than this are the same for many things: "mleko, sól". */
const LEAST_THINGS = 3
/** The same for two lists that say the same, however they are typed. null for one too short to tell. */
function exactly(list: Ingredient[]): string | null {
  const things = list.filter(({ additive }) => !additive)
  return things.length < LEAST_THINGS ? null : things.map(({ name, percent }) => `${name} ${percent ?? ''}`).join('|')
}

const gramsOf = (shares: Share[]): { grams: Map<string, number>, total: number } => {
  const grams = new Map<string, number>()
  let total = 0
  for (const { known, grams: some } of shares) {
    if (!known) continue
    grams.set(known.thing, (grams.get(known.thing) ?? 0) + some)
    total += some
  }
  return { grams, total }
}

const wordsOf = ([, name, brand]: ProductRow) => nameStems(`${brand ?? ''} ${name}`)

let recipes: Recipes | null = null

function* reading(): Generator<undefined, Recipes> {
  const of = listedProducts()
  if (recipes?.of === of) return recipes
  const made: Recipes = { of, all: [], byThing: new Map(), byWord: new Map(), byRecipe: new Map() }
  const note = (map: Map<string, number[]>, key: string, at: number) => {
    const list = map.get(key)
    if (list) list.push(at)
    else map.set(key, [at])
  }
  for (const [barcode, list] of of) {
    const row = productOf(barcode)
    const read = readIngredients(list)
    const { grams, total } = gramsOf(roughSharesOf(read))
    if (row && total >= 1) {
      const words = wordsOf(row)
      const exact = exactly(read)
      if (exact !== null) note(made.byRecipe, exact, made.all.length)
      for (const thing of grams.keys()) note(made.byThing, thing, made.all.length)
      for (const word of words) note(made.byWord, word, made.all.length)
      made.all.push({ row, list, words, grams, total })
    }
    yield
  }
  return (recipes = made)
}

function allRecipes(): Recipes {
  const read = reading()
  for (;;) {
    const { done, value } = read.next()
    if (done) return value
  }
}

/** At most this long at a time, in milliseconds. */
const AT_ONCE = 20

/** Does the work in small parts, so that the server goes on answering in between. */
export async function inParts(work: Iterator<unknown>): Promise<void> {
  for (;;) {
    const until = performance.now() + AT_ONCE
    while (performance.now() < until) if (work.next().done) return
    await new Promise((resolve) => setImmediate(resolve))
  }
}

/** Reads the thousands of lists, which takes a few seconds the first time. Whoever does not wait for it gets the same, all at once. */
export const readRecipes = (): Promise<void> => inParts(reading())

/**
 * The products with just the same ingredients in the same order and with the same percentages,
 * those that also share words of the name before the others. Tried on 2026-12-21 on products of
 * Biedronka whose page has the values: for 93 in 100 the energy was the same within 5 %.
 */
export function sameRecipe(ingredients: string, name: string): ProductRow[] {
  const exact = exactly(readIngredients(ingredients))
  if (exact === null) return []
  const { all, byRecipe } = allRecipes()
  const same = (byRecipe.get(exact) ?? []).map((at) => all[at]!)
  const words = nameStems(name)
  const named = same.filter(({ words: its }) => [...words].some((word) => its.has(word)))
  return (named.length > 0 ? named : same).map(({ row }) => row)
}

// ---- like which ones --------------------------------------------------------------------------

export interface Wanted {
  name: string
  /** What it is in plain words, where the name has the brand in it: without them "Salami Biedronka" would be like the granola of Biedronka. */
  what?: string
  brand: string | null
  category: string | null
  ingredients: string | null
  per100: LabelValues | null
}

interface Like {
  row: ProductRow
  /** null when nobody has written its ingredients down there. */
  list: string | null
  weight: number
}

/** One of Open Food Facts, to be rated. */
type Rate = (product: Omit<Wanted, 'category'> & { barcode: string }) => number | null

/** For one with no list to compare, or compared with one that has none. */
const LIST_UNKNOWN = 0.5
/** Two lists with less in common are of different things. */
const LEAST_COMMON = 0.4
/** Without a list the names have to say enough. */
const LEAST_NAMED = 0.35
/** The most alike that are asked. */
const MOST = 10

const weightOf = (recipe: number, name: number) => recipe ** 3 * (0.3 + name) ** 2

/** What 100 g of two products differ in, in steps that matter. Where one does not say, it is taken to differ a little. */
const STEPS: [at: number, field: keyof LabelValues, step: number][] = [[4, 'kcal', 100], [5, 'proteinG', 5], [6, 'fatG', 8], [8, 'fiberG', 3], [9, 'sugarsG', 10], [10, 'satFatG', 4], [11, 'saltG', 0.7]]
const NOT_SAID = 0.3
const closeness = (per100: LabelValues, row: ProductRow): number =>
  Math.exp(-STEPS.reduce((sum, [at, field, step]) => {
    const [mine, its] = [per100[field], row[at] as number | null]
    return sum + (mine === null || its === null ? NOT_SAID : Math.abs(mine - its) / step)
  }, 0))

const mostFirst = (found: Like[]): Like[] => found.sort((a, b) => b.weight - a.weight || a.row[0].localeCompare(b.row[0]))

const allWordsOf = ({ name, what = '', brand }: Pick<Wanted, 'name' | 'what' | 'brand'>) => nameStems(`${brand ?? ''} ${name} ${what}`)

/** So many of the nearest are looked at closer. */
const NEAREST = 200

/** Those with a list whose 100 g have about the same, called alike or not, the most alike first. */
function alikeInValues(product: Wanted, per100: LabelValues): Like[] {
  const words = allWordsOf(product)
  const near = allRecipes().all.map((recipe) => ({ recipe, close: closeness(per100, recipe.row) }))
  return mostFirst(
    near
      .sort((a, b) => b.close - a.close)
      .slice(0, NEAREST)
      .map(({ recipe: { row, list, words: its }, close }) => ({ row, list, weight: close * weightOf(1, alikeInWords(words, its)) }))
  )
}

/**
 * "Śmietana 12%" is not like the one with 18, though they share every word. Tried on 2026-12-21 on
 * the 12 products of the shops with a percentage in the name and values on their page: by the name
 * alone the energy was off by 2 % in the middle instead of 6. Leaving plain things out for what is
 * made of more changed nothing on 225 such products, and made chicken with bulgur stop being bulgur.
 */
const PERCENT = /(\d+(?:[.,]\d+)?) ?%/
const percentIn = (name: string): number | null => {
  const found = PERCENT.exec(name)?.[1]
  return found === undefined ? null : Number(found.replace(',', '.'))
}
/** Chocolate with 70 % of cocoa still tells about one with 85. */
const SAME_PERCENT = 0.75
const asStrong = (mine: number | null, its: number | null) => mine === null || its === null || Math.min(mine, its) >= SAME_PERCENT * Math.max(mine, its)

/** Those made of the same things or, without a list, called by the same words, the most alike first. */
function madeAlike(product: Omit<Wanted, 'per100'>, onlyListed: boolean): Like[] {
  const { all, byThing, byWord } = allRecipes()
  const { name, what = name, brand } = product
  const words = allWordsOf(product)
  const mine = product.ingredients === null ? null : gramsOf(roughSharesOf(readIngredients(product.ingredients)))
  const found: Like[] = []
  if (mine && mine.total >= 1) {
    const common = new Map<number, number>()
    for (const [thing, grams] of mine.grams) for (const at of byThing.get(thing) ?? []) common.set(at, (common.get(at) ?? 0) + Math.min(grams, all[at]!.grams.get(thing)!))
    for (const [at, grams] of common) {
      const { row, list, words: its, total } = all[at]!
      const recipe = grams / Math.max(mine.total, total)
      if (recipe >= LEAST_COMMON) found.push({ row, list, weight: weightOf(recipe, alikeInWords(words, its)) })
    }
  } else {
    for (const at of new Set([...nameStems(what)].flatMap((word) => byWord.get(word) ?? []))) {
      const { row, list, words: its } = all[at]!
      const named = alikeInWords(words, its)
      if (named >= LEAST_NAMED) found.push({ row, list, weight: weightOf(LIST_UNKNOWN, named) })
    }
  }
  if (!onlyListed) {
    const listed = new Set(found.map(({ row }) => row[0]))
    for (const row of similarProducts({ name: `${brand ?? ''} ${name}`, product: what, amount: null, unit: null }, 16, true)) {
      if (!listed.has(row[0])) found.push({ row, list: null, weight: weightOf(LIST_UNKNOWN, alikeInWords(words, wordsOf(row))) })
    }
  }
  const percent = percentIn(name)
  // A chocolate egg is no egg, and chicken with bulgur is not bulgur.
  const isLike = ([, its]: ProductRow) => asStrong(percent, percentIn(its)) && !(isMade(product.category) && isStaple(its))
  return mostFirst(found.filter(({ row }) => isLike(row)))
}

// ---- what they say ----------------------------------------------------------------------------

type Weighed = [value: number, weight: number]

/** Half of the weight is below it and half above. */
function middle(values: Weighed[]): number {
  const sorted = values.toSorted(([a], [b]) => a - b)
  const half = sorted.reduce((sum, [, weight]) => sum + weight, 0) / 2
  let sum = 0
  for (const [value, weight] of sorted) if ((sum += weight) >= half) return value
  return 0
}

/** Fewer than this say nothing. */
const FEWEST = 3

/** Of products so far apart in energy no estimate is made: of those tried, not half were within 35 %. */
const TOO_FAR_KCAL = 0.4

/** By its plain words first. Only when those lead nowhere by the whole name, for some things are known by their brand alone: "Merci", "Mentos". */
const byEither = <Product extends Pick<Wanted, 'what'>, Answer>(product: Product, ask: (product: Product) => Answer | null): Answer | null =>
  ask(product) ?? (product.what === undefined ? null : ask({ ...product, what: undefined }))

/** What 100 g of a product has, going by those like it. null when there are too few, or they are nothing like each other. */
export const valuesLike = (product: Omit<Wanted, 'per100'>): LabelValues | null => byEither(product, middleValues)

function middleValues(product: Omit<Wanted, 'per100'>): LabelValues | null {
  const like = madeAlike(product, false).slice(0, MOST)
  if (like.length < FEWEST) return null
  const of = (at: number): number | null => {
    const values = like.flatMap(({ row, weight }): Weighed[] => (row[at] === null ? [] : [[row[at] as number, weight]]))
    return values.length === 0 ? null : middle(values)
  }
  const kcal = of(4)!
  const apart = middle(like.map(({ row, weight }): Weighed => [Math.abs(row[4] - kcal), weight]))
  if (apart > TOO_FAR_KCAL * Math.max(20, kcal)) return null
  const [proteinG, fatG, carbsG] = [of(5)!, of(6)!, of(7)!]
  const within = (part: number | null, whole: number) => part && Math.min(part, whole)
  return { kcal, proteinG, fatG, carbsG, fiberG: of(8), sugarsG: within(of(9), carbsG), satFatG: within(of(10), fatG), saltG: of(11) }
}

/** What those like it say, when they are not further than this from each other. */
function middleScore(like: Like[], rate: Rate, furthest: number): number | null {
  const scores: Weighed[] = []
  for (const { row, list, weight } of like) {
    if (scores.length === MOST) break
    const [barcode, name, brand, , kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG] = row
    const score = rate({ barcode, name, brand, ingredients: list, per100: { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG } })
    if (score !== null) scores.push([score, weight])
  }
  if (scores.length < FEWEST) return null
  const score = middle(scores)
  return middle(scores.map(([one, weight]): Weighed => [Math.abs(one - score), weight])) > furthest ? null : score
}

/** Points between products called alike, above which their scores say nothing about one more. */
const TOO_FAR_POINTS = 15
/** The same where even the values are an estimate. */
const TOO_FAR_GUESSED = 5

/**
 * How good a product is for health, going by those like it whose ingredients are known. `rate` gives
 * the score of one of them. `estimated`: its values are what valuesLike made of its name. null when
 * there are too few like it, or they are nothing like each other.
 */
export function scoreLike(product: Wanted, estimated: boolean, rate: Rate): number | null {
  const byValues = (furthest: number) => product.per100 && middleScore(alikeInValues(product, product.per100), rate, furthest)
  if (product.per100 && !estimated) return byValues(Infinity)
  return byEither(product, (one) => middleScore(madeAlike(one, true), rate, TOO_FAR_POINTS)) ?? byValues(TOO_FAR_GUESSED)
}
