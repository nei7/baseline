/**
 * Dishes for the empty meals of a plan, picked from recipes without any model. Of all the ways it
 * tries to fill a day it takes the one with the lowest price, in this order of what weighs most: the
 * energy the person aims at, the protein, other dishes than on the days before, and the score for health.
 *
 * The weights are ours and rest on no study. Tried on 2026-12-25 on the 47 ready-made recipes, for
 * 1600 to 3500 kcal a day, 7 and 14 days, ten seeds each: a day is 2 % off the energy on average and 7 %
 * at worst, and its protein at worst 7 % under. Without meat the energy is up to 15 % off, and of the
 * protein a day may have only 57 % of a high target: there are too few such dishes to choose from.
 */
import { MEAL_SLOTS, type MealSlot } from '@baseline/shared'

export interface Candidate {
  id: string
  meals: readonly MealSlot[]
  /** One portion. */
  kcal: number
  proteinG: number
  score: number | null
}

export interface DayToFill {
  /** What is in it already, and stays. */
  kcal: number
  proteinG: number
  dishes: readonly string[]
  empty: readonly MealSlot[]
}

export interface Picked {
  meal: MealSlot
  id: string
  portions: number
}

export interface Aim {
  kcal: number
  proteinG: number
}

const PORTIONS = [1, 1.5, 2] as const
/** So close to the energy aimed at there is nothing to gain by coming closer. */
const CLOSE_ENOUGH = 0.03
const PRICE = {
  /** A tenth of the energy off costs as much as two thirds of a dish had on the day before. */
  energy: 30,
  protein: 25,
  /** The same dish twice on one day. */
  twiceADay: 4,
  /** A dish of another day, the less the longer ago. */
  again: 1,
  /** Half a portion more than one. */
  bigger: 0.25,
  /** From the best score to the worst. */
  score: 4,
  /** What a seed can change: enough for other dishes of the same worth to come. */
  chance: 0.8
}
/** A dish nobody could score counts as one in the middle of what people eat. */
const UNSCORED = 40
const STARTS = 6
const MOST_ROUNDS = 8

/** Numbers from 0 to 1 that are the same for the same seed (mulberry32). */
function chances(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

interface Option {
  dish: Candidate
  portions: number
  /** What it costs whatever stands next to it. */
  own: number
}

/** What to put into the empty meals of each day; a meal nothing is known for stays empty. */
export function fillDays(days: readonly DayToFill[], candidates: readonly Candidate[], aim: Aim, seed: number): Picked[][] {
  const chance = chances(seed)
  /** The days a dish is on, those the person filled themselves too. */
  const usedOn = new Map<string, number[]>()
  const use = (id: string, day: number) => usedOn.set(id, [...(usedOn.get(id) ?? []), day])
  days.forEach(({ dishes }, day) => dishes.forEach((id) => use(id, day)))

  return days.map((day, at) => {
    const slots = MEAL_SLOTS.filter((meal) => day.empty.includes(meal)).flatMap((meal) => {
      const options = candidates
        .filter(({ meals }) => meals.includes(meal))
        .flatMap((dish) => {
          const again = (usedOn.get(dish.id) ?? []).reduce((sum, other) => sum + (other === at ? PRICE.twiceADay : PRICE.again * (1 + 2 / Math.abs(other - at))), 0)
          const worth = (PRICE.score * (100 - (dish.score ?? UNSCORED))) / 100
          const luck = PRICE.chance * chance()
          return PORTIONS.map((portions): Option => ({ dish, portions, own: again + worth + luck + (PRICE.bigger * (portions - 1)) / 0.5 }))
        })
      return options.length > 0 ? [{ meal, options }] : []
    })
    if (slots.length === 0) return []

    const priceOf = (picked: readonly Option[]): number => {
      let [kcal, protein, price] = [day.kcal, day.proteinG, 0]
      const names = new Set<string>()
      for (const { dish, portions, own } of picked) {
        kcal += dish.kcal * portions
        protein += dish.proteinG * portions
        price += own + (names.has(dish.id) ? PRICE.twiceADay : 0)
        names.add(dish.id)
      }
      const off = Math.max(0, Math.abs(kcal - aim.kcal) / aim.kcal - CLOSE_ENOUGH)
      const short = aim.proteinG > 0 ? Math.max(0, aim.proteinG - protein) / aim.proteinG : 0
      return price + PRICE.energy * off + PRICE.protein * short
    }

    // From a few beginnings, one meal after another is changed for the better until none can be.
    let best: { picked: Option[], price: number } | null = null
    for (let start = 0; start < STARTS; start++) {
      const picked = slots.map(({ options }) => options[Math.floor(chance() * options.length)]!)
      let price = priceOf(picked)
      for (let round = 0; round < MOST_ROUNDS; round++) {
        const before = price
        slots.forEach(({ options }, slot) => {
          for (const option of options) {
            const kept = picked[slot]!
            picked[slot] = option
            const tried = priceOf(picked)
            if (tried < price) price = tried
            else picked[slot] = kept
          }
        })
        if (price === before) break
      }
      if (!best || price < best.price) best = { picked, price }
    }
    const chosen = best!.picked.map(({ dish, portions }, slot): Picked => ({ meal: slots[slot]!.meal, id: dish.id, portions }))
    chosen.forEach(({ id }) => use(id, at))
    return chosen
  })
}
