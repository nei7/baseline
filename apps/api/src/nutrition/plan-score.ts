/**
 * How good a day of eating, or a whole meal plan, is for health, from 1 to 100: the middle of the
 * scores of the foods in it, weighed by the energy each gives.
 *
 * That is how the authors of the score rate a diet, and they do it otherwise than a dish. A dish is a
 * mixture (dish-score.ts); of a diet they take "the energy-weighted mean of the FCS of all unique
 * foods and beverages consumed" (O'Hearn and others 2022, doi:10.1038/s41467-022-34195-8; for the
 * score this app counts, Barrett and others 2024; both read in Europe PMC on 2026-12-25). Counted as a
 * mixture, a plan would score lower for every day it is longer: the additives of all its days would add up.
 *
 * Their adults had 35.5 on average by the first version of the score, and 99.5 in 100 of them less than
 * 70. So the bands of a food ("na co dzień" from 70) say nothing of a diet, and no screen puts them here.
 *
 * Ours, as with a dish: what nobody knows enough of is left out and named, and with less than
 * LEAST_KNOWN of the energy from the rest there is no score.
 */
import type { PlanScore } from '@baseline/shared'
import { LEAST_KNOWN } from './dish-score'

export interface PlanPart {
  foodId: string
  name: string
  kcal: number
  /** null where too little is known of it. */
  score: { value: number, estimated: boolean } | null
}

/** Something that moves the score by less than this is not worth a word. */
const WORTH_NAMING = 0.5
const MOST_NAMED = 3
/** What gives less of the energy than this is left out without a word. */
const NEXT_TO_NOTHING = 0.01

export function planScore(parts: readonly PlanPart[]): PlanScore | null {
  // The same thing on three days is one thing.
  const byFood = new Map<string, PlanPart>()
  for (const part of parts) {
    const before = byFood.get(part.foodId)
    byFood.set(part.foodId, before ? { ...before, kcal: before.kcal + part.kcal } : part)
  }
  const all = [...byFood.values()]
  const total = all.reduce((sum, { kcal }) => sum + kcal, 0)
  const known = all.flatMap(({ name, kcal, score }) => (score ? [{ name, kcal, ...score }] : []))
  const energy = known.reduce((sum, { kcal }) => sum + kcal, 0)
  if (energy <= 0 || energy < LEAST_KNOWN * total) return null

  const exact = known.reduce((sum, { kcal, value }) => sum + kcal * value, 0) / energy
  const effects = known.map(({ name, kcal, value }) => ({ name, by: ((value - exact) * kcal) / energy }))
  const named = (sign: 1 | -1) =>
    effects
      .filter(({ by }) => by * sign >= WORTH_NAMING)
      .toSorted((a, b) => (b.by - a.by) * sign)
      .slice(0, MOST_NAMED)
      .map(({ name }) => name)
  const leftOut = all.filter(({ score, kcal }) => score === null && kcal >= NEXT_TO_NOTHING * total).map(({ name }) => name)
  return { value: Math.round(exact), raisedBy: named(1), loweredBy: named(-1), leftOut, estimated: leftOut.length > 0 || known.some(({ estimated }) => estimated) }
}
