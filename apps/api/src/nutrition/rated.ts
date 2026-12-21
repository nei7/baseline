/**
 * The score of a food as the app shows it (food-score.ts says what it is). It is counted from the
 * ingredients and the values where they are known. What is the same whoever sells it needs no list:
 * the name says what it is. For the rest without a list there are the scores of products like it
 * (alike.ts), which are further off, so the screen says where a score is from.
 *
 * Tried on 2026-12-21 on products of Biedronka that have both: with estimated values in place of
 * the label the score moved by 2 points in the middle, and stayed in its band for 90 in 100.
 */
import { type FoodCategory, type FoodScore, type ScoreBasis, type ScoreReason, normaliseText } from '@baseline/shared'
import { type Wanted, scoreLike } from './alike'
import { type Known, knownAs } from './composition'
import { type CountedScore, MIN_KCAL } from './food-score'
import { readIngredients } from './ingredient-list'
import { listedProducts } from './product-catalog'
import { examine } from './product-rating'

/** Food for babies has needs of its own, and what is taken by the dose is a medicine: the method leaves both out. */
const NOT_RATED = /gerber|\bhipp|bobovita|bebiko|bebilon|enfamil|\bnan (optipro|pro)|(dla|po) (niemowl|dzieci|\d+ ?(mies|m\b))|mleko (modyfik|poczatk|nastepn)|suplement|kapsulk|\d ?mg( |$)/

/** Coffee, tea and stock cubes: 100 g of them as they are sold is nothing anybody eats, and the names alike are of the drink as often as of the leaves. */
export const BY_THE_SPOON = /(^| )(kaw[ay]|herbat[ay]|herbatk[ai]|yerba|napar|bulion|kostk[ai] rosol\S*)( |$)/

const FRESH: ReadonlySet<string | null> = new Set<FoodCategory>(['vegetables', 'fruits', 'pork', 'beef', 'poultry', 'lamb_game', 'fish'])
/** Then it is more than its name says. */
const DRESSED = /(^| )(w|we|z|ze|po) |smak|\bsm\b|aromat|lukier|sos|panier|marynow|nadziewan|faszerow|przypraw|smazon|pieczon|grillow|mix( |$)|miesz|zestaw|mini warzyw|salatk(?!ow)|surowk|koktajl|burger|kotlet|kielbas|salami|parowk|kaban|nugget|palusz|krokiet|surimi|carpaccio|tatar|gulasz|pulpet|klops|galaret|pasztet|past[aey]( |$)|wedlin|obiadow/
/** "bez pestek", "z koscia", "w plastrach" change nothing about what it is. */
const AS_IT_IS = /(^| )(bez|z|ze|w) (\S+ )?(pest\S*|kosc\S*|skor\S*|osc\S*|glow\S*|plast\S*|kost[kc]\S*|wolowin\S*|wieprzowin\S*|kurczak\S*|indyk\S*|peczk\S*|doniczc\S*|siatc\S*|lisc\S*|natk\S*|piersi|udzc\S*|lopatk\S*|szynk\S*|karkowk\S*|karpi\S*|dorsz\S*|losos\S*|mintaj\S*|morszczuk\S*|mirun\S*|pstrag\S*|sandacz\S*|tilapi\S*|halibut\S*)/g
/** In a jar or a tin, "565/340g", it lies in something. */
const IN_A_TIN = /\d\/\d/
/** Cuts of meat the shop has put on no shelf. */
const CUT = /^(golonk|karkowk|schab( |$)|lopatk|zeberk|szponder|podgardl|poledwicz|antrykot|rostbef|udzc|udziec|gicz)/
const WATER = /(^| )woda (gaz|niegaz|mineral|zrodl|stolow)(?!.*(smak|\bsm\b|sok|cytryn|limon|malin|truskaw|jabl|miet|kokos|brzoz|witamin|vitamin))/
/** Herbs in a bunch are on the shelf with the dried ones. */
const MOSTLY_WATER = 50

/**
 * Kitchen goods that come down to one thing. Tried on 2026-12-21 on 520 of Open Food Facts that have
 * a list: by the name alone the energy was off by 5 % in the middle, and the score by 2 points.
 */
const STAPLE = /^(maka|makaron|kasza|ryz|platki (owsian\S*|jeczm\S*|zytn\S*|gorsk\S*)|mleko|maslo|olej|oliwa|cukier|miod|jaja|jajka|orzechy|migdaly|pestki|slonecznik|siemie|soczewica|daktyle|twarog)( |$)/
/** Then there is something more in it. */
const WITH_MORE = /(^| )(w|we|z|ze|po|do) |smak|kinder|\bsm\b|sos|truskaw|owoc|malin|jagod|brzoskw|wanil|czekol|czosnk|karmel|wedzon|solon|prazon|salatk|zup|krem|dani|lekk|light|bez|wysokobialk|protein|kakao|\bpitn|roslin|sojow|ryzow|kokos|zageszcz|proszk|pad thai|carbonar|bolo(gn|ns)|ramen|chow|soba|wonton|udon|instant/
const NOTHING_MORE = / z (oliwek|pest\S* \S+|peln\S* \S+|woln\S* \S+|chowu( \S+)?|sciolk\S*|gryki|lnu)/g

