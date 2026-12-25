/**
 * What a shopping list or a recipe costs in the shops a person goes to: from the offers that
 * hold, and otherwise from the last price known in that chain, which is one the person typed in,
 * one from the site of the chain or of who delivers from it, the price before an offer, or one of Open Prices. Pure
 * functions, web only for now, like offers.ts: there is no version in Dart yet.
 *
 * Nothing here is exact. A pack is bought whole, a loose thing is weighed, and a price may be
 * months old: a screen says "about" and where each price comes from.
 */
import type { LocalDate } from '../dates'
import { chainOfShop } from './chains'
import { type OfferLike, type Priced, byPrice, isValidOn, nameFinder, nameStems, offerFinder } from './offers'
import { DELIVERERS, type Deliverer } from './shop-products'
import type { Measure } from './recipes'
import { TAP_WATER } from './shopping'
import { kitchenName } from './recipes'
import { normaliseText } from './text'

/** Where a price outside an offer comes from: the person, the site of the chain, somebody who delivers from its shops, the price before an offer in a leaflet, Open Prices. */
export const PRICE_SOURCES = ['paid', 'site', ...DELIVERERS, 'leaflet', 'open_prices'] as const
export type PriceSource = (typeof PRICE_SOURCES)[number]

/** A price known outside an offer. */
export interface PriceEntry extends Priced {
  chain: string
  /** What it is: as the person wrote it, the plain name of an offer, or the name of a product. */
  name: string
  /** The same in plain words, where the person typed the price in for one product. */
  product?: string | null
  source: PriceSource
  seenOn: LocalDate
  /** The shop of OpenStreetMap it was seen in, for Open Prices. */
  shopId: string | null
  /** Sold by weight: the price is for `amount`, and any weight can be bought. */
  loose: boolean
  /** The price of what the server found for this name, and for no other. */
  askedAs?: string
}

export interface OfferForPrice extends OfferLike {
  id: string
  chain: string
  /** As in the leaflet: "luz" there says it is sold by weight. */
  name: string
}

/** The price a thing has in one chain, and where it comes from. */
export type FoundPrice =
  | { kind: 'offer', chain: string, offer: OfferForPrice }
  | { kind: 'regular', chain: string, price: PriceEntry, inMyShop: boolean }

type Named = Priced & { name: string, loose?: boolean }
const pricedOf = (found: FoundPrice): Named => (found.kind === 'offer' ? found.offer : found.price)

// ---- what a thing costs -----------------------------------------------------------------------

/** How much of a thing is wanted: grams, a measure ("3 pieces"), both or neither. */
export interface Need {
  grams: number | null
  measure: Measure | null
}

export interface Cost {
  /** In grosze. */
  gr: number
  /** The amount wanted and the amount sold could not be compared: one pack is counted. */
  approx: boolean
}

/** Sold by weight, by the name in the leaflet or on the label: "Marchew luz", "Jabłka na wagę". */
export const soldLoose = (name: string): boolean => /\bluz(?:em)?\b|\bna wage\b/.test(normaliseText(name))

const isLoose = ({ name, loose }: Named): boolean => loose === true || soldLoose(name)

const PACK_MEASURES = new Set(['pack', 'can'])

/**
 * What the wanted amount costs at a price when it is bought: whole packs, or the weight of a thing
 * sold loose. Without an amount it is one pack.
 */
export function packCost(need: Need, priced: Named): Cost | null {
  const { priceGr, amount, unit } = priced
  if (priceGr === null) return null
  const wanted = need.grams !== null || need.measure !== null
  const one = { gr: priceGr, approx: wanted }
  if (amount === null || unit === null || amount <= 0) return one
  if (unit === 'piece') {
    if (need.measure?.unit !== 'piece') return one
    return { gr: Math.ceil(need.measure.count / amount - 1e-9) * priceGr, approx: false }
  }
  if (need.measure && PACK_MEASURES.has(need.measure.unit)) return { gr: Math.ceil(need.measure.count - 1e-9) * priceGr, approx: false }
  if (need.grams === null) return { gr: priceGr, approx: wanted || isLoose(priced) }
  if (isLoose(priced)) return { gr: Math.round((need.grams / amount) * priceGr), approx: false }
  return { gr: Math.ceil(need.grams / amount - 1e-9) * priceGr, approx: false }
}

/** What the part of a thing that goes into a dish costs: by weight, or by the piece. null when the two cannot be compared. */
export function shareCost(need: Need, priced: Priced): number | null {
  const { priceGr, amount, unit } = priced
  if (priceGr === null || amount === null || unit === null || amount <= 0) return null
  if (unit === 'piece') return need.measure?.unit === 'piece' ? (need.measure.count / amount) * priceGr : null
  return need.grams === null ? null : (need.grams / amount) * priceGr
}

// ---- where a price comes from -----------------------------------------------------------------

