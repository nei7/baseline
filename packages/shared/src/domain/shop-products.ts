/**
 * Products of a shop and the offers about them, put together: a thing that is on offer is there
 * once, with what is known from both. Pure functions, web only for now, like offers.ts: there is
 * no version in Dart yet.
 */
import { type OfferUnit, namesakeFinder } from './offers'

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

/** What stands on a shelf: a product, an offer, or an offer with the product it is about. */
export type OnShelf<Product, Offer> = { offer: Offer, product: Product | null } | { offer: null, product: Product }

/** The longest name a thing on the shopping list or in the price book may have. */
const LONGEST_NAME = 120

/** A name for the shopping list. The brand stands in brackets, where it does not get in the way of finding offers and prices for it. */
export function listName({ name, brand }: { name: string, brand: string | null }): string {
  const whole = brand ? `${name} (${brand})` : name
  return whole.length <= LONGEST_NAME ? whole : name.slice(0, LONGEST_NAME)
}

/** "Cola 1 l" is not on offer when "Cola 330 ml" is. What is weighed, or has no size, can be. */
export const sameSize = (offer: Pick<OfferAbout, 'amount' | 'unit'>, { amount, unit, loose }: Pick<ProductLike, 'amount' | 'unit' | 'loose'>): boolean => loose || offer.amount === null || amount === null || (offer.amount === amount && offer.unit === unit)

/**
 * Every offer, with the product it is about when that is certain: the offer was read from the page
 * of the product, somebody said which food it is, or both have just the same words. Then the
 * products no offer is about.
 */
export function shelf<Product extends ProductLike, Offer extends OfferAbout>(products: readonly Product[], offers: readonly Offer[]): OnShelf<Product, Offer>[] {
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
  const onOffer = offers.map((offer) => ({ offer, product: productOf(offer) }))
  const taken = new Set(onOffer.map(({ product }) => product))
  return [...onOffer, ...products.filter((product) => !taken.has(product)).map((product) => ({ offer: null, product }))]
}
