/**
 * Products of a shop and the offers about them, put together: a thing that is on offer is there
 * once, with what is known from both. Pure functions, web only for now, like offers.ts: there is
 * no version in Dart yet.
 */
import { type OfferUnit, nameKey, namesakeFinder } from './offers'

export interface ProductLike {
  chain: string
  name: string
  brand: string | null
  url: string
  foodId: string | null
  amount: number | null
  unit: OfferUnit | null
  loose: boolean
}

export interface OfferAbout {
  chain: string
  /** As in the leaflet, with the brand. */
  name: string
  /** The page it was read from. */
  leafletUrl: string | null
  matched: { foodId: string | null } | null
  amount: number | null
  unit: OfferUnit | null
}

/**
 * Where what 100 g of a product has is from, the surest first: the page of the shop; the copy of
 * Open Food Facts, by the barcode, or by all the words of its name or all of its ingredients; the
 * table of USDA, for what is the same whoever sells it: fruit, meat, flour, milk. The last is an
 * estimate, from products that are like it.
 */
export const VALUES_FROM = ['label', 'barcode', 'same', 'table', 'alike'] as const
export type ValuesFrom = (typeof VALUES_FROM)[number]

/** Where its list of ingredients is from. There is no estimate of a list. */
export const INGREDIENTS_FROM = ['label', 'barcode', 'same'] as const satisfies readonly ValuesFrom[]
export type IngredientsFrom = (typeof INGREDIENTS_FROM)[number]

/** What stands on a shelf: a product, an offer, or an offer with the product it is about. Other offers about the same thing stand with it, in `more`. */
export type OnShelf<Product, Offer> = { offer: Offer, more: Offer[], product: Product | null } | { offer: null, more: [], product: Product }

/** The longest name a thing on the shopping list or in the price book may have. */
const LONGEST_NAME = 120

/** A name for the shopping list. The brand stands in brackets, where it does not get in the way of finding offers and prices for it. */
export function listName({ name, brand }: { name: string, brand: string | null }): string {
  const whole = brand ? `${name} (${brand})` : name
  return whole.length <= LONGEST_NAME ? whole : name.slice(0, LONGEST_NAME)
}

/** "Cola 1 l" is not on offer when "Cola 330 ml" is. What is weighed, or has no size, can be. */
export const sameSize = (offer: Pick<OfferAbout, 'amount' | 'unit'>, { amount, unit, loose }: Pick<ProductLike, 'amount' | 'unit' | 'loose'>): boolean => loose || offer.amount === null || amount === null || (offer.amount === amount && offer.unit === unit)

/** "Cola 0,5 l" is not "Cola 1,5 l": the numbers in a name tell things apart that its words do not. */
const numbersIn = (name: string) => [...new Set((name.match(/\d+(?:[.,]\d+)?/g) ?? []).map((number) => String(Number(number.replace(',', '.')))))].sort().join(' ')

/**
 * Which thing an offer is about when no product of a shop is: the chain, the words of the name
 * whatever their order and endings, the numbers in it and the size. Offers of one kind are the
 * same thing, read from two pages, at two prices or in two weeks. The server groups by it too.
 */
export const kindOf = ({ chain, name, amount, unit }: Pick<OfferAbout, 'chain' | 'name' | 'amount' | 'unit'>): string => [chain, nameKey(name) ?? name.toLowerCase(), numbersIn(name), amount, unit].join('\u0000')

/**
 * Every offer, with the product it is about when that is certain: the offer was read from the page
 * of the product, somebody said which food it is, or both have just the same words. Offers about
 * one product stand together, and so do offers without one that have the chain, the words, the
 * numbers in the name and the size in common: the same thing read from two pages, or at two
 * prices. Of those, the first by `first` is in front. Then the products no offer is about.
 */
export function shelf<Product extends ProductLike, Offer extends OfferAbout>(products: readonly Product[], offers: readonly Offer[], first?: (a: Offer, b: Offer) => number): OnShelf<Product, Offer>[] {
  const byUrl = new Map(products.map((product) => [product.url, product]))
  const byFood = new Map(products.filter(({ foodId }) => foodId !== null).map((product) => [product.foodId!, product]))
  const chains = new Map<string, (name: string) => Product[]>()
  const namesakes = (chain: string, name: string): Product[] => {
    let find = chains.get(chain)
    if (!find) {
      find = namesakeFinder(
        products.filter((product) => product.chain === chain),
        ({ name: own, brand }) => `${brand ?? ''} ${own}`
      )
      chains.set(chain, find)
    }
    return find(name)
  }
  const productOf = (offer: Offer): Product | null => {
    const read = offer.leafletUrl === null ? undefined : byUrl.get(offer.leafletUrl)
    if (read) return read
    const food = offer.matched?.foodId ? byFood.get(offer.matched.foodId) : undefined
    if (food && food.chain === offer.chain && sameSize(offer, food)) return food
    return namesakes(offer.chain, offer.name).find((product) => sameSize(offer, product)) ?? null
  }
  const together = new Map<Product | string, { offer: Offer, product: Product | null }[]>()
  for (const offer of offers) {
    const product = productOf(offer)
    const key = product ?? kindOf(offer)
    together.set(key, [...(together.get(key) ?? []), { offer, product }])
  }
  const onOffer = [...together.values()].map((group): OnShelf<Product, Offer> => {
    const [front, ...more] = first ? [...group].sort((a, b) => first(a.offer, b.offer)) : group
    return { offer: front!.offer, product: front!.product, more: more.map(({ offer }) => offer) }
  })
  const taken = new Set(onOffer.map(({ product }) => product))
  return [...onOffer, ...products.filter((product) => !taken.has(product)).map((product) => ({ offer: null, more: [] as [], product }))]
}
