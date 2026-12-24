/**
 * How much of each ingredient there is in 100 g of a product. The law has them listed by weight,
 * the most first, and a few with a percentage; the rest is worked out. What the label says 100 g
 * has narrows it down, where there is a label: then the shares are those that come closest to it.
 *
 * It is one problem of least squares under one condition, that nothing is more than what stands
 * before it. Written as the steps between neighbours, that says no step is below zero, and going
 * round the steps one at a time comes to the best answer there is.
 *
 * "sos 46 % (woda, cukier, sól), ryż 39 %": the parts of a compound have an order of their own.
 * The rice is no more than the sauce, and far more than the salt in it.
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
/** A compound whose parts say more than its name. */
interface Compound {
  percent: number | null
  parts: Entry[]
}
type Entry = Item | Compound
const isCompound = (entry: Entry): entry is Compound => 'parts' in entry

/** An additive without a kind of its own is a trace. */
const ADDITIVE_MOST = 0.5
/** Spices, yeast and the like, together with everything listed after them, are at the very end. */
const isLittle = (entry: Entry) => !isCompound(entry) && entry.most < 5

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

/** The list a compound has of its own: its share of the product, when it is printed, and the most that can be. */
interface Within {
  name: string
  whole: number | null
  most: number
}

/**
 * Percentages inside a compound: of the product, unless they do not fit there. Those are of the
 * compound, and say nothing where nobody knows how much of it there is. Of the 99 lists of the
 * shops on 2026-12-24 with such percentages and none for the compound, 81 had them of the product.
 */
function sharesWithin(parts: ListedIngredient[], { whole, most }: Within): (number | null)[] {
  const printed = parts.map(({ percent }) => percent)
  const ofCompound = printed.some((percent, at) => percent !== null && percent > most / (at + 1) + 0.5) || printed.reduce<number>((sum, percent) => sum + (percent ?? 0), 0) > most
  if (!ofCompound) return printed
  return printed.map((percent) => (percent === null || whole === null ? null : (percent * whole) / 100))
}

