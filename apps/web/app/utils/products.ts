import { type Aisle, BAND_FROM, type Claim, DELIVERERS, type Deliverer, type EarlierOffers, type Findable, type FoodCategory, type FoodScore, type IngredientsFrom, type LocalDate, type Offer, type OfferUnit, PRICED_AS_ON_THE_SHELF, type PastPrice, type Price, type PriceMeasure, type ProductFacts, type ShopProduct, type ShopProductsLike, type SourcePage, type Twin, type ValuesFrom, type WordCounts, aisleOf, areOfAKind, calledBy, chainOfShop, claimsOf, countWords, findable, fitOf, inCommon, isAnswer, kindIn, LISTED_BY, listName, nameKey, namesToGet, namesakeFinder, normaliseText, priceOfDay, pricesOfOffer, proteinPerZloty, shelf, sortNameOf, typedWords, unitPrice } from '@baseline/shared'
import { formatDecimal } from './numbers'
import { capitalised, shownAmount } from './offers'

const byName = new Intl.Collator('pl')

export interface CardPrice {
  priceGr: number
  amount: number | null
  unit: OfferUnit | null
  /** The offer, the price before it (an offer may be a condition alone), the site of the chain, somebody who delivers from its shops, or the person. */
  source: 'offer' | 'before' | 'site' | Deliverer | 'paid'
  /** The day of a price outside an offer; for the price before an offer that is over, the day it began. */
  seenOn: LocalDate | null
  /** The last day of a price of the site, where the site names one. */
  until: LocalDate | null
  /** The one shop of the chain that asks for it, where each has prices of its own. */
  shop: string | null
}

/** A price the person typed in, as much as is needed to put it right. */
export type PaidEntry = Pick<Price, 'id' | 'priceGr' | 'amount' | 'unit' | 'loose' | 'seenOn'>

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
  /** The offer is over: the card stands for the thing, and the offer says only what it last cost on offer. */
  ended: boolean
  /** Other offers about the same thing: at another price, on other days, or read twice. */
  more: { offer: Offer, later: boolean, ended: boolean }[]
  product: ShopProduct | null
  price: CardPrice | null
  /** The last price the person typed in, whichever price is shown: next to an offer it is still there, to be put right. */
  paid: Price | null
  facts: Pick<ProductFacts, 'per100' | 'liquid'> | null
  /** Where the values are from; null when they are those of the product below, which says itself who named it. */
  factsFrom: ValuesFrom | null
  /** The page of its maker or of another shop, where they are from one. */
  factsPage: SourcePage | null
  /** The product somebody said the offer is about, when the values are those of it. */
  matched: Offer['matched']
  /** What it is made of, as printed. */
  ingredients: string | null
  /** Where that is from; null when it is of the product below. */
  ingredientsFrom: IngredientsFrom | null
  /** As factsPage, for the ingredients. */
  ingredientsPage: SourcePage | null
  /** null for what is not rated, and where too little is known. */
  score: FoodScore | null
  /** None out of an estimate: they are what a label may say. */
  claims: Claim[]
  /** Its name on the shopping list. */
  listed: string
  /** Its name in the price book, in full: "Masło" on the list is any butter, and a price is of this one. */
  priced: string
  /** What it is looked for by. */
  looked: Findable
}

/** Asked about every card, while there are only so many shops. */
const chainNames = new Map<string, string>()
/** The chain a shop is of: a price or an offer typed in may name the shop as the map does, "Carrefour Express". */
export function chainOf(shop: string): string {
  const chain = chainNames.get(shop) ?? chainOfShop(shop)
  chainNames.set(shop, chain)
  return chain
}

const entryOf = (chain: string, name: string) => `${normaliseText(chainOf(chain))}|${normaliseText(name)}`

/** The same product under other numbers of its shop. A copy kept on the device by an earlier version knows none of them, or only the numbers. */
export const twinsOf = ({ sameAs }: ShopProduct): Twin[] => (sameAs ?? []).filter(twin => typeof twin === 'object')

/** Products by the food of the app they are, under every number of their shop. */
export const byFood = (products: readonly ShopProduct[]): [foodId: string, product: ShopProduct][] =>
  products.flatMap(product => [product, ...twinsOf(product)].flatMap(({ foodId }) => (foodId ? [[foodId, product] satisfies [string, ShopProduct]] : [])))

/** Under what a price of a thing may be in the price book. A new one goes under the first: the shop calls it the same all the time, and leaflets do not. */
const bookNames = (product: ShopProduct | null, offers: readonly Offer[]): string[] => [...(product ? [product, ...twinsOf(product)].map(listName) : []), ...offers.map(({ name }) => listName({ name, brand: null }))]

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

