/**
 * Products of a shop and the offers about them, put together: a thing that is on offer is there
 * once, with what is known from both. Pure functions, web only for now, like offers.ts: there is
 * no version in Dart yet.
 */
import { chainOfShop } from './chains'
import type { Macros } from './nutrition'
import { type OfferUnit, nameKey, namesakeFinder } from './offers'
import { normaliseText } from './text'

/** What a product is known by. */
interface KnownBy {
  name: string
  brand: string | null
  url: string
  foodId: string | null
}

/** The same product under another number of its shop. */
export interface Twin extends KnownBy {
  id: string
}

export interface ProductLike extends KnownBy {
  chain: string
  amount: number | null
  unit: OfferUnit | null
  loose: boolean
  /** Of a product listed twice, the other ones (`withoutDoubles`): an offer about one of them is about this product. */
  sameAs?: readonly Twin[]
}

export interface OfferAbout {
  chain: string
  /** As in the leaflet, with the brand. */
  name: string
  /** The page it was read from. */
  leafletUrl: string | null
  /** The page of its product on the site of the chain. Missing in a copy a device made before there was one. */
  productUrl?: string | null
  matched: { foodId: string | null } | null
  amount: number | null
  unit: OfferUnit | null
}

/**
 * Where what 100 g of a product has is from, the surest first: the page of the shop; the page of its
 * maker, by the barcode or the whole name; the page of another shop, by the barcode; Open Food Facts, by
 * the barcode, or by all the words of its name or all of its ingredients; the table of USDA, for what
 * is the same whoever sells it: fruit, meat, flour, milk. The last is an estimate, from products that
 * are like it.
 */
export const VALUES_FROM = ['label', 'maker', 'elsewhere', 'barcode', 'same', 'table', 'alike'] as const
export type ValuesFrom = (typeof VALUES_FROM)[number]

/** Where its list of ingredients is from. There is no estimate of a list. */
export const INGREDIENTS_FROM = ['label', 'maker', 'elsewhere', 'barcode', 'same'] as const satisfies readonly ValuesFrom[]
export type IngredientsFrom = (typeof INGREDIENTS_FROM)[number]

/**
 * Whose photograph of it is shown: of the shop or, where that has none, of the same product in Open
 * Food Facts, by the barcode, or by all the words of its name where only one product there has them.
 * People take those, so the pack may be an older or a foreign one.
 */
export const PICTURES_FROM = ['shop', 'barcode', 'same'] as const
export type PictureFrom = (typeof PICTURES_FROM)[number]

/**
 * Who delivers from the shops of a chain and shows what they have, for the chains whose own sites show little or refuse
 * programs. The price is what they ask, and that is mostly more than in the shop: on 2026-12-25 the
 * half of 3,546 products of E.Leclerc cost at least 15% more there than in the shop's own one on the net.
 */
export const DELIVERERS = ['glovo', 'wolt', 'pyszne', 'bolt'] as const
export type Deliverer = (typeof DELIVERERS)[number]

/**
 * The chains of which they ask what the shop does, as far as that could be compared: Biedronka at Glovo (36 of 37 prices were
 * those of its leaflets on 2026-12-23), Kaufland there (37 of 43 on 2026-12-25, and the others less), and at Pyszne.pl Carrefour
 * (217 prices, half of them at least 1.00 to 1.02 times those people saw on the shelf) and Żabka (97, 0.99 times). At Wolt the
 * same things cost a fifth to a third more, and the prices of Auchan nobody could compare.
 */
export const PRICED_AS_ON_THE_SHELF: readonly string[] = ['Biedronka', 'Carrefour', 'Kaufland', 'Żabka']

/**
 * Who says that a chain has a product, the surest first: the site of the chain; somebody who
 * delivers from its shops; and Open Food Facts, where it is of a brand only that chain has, or
 * somebody noted that it was bought there. The last knows nothing of whether it is still sold.
 */
export const LISTED_BY = ['site', ...DELIVERERS, 'brand'] as const
export type ListedBy = (typeof LISTED_BY)[number]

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

