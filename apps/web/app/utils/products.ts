import { type Aisle, BAND_FROM, type Claim, type FoodCategory, type FoodScore, type LocalDate, type Offer, type OfferUnit, type Price, type ProductFacts, type ShopProduct, type ValuesFrom, aisleOf, claimsOf, isValidOn, listName, normaliseText, proteinPerZloty, shelf } from '@baseline/shared'
import { formatDecimal } from './numbers'
import { capitalised, shownAmount } from './offers'

export interface CardPrice {
  priceGr: number
  amount: number | null
  unit: OfferUnit | null
  /** The offer, the price before it (an offer may be a condition alone), the site of the chain, or the person. */
  source: 'offer' | 'before' | 'site' | 'paid'
  /** The day of a price outside an offer. */
  seenOn: LocalDate | null
  /** The entry in the price book, for a price of the person. */
  paidId: string | null
}

/** One card of the products page: an offer, a product of a shop, or an offer with the product it is about. */
export interface ShelfCard {
  id: string
  chain: string
  name: string
  /** null when the name says it, or nobody does. */
  brand: string | null
  aisle: Aisle
  category: FoodCategory | null
  offer: Offer | null
  /** The offer has not begun yet. */
  later: boolean
  /** Other offers about the same thing: at another price, on other days, or read twice. */
  more: { offer: Offer, later: boolean }[]
  product: ShopProduct | null
  price: CardPrice | null
  facts: Pick<ProductFacts, 'per100' | 'liquid'> | null
  /** Where the values are from; null when they are those of the product below, which says itself who named it. */
  factsFrom: ValuesFrom | null
  /** The product somebody said the offer is about, when the values are those of it. */
  matched: Offer['matched']
  /** null for what is not rated, and where too little is known. */
  score: FoodScore | null
  /** None out of an estimate: they are what a label may say. */
  claims: Claim[]
  /** Its name on the shopping list and in the price book. */
  listed: string
  /** What it can be found by. */
  text: string
}

const entryOf = (chain: string, name: string) => `${normaliseText(chain)}|${normaliseText(name)}`

/** The last price the person paid for each thing, by its chain and its very name. */
function lastPaid(prices: readonly Price[]): Map<string, Price> {
  const last = new Map<string, Price>()
  for (const price of prices) {
    if (price.source !== 'paid') continue
    const key = entryOf(price.chain, price.name)
    const known = last.get(key)
    if (!known || known.seenOn <= price.seenOn) last.set(key, price)
  }
  return last
}

/** Of offers about one thing, the one in front: what holds today, what a person has checked, the lowest price. */
const inFront = (today: LocalDate) => (a: Offer, b: Offer): number =>
  Number(!isValidOn(a, today)) - Number(!isValidOn(b, today))
  || Number(a.leafletUrl !== null) - Number(b.leafletUrl !== null)
  || ((a.priceGr ?? Infinity) - (b.priceGr ?? Infinity) || 0)

/** Every offer and every product of the shops as a card. A product on offer is there once, with its offers. */
export function cardsOf(products: readonly ShopProduct[], offers: readonly Offer[], prices: readonly Price[], today: LocalDate): ShelfCard[] {
  const paid = lastPaid(prices)

  function priceOf(offer: Offer | null, product: ShopProduct | null): CardPrice | null {
    if (offer && offer.priceGr !== null) return { priceGr: offer.priceGr, amount: offer.amount, unit: offer.unit, source: 'offer', seenOn: null, paidId: null }
    if (offer && offer.regularPriceGr !== null) return { priceGr: offer.regularPriceGr, amount: offer.amount, unit: offer.unit, source: 'before', seenOn: null, paidId: null }
    if (!product) return null
    const own = paid.get(entryOf(product.chain, listName(product)))
    // What the person saw at the till counts until the site has something newer.
    if (own && (product.priceGr === null || own.seenOn >= product.readOn)) return { priceGr: own.priceGr, amount: own.amount, unit: own.unit, source: 'paid', seenOn: own.seenOn, paidId: own.id }
    return product.priceGr === null ? null : { priceGr: product.priceGr, amount: product.amount, unit: product.unit, source: 'site', seenOn: product.readOn, paidId: null }
  }

  return shelf(products, offers, inFront(today)).map((on): ShelfCard => {
    const { offer, product } = on
    const own = product?.per100 ? { per100: product.per100, liquid: product.liquid } : null
    // A copy kept on the device by an earlier version does not say where the values are from.
    const ownFrom = own && (product!.per100From ?? 'label')
    // What the name of the offer tells, where nothing more is known. A copy kept by an earlier version has nothing of it.
    const known = offer?.known ?? null
    const byName = !own && known?.per100 ? { per100: known.per100, liquid: known.liquid } : null
    // The word of the person first, then what is known of the product, then what the app matched by the name, then an estimate.
    const matched = offer?.matched && (offer.matched.by === 'person' || !own || ownFrom === 'alike') ? offer.matched : null
    const facts = matched ?? own ?? byName
    const factsFrom = matched ? null : (ownFrom || (byName && known!.per100From)) ?? null
    const named = on.offer
      ? { id: on.offer.id, chain: on.offer.chain, name: on.offer.name, brand: null, category: on.offer.category, listed: capitalised(on.offer.product) }
      : { id: on.product.id, chain: on.product.chain, name: on.product.name, brand: on.product.brand, category: on.product.category, listed: listName(on.product) }
    return {
      ...named,
      aisle: product?.aisle ?? aisleOf({ name: offer?.product ?? '', category: named.category }),
      offer,
      later: offer !== null && !isValidOn(offer, today),
      more: on.more.map(other => ({ offer: other, later: !isValidOn(other, today) })),
      product,
      price: priceOf(offer, product),
      facts,
      factsFrom,
      matched,
      score: matched?.score ?? product?.score ?? known?.score ?? null,
      claims: facts && factsFrom !== 'alike' ? claimsOf(facts.per100, facts.liquid) : [],
      text: normaliseText([named.name, offer?.product, ...on.more.map(({ name }) => name), product?.name, product?.brand, named.chain].filter(Boolean).join(' '))
    }
  })
}