/** Who has the price of a product outside offers, and of which day it is. A copy kept by an earlier version knew only the site. */
const siteSource = ({ pricedBy, pricedOn, readOn }: ShopProduct) => ({ source: pricedBy ?? 'site', seenOn: pricedOn ?? readOn }) as const
/** What the site of the chain, or somebody who delivers, asks for it on a day. Of a price for some days only nobody knows what the thing costs before the first and after the last. A copy kept by an earlier version says of no such days. */
const siteAsks = ({ priceGr, priceFrom, priceTo }: ShopProduct, day: LocalDate) => priceGr !== null && (priceFrom ?? day) <= day && (priceTo ?? day) >= day

/** Which of two rows of numbers comes first: the first number that differs tells. */
function compareRanks(a: readonly number[], b: readonly number[]): number {
  const at = a.findIndex((rank, index) => rank !== b[index])
  return at < 0 ? 0 : a[at]! < b[at]! ? -1 : 1
}

/**
 * Of a thing that several chains sell the one of most use in front, as the server picks it for the list: of a chain the
 * person goes to, then with a price, then said by the chain itself, then the cheapest.
 * @param near the chains the person goes to.
 */
export function byUse(near: ReadonlySet<string>, today: LocalDate): (a: ShopProduct, b: ShopProduct) => number {
  const ranksOf = (product: ShopProduct) => [Number(!near.has(product.chain)), Number(!siteAsks(product, today)), LISTED_BY.indexOf(product.listedBy), product.priceGr ?? 0]
  return (a, b) => compareRanks(ranksOf(a), ranksOf(b)) || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1)
}

const isOver = (offer: Offer, today: LocalDate) => offer.validTo < today
const isLater = (offer: Offer, today: LocalDate) => offer.validFrom > today
/** What holds today, what begins later, what is over. */
const stageOf = (offer: Offer, today: LocalDate) => (isOver(offer, today) ? 2 : isLater(offer, today) ? 1 : 0)

/**
 * Of offers about one thing, the one in front: what holds today, what begins later, then what is
 * over, the latest first; of those, what a person has checked, then the lowest price.
 */
const inFront = (today: LocalDate) => (a: Offer, b: Offer): number =>
  stageOf(a, today) - stageOf(b, today)
  || (isOver(a, today) ? b.validTo.localeCompare(a.validTo) : 0)
  || Number(a.leafletUrl !== null) - Number(b.leafletUrl !== null)
  || ((a.priceGr ?? Infinity) - (b.priceGr ?? Infinity) || 0)

/** How much there is of it, as its shop says, or else its leaflet. */
function sizeOn({ product, offer }: Pick<ShelfCard, 'product' | 'offer'>) {
  const { amount, unit } = product ?? offer!
  return { amount, unit, loose: product?.loose ?? false }
}

