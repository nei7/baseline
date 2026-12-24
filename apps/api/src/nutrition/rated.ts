/**
 * The score of a food as the app shows it (food-score.ts says what it is). It is counted from the
 * ingredients and the values where they are known. What is the same whoever sells it needs no list:
 * the name says what it is. For the rest without a list there are the scores of products like it
 * (alike.ts), which are further off, so the screen says where a score is from.
 *
 * Tried on 2026-12-21 on products of Biedronka that have both: with estimated values in place of
 * the label the score moved by 2 points in the middle, and stayed in its band for 90 in 100.
 */
import { type FoodScore, type OfferUnit, type ScoreBasis, type ScoreReason } from '@baseline/shared'
import { type Wanted, scoreLike } from './alike'
import { ofFactories } from './food-processing'
import { type CountedScore, MIN_KCAL } from './food-score'
import { isBySpoon, isNotRated, plainFood } from './plain-food'
import { listedProducts } from './product-catalog'
import { type Examined, examine } from './product-rating'

/** Fewer points than this are not worth a word. */
const WORTH_NAMING = 2
const MOST_NAMED = 3

/** Of things that each give or take points: those that raise the most and those that lower the most, the strongest first. */
export function strongest<Thing>(points: readonly (readonly [Thing, number])[]): { raises: Thing[], lowers: Thing[] } {
  const named = (sign: 1 | -1): Thing[] =>
    points
      .filter(([, given]) => given * sign >= WORTH_NAMING)
      .toSorted(([, a], [, b]) => (b - a) * sign)
      .slice(0, MOST_NAMED)
      .map(([thing]) => thing)
  return { raises: named(1), lowers: named(-1) }
}

/** A counted score as it is shown. */
export const shown = ({ value, points }: CountedScore, industrial: string[], basis: ScoreBasis): FoodScore => ({ value, ...strongest(Object.entries(points) as [ScoreReason, number][]), industrial, basis })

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
  /** How much of it there is, where that is known: ham in a small pack is not meat to be cooked. */
  amount?: number | null
  unit?: OfferUnit | null
}

/** What tells what is in a product: its own list, a table where its name says what it is, or nothing but products like it. */
export type Grounds = { from: 'ingredients' | 'table', examined: Examined } | { from: 'alike' }

/** null for what nobody eats by the 100 g, and for what is not for everybody: water, coffee, tea, spices, food for babies. */
export function groundsOf(product: Omit<ToRate, 'estimated'>): Grounds | null {
  if (isNotRated(product) || isBySpoon(product)) return null
  if (product.ingredients !== null) {
    const examined = examine(product)
    if (examined) return { from: 'ingredients', examined }
  } else {
    const plain = plainFood(product)
    if (plain) {
      const examined = examine({ ...product, name: plain.words })
      return examined && { from: 'table', examined }
    }
  }
  if ((product.per100 && product.per100.kcal < MIN_KCAL) || (product.category === 'spices' && product.ingredients === null)) return null
  return { from: 'alike' }
}

/** null for what is not rated, and where too little is known. */
export function scoreOf({ estimated, ...product }: ToRate): FoodScore | null {
  const grounds = groundsOf(product)
  if (!grounds) return null
  if (grounds.from === 'alike') {
    const value = scoreLike(product, estimated, scoreOfListed)
    return value === null ? null : { value, raises: [], lowers: [], industrial: [], basis: 'alike' }
  }
  const { from, examined: { score, processing } } = grounds
  if (!score) return null
  if (from === 'table') return shown(score, [], 'counted')
  return shown(score, processing === 4 ? ofFactories(product.ingredients!) : [], estimated || product.per100 === null ? 'estimated' : 'counted')
}