/** "1,50" is "1.5". */
const plainNumber = (written: string): string => String(Number(written.replace(',', '.')))

/** "Cola 0,5 l" is not "Cola 1,5 l": the numbers in a name tell things apart that its words do not. */
const numbersIn = (name: string) => [...new Set((name.match(/\d+(?:[.,]\d+)?/g) ?? []).map(plainNumber))].sort().join(' ')

/**
 * Which thing an offer is about when no product of a shop is: the chain, the words of the name
 * whatever their order and endings, the numbers in it and the size. Offers of one kind are the
 * same thing, read from two pages, at two prices or in two weeks. The server groups by it too.
 */
export const kindOf = ({ chain, name, amount, unit }: Pick<OfferAbout, 'chain' | 'name' | 'amount' | 'unit'>): string => [chainOfShop(chain), nameKey(name) ?? name.toLowerCase(), numbersIn(name), amount, unit].join('\u0000')

/**
 * Every offer, with the product it is about when that is certain: the site of the chain has it on
 * the page of the product, somebody said which food it is, or both have just the same words. Offers about
 * one product stand together, and so do offers without one that have the chain, the words, the
 * numbers in the name and the size in common: the same thing read from two pages, or at two
 * prices. Of those, the first by `first` is in front. Then the products no offer is about.
 */