/** Every offer and every product of the shops as a card. A product on offer is there once, with its offers. */
export function cardsOf(products: readonly ShopProduct[], offers: readonly Offer[], prices: readonly Price[], today: LocalDate): ShelfCard[] {
  const paid = lastPaid(prices)

  const paidFor = (chain: string, names: readonly string[]): Price | null => names.flatMap(name => paid.get(entryOf(chain, name)) ?? []).sort((a, b) => b.seenOn.localeCompare(a.seenOn))[0] ?? null

  function outsideOffers(own: Price | null, product: ShopProduct | null): CardPrice | null {
    const site = product !== null && siteAsks(product, today) ? product : null
    // What the person saw at the till counts until the site has something newer.
    if (own && (!site || own.seenOn >= siteSource(site).seenOn)) return { priceGr: own.priceGr, amount: own.amount, unit: own.unit, source: 'paid', seenOn: own.seenOn, until: null, shop: null }
    return site && { priceGr: site.priceGr!, amount: site.amount, unit: site.unit, ...siteSource(site), until: site.priceTo ?? null, shop: site.shop ?? null }
  }

  /**
   * The price of the offer, else the one before it, else the last one known outside offers. Of an
   * offer that is over the price is no more: the last one known, else the one before the offer,
   * from the day it began.
   */
  function priceOf(offer: Offer | null, outside: () => CardPrice | null): CardPrice | null {
    if (!offer) return outside()
    const over = isOver(offer, today)
    if (!over && offer.priceGr !== null) return { priceGr: offer.priceGr, amount: offer.amount, unit: offer.unit, source: 'offer', seenOn: null, until: null, shop: null }
    const before = offer.regularPriceGr === null ? null : { priceGr: offer.regularPriceGr, amount: offer.amount, unit: offer.unit, source: 'before' as const, seenOn: over ? offer.validFrom : null, until: null, shop: null }
    return over ? outside() ?? before : before ?? outside()
  }

  return shelf(products, offers, inFront(today)).map((on): ShelfCard => {
    const { offer, product } = on
    const its = product?.per100 ? { per100: product.per100, liquid: product.liquid } : null
    // A copy kept on the device by an earlier version does not say where the values are from.
    const itsFrom = its && (product!.per100From ?? 'label')
    // What the name of the offer tells, where nothing more is known. A copy kept by an earlier version has nothing of it.
    const known = offer?.known ?? null
    const byName = !its && known?.per100 ? { per100: known.per100, liquid: known.liquid } : null
    // The word of the person first, then what is known of the product, then what the app matched by the name, then an estimate.
    const matched = offer?.matched && (offer.matched.by === 'person' || !its || itsFrom === 'alike') ? offer.matched : null
    const facts = matched ?? its ?? byName
    const factsFrom = matched ? null : (itsFrom || (byName && known!.per100From)) ?? null
    const factsPage = matched ? null : (its ? product!.per100Page : byName && known!.per100Page) ?? null
    // When the person said the offer is about another product, the list of the shop is not of that.
    const list: Pick<ShelfCard, 'ingredients' | 'ingredientsFrom' | 'ingredientsPage'> = matched?.by !== 'person' && product?.ingredients
      ? { ingredients: product.ingredients, ingredientsFrom: product.ingredientsFrom ?? 'label', ingredientsPage: product.ingredientsPage ?? null }
      : { ingredients: (matched ?? known)?.ingredients ?? null, ingredientsFrom: matched ? null : (known?.ingredientsFrom ?? null), ingredientsPage: matched ? null : (known?.ingredientsPage ?? null) }
    const named = on.offer
      ? { id: on.offer.id, chain: on.offer.chain, name: on.offer.name, brand: null, category: on.offer.category, listed: capitalised(on.offer.product) }
      : { id: on.product.id, chain: on.product.chain, name: on.product.name, brand: on.product.brand, category: on.product.category, listed: listName(on.product) }
    const names = bookNames(product, [...(offer ? [offer] : []), ...on.more])
    const own = paidFor(named.chain, names)
    return {
      ...named,
      priced: names[0]!,
      aisle: product?.aisle ?? aisleOf({ name: offer?.product ?? '', category: named.category }),
      offer,
      later: offer !== null && isLater(offer, today),
      ended: offer !== null && isOver(offer, today),
      more: on.more.map(other => ({ offer: other, later: isLater(other, today), ended: isOver(other, today) })),
      product,
      price: priceOf(offer, () => outsideOffers(own, product)),
      paid: own,
      facts,
      factsFrom,
      factsPage,
      matched,
      ...list,
      score: matched?.score ?? product?.score ?? known?.score ?? null,
      claims: facts && factsFrom !== 'alike' ? claimsOf(facts.per100, facts.liquid) : [],
      looked: findable({
        names: [...new Set([named.name, offer?.product, ...on.more.map(({ name }) => name), product?.name].filter(name => name !== undefined))],
        brand: product?.brand ?? null,
        chain: named.chain,
        ...sizeOn(on)
      })
    }
  })
}

/** What it is in plain words, for the shopping list to find its price by; null where the price book has nothing else for a name. */
export const plainNameOf = ({ listed, priced }: Pick<ShelfCard, 'listed' | 'priced'>): string | null => (normaliseText(listed) === normaliseText(priced) ? null : listed)

/** "Masło ekstra 200 g" says its size: the card need not say it again. */
export function nameSaysSize(name: string, amount: number, unit: OfferUnit): boolean {
  const { count, unit: said } = shownAmount(amount, unit)
  const words = { kg: 'kg', g: 'g', l: 'l', ml: 'ml', piece: 'szt' }[said]
  return new RegExp(`(?<![\\d,.])${formatDecimal(count).replace(',', '[,.]')}\\s*${words}(?!\\p{L})`, 'iu').test(name)
}

// ---- a page of its own ---------------------------------------------------------------------------

/** The page of a card. The product of the shop gives the address where there is one: offers come and go. */
export const productPath = ({ id, product }: Pick<ShelfCard, 'id' | 'product'>): string => `/nutrition/products/${encodeURIComponent(product?.id ?? id)}`

/**
 * The card at an address: that of its product, under any number of its shop, or of any offer on it,
 * for another one may be in front by now. An older offer that is not on it any more, but gave the
 * thing its address while it was the last one, leads to the card through the last one there is.
 */
export function cardAt(cards: readonly ShelfCard[], id: string, earlier: readonly EarlierOffers[] = []): ShelfCard | null {
  const found = cards.find(({ id: own, product }) => own === id || (product !== null && [product, ...twinsOf(product)].some(one => one.id === id))) ?? cards.find(card => card.more.some(({ offer }) => offer.id === id))
  const last = found ? undefined : earlier.find(({ ids }) => ids.includes(id))?.last
  return found ?? (last === undefined ? null : cardAt(cards, last))
}

/** What is left of a card when an offer went, which may have been the one that gave it its address: the card with its product, or with another of its offers. */
export function leftOf({ product, offer, more }: ShelfCard, cards: readonly ShelfCard[]): ShelfCard | null {
  const ids = [product?.id, offer?.id, ...more.map(other => other.offer.id)].filter(id => id !== undefined)
  return ids.map(id => cardAt(cards, id)).find(card => card !== null) ?? null
}