/** "Masło ekstra 200 g" says its size: the card need not say it again. */
export function nameSaysSize(name: string, amount: number, unit: OfferUnit): boolean {
  const { count, unit: said } = shownAmount(amount, unit)
  const words = { kg: 'kg', g: 'g', l: 'l', ml: 'ml', piece: 'szt' }[said]
  return new RegExp(`(?<![\\d,.])${formatDecimal(count).replace(',', '[,.]')}\\s*${words}(?!\\p{L})`, 'iu').test(name)
}

// ---- to cook from -------------------------------------------------------------------------------

/** A card picked for a meal. It stands on its own: the offer it came from may be over before anybody cooks. */
export interface Picked {
  id: string
  name: string
  chain: string
  aisle: Aisle
  /** The food of the app it is, when that is known. */
  foodId: string | null
}

export const pickOf = ({ id, listed, chain, aisle, matched, product }: ShelfCard): Picked => ({ id, name: listed, chain, aisle, foodId: matched?.foodId ?? product?.foodId ?? null })

const placeOf = (offer: Offer): string[] => (offer.hasPicture ? [`/api/v1/offers/${offer.id}/picture`] : [])
const matchedOf = (offer: Offer): string[] => (offer.matched?.hasPicture && offer.matched.barcode ? [`/api/v1/products/${offer.matched.barcode}/picture`] : [])

/**
 * Where the picture of a card may come from, the best first: the place on the page where its offer
 * stood, the photo from the shop, the place where another offer for the same thing stood, else one
 * of the product they are about.
 */
export function picturesOf({ offer, product, more }: Pick<ShelfCard, 'offer' | 'product' | 'more'>): string[] {
  const others = more.map(other => other.offer)
  return [
    ...(offer ? placeOf(offer) : []),
    ...(product?.hasPicture ? [`/api/v1/shop-products/${product.id}/picture`] : []),
    ...others.flatMap(placeOf),
    ...[...(offer ? [offer] : []), ...others].flatMap(matchedOf)
  ]
}

// ---- what to look for ---------------------------------------------------------------------------

export const SHELF_ORDERS = ['offers', 'score', 'price', 'name', 'protein'] as const
export type ShelfOrder = (typeof SHELF_ORDERS)[number]

export interface ShelfFilters {
  query: string
  /** None: all of them. */
  chains: string[]
  onOffer: boolean
  priced: boolean
  /** Only what the authors of the score would have people eat often. */
  rated: boolean
  aisle: Aisle | 'all'
  /** All of them at once. */
  claims: Claim[]
  order: ShelfOrder
}

export const noFilters = (): ShelfFilters => ({ query: '', chains: [], onOffer: false, priced: false, rated: false, aisle: 'all', claims: [], order: 'offers' })

export const proteinOfCard = ({ price, facts }: ShelfCard): number | null => (price && facts ? proteinPerZloty(price, facts.per100.proteinG) : null)

const byName = new Intl.Collator('pl')

/** The cards that fit, in the order asked for; equal ones by name. What the order says nothing about comes last. */
export function chosenCards(cards: readonly ShelfCard[], filters: ShelfFilters): ShelfCard[] {
  const words = normaliseText(filters.query).split(/\s+/).filter(Boolean)
  const fits = (card: ShelfCard) =>
    words.every(word => card.text.includes(word))
    && (filters.chains.length === 0 || filters.chains.includes(card.chain))
    && (!filters.onOffer || card.offer !== null)
    && (!filters.priced || card.price !== null)
    && (!filters.rated || (card.score !== null && card.score.value >= BAND_FROM.often))
    && (filters.aisle === 'all' || card.aisle === filters.aisle)
    && filters.claims.every(claim => card.claims.includes(claim))

  const rank: Record<ShelfOrder, (card: ShelfCard) => number> = {
    // Offers that hold, those that begin soon, products with a price, the rest.
    offers: card => (card.offer ? (card.later ? 1 : 0) : card.price ? 2 : 3),
    score: card => -(card.score?.value ?? -Infinity),
    price: card => card.price?.priceGr ?? Infinity,
    name: () => 0,
    protein: card => -(proteinOfCard(card) ?? -Infinity)
  }
  return cards
    .filter(fits)
    .map(card => ({ card, rank: rank[filters.order](card) }))
    .sort((a, b) => (a.rank === b.rank ? 0 : a.rank < b.rank ? -1 : 1) || byName.compare(a.card.name, b.card.name))
    .map(({ card }) => card)
}
