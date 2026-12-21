/**
 * The score of a food as the app shows it (food-score.ts says what it is). It is counted from the
 * ingredients and the values where they are known. What is the same whoever sells it needs no list:
 * the name says what it is. For the rest without a list there are the scores of products like it
 * (alike.ts), which are further off, so the screen says where a score is from.
 *
 * Tried on 2026-12-21 on products of Biedronka that have both: with estimated values in place of
 * the label the score moved by 2 points in the middle, and stayed in its band for 90 in 100.
 */
import { type FoodScore, type ScoreBasis, type ScoreReason, normaliseText } from '@baseline/shared'
import { type Wanted, scoreLike } from './alike'
import { type CountedScore, MIN_KCAL } from './food-score'
import { isNotRated, plainFood } from './plain-food'
import { listedProducts } from './product-catalog'
import { examine } from './product-rating'

/** Coffee, tea and stock cubes: 100 g of them as they are sold is nothing anybody eats, and the names alike are of the drink as often as of the leaves. */
export const BY_THE_SPOON = /(^| )(kaw[ay]|herbat[ay]|herbatk[ai]|yerba|napar|bulion|kostk[ai] rosol\S*)( |$)/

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
function scoreOfListed({ barcode, ...product }: Omit<Wanted, 'category'> & { barcode: string }): number | null {
  const of = listedProducts()
  if (rated?.of !== of) rated = { of, scores: new Map() }
  const before = rated.scores.get(barcode)
  if (before !== undefined) return before
  const score = isNotRated({ name: product.name, brand: null }) ? null : (examine(product)?.score?.value ?? null)
  rated.scores.set(barcode, score)
  return score
}

export interface ToRate extends Wanted {
  /** Nobody has written the values down: they come from products like it. */
  estimated: boolean
}

/** null for what is not rated: water, coffee, tea, spices, food for babies. And where too little is known. */
export function scoreOf({ estimated, ...product }: ToRate): FoodScore | null {
  if (isNotRated(product)) return null
  if (product.ingredients !== null) {
    const examined = examine(product)
    if (examined) return examined.score && shown(examined.score, asPrinted(examined.industrial, product.ingredients), estimated || product.per100 === null ? 'estimated' : 'counted')
  } else {
    const plain = plainFood(product)
    if (plain) {
      const score = examine({ ...product, name: plain.words })?.score
      return score ? shown(score, [], 'counted') : null
    }
  }
  if ((product.per100 && product.per100.kcal < MIN_KCAL) || BY_THE_SPOON.test(normaliseText(product.name)) || (product.category === 'spices' && product.ingredients === null)) return null
  const value = scoreLike(product, estimated, scoreOfListed)
  return value === null ? null : { value, raises: [], lowers: [], industrial: [], basis: 'alike' }
}