export interface PlainFood {
  known: Known
  /** Its name for the table of ingredients. */
  words: string
  /** From the field or the butcher, so no two are quite the same, and a table is as good as any label. */
  fresh: boolean
}

/** The list says no more than the name does. */
function isAllOf({ thing }: Known, ingredients: string): boolean {
  const list = readIngredients(ingredients).filter(({ additive }) => !additive)
  return list.length === 1 && knownAs(list[0]!.name)?.thing === thing
}

/** What a thing is by its name alone, where that is enough: fruit, vegetables, meat, fish, water, flour, milk. null for anything more made than that. */
export function plainFood({ name, category, ingredients }: { name: string, category: string | null, ingredients: string | null }): PlainFood | null {
  const plain = normaliseText(name)
  const as = (words: string, fresh: boolean): PlainFood | null => {
    const known = knownAs(words)
    return known && (ingredients === null || isAllOf(known, ingredients)) ? { known, words, fresh } : null
  }
  if (category === 'beverages') return WATER.test(plain) ? as('woda', false) : null
  if (STAPLE.test(plain)) return WITH_MORE.test(plain.replace(NOTHING_MORE, '')) || NOT_RATED.test(plain) ? null : as(plain, false)
  const isHerb = category === 'spices'
  if (!FRESH.has(category) && !isHerb && !(category === null && CUT.test(plain))) return null
  const isFruit = category === 'fruits' || category === 'vegetables'
  if (DRESSED.test(plain.replace(AS_IT_IS, ' ')) || (isFruit && IN_A_TIN.test(name))) return null
  // In a list of ingredients sweet pepper is the spice, and what is for salads is cheese.
  const food = as(isFruit ? plain.replace(/ (slodk|salatkow|deserow)\S*/g, '') : plain, true)
  return food && isHerb && food.known.composition.water < MOSTLY_WATER ? null : food
}

/** Fewer points than this are not worth a word. */
const WORTH_NAMING = 2
const MOST_NAMED = 3

/** The words of the list as they are printed: they are looked for without Polish signs. */
function asPrinted(names: string[], list: string): string[] {
  const plain = normaliseText(list)
  return names.map((name) => {
    const at = plain.length === list.length ? plain.indexOf(name) : -1
    return (at < 0 ? name : list.slice(at, at + name.length)).toLowerCase()
  })
}

function shown({ value, points }: CountedScore, industrial: string[], basis: ScoreBasis): FoodScore {
  const named = (sign: 1 | -1): ScoreReason[] =>
    (Object.entries(points) as [ScoreReason, number][])
      .filter(([, given]) => given * sign >= WORTH_NAMING)
      .sort(([, a], [, b]) => (b - a) * sign)
      .slice(0, MOST_NAMED)
      .map(([reason]) => reason)
  return { value, raises: named(1), lowers: named(-1), industrial, basis }
}

let rated: { of: Map<string, string>, scores: Map<string, number | null> } | null = null

/** Of a product of Open Food Facts with a list; each is counted once. */
function scoreOfListed({ barcode, ...product }: Wanted & { barcode: string }): number | null {
  const of = listedProducts()
  if (rated?.of !== of) rated = { of, scores: new Map() }
  const before = rated.scores.get(barcode)
  if (before !== undefined) return before
  const score = NOT_RATED.test(normaliseText(product.name)) ? null : (examine(product)?.score?.value ?? null)
  rated.scores.set(barcode, score)
  return score
}

export interface ToRate extends Wanted {
  category: string | null
  /** Nobody has written the values down: they come from products like it. */
  estimated: boolean
}

export const isNotRated = ({ name, brand }: { name: string, brand: string | null }): boolean => NOT_RATED.test(normaliseText(`${brand ?? ''} ${name}`))

/** null for what is not rated: water, coffee, tea, spices, food for babies. And where too little is known. */
export function scoreOf({ category, estimated, ...product }: ToRate): FoodScore | null {
  if (isNotRated(product)) return null
  if (product.ingredients !== null) {
    const examined = examine(product)
    if (examined) return examined.score && shown(examined.score, asPrinted(examined.industrial, product.ingredients), estimated || product.per100 === null ? 'estimated' : 'counted')
  } else {
    const plain = plainFood({ ...product, category })
    if (plain) {
      const score = examine({ ...product, name: plain.words })?.score
      return score ? shown(score, [], 'counted') : null
    }
  }
  if ((product.per100 && product.per100.kcal < MIN_KCAL) || BY_THE_SPOON.test(normaliseText(product.name)) || (category === 'spices' && product.ingredients === null)) return null
  const value = scoreLike(product, estimated, scoreOfListed)
  return value === null ? null : { value, raises: [], lowers: [], industrial: [], basis: 'alike' }
}