/** What the list says, and of the compounds that are not known by their name, what they are made of. */
function entriesOf(list: ListedIngredient[], compound: Within | null = null): Entry[] {
  const within = compound?.name ?? ''
  const shares = compound ? sharesWithin(list, compound) : list.map(({ percent }) => percent)
  /** No more than its place in the order allows, nor than what is printed before it. */
  const mostAt = (at: number) => Math.min((compound?.most ?? 100) / (at + 1), ...shares.slice(0, at).filter((percent) => percent !== null))
  return list.flatMap((item, at): Entry[] => {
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
    if (parts.length > 0 && inside.some((part) => part !== null) && !known?.whole && !known?.pressed && (known === null || several)) {
      const made = entriesOf(parts, { name: item.name, whole: percent, most: percent ?? mostAt(at) })
      // The flour of the pasta in a dish is boiled with it.
      return [{ percent, parts: known?.boiled ? made.map((part) => (!isCompound(part) && part.known ? { ...part, known: { ...part.known, boiled: true } } : part)) : made }]
    }
    return [{ name: item.name, percent, known, most: known ? (known.most ?? 100) : 100 }]
  })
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
/** How far the parts of a compound may be, together, from what it is. */
const TIE = 0.6
/** All together there are 100 %, and none of them is more than the first. */
const LEAST_FIRST = 70

/** Least squares over steps that are not below zero, one step at a time. `before` has the places a step counts in. */
function solve(before: readonly number[][], equations: Equation[], start: number[]): number[] {
  const steps = start.slice()
  const columns = before.map((places) => equations.map(({ by, weight }) => places.reduce((sum, place) => sum + by[place]!, 0) * weight))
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

/** A place in the list: an ingredient, or a compound as a whole, which weighs what its parts weigh together. */
interface Place {
  entry: Entry
  /** The compound it stands in. In one list nothing is more than what is before it. */
  within: number | null
  /** The most it may be. */
  most: number
  /** Whether it is there by the pinch. */
  little: boolean
  grams: number
}

/** The shares by what is printed and by the order alone, of a list that has `whole` per cent of the product. */
function guessIn(entries: Entry[], whole: number, within: number | null, into: Place[]): void {
  // What stands after salt or a spice is no more than it.
  const firstLittle = entries.findIndex(isLittle)
  const last = entries[firstLittle] as Item | undefined
  const most = entries.map((entry, at) => Math.min(isCompound(entry) ? 100 : entry.most, last && at > firstLittle && entry.percent === null ? Math.max(last.most, last.percent ?? 0) : 100))
  const little = most.map((limit) => limit < 5)
  const many = Math.max(1, little.filter((one) => !one).length)

  // The printed ones, and the rest by order in what they leave.
  const usual = byOrder(many)
  const grams = entries.map((entry, at) => entry.percent ?? (little[at] ? most[at]! * 0.45 : 0))
  const printed = grams.reduce((sum, value) => sum + value, 0)
  const open = entries.map((entry, at) => entry.percent === null && !little[at])
  const openUsual = entries.map((_, at) => (open[at] ? usual[entries.slice(0, at).filter((__, before) => !little[before]).length]! : 0))
  const openSum = openUsual.reduce((sum, value) => sum + value, 0)
  const rest = Math.max(openSum > 0 ? 0.03 * whole : 0, whole - printed)
  for (const [at, share] of openUsual.entries()) if (open[at]) grams[at] = Math.min(most[at]!, (share / openSum) * rest)

  for (const [at, entry] of entries.entries()) {
    const place = into.push({ entry, within, most: most[at]!, little: little[at]!, grams: grams[at]! }) - 1
    if (isCompound(entry)) guessIn(entry.parts, grams[at]!, place, into)
  }
}

/** Shares by what is printed and by the order alone; null for an empty list. */
function guessed(list: ListedIngredient[]): Place[] | null {
  const entries = entriesOf(list)
  // "mleko 2 %", with nothing or hardly anything after it: how fat it is, not how much.
  if (entries[0]?.percent != null && entries[0].percent * entries.length < LEAST_FIRST) entries[0].percent = null
  if (entries.length === 0) return null
  const places: Place[] = []
  guessIn(entries, 100, null, places)
  return places
}

/** The ingredients with what they weigh; a compound is in it only as its parts. */
const weighed = (places: Place[], grams: number[]): Share[] => places.flatMap(({ entry }, at) => (isCompound(entry) ? [] : [{ name: entry.name, known: entry.known, grams: grams[at]! }]))

/** Good enough to compare many lists with one another, and much quicker. */
export function roughSharesOf(list: ListedIngredient[]): Share[] {
  const places = guessed(list) ?? []
  return weighed(places, places.map(({ grams }) => grams))
}

/** The shares of a list; null when it is empty. */
export function sharesOf(list: ListedIngredient[], label: LabelValues | null = null): Share[] | null {
  const places = guessed(list)
  if (!places) return null
  const count = places.length

  /** Per gram of what is at each place, then of the water that went and of the water that came. */
  const across = (by: (place: Place, at: number) => number, went = 0, came = 0) => [...places.map(by), went, came]
  const equations: Equation[] = [
    ...places.flatMap(({ entry, most, little, grams }, at): Equation[] => {
      const by = across((_, other) => (other === at ? 1 : 0))
      if (entry.percent !== null) return [{ by, is: grams, weight: 1 / 0.6 }]
      return isCompound(entry) ? [] : [{ by, is: grams, weight: little ? 1 / Math.max(0.15, most * 0.35) : 1 / Math.max(3, grams * (label ? 1 : 0.5)) }]
    }),
    ...places.flatMap(({ entry }, at): Equation[] => (isCompound(entry) ? [{ by: across(({ within }, other) => (other === at ? -1 : within === at ? 1 : 0)), is: 0, weight: 1 / TIE }] : [])),
    // Everything together is 100 g and the water that went, with what the ingredients are wetter by than the table has them.
    { by: across(({ entry }) => (isCompound(entry) ? 0 : 1), -1, 1), is: 100, weight: 1 / 0.7 },
    { by: across(() => 0, 1), is: LOSS, weight: 1 / (label ? 25 : 4) },
    { by: across(() => 0, 0, 1), is: 0, weight: 1 / (label ? 15 : 1) }
  ]
  if (label) {
    const labels = places.map(({ entry }) => (isCompound(entry) || !entry.known ? null : asOnLabel(entry.known.composition)))
    for (const [field, from, share] of ON_LABEL) {
      const is = label[field]
      if (is === null) continue
      // An ingredient nobody knows is taken to be like the whole.
      equations.push({ by: across(({ entry }, at) => (isCompound(entry) ? 0 : (labels[at]?.[field] ?? is) / 100)), is, weight: 1 / (from + share * is) })
    }
  }

  // The step at a place is in every share up to it in the same list; the last two are the water that went and came.
  const upTo = places.map(({ within }, at) => places.flatMap((other, place) => (place <= at && other.within === within ? [place] : [])))
  const start = places.map(({ grams }, at) => Math.max(0, grams - Math.max(0, ...places.flatMap((other, place) => (place > at && other.within === places[at]!.within ? [other.grams] : [])))))
  const steps = solve([...upTo, [count], [count + 1]], equations, [...start, LOSS, 0])
  const grams = places.map(() => 0)
  for (const [step, among] of upTo.entries()) for (const place of among) grams[place]! += steps[step]!
  return weighed(places, grams)
}
