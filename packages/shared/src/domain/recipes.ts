/**
 * Recipes in the kitchen: amounts for another number of portions, names the way a person reads
 * them while cooking, and a pasted text turned into steps. Pure functions, used by the API and
 * by the app.
 */

/** How people measure without a scale. The weight in grams is always there; this is said next to it. */
export const MEASURE_UNITS = ['piece', 'clove', 'slice', 'bread_slice', 'tbsp', 'tsp', 'cup', 'handful', 'pinch', 'bunch', 'can', 'pack'] as const
export type MeasureUnit = (typeof MEASURE_UNITS)[number]

export interface Measure {
  count: number
  unit: MeasureUnit
}

export interface Amount {
  grams: number
  measure: Measure | null
}

const toStep = (value: number, step: number): number => Math.max(step, Math.round(value / step) * step)

/**
 * An amount for more or fewer portions, rounded to what a kitchen scale and a spoon can do:
 * 5 g from 100 g up, 1 g from 10 g up, half a gram below; quarters of a spoon or a piece.
 * The amount of the recipe itself is left exactly as it was written.
 */
export function scaleAmount({ grams, measure }: Amount, factor: number): Amount {
  if (factor === 1) return { grams, measure }
  const scaled = grams * factor
  const count = (measure?.count ?? 0) * factor
  return {
    grams: toStep(scaled, scaled >= 100 ? 5 : scaled >= 10 ? 1 : 0.5),
    measure: measure && { count: toStep(count, count >= 10 ? 1 : 0.25), unit: measure.unit }
  }
}

/**
 * The name of a food on a recipe or a shopping list. The catalogue says which state the numbers
 * are for ("Marchew, surowa"), which nobody needs at the stove or in a shop.
 */
export const kitchenName = (name: string): string => name.replace(/, (?:surow|such|odsączon|obran|śwież)(?:[aeyi])$/u, '')

/** The longest a step may be, and how many a recipe may have. */
export const MAX_STEP_LENGTH = 1000
export const MAX_STEPS = 40

/**
 * Steps out of a text: one per line, without the numbers and bullets they had. A line that only
 * says which step it is ("Krok 2:") is left out. They may be longer than a step can be kept.
 */
export function stepLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(/^krok\s*\d{1,2}\s*[.:)–-]?\s*/iu, '')
        .replace(/^(?:\d{1,2}\s*[.):](?!\d)|[-–—•*·])\s*/u, '')
        .trim()
    )
    .filter((line) => line !== '')
}

/** The steps of a pasted text, each cut to the length a step may have. */
export const splitSteps = (text: string): string[] => stepLines(text).map((line) => line.slice(0, MAX_STEP_LENGTH))