export function shelf<Product extends ProductLike, Offer extends OfferAbout>(products: readonly Product[], offers: readonly Offer[], first?: (a: Offer, b: Offer) => number): OnShelf<Product, Offer>[] {
  const known = products.flatMap((product) => [product, ...(product.sameAs ?? [])].map(({ name, brand, url, foodId }) => ({ product, name, brand, url, foodId })))
  const byUrl = new Map<string, Product | null>()
  // One food may be sold by several chains.
  const byFood = new Map<string, Product>()
  const inChain = (chain: string, foodId: string) => `${chain} ${foodId}`
  for (const { product, url, foodId } of known) {
    // An address that several products have, as that of a whole offer does, says nothing about which of them is meant.
    byUrl.set(url, (byUrl.get(url) ?? product) === product && byUrl.get(url) !== null ? product : null)
    if (foodId !== null) byFood.set(inChain(product.chain, foodId), product)
  }
  const chains = new Map<string, (name: string) => { product: Product }[]>()
  const namesakes = (chain: string, name: string): Product[] => {
    let find = chains.get(chain)
    if (!find) {
      find = namesakeFinder(
        known.filter(({ product }) => product.chain === chain),
        ({ name: own, brand }) => `${brand ?? ''} ${own}`
      )
      chains.set(chain, find)
    }
    return find(name).map(({ product }) => product)
  }
  const productOf = (offer: Offer): Product | null => {
    // An offer somebody typed in may be of "Carrefour Express": what that sells are the products of Carrefour.
    const chain = chainOfShop(offer.chain)
    const page = offer.productUrl ?? offer.leafletUrl
    const read = page === null ? undefined : byUrl.get(page)
    if (read && read.chain === chain) return read
    const food = offer.matched?.foodId ? byFood.get(inChain(chain, offer.matched.foodId)) : undefined
    if (food && sameSize(offer, food)) return food
    return namesakes(chain, offer.name).find((product) => sameSize(offer, product)) ?? null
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

// ---- one product listed twice -------------------------------------------------------------------

/** A product of a shop with all that may tell it from another one of the same name. */
export interface ListedProduct extends ProductLike {
  id: string
  /** Which shop of the chain it is from, where each has a range and prices of its own. */
  shop?: string | null
  barcode: string | null
  priceGr: number | null
  hasPicture: boolean
  per100: Macros | null
  per100From: ValuesFrom | null
  ingredients: string | null
  ingredientsFrom: IngredientsFrom | null
}

/** The words and numbers of a text as they stand, endings and all; only "200g" is "200 g", and "2,7 %" is "2.7%". */
const wordsAsWritten = (text: string): string[] => (normaliseText(text).match(/\p{L}+|\d+(?:[.,]\d+)?/gu) ?? []).map((word) => (/^\d/.test(word) ? plainNumber(word) : word))

/** All the words and numbers of a name and its brand, in any order: the same for two names only where they say just the same. */
export const wordsKey = ({ brand, name }: Pick<ProductLike, 'brand' | 'name'>): string => [...new Set(wordsAsWritten(`${brand ?? ''} ${name}`))].sort().join(' ')

/**
 * Products of one chain that neither their names nor their sizes tell apart: one listed twice, or
 * two that the shop calls the same. Every word counts, unlike in nameKey, which eggs M and L, milk
 * with and without "UHT" or tomatoes with and without "BIO" have in common. Without a size nothing
 * is certain.
 */
export function namedTheSame<Product extends ProductLike>(products: readonly Product[]): Product[][] {
  const groups = new Map<string, Product[]>()
  for (const product of products) {
    const { chain, amount, unit, loose } = product
    if (amount === null) continue
    const key = [chain, wordsKey(product), amount, unit, loose].join('\u0000')
    groups.set(key, [...(groups.get(key) ?? []), product])
  }
  return [...groups.values()].filter(({ length }) => length > 1)
}

/** Said of the product itself. What was found by its name, as the page of a maker may be, is the same for every product of that name, so it tells nothing. */
const isOwn = (from: ValuesFrom | null): boolean => from === 'label' || from === 'elsewhere' || from === 'barcode'
const ownValues = ({ per100, per100From }: ListedProduct): Macros | null => (isOwn(per100From) ? per100 : null)
const ownList = ({ ingredients, ingredientsFrom }: ListedProduct): string | null => (ingredients !== null && isOwn(ingredientsFrom) ? wordsAsWritten(ingredients).join(' ') : null)

/** What is missing on one side contradicts nothing. */
const differ = (a: string | number | null, b: string | number | null): boolean => a !== null && b !== null && a !== b

/**
 * Whether two products of one name and size are one product. The name alone does not say so:
 * Biedronka has a rice dessert in two flavours that only the photographs tell apart. So nothing
 * that is known of both may differ, and one thing at least has to say it is the same: the barcode,
 * the ingredients, the photograph, or the table of what is the same whoever sells it.
 */
function isOneProduct<Product extends ListedProduct>(a: Product, b: Product, samePhoto: (a: Product, b: Product) => boolean): boolean {
  const [values, otherValues] = [ownValues(a), ownValues(b)]
  const [list, otherList] = [ownList(a), ownList(b)]
  if (differ(a.barcode, b.barcode) || differ(list, otherList)) return false
  // In two shops of a chain the same words are the same thing, at another price.
  if (a.shop && b.shop && a.shop !== b.shop) return true
  // Of two prices, or one, either product left out would take something away.
  if (a.priceGr !== b.priceGr) return false
  if (values && otherValues && (Object.keys(values) as (keyof Macros)[]).some((nutrient) => differ(values[nutrient], otherValues[nutrient]))) return false
  return (a.barcode !== null && a.barcode === b.barcode) || (list !== null && list === otherList) || (a.per100From === 'table' && b.per100From === 'table') || samePhoto(a, b)
}

/**
 * Dino has pages that only show a product: a name and a photograph, with no price and no barcode.
 * Where another page of the same words and size has a price, it is that product: there is nothing
 * the first one could contradict, and nothing is lost with it. What is weighed has no size there:
 * "Ananas" is the pineapple with a price for a kilogram. Of two that are only shown, the first by
 * number stays. Tried on 2026-12-23 on 325 such pages and 340 with a price: 26 were of a product
 * with a price, and none was taken for another one.
 */
function shownAgain<Product extends ListedProduct>(products: readonly Product[]): [again: Product, stays: Product][] {
  const byWords = new Map<string, Product[]>()
  for (const product of products) if (product.chain === 'Dino') byWords.set(wordsKey(product), [...(byWords.get(wordsKey(product)) ?? []), product])
  return [...byWords.values()].flatMap((group) => {
    const priced = group.filter(({ priceGr }) => priceGr !== null)
    const shown = group.filter(({ priceGr, barcode }) => priceGr === null && barcode === null).sort((a, b) => (a.id < b.id ? -1 : 1))
    return shown.flatMap((product, at) => {
      const { amount, unit } = product
      const stays = [...priced, ...shown.slice(0, at)].find((other) => (amount === null ? other.amount === null || other.loose : other.amount === amount && other.unit === unit))
      return stays ? [[product, stays] satisfies [Product, Product]] : []
    })
  })
}

type InShop = Pick<ListedProduct, 'brand' | 'name' | 'shop' | 'barcode'>

/** Whether two names, with their brands, have a word in common. */
const shareAWord = (a: InShop, b: InShop): boolean => {
  const words = new Set(wordsKey(a).split(' ').filter((word) => /\p{L}{3}/u.test(word)))
  return wordsKey(b).split(' ').some((word) => words.has(word))
}

/**
 * A chain whose shops have ranges and prices of their own may be read in several of them. There a barcode
 * is enough to know a product again, as long as the names have a word in common: each shop writes them in its own way, and has
 * its own price.
 */
export function soldInSeveral<Product extends InShop>(products: readonly Product[]): Product[][] {
  const byBarcode = new Map<string, Product[]>()
  for (const product of products) if (product.shop && product.barcode !== null) byBarcode.set(product.barcode, [...(byBarcode.get(product.barcode) ?? []), product])
  return [...byBarcode.values()].filter((group) => new Set(group.map(({ shop }) => shop)).size > 1)
}

const sureness = (from: ValuesFrom | null): number => (from === null ? VALUES_FROM.length : VALUES_FROM.indexOf(from))

/** First the one whose values are the surest, then its list, then one with a photograph and a barcode. Of equals the lower number, so that every week it is the same one. */
const saysMore = (a: ListedProduct, b: ListedProduct): number =>
  sureness(a.per100From) - sureness(b.per100From)
  || sureness(a.ingredientsFrom) - sureness(b.ingredientsFrom)
  || Number(b.hasPicture) - Number(a.hasPicture)
  || Number(b.barcode !== null) - Number(a.barcode !== null)
  || (a.id < b.id ? -1 : 1)

/**
 * Every product once: Biedronka lists some under two numbers, and so does Dino, and two shops of one chain have
 * much in common. The one that says more stays, with what the others are known by in `sameAs`. When in doubt both stay: the same thing twice is a smaller
 * mistake than a thing that is not there. Whether two photographs are one, only the server can see.
 */
export function withoutDoubles<Product extends ListedProduct>(products: readonly Product[], samePhoto: (a: Product, b: Product) => boolean): (Product & { sameAs: Twin[] })[] {
  const sameAs = new Map<Product, Twin[]>()
  const leftOut = new Set<Product>()
  const leaveOut = (product: Product, stays: Product) => {
    const { id, name, brand, url, foodId } = product
    sameAs.set(stays, [...(sameAs.get(stays) ?? []), { id, name, brand, url, foodId }, ...(sameAs.get(product) ?? [])])
    leftOut.add(product)
  }
  for (const group of soldInSeveral(products)) {
    const [stays, ...others] = [...group].sort(saysMore)
    for (const product of others) if (product.shop !== stays!.shop && shareAWord(product, stays!)) leaveOut(product, stays!)
  }
  for (const group of namedTheSame(products.filter((product) => !leftOut.has(product)))) {
    const kept: Product[] = []
    for (const product of [...group].sort(saysMore)) {
      const same = kept.find((other) => isOneProduct(other, product, samePhoto))
      if (same) leaveOut(product, same)
      else kept.push(product)
    }
  }
  for (const [again, stays] of shownAgain(products.filter((product) => !leftOut.has(product)))) leaveOut(again, stays)
  return products.filter((product) => !leftOut.has(product)).map((product) => ({ ...product, sameAs: sameAs.get(product) ?? [] }))
}