const RANK: Record<Exclude<PriceSource, Deliverer>, number> = { paid: 0, site: 1, leaflet: 3, open_prices: 4 }
const isDeliverer = (source: PriceSource): source is Deliverer => (DELIVERERS as readonly string[]).includes(source)
const rankOf = (source: PriceSource): number => (isDeliverer(source) ? 2 : RANK[source])

type NamedPrice = Pick<PriceEntry, 'name' | 'product' | 'source' | 'seenOn' | 'shopId' | 'priceGr' | 'amount' | 'unit'>
const namesOf = ({ name, product }: Pick<PriceEntry, 'name' | 'product'>): string[] => (product ? [name, product] : [name])

/** How many words one of two names has that the other one does not. */
function wordsApart(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  const both = [...a].filter((word) => b.has(word)).length
  return a.size + b.size - 2 * both
}

const sharesIn = (name: string): number[] => [...name.matchAll(/(\d+(?:[.,]\d+)?)\s*%/g)].map(([, share]) => Number(share!.replace(',', '.')))
/** Cream of 18% is asked for: 0 for that one, 1 for what says no share, and 2 for cream of 12%. */
function shareApart(wanted: readonly number[], name: string): number {
  const its = sharesIn(name)
  return wanted.length === 0 || wanted.some((share) => its.includes(share)) ? 0 : its.length === 0 ? 1 : 2
}

/**
 * Of the prices of things a name may mean, the one that counts comes first: one under just this name, its own or
 * the plain one, before those of things like it; where the name says how much fat, one with as much; then the newest; on
 * the same day one the person paid, then the site of the chain, then whoever delivers, then the price before an offer, then
 * Open Prices, of the person's own shop first. A site has the prices of a hundred kinds of butter on one day: of these the
 * one with the plainest name counts, and then the cheapest.
 */
export function byStanding(name: string, myShops: ReadonlySet<string> = new Set()): (a: NamedPrice, b: NamedPrice) => number {
  const plain = normaliseText(name)
  const [wanted, shares] = [nameStems(kitchenName(name)), sharesIn(name)]
  const other = (price: NamedPrice) => (namesOf(price).some((its) => normaliseText(its) === plain) ? 0 : 1)
  const mine = ({ shopId }: NamedPrice) => (shopId !== null && myShops.has(shopId) ? 0 : 1)
  const share = (price: NamedPrice) => Math.min(...namesOf(price).map((its) => shareApart(shares, its)))
  const apart = (price: NamedPrice) => Math.min(...namesOf(price).map((its) => wordsApart(wanted, nameStems(its))))
  return (a, b) => other(a) - other(b) || share(a) - share(b) || b.seenOn.localeCompare(a.seenOn) || rankOf(a.source) - rankOf(b.source) || mine(a) - mine(b) || apart(a) - apart(b) || byPrice(a, b)
}

/** Looks up the price of a thing in a chain. An offer that holds on the day comes first, the cheapest of them, and otherwise the first of the prices known in the chain (byStanding). */
export function priceFinder(offers: readonly OfferForPrice[], prices: readonly PriceEntry[], date: LocalDate, myShops: ReadonlySet<string> = new Set()): (name: string, chain: string) => FoundPrice | null {
  // On the map a shop is "Carrefour Express", and what it sells is noted under "Carrefour".
  const chainKey = (chain: string) => normaliseText(chainOfShop(chain))
  const askedKey = (chain: string, name: string) => `${chainKey(chain)} | ${normaliseText(name)}`
  const offersIn = new Map<string, (name: string) => OfferForPrice[]>()
  const pricesIn = new Map<string, (name: string) => PriceEntry[]>()
  const pricesOf = new Map<string, PriceEntry[]>()
  const group = <Item extends { chain: string }>(items: readonly Item[]) => {
    const groups = new Map<string, Item[]>()
    for (const item of items) groups.set(chainKey(item.chain), [...(groups.get(chainKey(item.chain)) ?? []), item])
    return groups
  }
  for (const [chain, list] of group(offers.filter((offer) => isValidOn(offer, date) && offer.priceGr !== null))) offersIn.set(chain, offerFinder(list))
  for (const price of prices) if (price.askedAs !== undefined) pricesOf.set(askedKey(price.chain, price.askedAs), [...(pricesOf.get(askedKey(price.chain, price.askedAs)) ?? []), price])
  for (const [chain, list] of group(prices.filter((price) => price.priceGr !== null && price.askedAs === undefined))) {
    const find = nameFinder(list.flatMap((price) => namesOf(price).map((name) => ({ name, price }))), ({ name }) => name)
    pricesIn.set(chain, (name) => [...new Set(find(name).map(({ price }) => price))])
  }

  return (name, chain) => {
    if (name === TAP_WATER) return null
    const wanted = kitchenName(name)
    const key = chainKey(chain)
    const offer = offersIn.get(key)?.(wanted)[0]
    if (offer) return { kind: 'offer', chain, offer }
    const [price] = [...(pricesIn.get(key)?.(wanted) ?? []), ...(pricesOf.get(askedKey(chain, name)) ?? [])].sort(byStanding(name, myShops))
    return price ? { kind: 'regular', chain, price, inMyShop: price.shopId !== null && myShops.has(price.shopId) } : null
  }
}

