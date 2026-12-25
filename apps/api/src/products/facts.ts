/** What is said of a product of a shop, and what it has cost so far. Nothing here reads or writes anything. */
import { type Aisle, type Deliverer, type FoodCategory, type ListedBy, type LocalDate, type OfferUnit, addDays, normaliseText } from '@baseline/shared'

/** Per 100 g, or 100 ml of a drink. */
export interface ShopValues {
  kcal: number
  proteinG: number
  fatG: number
  carbsG: number
  fiberG: number | null
  sugarsG: number | null
  satFatG: number | null
  saltG: number | null
}

/** The chains whose sites are read page by page, for their lists do not say enough (sites.ts), named as in the list of shops. */
export const SHOP_SITES = ['Biedronka', 'Lidl', 'Dino'] as const
export type ShopSite = (typeof SHOP_SITES)[number]

/** What the shop says of a product. */
export interface ProductFacts {
  /** Its number in the shop, at whoever delivers from it, or its barcode: whoever lists it. */
  id: string
  /** Who says that the chain has it. Missing: its own site. */
  listedBy?: Exclude<ListedBy, 'site'>
  /** Of one only Open Food Facts knows of: the day of its last photograph there. */
  photographedOn?: LocalDate
  /** Which shop of the chain it is from, where each has a range and prices of its own: "Warszawa, Bielany". */
  shop?: string
  /** Without the brand, as that is shown next to it. */
  name: string
  brand: string | null
  /** The page of the product, for a person to look at. */
  url: string
  photo: string | null
  category: FoodCategory | null
  aisle: Aisle
  /** What the price is for, or how much is in a pack. */
  amount: number | null
  unit: OfferUnit | null
  /** Sold by weight: a pack has about that much, or the price is for that much. */
  loose: boolean
  barcode: string | null
  /** In grosze, outside an offer, or one that holds only until `priceTo`. */
  priceGr: number | null
  /** The first and the last day of the price, where the site names them, as that of Lidl does. */
  priceFrom?: LocalDate | undefined
  priceTo?: LocalDate | undefined
  per100: ShopValues | null
  /** As the page writes them out. */
  ingredients: string | null
  /** Sold as food for small children, whatever its name says: it is not scored, nor guessed at from food for grown-ups. */
  forChildren?: true
  /** The number of the product on whose page it stands as one of its kinds ("z grzybami"), where it has a number of its own. */
  kindOf?: string
}

/** A price the site had, from the first day it was read to the last. */
export interface SeenPrice extends Pick<ProductFacts, 'amount' | 'unit'> {
  priceGr: number
  from: LocalDate
  to: LocalDate
  /** The site itself named its days, so it is a price for that time only. */
  onOffer?: true
  /** Missing: the site of the chain. */
  by?: Deliverer
}

export interface ShopProduct extends ProductFacts {
  /** As in the list of shops. */
  chain: string
  /** The day its page was read, or the list it stands in; of a price of the site also the day of that. */
  readOn: LocalDate
  /** The day its own page was read, where the lists say almost all of it and the page only what is in it. */
  pageReadOn?: LocalDate
  /** Of a product Glovo has: its number there, and the day of its price, null where the price above is not from there. The barcode above is from there too, where the site has none. */
  glovo?: { id: string, pricedOn: LocalDate | null }
  /** The address of the photograph that is kept here, of the shop or, where that has none, of Open Food Facts; null while there is none. */
  picture: string | null
  /** Its prices so far, the last one last. Missing where there was none. */
  prices?: SeenPrice[]
}

/** A chain in the numbers of its products: "Żabka" is "zabka", and "Delikatesy Centrum" is "delikatesycentrum". */
export const plainChain = (chain: string): string => normaliseText(chain).replace(/[^a-z0-9]/g, '')

/** Biedronka 0000017529 is "biedronka-0000017529". */
export const keyOf = ({ chain, id }: Pick<ShopProduct, 'chain' | 'id'>): string => `${plainChain(chain)}-${id}`

/** Whether a barcode is a number a shop gives its things itself: at another shop it is of something else. */
export const isOwnNumber = (barcode: string): boolean => /^2(?:\d{7}|\d{12})$/.test(barcode)

// ---- what it has cost ---------------------------------------------------------------------------

/** How long a price stays in the history of a product. */
const PRICES_DAYS = 730

type PriceFacts = Pick<ProductFacts, 'priceGr' | 'amount' | 'unit' | 'priceFrom' | 'priceTo'> & Pick<SeenPrice, 'by'>

/** What a page read on a day says of the price: seen on that day or, where it names the days, holding on those. */
const seenOn = ({ priceGr, amount, unit, priceFrom, priceTo, by }: PriceFacts, day: LocalDate): SeenPrice | null =>
  priceGr === null ? null : priceTo === undefined ? { priceGr, amount, unit, from: day, to: day, ...(by && { by }) } : { priceGr, amount, unit, from: priceFrom ?? day, to: priceTo, onOffer: true }

/** The prices the site, or Glovo, had for a product, as far as anybody here knows. A price of Glovo is not from the day the page was read. */
export const sitePrices = (product: ShopProduct): SeenPrice[] => product.prices ?? [product.glovo ? null : seenOn(product, product.readOn)].filter((price) => price !== null)

/** Those not older than anybody would ask about. */
export const keptPrices = (prices: readonly SeenPrice[], today: LocalDate): SeenPrice[] => prices.filter(({ to }) => to > addDays(today, -PRICES_DAYS))

/** The prices of a product after its page was read again: the same price goes on, and another one begins. */
export function pricesWith(before: readonly SeenPrice[], facts: PriceFacts, today: LocalDate): Pick<ShopProduct, 'prices'> {
  const prices = keptPrices(before, today)
  // On offer the site may say only what it costs now, which is no price of the product.
  const next = seenOn(facts, today)
  const last = prices.at(-1)
  if (next && last && last.priceGr === next.priceGr && last.amount === next.amount && last.unit === next.unit && last.by === next.by && last.onOffer === next.onOffer && (!next.onOffer || next.from <= last.to)) prices[prices.length - 1] = { ...last, to: next.to }
  else if (next) prices.push(next)
  return prices.length > 0 ? { prices } : {}
}

/** An offer of some days, next to the price a product has always. That one stays the last of them, as the next week goes on from it. */
export function withOffer(prices: readonly SeenPrice[], offer: SeenPrice): SeenPrice[] {
  const at = prices.findIndex((price) => price.onOffer && price.priceGr === offer.priceGr && price.amount === offer.amount && price.unit === offer.unit && price.to >= offer.from)
  if (at < 0) return [...prices.slice(0, -1), offer, ...prices.slice(-1)]
  return prices.map((price, index) => (index === at && offer.to > price.to ? { ...price, to: offer.to } : price))
}
