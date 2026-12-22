/**
 * How much of each ingredient there is in 100 g of a product. The law has them listed by weight,
 * the most first, and a few with a percentage; the rest is worked out. What the label says 100 g
 * has narrows it down, where there is a label: then the shares are those that come closest to it.
 *
 * It is one problem of least squares under one condition, that nothing is more than what stands
 * before it. Written as the steps between neighbours, that says no step is below zero, and going
 * round the steps one at a time comes to the best answer there is.
 */
import type { ListedIngredient } from '@baseline/shared'
import { type Composition, type Known, knownAs } from './composition'

/** What the label says 100 g has; null where it does not say. */
export interface LabelValues {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  fiberG: number | null
  sugarsG: number | null
  satFatG: number | null
  saltG: number | null
}

export interface Share {
  name: string
  /** Grams in 100 g of the product, as they were weighed out: more than 100 together where water has gone. */
  grams: number
  /** null for what the table of ingredients does not know. */
  known: Known | null
}

interface Item {
  name: string
  /** Share of the whole, when it is printed. */
  percent: number | null
  known: Known | null
  most: number
}

/** An additive without a kind of its own is a trace. */
const ADDITIVE_MOST = 0.5
/** Spices, yeast and the like, together with everything listed after them, are at the very end. */
const isLittle = ({ most }: Item) => most < 5

/** What an ingredient is, looked for by its own name and then by that of the compound it stands in: "palmowy" of "tluszcze roslinne". */
const kindOf = ({ name }: ListedIngredient, within: string): Known | null => knownAs(name) ?? (within === '' ? null : knownAs(`${within} ${name}`))

/** Broken-stick lengths: what the shares are on average when only their order is known. */
const byOrder = (count: number): number[] => {
  const lengths = Array.from({ length: count }, () => 0)
  let sum = 0
  for (let at = count - 1; at >= 0; at--) {
    sum += 1 / (at + 1)
    lengths[at] = sum / count
  }
  return lengths
}

/** A percentage inside a compound: of the product, unless it does not fit there. */
function sharesWithin(parts: ListedIngredient[], whole: number | null): (number | null)[] {
  if (whole === null) return parts.map(() => null)
  const printed = parts.map(({ percent }) => percent)
  // Of the compound when one is more than its place in the order allows as a part of the product.
  const ofCompound = printed.some((percent, at) => percent !== null && percent > whole / (at + 1) + 0.5) || printed.reduce<number>((sum, percent) => sum + (percent ?? 0), 0) > whole
  return printed.map((percent) => (percent === null ? null : ofCompound ? (percent * whole) / 100 : percent))
}

/** The list with its compounds taken apart, each part where the compound stood. */
function flat(list: ListedIngredient[], within = '', whole: number | null = 100): Item[] {
  const shares = within === '' ? list.map(({ percent }) => percent) : sharesWithin(list, whole)
  const items = list.map((item, at): Item[] => {
    const percent = shares[at]!
    const known = kindOf(item, within)
    const parts = item.parts.filter((part) => !part.additive)
    const inside = parts.map((part) => kindOf(part, item.name))
    if (item.additive) {
      // Some sweeteners and gelling agents are a good part of a sweet.
      const bulky = item.parts.map((part) => ({ part, known: knownAs(part.name) })).filter(({ known: its }) => its !== null && its.composition.carbs + its.composition.protein > 50 && (its.most ?? 100) > 5)
      if (bulky.length > 0) return bulky.map(({ part, known: its }) => ({ name: part.name, percent: part.percent ?? percent, known: its, most: its!.most ?? 100 }))
      return [{ name: item.name, percent, known: null, most: ADDITIVE_MOST }]
    }
    // "maka (53 % pszenna, 8 % zytnia)", "nadzienie (…)", "sos (…)": what it is made of says more.
    const several = inside.filter((part) => part !== null).length > 1
    if (parts.length > 0 && inside.some((part) => part !== null) && !known?.whole && (known === null || several)) return flat(parts, item.name, percent)
    return [{ name: item.name, percent, known, most: known ? (known.most ?? 100) : 100 }]
  })
  return items.flat()
}

interface Equation {
  /** Per gram of each ingredient. */
  by: number[]
  is: number
  weight: number
}

/** Values of the label with how far a computed one may be from it without meaning anything. */
const ON_LABEL: [field: keyof LabelValues, from: number, share: number][] = [
  ['proteinG', 0.7, 0.08],
  ['fatG', 0.7, 0.06],
  ['carbsG', 1.2, 0.06],
  ['sugarsG', 1.5, 0.1],
  ['satFatG', 0.7, 0.12],
  ['fiberG', 1.2, 0.2],
  ['saltG', 0.15, 0.1]
]

/** As a label in the European Union would have it: carbohydrate without the fibre, and salt, which is sodium times two and a half. */
export const asOnLabel = ({ kcal, protein, fat, carbs, fibre, sugars, satFat, sodium }: Composition): { [Field in keyof LabelValues]: number } => ({ kcal, proteinG: protein, fatG: fat, carbsG: Math.max(0, carbs - fibre), fiberG: fibre, sugarsG: sugars, satFatG: satFat, saltG: sodium / 400 })

/** Water that leaves the oven or the pan with nobody saying so. */
const LOSS = 8
const ROUNDS = 400
/** All together there are 100 %, and none of them is more than the first. */
const LEAST_FIRST = 70

