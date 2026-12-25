import { MOST_NAMES, type Price } from '@baseline/shared'

/** What the chains ask for the things somebody wants to buy. They have tens of thousands of prices, so only those are here that were asked for by name. */
export interface SitePrices {
  /** The day and the shops they are for. */
  of: string
  /** What was asked about, the latest at the end. */
  names: readonly string[]
  /** Of each chain and each name the price that counts for it, where there is one. */
  items: readonly Price[]
}

export const NO_SITE_PRICES: SitePrices = { of: '', names: [], items: [] }

/** How many names stay from one day to the next: those of a few lists and of the recipes looked at lately. */
export const MOST_KEPT = 2 * MOST_NAMES

/** What there is still to ask about: what nobody has asked yet, and on another day or with other shops everything again. */
export function namesToAsk({ of, names }: SitePrices, wanted: ReadonlySet<string>, now: string): string[] {
  if (of !== now) return [...names.filter(name => !wanted.has(name)), ...wanted].slice(-Math.max(MOST_KEPT, wanted.size))
  const known = new Set(names)
  return [...wanted].filter(name => !known.has(name))
}

/** The prices with those that came. The ones of another day or of other shops go: the thing may not be sold for them any more. */
export function withPrices(before: SitePrices, now: string, names: readonly string[], came: readonly Price[]): SitePrices {
  const stay = before.of === now ? before : NO_SITE_PRICES
  return { of: now, names: [...stay.names, ...names], items: [...new Map([...stay.items, ...came].map(price => [price.id, price])).values()] }
}