/** One offer, however its condition is put in another leaflet: as much money for as much of it, on some of the same days. */
export const isSameOffer = (a: Offer, b: Offer): boolean =>
  a.validFrom <= b.validTo && b.validFrom <= a.validTo
  && (a.priceGr === null ? b.priceGr === null && a.condition === b.condition : a.priceGr === b.priceGr && a.amount === b.amount && a.unit === b.unit)

/**
 * What is worked out of all the names, once for one list of cards: it is the same list from page to
 * page until something in it changes, and reading two thousand names takes a phone a while.
 */
function oncePerList<Made extends object>(make: (cards: readonly ShelfCard[]) => Made): (cards: readonly ShelfCard[]) => Made {
  const made = new WeakMap<readonly ShelfCard[], Made>()
  return (cards) => {
    const known = made.get(cards) ?? make(cards)
    made.set(cards, known)
    return known
  }
}

/** With the brand, as the shop and as the leaflet have it. */
const fullNames = ({ product, offer }: ShelfCard): string[] => [...(product ? [`${product.brand ?? ''} ${product.name}`] : []), ...(offer ? [offer.name] : [])]

/**
 * What the shop calls the product, where its offer has another name: "yoghurt, several kinds"
 * stands on the page of one of them, and what is known is of that one. null when both say the same.
 */
export function otherNameOf({ offer, product }: Pick<ShelfCard, 'offer' | 'product'>): string | null {
  if (!offer || !product) return null
  const names = [product, ...twinsOf(product)].map(({ name, brand }) => nameKey(`${brand ?? ''} ${name}`))
  return names.includes(nameKey(offer.name)) ? null : listName(product)
}

const namesakesIn = oncePerList(cards => namesakeFinder(cards.flatMap(card => fullNames(card).map(name => ({ card, name }))), ({ name }) => name))

/** By how much something costs, for a pack or for so much of it. */
export interface PerMeasure { gr: number, per: PriceMeasure }

/** An offer that has not begun asks for nothing yet. */
const askedToday = ({ price, later }: ShelfCard) => (later && price?.source === 'offer' ? null : price)

/** What a kilogram or a litre of it costs today. A piece weighs what it weighs. */
function perMeasure(card: ShelfCard): PerMeasure | null {
  const price = askedToday(card)
  const unit = price && unitPrice(price)
  return unit?.per === 'piece' ? null : unit
}

/** What a pack of it costs today, or a kilogram of what is sold by weight. */
function perPack(card: ShelfCard): PerMeasure | null {
  const price = askedToday(card)
  return price && !card.product?.loose ? { gr: price.priceGr, per: 'pack' } : perMeasure(card)
}

/** How much of it is in a pack; null where nobody says. */
function packOf(card: ShelfCard): string | null {
  const { amount, unit, loose } = sizeOn(card)
  return loose ? 'loose' : amount === null ? null : `${amount} ${unit}`
}

/** The name rules pass over it, but it costs more for a reason. */
const isOrganic = (card: ShelfCard) => fullNames(card).some(name => /(?<!\p{L})(?:bio|eko|ekologiczn\p{L}+)(?!\p{L})/iu.test(name))

/** What other chains have of a thing, the cheapest first. */
export interface Elsewhere {
  /** The very same thing. */
  same: ShelfCard[]
  /** What else has just the same name: mostly the same in another size. */
  namesakes: ShelfCard[]
}

/**
 * What other chains sell of a thing. Which products are the very same one the server says. Of what it does not know, such as an offer in a
 * leaflet, those of the same name are that come in just such a pack. The same thing is compared by the pack, for the shops do not
 * agree on what is in it: four yoghurts of 100 g are 100 g to some of them. Its namesakes are compared by the kilogram or the litre.
 * @param said what the server says of it (GET /shop-products/like).
 */
export function elsewhere(card: ShelfCard, cards: readonly ShelfCard[], said?: Pick<ShopProductsLike, 'same' | 'namesakes'>): Elsewhere {
  const find = namesakesIn(cards)
  const named = new Set(fullNames(card).flatMap(name => find(name).map(({ card: other }) => other)))
  const idsOf = (products: readonly ShopProduct[] = []) => new Set(products.map(({ id }) => id))
  // Of an offer it only knows the name.
  const [known, apart] = [idsOf(said?.same), idsOf(card.product ? said?.namesakes : [])]
  const pack = packOf(card)
  const isSame = (other: ShelfCard) => {
    if (other.product && (known.has(other.product.id) || apart.has(other.product.id))) return known.has(other.product.id)
    return named.has(other) && pack !== null && packOf(other) === pack && isOrganic(other) === isOrganic(card)
  }
  /** Then what costs something that cannot be compared, then what nobody has a price of. */
  const inTurn = (others: readonly ShelfCard[], measured: typeof perPack): ShelfCard[] => {
    const per = measured(card)?.per
    const ranksOf = (other: ShelfCard) => {
      const its = measured(other)
      return its && (per === undefined || its.per === per) ? [0, its.gr] : [other.price ? 1 : 2]
    }
    return others
      .map(other => ({ other, ranks: ranksOf(other) }))
      .sort((a, b) => compareRanks(a.ranks, b.ranks) || byName.compare(a.other.chain, b.other.chain))
      .map(({ other }) => other)
  }
  const others = cards.filter(other => chainOf(other.chain) !== chainOf(card.chain) && (named.has(other) || isSame(other)))
  const same = others.filter(isSame)
  return { same: inTurn(same, perPack), namesakes: inTurn(others.filter(other => !same.includes(other)), perMeasure) }
}

