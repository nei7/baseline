/**
 * Products like one of which something is not known, among those of Open Food Facts that have
 * their values and mostly their ingredients there. Like it means made of the same things in about
 * the same shares, and called by the same words. What their labels say, the most alike counting
 * the most, is the estimate, and how far they are from each other tells how much it is worth.
 *
 * Tried on 2026-12-22 on 395 products of the shops whose page has both the values and the
 * ingredients, without the products that have just the same values: the energy was off by 6 % in
 * the middle, and by less than 20 % for 80 in 100. By the name alone it was the same 6 %, and 78
 * in 100 of 431 products. Counted from the ingredients alone it was off by 21 %, and by less than
 * 20 % for 49 in 100.
 *
 * Their scores are the estimate of a score too, for a product whose ingredients nobody says
 * (food-score.ts). Tried on 679 products, half of them of Biedronka: from those with nearly the
 * same values it was off by 4 points in the middle and by 9 on average, and in the right band for
 * 80 in 100. Without the values, from those called alike, by 4 and by 9, and for 83 in 100 of the
 * 318 products of the shops it was tried on.
 */
import { type ListedIngredient, nameStems, normaliseText, readIngredients } from '@baseline/shared'
import { isAsServed } from './as-served'
import { type LabelValues, type Share, roughSharesOf } from './ingredient-shares'
import { canHave, isMade, isStaple } from './plain-food'
import { type ProductRow, alikeInWords, amountOf, ingredientsUnder, listedProducts, productOf, similarProducts } from './product-catalog'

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
function exactly(list: ListedIngredient[]): string | null {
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

/** One of Open Food Facts, as whoever asks about it gets it. */
type Listed = Omit<Wanted, 'category'> & { barcode: string }
const asListed = ({ row: [barcode, name, brand, , kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG], list }: Like): Listed => ({ barcode, name, brand, ingredients: list, per100: { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG } })

type Rate = (product: Listed) => number | null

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

let said: { of: Recipe[], values: Float64Array } | null = null
/** What the labels of all the recipes say, one after another in the order of STEPS; NaN where they do not. In one row, for all of it is gone through for every product. */
function saidBy(all: Recipe[]): Float64Array {
  if (said?.of !== all) said = { of: all, values: Float64Array.from(all.flatMap(({ row }) => STEPS.map(([at]) => (row[at] as number | null) ?? NaN))) }
  return said.values
}

/** How far each recipe is from these values, in steps. */
function distances(per100: LabelValues, all: Recipe[]): Float64Array {
  const values = saidBy(all)
  const far = new Float64Array(all.length)
  for (const [nth, [, field, step]] of STEPS.entries()) {
    const mine = per100[field] ?? NaN
    for (let at = 0; at < far.length; at++) {
      const apart = Math.abs(mine - values[at * STEPS.length + nth]!) / step
      far[at]! += Number.isNaN(apart) ? NOT_SAID : apart
    }
  }
  return far
}

const mostFirst = (found: Like[]): Like[] => found.sort((a, b) => b.weight - a.weight || a.row[0].localeCompare(b.row[0]))

const allWordsOf = ({ name, what = '', brand }: Pick<Wanted, 'name' | 'what' | 'brand'>) => nameStems(`${brand ?? ''} ${name} ${what}`)

/** So many of the nearest are looked at closer. */
const NEAREST = 200

/** Those with a list whose 100 g have about the same, called alike or not, the most alike first. */
function alikeInValues(product: Wanted, per100: LabelValues): Like[] {
  const words = allWordsOf(product)
  const { all } = allRecipes()
  const far = distances(per100, all)
  // Sorting only the numbers takes a tenth of the time: thousands of recipes, for each of thousands of products.
  const furthest = far.toSorted()[NEAREST - 1] ?? Infinity
  const near = all.flatMap((recipe, at) => (far[at]! <= furthest ? [{ recipe, far: far[at]! }] : []))
  return mostFirst(
    near
      .sort((a, b) => a.far - b.far)
      .slice(0, NEAREST)
      .map(({ recipe: { row, list, words: its }, far }) => ({ row, list, weight: Math.exp(-far) * weightOf(1, alikeInWords(words, its)) }))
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

/** More energy than this in 100 ml is no drink yet: a syrup, cocoa, or the oil of the coconuts whose water one looks for. */
const MOST_IN_A_DRINK = 120
const NOT_A_DRINK_YET = /syrop|koncentrat|proszk|granul|rozpuszcz|instant|^kakao|do picia/

/**
 * What comes after such a word is only in it or goes with it: "Pomidory siekane z bazylią" are
 * tomatoes, and pesto is nothing like them. Tried on 2026-12-22 on 431 products of the shops whose
 * page has the values, by the name alone and without the same products: where one word at least has
 * to be of what the thing is, the energy was within 20 % for 78 in 100 instead of 77, protein, fat
 * and carbohydrate were off by 2.5 g instead of 2.7, and the scores by 4 points instead of 5. The
 * first word alone, or asking the same of the other product, was no better.
 */
const WITH = /\s(?:z|ze|w|we|o|na|do|dla|bez|po)\s/iu
/**
 * A word that more makers than this have in the names of their products is not the name of a line
 * of one of them. Of 417 offers on 2026-12-22 such names changed 15: "Baton Kit Kat Chunky" from
 * 420 kcal to 507, which is what the pack says, and "Jogurt Fantasia" from 61 to 158.
 */
const MOST_MAKERS = 3
/** "Makaron z czerwonej soczewicy 100%" is lentils as much as it is pasta. */
const WHOLLY = /100 ?%/

/** Those made of the same things or, without a list, called by the same words, the most alike first. */
function madeAlike(product: Omit<Wanted, 'per100'>, onlyListed: boolean): Like[] {
  const { all, byThing, byWord } = allRecipes()
  const { name, what = name, brand } = product
  const words = allWordsOf(product)
  const mine = product.ingredients === null ? null : gramsOf(roughSharesOf(readIngredients(product.ingredients)))
  const byList = mine !== null && mine.total >= 1
  const found: Like[] = []
  if (byList) {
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
  const isDrink = product.category === 'beverages' && !NOT_A_DRINK_YET.test(normaliseText(name))
  const mainOf = (words: string) => nameStems(WHOLLY.test(name) ? words : words.split(WITH, 1)[0]!)
  const itself = byList ? [] : [...mainOf(what)]
  // What a leaflet calls "Jogurt Fantasia Danone" its own packs call "Fantasia".
  const line = itself.length === 0 ? [] : [...mainOf(name)].filter((word) => !itself.includes(word) && new Set((byWord.get(word) ?? []).map((at) => normaliseText(all[at]!.row[2] ?? ''))).size <= MOST_MAKERS)
  const isLike = (row: ProductRow) => {
    const [barcode, its, maker, quantity, kcal, proteinG, fatG, carbsG] = row
    if (!asStrong(percent, percentIn(its)) || (isDrink && kcal > MOST_IN_A_DRINK)) return false
    // Ice, whatever shelf it is on, has none.
    if (kcal > 0 && !canHave({ kcal, proteinG, fatG, carbsG }, product)) return false
    // The values of a pudding as it is eaten say nothing of the powder that it is made of. On 2026-12-25 they were behind 360 of 5930 estimates of such things: 49 kcal in 100 g of dry jelly, which has 395.
    if (!isDrink && isAsServed({ name: its, ...(amountOf(quantity) ?? { amount: null, unit: null }), ingredients: ingredientsUnder(barcode) }, { proteinG, fatG, carbsG })) return false
    // A chocolate egg is no egg, and chicken with bulgur is not bulgur.
    if (isMade(product.category) && isStaple(its)) return false
    const others = itself.length > 0 && wordsOf(row)
    if (!others || itself.some((word) => others.has(word))) return true
    // That they are of one maker says nothing: Barilla has pesto and pasta.
    const [theirs, makers] = [nameStems(its), [...nameStems(maker ?? '')]]
    return line.some((word) => theirs.has(word) && !makers.some((own) => word.startsWith(own) || own.startsWith(word)))
  }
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

/** How far they are from one value, in the middle. */
const apartFrom = (value: number, values: Weighed[]) => middle(values.map(([one, weight]): Weighed => [Math.abs(one - value), weight]))

/** Fewer than this say nothing. */
const FEWEST = 3

/** Of products so far apart in energy no estimate is made: of those tried, not half were within 35 %. */
const TOO_FAR_KCAL = 0.4

/** The energy and what it comes from may be this far apart, in kilocalories or as a share of it. Further, they contradict each other. */
const ADDS_UP_KCAL = 15
const ADDS_UP = 0.15
/** Then those with about the energy of the middle one are asked. */
const NEAR = 0.25
/** Energy beyond that of protein, fat, carbohydrate and fibre: next to none, but for sweeteners and alcohol. */
const unexplained = (kcal: number, proteinG: number, fatG: number, carbsG: number, fiberG: number | null) => kcal - (4 * proteinG + 9 * fatG + 4 * carbsG + 2 * (fiberG ?? 0))

/** By its plain words first. Only when those lead nowhere by the whole name, for some things are known by their brand alone: "Merci", "Mentos". */
const byEither = <Product extends Pick<Wanted, 'what'>, Answer>(product: Product, ask: (product: Product) => Answer | null): Answer | null =>
  ask(product) ?? (product.what === undefined ? null : ask({ ...product, what: undefined }))

/**
 * What 100 g of a product has, going by those like it. null when there are too few, or they are
 * nothing like each other. The middle of each number on its own is the best guess, but may come
 * from different products, and then they contradict each other: 121 kcal with 31 g of
 * carbohydrate. In place of those stands the mean of the products in the middle, for means of what
 * adds up add up as well. Tried on the same 431 products: 19 of 372 estimates contradicted
 * themselves, now 3, and they are as near the label as before.
 */
export const valuesLike = (product: Omit<Wanted, 'per100'>): LabelValues | null => byEither(product, middleValues)

function middleValues(product: Omit<Wanted, 'per100'>): LabelValues | null {
  const like = madeAlike(product, false).slice(0, MOST)
  if (like.length < FEWEST) return null
  const of = (at: number): number | null => {
    const values = like.flatMap(({ row, weight }): Weighed[] => (row[at] === null ? [] : [[row[at] as number, weight]]))
    return values.length === 0 ? null : middle(values)
  }
  const kcal = of(4)!
  if (apartFrom(kcal, like.map(({ row, weight }): Weighed => [row[4], weight])) > TOO_FAR_KCAL * Math.max(20, kcal)) return null
  const within = (part: number | null, whole: number) => part && Math.min(part, whole)
  const together = (at: (field: number) => number | null): LabelValues => {
    const [fatG, carbsG] = [at(6)!, at(7)!]
    return { kcal: at(4)!, proteinG: at(5)!, fatG, carbsG, fiberG: at(8), sugarsG: within(at(9), carbsG), satFatG: within(at(10), fatG), saltG: at(11) }
  }
  const middles = together(of)
  const theirs = middle(like.map(({ row, weight }): Weighed => [unexplained(row[4], row[5], row[6], row[7], row[8]), weight]))
  const off = Math.abs(unexplained(kcal, middles.proteinG, middles.fatG, middles.carbsG, middles.fiberG) - theirs)
  if (off <= Math.max(ADDS_UP_KCAL, ADDS_UP * kcal)) return middles
  const near = like.filter(({ row }) => Math.abs(row[4] - kcal) <= NEAR * Math.max(20, kcal))
  return together((at) => {
    const said = near.filter(({ row }) => row[at] !== null)
    return said.length === 0 ? of(at) : said.reduce((sum, { row, weight }) => sum + (row[at] as number) * weight, 0) / said.reduce((sum, { weight }) => sum + weight, 0)
  })
}

/** What those like it say, when they are not further than this from each other. */
function middleScore(like: Like[], rate: Rate, furthest: number): number | null {
  const scores: Weighed[] = []
  for (const one of like) {
    if (scores.length === MOST) break
    const score = rate(asListed(one))
    if (score !== null) scores.push([score, one.weight])
  }
  if (scores.length < FEWEST) return null
  const score = middle(scores)
  return apartFrom(score, scores) > furthest ? null : score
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

/**
 * The most two products alike may differ in a vitamin or a mineral, as a share of it: with the values
 * of the label to go by, and by the name alone. Tried on 2026-12-24 on 485 products with a list and
 * a label, as if they had no list, each amount against the one counted from its own. By the values
 * nine in ten amounts were told, and of those worth a tenth of a day or more 77 in 100 were within a
 * quarter and 91 within a half. By the name alone six in ten were told, 73 and 87 in 100 as near.
 */
const TOO_FAR_APART = 0.3
const TOO_FAR_APART_NAMED = 0.2

/** How much of some things 100 g of a listed product has; those of which too little is known are not there. */
type Holds<Key extends string> = (product: Listed) => Partial<Record<Key, number>> | null

function middleAmounts<Key extends string>(like: Like[], holds: Holds<Key>, little: Record<Key, number>, furthest: number): Partial<Record<Key, number>> | null {
  const held: [Partial<Record<Key, number>>, weight: number][] = []
  for (const one of like) {
    if (held.length === MOST) break
    const its = holds(asListed(one))
    if (its) held.push([its, one.weight])
  }
  const said = (Object.keys(little) as Key[]).flatMap((key): [Key, number][] => {
    const amounts = held.flatMap(([its, weight]): Weighed[] => (its[key] === undefined ? [] : [[its[key], weight]]))
    if (amounts.length < FEWEST) return []
    const amount = middle(amounts)
    return apartFrom(amount, amounts) > furthest * Math.max(amount, little[key]) ? [] : [[key, amount]]
  })
  return said.length === 0 ? null : (Object.fromEntries(said) as Partial<Record<Key, number>>)
}

/**
 * The vitamins and minerals of a product nobody has the list of, going by those like it whose lists
 * are known. `holds` says what one of them has, `little` how much of each is next to nothing: there
 * a difference does not matter. What they do not agree on is not said. null when nothing is.
 */
export const amountsLike = <Key extends string>(product: Wanted, estimated: boolean, holds: Holds<Key>, little: Record<Key, number>): Partial<Record<Key, number>> | null =>
  product.per100 && !estimated
    ? middleAmounts(alikeInValues(product, product.per100), holds, little, TOO_FAR_APART)
    : byEither(product, (one) => middleAmounts(madeAlike(one, true), holds, little, TOO_FAR_APART_NAMED))