/** Least squares over steps that are not below zero, one step at a time. */
function solve(count: number, equations: Equation[], start: number[]): number[] {
  // The step at a place is in every share up to that place; the last two are the water that went and came.
  const steps = start.slice()
  const columns = steps.map((_, step) =>
    equations.map(({ by, weight }) => (step >= count ? by[step]! : by.slice(0, step + 1).reduce((sum, value) => sum + value, 0)) * weight)
  )
  const squares = columns.map((column) => column.reduce((sum, value) => sum + value * value, 0))
  const left = equations.map(({ is, weight }, row) => is * weight - columns.reduce((sum, column, step) => sum + column[row]! * steps[step]!, 0))
  for (let round = 0; round < ROUNDS; round++) {
    let moved = 0
    for (let step = 0; step < steps.length; step++) {
      if (squares[step] === 0) continue
      const column = columns[step]!
      let pull = 0
      for (let row = 0; row < left.length; row++) pull += column[row]! * left[row]!
      const next = Math.max(0, steps[step]! + pull / squares[step]!)
      const change = next - steps[step]!
      if (change === 0) continue
      steps[step] = next
      for (let row = 0; row < left.length; row++) left[row]! -= column[row]! * change
      moved = Math.max(moved, Math.abs(change))
    }
    if (moved < 0.005) break
  }
  return steps
}

interface Guess {
  items: Item[]
  /** The most each may be. */
  most: number[]
  /** Whether it is there by the pinch. */
  little: boolean[]
  grams: number[]
}

/** Shares by what is printed and by the order alone; null for an empty list. */
function guessed(list: ListedIngredient[]): Guess | null {
  const items = flat(list)
  // "mleko 2 %", with nothing or hardly anything after it: how fat it is, not how much.
  if (items[0]?.percent != null && items[0].percent * items.length < LEAST_FIRST) items[0].percent = null
  if (items.length === 0) return null

  // What stands after salt or a spice is no more than it.
  const firstLittle = items.findIndex(isLittle)
  const most = items.map((item, at) => Math.min(item.most, firstLittle >= 0 && at > firstLittle && item.percent === null ? Math.max(items[firstLittle]!.most, items[firstLittle]!.percent ?? 0) : 100))
  const little = most.map((limit) => limit < 5)
  const many = Math.max(1, little.filter((one) => !one).length)

  // A first guess: the printed ones, and the rest by order in what they leave.
  const usual = byOrder(many)
  const guess = items.map((item, at) => (item.percent !== null ? item.percent : little[at] ? most[at]! * 0.45 : 0))
  const printed = guess.reduce((sum, value) => sum + value, 0)
  const open = items.map((item, at) => item.percent === null && !little[at])
  const openUsual = items.map((_, at) => (open[at] ? usual[items.slice(0, at).filter((__, before) => !little[before]).length]! : 0))
  const openSum = openUsual.reduce((sum, value) => sum + value, 0)
  const rest = Math.max(openSum > 0 ? 3 : 0, 100 - printed)
  for (const [at, share] of openUsual.entries()) if (open[at]) guess[at] = Math.min(most[at]!, (share / openSum) * rest)
  return { items, most, little, grams: guess }
}

/** Good enough to compare many lists with one another, and much quicker. */
export const roughSharesOf = (list: ListedIngredient[]): Share[] => {
  const { items = [], grams } = guessed(list) ?? {}
  return items.map(({ name, known }, at) => ({ name, known, grams: grams![at]! }))
}

/** The shares of a list; null when it is empty. */
export function sharesOf(list: ListedIngredient[], label: LabelValues | null = null): Share[] | null {
  const first = guessed(list)
  if (!first) return null
  const { items, most, little, grams: guess } = first
  const count = items.length

  const one = (at: number) => Array.from({ length: count + 2 }, (_, other) => (other === at ? 1 : 0))
  const equations: Equation[] = [
    ...items.map((item, at): Equation => ({ by: one(at), is: guess[at]!, weight: item.percent !== null ? 1 / 0.6 : little[at] ? 1 / Math.max(0.15, most[at]! * 0.35) : 1 / Math.max(3, guess[at]! * (label ? 1 : 0.5)) })),
    // Everything together is 100 g and the water that went, with what the ingredients are wetter by than the table has them.
    { by: [...items.map(() => 1), -1, 1], is: 100, weight: 1 / 0.7 },
    { by: one(count), is: LOSS, weight: 1 / (label ? 25 : 4) },
    { by: one(count + 1), is: 0, weight: 1 / (label ? 15 : 1) }
  ]
  if (label) {
    const labels = items.map(({ known }) => known && asOnLabel(known.composition))
    for (const [field, from, share] of ON_LABEL) {
      const is = label[field]
      if (is === null) continue
      // An ingredient nobody knows is taken to be like the whole.
      equations.push({ by: [...labels.map((its) => (its ? its[field] : is) / 100), 0, 0], is, weight: 1 / (from + share * is) })
    }
  }

  const start = guess.map((value, at) => Math.max(0, value - Math.max(0, ...guess.slice(at + 1))))
  const steps = solve(count, equations, [...start, LOSS, 0])
  const grams = items.map((_, at) => steps.slice(at, count).reduce((sum, value) => sum + value, 0))
  return items.map(({ name, known }, at) => ({ name, known, grams: grams[at]! }))
}