/** Who has said a price that may be higher than in the shop: one of those who deliver, but for the chains where they ask what the shop does. */
export function delivererOf({ chain, price }: { chain: string, price: { source: string } | null }): Deliverer | null {
  return PRICED_AS_ON_THE_SHELF.includes(chainOf(chain)) ? null : (DELIVERERS.find(one => one === price?.source) ?? null)
}

/**
 * By how much it costs less there. null when it does not, or when the two cannot be compared: what costs so much delivered may cost less in the shop.
 * @param isSame it is the very same thing, so a pack is compared with a pack.
 */
export function savedThere(card: ShelfCard, other: ShelfCard, isSame: boolean): PerMeasure | null {
  const measured = isSame ? perPack : perMeasure
  const [here, there] = [measured(card), measured(other)]
  if (!here || !there || here.per !== there.per || there.gr >= here.gr || (!isSame && isOrganic(card) !== isOrganic(other)) || delivererOf(card)) return null
  return { gr: here.gr - there.gr, per: here.per }
}

/** In plain words, where they are known: a brand says nothing about what a thing is like. */
const plainName = ({ product, offer }: ShelfCard): string => product?.name ?? offer!.product

/** What the server is asked, to say what is like it in all the chains (GET /shop-products/like). */
export const likeQuestionOf = (card: ShelfCard) => ({ name: fullNames(card)[0]!.trim(), plain: plainName(card), chain: chainOf(card.chain), category: card.category ?? undefined, id: card.product?.id })

/** What a card is called and of what kind it is, by how things are called in all. */
function callingOf(card: ShelfCard, words: WordCounts) {
  const called = calledBy(plainName(card))
  return { called, kind: kindIn(card.category, called, words) }
}

/** Milk and condensed milk share a name, but one has less than half the energy of the other. */
function isFarInEnergy(a: ShelfCard, b: ShelfCard): boolean {
  if (!a.facts || !b.facts) return false
  const [less, more] = [a.facts.per100.kcal, b.facts.per100.kcal].sort((x, y) => x - y) as [number, number]
  return more - less > 75 && less < 0.45 * more
}

/** How much two things have to have in common, of all their words by weight. */
const LEAST_COMMON = 0.12
/** From two aisles they are mostly two things, a roll and breadcrumbs, unless called much the same: chains do not agree on where pesto stands. */
const LEAST_ACROSS_AISLES = 0.25
/** What is fresh is not like what comes in a tin, whatever it is called. */
const leastCommon = (a: ShelfCard, b: ShelfCard) => (a.aisle === b.aisle ? LEAST_COMMON : a.aisle === 'produce' || b.aisle === 'produce' ? Infinity : LEAST_ACROSS_AISLES)
/** And how much of what the most alike one has: next to another cottage cheese, a cream cheese is not alike. */
const LEAST_OF_MOST = 0.35

/**
 * Things of the same kind in any chain, the most alike in name first, then the better rated. The server
 * finds the products (GET /shop-products/like), and the offers of the person come between them by the same rule. Tried on 2026-12-22 on the
 * 2030 things of three chains that have a category: 86 in 100 have something alike. Read for 30 of
 * them taken at random, 118 of the 129 shown first were what a person would call alike.
 * @param words how the things are called in all, not only these.
 * @param there what of it other chains have, for that is shown by itself.
 */
export function alikeCards(card: ShelfCard, cards: readonly ShelfCard[], words: WordCounts, there: Elsewhere = elsewhere(card, cards)): ShelfCard[] {
  const mine = callingOf(card, words)
  if (card.category === null || mine.kind === null) return []
  const leftOut = new Set([...there.same, ...there.namesakes])
  const isItself = (other: ShelfCard) => other.id === card.id || (card.product !== null && other.product?.id === card.product.id)
  const found: { other: ShelfCard, common: number }[] = []
  for (const other of cards) {
    if (isItself(other) || leftOut.has(other) || other.category !== card.category || isFarInEnergy(card, other)) continue
    const its = callingOf(other, words)
    if (!areOfAKind(mine, its)) continue
    const common = inCommon(mine.called, its.called, words)
    if (common >= leastCommon(card, other)) found.push({ other, common })
  }
  const most = Math.max(0, ...found.map(({ common }) => common))
  const step = (common: number) => Math.round(common * 10)
  return found
    .filter(({ common }) => common >= LEAST_OF_MOST * most)
    .sort((a, b) => step(b.common) - step(a.common) || (b.other.score?.value ?? 0) - (a.other.score?.value ?? 0) || byName.compare(a.other.name, b.other.name))
    .map(({ other }) => other)
}