// ---- a list in a few shops --------------------------------------------------------------------

export interface ListItem extends Need {
  id: string
  name: string
}

export interface ItemCost extends Cost {
  found: FoundPrice
}

export interface ChainCost {
  chain: string
  gr: number
  /** Ids of the items with a price there. */
  priced: string[]
  approx: boolean
}

type Finder = (name: string, chain: string) => FoundPrice | null

function costIn(item: ListItem, chain: string, find: Finder): ItemCost | null {
  const found = find(item.name, chain)
  if (!found) return null
  const cost = packCost(item, pricedOf(found))
  return cost && { ...cost, found }
}

/** What the list costs in each chain: only the items it has a price for, which differ from chain to chain. */
export function listCosts(items: readonly ListItem[], chains: readonly string[], find: Finder): ChainCost[] {
  return chains.map((chain) => {
    const costs = items.map((item) => ({ item, cost: costIn(item, chain, find) })).filter(({ cost }) => cost !== null)
    return {
      chain,
      gr: costs.reduce((sum, { cost }) => sum + cost!.gr, 0),
      priced: costs.map(({ item }) => item.id),
      approx: costs.some(({ cost }) => cost!.approx)
    }
  })
}

export interface Split {
  gr: number
  /** Where each item is cheapest, by its id. */
  items: Map<string, ItemCost>
  /** The chains that have something to buy, the most first. */
  chains: ChainCost[]
  /** Ids of the items no chain has a price for. */
  missing: string[]
}

/** Every item where it costs least. An item with the same price in two chains goes to the one that has more of the list already. */
export function cheapestSplit(items: readonly ListItem[], chains: readonly string[], find: Finder): Split {
  const options = items.map((item) => ({ item, costs: chains.map((chain) => costIn(item, chain, find)).filter((cost): cost is ItemCost => cost !== null) }))
  const reach = new Map(chains.map((chain) => [chain, options.filter(({ costs }) => costs.some(({ found }) => found.chain === chain)).length]))
  const chosen = new Map<string, ItemCost>()
  const missing: string[] = []
  for (const { item, costs } of options) {
    const best = costs.sort((a, b) => a.gr - b.gr || reach.get(b.found.chain)! - reach.get(a.found.chain)!)[0]
    if (best) chosen.set(item.id, best)
    else missing.push(item.id)
  }
  const byChain = chains
    .map((chain) => {
      const here = [...chosen].filter(([, cost]) => cost.found.chain === chain)
      return { chain, gr: here.reduce((sum, [, cost]) => sum + cost.gr, 0), priced: here.map(([id]) => id), approx: here.some(([, cost]) => cost.approx) }
    })
    .filter(({ priced }) => priced.length > 0)
    .sort((a, b) => b.priced.length - a.priced.length || a.chain.localeCompare(b.chain, 'pl'))
  return { gr: byChain.reduce((sum, { gr }) => sum + gr, 0), items: chosen, chains: byChain, missing }
}

// ---- a recipe ---------------------------------------------------------------------------------

export interface RecipeCost {
  /** In grosze, of what goes into the dish. */
  gr: number
  perServingGr: number
  /** Ingredients with a price, of those that are bought. */
  priced: number
  bought: number
  /** Of the priced ones, those whose price is an offer. */
  onOffer: number
}

/** What the ingredients that go into a dish cost, each at its lowest price in the chains. Tap water is not bought. */
export function recipeCost(ingredients: readonly (Need & { name: string })[], servings: number, chains: readonly string[], find: Finder): RecipeCost {
  const bought = ingredients.filter(({ name }) => name !== TAP_WATER)
  let gr = 0
  let priced = 0
  let onOffer = 0
  for (const ingredient of bought) {
    const costs = chains
      .map((chain) => find(ingredient.name, chain))
      .filter((found): found is FoundPrice => found !== null)
      .map((found) => ({ found, gr: shareCost(ingredient, pricedOf(found)) }))
      .filter((cost): cost is { found: FoundPrice, gr: number } => cost.gr !== null)
      .sort((a, b) => a.gr - b.gr)
    const best = costs[0]
    if (!best) continue
    gr += best.gr
    priced += 1
    if (best.found.kind === 'offer') onOffer += 1
  }
  return { gr: Math.round(gr), perServingGr: Math.round(gr / Math.max(1, servings)), priced, bought: bought.length, onOffer }
}