/** How the things on these cards are called: all there is to go by when the server cannot be asked. */
export const wordsIn = (cards: readonly ShelfCard[]): WordCounts => countWords(cards.map(card => ({ category: card.category, called: calledBy(plainName(card)) })))

/** The price on the page of a product, which was read on one day. One with a last day is an offer until then. */
function sitePricesOf(product: ShopProduct): PastPrice[] {
  const { id, priceGr, priceFrom, priceTo, amount, unit, loose, readOn } = product
  if (priceGr === null) return []
  const price = { id: `site:${id}`, priceGr, amount, unit, loose }
  return [priceTo ? { ...price, source: 'offer', from: priceFrom ?? readOn, to: priceTo, condition: null } : priceOfDay({ ...price, ...siteSource(product) })]
}

/**
 * What the device knows by itself of what a thing has cost, for when the server does not answer.
 * The server has more: offers long over, and the prices the site had before.
 */
export function knownPrices({ chain, product, offer, more }: ShelfCard, prices: readonly Price[], today: LocalDate): PastPrice[] {
  const offers = [...(offer ? [offer] : []), ...more.map(other => other.offer)]
  const entries = new Set(bookNames(product, offers).map(name => entryOf(chain, name)))
  return [
    ...offers.filter(other => !isLater(other, today)).flatMap(other => pricesOfOffer(other, product?.loose)),
    ...(product ? sitePricesOf(product) : []),
    ...prices.filter(price => price.source === 'paid' && entries.has(entryOf(price.chain, price.name))).map(priceOfDay)
  ]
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

/** A plain vegetable whose values are the typical ones is better taken from the catalogue, which knows its vitamins too. */
const labelledFood = (product: ShopProduct | null) => (product?.per100From === 'table' ? null : (product?.foodId ?? null))

export const pickOf = ({ id, listed, chain, aisle, matched, product }: ShelfCard): Picked => ({ id, name: listed, chain, aisle, foodId: matched?.foodId ?? labelledFood(product) })

/**
 * Whether recipes say something about a thing. Not about salt, which goes into all of them, nor
 * about a dish that is ready, nor about what a shop sells for small children or not as food at all.
 */
export const isToCookFrom = ({ listed, category, product }: ShelfCard): boolean =>
  category !== 'meals' && (product === null || product.category !== null) && namesToGet([listed]).length > 0

type Pictured = Pick<ShelfCard, 'offer' | 'product' | 'more'>

const placeOf = (offer: Offer): string[] => (offer.hasPicture ? [`/api/v1/offers/${offer.id}/picture`] : [])
/** The browser keeps a picture for a week, and whose it is may change in that time: each has an address of its own, or the note on whose it is would stand under another. A copy kept by an earlier version does not say. */
const photoOf = ({ id, hasPicture, pictureFrom }: ShopProduct): string[] => (hasPicture ? [`/api/v1/shop-products/${id}/picture${pictureFrom ? `?of=${pictureFrom}` : ''}`] : [])
const matchedOf = (offer: Offer): string[] => (offer.matched?.hasPicture && offer.matched.barcode ? [`/api/v1/products/${offer.matched.barcode}/picture`] : [])

/**
 * Where the picture of a card may come from, the best first: the photo from the shop, the place on
 * the page where its offer stood, the place where another offer for the same thing stood, else one
 * of the product they are about. The photo shows the whole product on white, and a place on a page
 * often a part of it, with prices and the product next to it: of 28 cards with both, looked at on
 * 2026-12-22, the photo was as good or better on all. An offer stands with a product only when it
 * is certain to be about it, so the photo is of the right thing. Where the shop has none, the one
 * people took of the product comes last: its pack may be an older or a foreign one.
 */
export function picturesOf({ offer, product, more }: Pictured): string[] {
  const others = more.map(other => other.offer)
  const photo = product ? photoOf(product) : []
  const fromShop = product?.pictureFrom === 'shop'
  return [
    ...(fromShop ? photo : []),
    ...(offer ? placeOf(offer) : []),
    ...others.flatMap(placeOf),
    ...[...(offer ? [offer] : []), ...others].flatMap(matchedOf),
    ...(fromShop ? [] : photo)
  ]
}

/** Of the same product in Open Food Facts, which people took. A copy kept by an earlier version does not say, and has only those of the shops. */
const isBorrowed = (product: ShopProduct | null) => product?.pictureFrom === 'barcode' || product?.pictureFrom === 'same'

/** Whether the picture shown first is one of those: then the pack in the shop may look different. */
export function isPictureBorrowed(card: Pictured): boolean {
  const first = picturesOf(card)[0] ?? ''
  return first.startsWith('/api/v1/products/') || (first.startsWith('/api/v1/shop-products/') && isBorrowed(card.product))
}

/**
 * Only Open Food Facts says that the chain has it, because of its brand: neither its site nor a
 * leaflet has shown it, and the person has not paid for it. It may be gone from the shops for long.
 */
export const isUnconfirmed = ({ product, offer, paid }: Pick<ShelfCard, 'product' | 'offer' | 'paid'>): boolean => product?.listedBy === 'brand' && offer === null && paid === null

/** Its chain says no more than what it is called: no price, no photograph, nothing of what is in it. */
export const isNameAlone = ({ product, offer, paid }: Pick<ShelfCard, 'product' | 'offer' | 'paid'>): boolean =>
  product !== null && offer === null && paid === null
  && product.listedBy === 'site' && product.priceGr === null && product.barcode === null
  && product.pictureFrom !== 'shop' && product.per100From !== 'label' && product.ingredientsFrom !== 'label'

/** Something on the card is of Open Food Facts, or an estimate made of its products: their terms ask for a word about them. What was matched and has no barcode is of the app's own catalogue. */
export const isOfOpenFoodFacts = ({ offer, more, product, factsFrom, ingredientsFrom, score }: ShelfCard): boolean =>
  [offer, ...more.map(other => other.offer)].some(one => one?.matched?.barcode)
  || factsFrom === 'barcode' || factsFrom === 'same' || factsFrom === 'alike'
  || ingredientsFrom === 'barcode' || ingredientsFrom === 'same'
  || score?.basis === 'alike' || isBorrowed(product) || product?.listedBy === 'brand'

// ---- what to look for ---------------------------------------------------------------------------

export const SHELF_ORDERS = ['offers', 'score', 'price', 'name', 'protein'] as const
export type ShelfOrder = (typeof SHELF_ORDERS)[number]

export interface ShelfFilters {
  query: string
  /** None: all of them. */
  chains: string[]
  onOffer: boolean
  priced: boolean
  /** Only what the chain itself, its shop at Glovo, a leaflet or the person has seen in the shop. */
  confirmed: boolean
  /** Only what the authors of the score would have people eat often. */
  rated: boolean
  /** Only what the ingredients are known of. */
  withList: boolean
  aisle: Aisle | 'all'
  /** All of them at once. */
  claims: Claim[]
  order: ShelfOrder
}

export const noFilters = (): ShelfFilters => ({ query: '', chains: [], onOffer: false, priced: false, confirmed: false, rated: false, withList: false, aisle: 'all', claims: [], order: 'offers' })

export const proteinOfCard = ({ price, facts }: ShelfCard): number | null => (price && facts ? proteinPerZloty(price, facts.per100.proteinG) : null)

/** On offer today, or soon. */
const isOnOffer = ({ offer, ended }: ShelfCard) => offer !== null && !ended

/** How many chains have the thing on a card. */
export const chainsOf = ({ product }: Pick<ShelfCard, 'product'>): number => product?.chains ?? 1

/** Whether a card is what is looked for. The server goes by the same conditions (apps/api/src/products/service.ts), but for the offers: of those it knows nothing here. */
function fitsIn({ query, chains, onOffer, priced, confirmed, rated, withList, aisle, claims }: ShelfFilters): (card: ShelfCard) => boolean {
  const words = typedWords(query)
  return card =>
    isAnswer(card.looked, words)
    && (chains.length === 0 || chains.includes(chainOf(card.chain)))
    && (!onOffer || isOnOffer(card))
    && (!priced || card.price !== null)
    && (!confirmed || !isUnconfirmed(card))
    && (!rated || (card.score !== null && card.score.value >= BAND_FROM.often))
    && (!withList || card.ingredients !== null)
    && (aisle === 'all' || card.aisle === aisle)
    && claims.every(claim => card.claims.includes(claim))
}

interface Queued {
  card: ShelfCard
  /** What the order goes by, the lower the further in front. What it says nothing about comes last. */
  ranks: readonly number[]
  /** Equal ones go by name. */
  name: string
}

/** Where a card stands. The products of the server come in this very order, so it may only change together with that. */
function queuedBy({ order, query }: ShelfFilters): (card: ShelfCard) => Queued {
  const words = typedWords(query)
  const ranks: Record<ShelfOrder, (card: ShelfCard) => number[]> = {
    // Offers that hold, those that begin soon, then the rest: a thing whose offer is over is a product. In each what is called as was typed is in front.
    // Then products with a price, those without, and those the shops may not have any more. What many chains have is what people buy.
    offers: card => isOnOffer(card)
      ? [Number(card.later), fitOf(card.looked, words)]
      : [2, fitOf(card.looked, words), card.price ? 0 : isUnconfirmed(card) ? 2 : 1, -chainsOf(card)],
    score: card => [-(card.score?.value ?? -Infinity)],
    price: card => [card.price?.priceGr ?? Infinity],
    name: () => [],
    protein: card => [-(proteinOfCard(card) ?? -Infinity)]
  }
  return card => ({ card, ranks: ranks[order](card), name: sortNameOf(card.name) })
}

function inTurn(a: Queued, b: Queued): number {
  const byRank = compareRanks(a.ranks, b.ranks)
  if (byRank !== 0) return byRank
  if (a.name !== b.name) return a.name < b.name ? -1 : 1
  return a.card.id === b.card.id ? 0 : a.card.id < b.card.id ? -1 : 1
}

const queueOf = (cards: readonly ShelfCard[], filters: ShelfFilters): Queued[] => cards.filter(fitsIn(filters)).map(queuedBy(filters)).sort(inTurn)

/** The cards that fit, in the order asked for. */
export const chosenCards = (cards: readonly ShelfCard[], filters: ShelfFilters): ShelfCard[] => queueOf(cards, filters).map(({ card }) => card)

// ---- the list of the server ---------------------------------------------------------------------

/** What to ask the server for, to get the products these filters mean. */
export function questionOf({ query, chains, priced, confirmed, rated, withList, aisle, claims, order }: ShelfFilters, date: LocalDate) {
  const flag = (on: boolean) => (on ? 'true' as const : undefined)
  return {
    date,
    q: query.trim() || undefined,
    chains: chains.join(',') || undefined,
    aisle: aisle === 'all' ? undefined : aisle,
    claims: claims.join(',') || undefined,
    priced: flag(priced),
    confirmed: flag(confirmed),
    rated: flag(rated),
    withList: flag(withList),
    order: order === 'offers' ? 'shelf' as const : order,
    // What stands on the shelves of eleven chains is one thing to whoever looks for it.
    once: 'true' as const
  }
}

/** What the server has for some filters, as far as it was asked for, in its order. */
export interface Served {
  items: readonly ShopProduct[]
  /** How many there are in all. */
  total: number
  /** The last of them is here. */
  whole: boolean
}

/** The person has something of their own to say about it: an offer, over or not, or what they paid. The server knows nothing of that here. */
export const isOwn = ({ offer, paid }: Pick<ShelfCard, 'offer' | 'paid'>): boolean => offer !== null || paid !== null

/** The list grows under the eyes of the person: what is on it already is not made again each time. */
const plainCards = new WeakMap<ShopProduct, { today: LocalDate, card: ShelfCard }>()
/** A product as the server has it. */
function plainCard(product: ShopProduct, today: LocalDate): ShelfCard {
  const made = plainCards.get(product)
  if (made?.today === today) return made.card
  const card = cardsOf([product], [], [], today)[0]!
  plainCards.set(product, { today, card })
  return card
}

/** The products on some cards, by every number their shop has them under. */
const onCards = (cards: readonly ShelfCard[]): Set<string> => new Set(cards.flatMap(({ product }) => (product ? [product, ...twinsOf(product)] : [])).map(({ id }) => id))

/** The person's own cards, then these products, each once. */
export function withOwn(own: readonly ShelfCard[], products: readonly ShopProduct[], today: LocalDate): ShelfCard[] {
  const taken = onCards(own)
  const others = new Map(products.filter(({ id }) => !taken.has(id)).map(product => [product.id, product]))
  return [...own, ...[...others.values()].map(product => plainCard(product, today))]
}

/**
 * The list of the server with the cards of the person in it. Its products stay as they came, and each own card
 * goes where the same order puts it, instead of the product that is on it. One that belongs after the last
 * product that is here waits: what comes before it is not here yet.
 * @param own all the cards that are the person's own (isOwn), also those the filters leave out.
 * @returns the cards, and how many there will be once all of them are here.
 */
export function putAmong(own: readonly ShelfCard[], served: Served, filters: ShelfFilters, today: LocalDate): { cards: ShelfCard[], total: number } {
  const queued = queuedBy(filters)
  const waiting = queueOf(own, filters)
  const all = waiting.length
  const taken = onCards(own)
  const cards: ShelfCard[] = []
  for (const product of served.items) {
    const its = queued(plainCard(product, today))
    while (waiting.length > 0 && inTurn(waiting[0]!, its) < 0) cards.push(waiting.shift()!.card)
    if (!taken.has(product.id)) cards.push(its.card)
  }
  const last = waiting.map(({ card }) => card)
  if (served.whole) {
    cards.push(...last)
    return { cards, total: cards.length }
  }
  // Nothing of the server comes before an offer, so those need not wait even for its first answer.
  if (filters.order === 'offers') cards.push(...last.filter(isOnOffer))
  // The server has counted the products that are on own cards too, where they fit by themselves.
  const counted = own.flatMap(({ product }) => (product ? [plainCard(product, today)] : [])).filter(fitsIn(filters)).length
  return { cards, total: served.total - counted + all }
}
