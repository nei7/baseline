/**
 * Aldi. Its site shows what the shops have, and next to nothing of what it costs: on 25 December 2026 there were 1,862
 * products, three in four of them food, and 110 of those had a price. No barcode, no ingredients and no values are on it.
 *
 * Every page carries what it shows as JSON for its own scripts. The shelves are in the map of the site, and each has all of
 * its products in one page, 117 at the most. Every tenth product stood on no shelf: those of the week are on the page of
 * offers, and the others, as what comes in for Christmas, only have a page of their own, which the other map knows.
 */
import { type LocalDate, localDateAt, normaliseText } from '@baseline/shared'
import { unlessGone } from '../../http/asking'
import { plain } from '../../leaflets/sources'
import { type Described, sized, toldApart, withKind } from '../kinds'
import type { Ask, ListedShop, Tile } from '../tiles'

const SITE = 'https://www.aldi.pl'
const PAGES = `${SITE}/sitemaps/.aldi-nord-sitemap-pages.xml`
const PRODUCTS = `${SITE}/sitemaps/.aldi-nord-sitemap-products.xml`
const OFFERS = `${SITE}/oferty.html`

interface Product {
  objectID: string
  /** The end of its address. */
  productSlug: string
  name: string
  brandName?: string | null
  /** "opak. 400 g - 400 g", "Cena za kg". */
  salesUnit?: string | null
  shortDescription?: string | null
  longDescription?: string | null
  /** "Nabiał i jaja > Jaja", of one that stands on a shelf. */
  hierarchicalCategories?: { lvl1?: string[] } | null
  /** Nearly always the end of the address of a shelf. */
  mainCategoryID?: string | null
  assets?: { type: string, url: string }[] | null
  currentPrice?: {
    priceValue: number
    basePrice?: { basePriceValue: number, basePriceScale: string }[] | null
    /** In seconds. A price that is there to stay ends at 0. */
    validFrom: number
    validUntil: number
  } | null
}

interface Carried {
  page: { '@name': string, title: string, '@ancestors': { label: string }[] }
  /** What it has asked its own server for: JSON within JSON, a list of the name of each question with the answer. */
  apiData?: string | null
  /** What the search has found for a shelf. */
  algoliaState?: { initialResults?: Record<string, { results: { hits: Product[], nbHits: number }[] }> } | null
}

function carriedBy(html: string): Carried {
  const json = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1]
  if (json === undefined) throw new Error('A page of Aldi carries no data')
  return (JSON.parse(json) as { props: { pageProps: Carried } }).props.pageProps
}

interface Answers {
  OFFER_GET?: { res?: { algoliaDataMap?: Record<string, Product> } | null }
  PRODUCT_DETAIL_GET?: { res?: { products?: Product[] } | null }
}
const answersOn = (html: string): Answers => Object.fromEntries(JSON.parse(carriedBy(html).apiData ?? '[]') as [keyof Answers, Answers[keyof Answers]][])

const addressesIn = (map: string): string[] => [...map.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(([, address]) => plain(address!))
const IS_SHELF = /\/produkty\/[^/]+\/[^/]+\.html$/

/** The names of a shelf and of what it is a part of. The first two above every shelf are the site itself. */
const pathOf = ({ page }: Carried): string[] => [...page['@ancestors'].slice(2).map(({ label }) => label), page.title]

/** All that stands on a shelf. */
function productsOn({ page, algoliaState }: Carried): Product[] {
  const found = Object.values(algoliaState?.initialResults ?? {}).flatMap(({ results }) => results)
  if (found.some(({ hits, nbHits }) => hits.length < nbHits)) throw new Error(`Aldi shows only a part of its shelf ${page.title}`)
  return found.flatMap(({ hits }) => hits)
}

/** Shelves without food. On a wide one, as that of Christmas, sweets stand next to toys. */
const NO_FOOD = /artykuły (?:do|higieniczne)|chemia|kosmetyki|moda|dla zwierząt|pielęgnacja|pieluchy|karty podarunkowe|zabawki|fajerwerki/i
/** What stands among food by mistake, or is sold as a medicine: on 25 December 2026 a syrup, two kinds of tablets, and something for the scent of a fridge. */
const NEITHER = /suplement diety|tablet\p{L}* musując|odświeżacz/iu
/** What comes in for Christmas under the shop's own brand for it, all of it food, stands together on no shelf of the site. */
const FOR_CHRISTMAS = 'gourmet'
const SOLD_BY_MEASURE = /\d\s*(?:k?g|m?l)(?!\p{L})|cena za|na wagę/iu

/**
 * Whether something that stands on no shelf is food. A newer photograph is kept under the number of the shop's own group of goods,
 * of which 2 to 11 are food: "/06_fresh-meat-fish/". Of the others food is what is sold by the gram or the millilitre. On
 * 25 December 2026 that was so of all but one of 134 foods, a cake without a size, and of none of the 43 other things.
 */
function isFoodOnNoShelf({ assets, mainCategoryID, salesUnit }: Product): boolean {
  const group = assets?.map(({ url }) => /\/dam\/products\/(\d\d)_/.exec(url)?.[1]).find((number) => number !== undefined)
  return group === undefined ? mainCategoryID === FOR_CHRISTMAS || SOLD_BY_MEASURE.test(salesUnit ?? '') : Number(group) >= 2 && Number(group) <= 11
}

/**
 * The number of a product without that of its variant: in 2026 the shop began to write 3980003 for what was 398 and 98910000 for what
 * was 9891, and has some things under both for a while. A number of seven digits that begins with 80 is a whole one, whatever its end.
 */
const articleOf = (id: string): string => id.replace(/^((?!80)\d{3}|\d{4}|\d{7})000\d$/, '$1').replace(/^0+/, '')

/** What two entries of one product say together, the first one where both do. */
const joined = (first: Product, other: Product): Product => ({ ...other, ...Object.fromEntries(Object.entries(first).filter(([, value]) => value !== null && value !== '')) }) as Product

const dayOf = (seconds: number): LocalDate => localDateAt(new Date(seconds * 1000), 'Europe/Warsaw')

function priceOf({ currentPrice, salesUnit }: Product, byWeight: boolean): Pick<Tile, 'priceGr' | 'offerFrom' | 'offerTo'> {
  if (!currentPrice) return {}
  const { priceValue, basePrice, validFrom, validUntil } = currentPrice
  // "cena za 100 g" stands next to the price of 100 g, or next to that of a kilogram, which is then given a second time.
  const ofKilogram = basePrice?.find(({ basePriceScale }) => /^(?:1 )?kg$/.test(basePriceScale))?.basePriceValue ?? (/100 g/.test(salesUnit ?? '') ? 10 * priceValue : priceValue)
  return { priceGr: Math.round((byWeight ? ofKilogram : priceValue) * 100), ...(validUntil > 0 && { offerFrom: dayOf(validFrom), offerTo: dayOf(validUntil) }) }
}

/** Its photographs are 1,280 pixels wide unless one asks for less, but for the newer ones, which are on another host and have one size. */
function photoOf({ assets }: Product): string | null {
  const address = (assets?.find(({ type }) => type === 'primary') ?? assets?.[0])?.url.trim()
  return address?.includes('.scene7.com/') ? `${address}?wid=480` : (address ?? null)
}

function describedBy(product: Product, path: string[]): Described {
  const { objectID, productSlug, name, brandName, salesUnit } = product
  const beside = product.shortDescription || product.longDescription
  const byWeight = /cena za|na wagę/i.test(salesUnit ?? '')
  const tile: Tile = {
    id: articleOf(objectID),
    // "Olej konopny/z ostropestu" is two oils.
    ...sized(withKind(name.replace(/(?<=\p{L}{2})\s?\/\s?(?=\p{L}{2}|z )/gu, ' lub '), beside), salesUnit),
    brand: brandName?.replace(/[®™]/g, '') ?? null,
    url: `${SITE}/produkt-szczegoly/${productSlug}.html`,
    photo: photoOf(product),
    path,
    byWeight,
    ...priceOf(product, byWeight),
    ...((/karmienie/i.test(path.at(-1) ?? '') || /niemowl|od \d+\.? m/i.test(`${name} ${beside}`)) && { forChildren: true })
  }
  return { tile, beside }
}

/** A name of a shelf as its address has it, or a product, which leave out a hyphen or put in another. */
const lettersOf = (name: string): string => normaliseText(name).replace(/[^a-z]/g, '')

async function list(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const shelves = addressesIn(await ask(PAGES)).filter((address) => IS_SHELF.test(address))
  const found: Product[] = []
  const pathCalled = new Map<string, string[]>()
  for (const [at, address] of shelves.entries()) {
    const html = await ask(address).catch(unlessGone)
    if (html === '') continue
    const shelf = carriedBy(html)
    pathCalled.set(lettersOf(shelf.page['@name']), pathOf(shelf))
    found.push(...productsOn(shelf))
    if ((at + 1) % 25 === 0) tell(`${at + 1} of ${shelves.length} shelves read`)
  }
  if (found.length === 0) throw new Error('No shelf of Aldi has anything on it')
  found.push(...Object.values(answersOn(await ask(OFFERS)).OFFER_GET?.res?.algoliaDataMap ?? {}))

  const shown = new Set(found.map(({ productSlug }) => productSlug))
  const alone = addressesIn(await ask(PRODUCTS)).filter((address) => !shown.has(/([^/]+)\.html$/.exec(address)?.[1] ?? ''))
  tell(`${alone.length} products stand on no shelf`)
  for (const address of alone) {
    const html = await ask(address).catch(unlessGone)
    if (html !== '') found.push(...(answersOn(html).PRODUCT_DETAIL_GET?.res?.products?.slice(0, 1) ?? []))
  }

  const byArticle = new Map<string, Product>()
  // The longer number is the newer one, and has the price.
  for (const product of found.toSorted((a, b) => b.objectID.length - a.objectID.length)) {
    const before = byArticle.get(articleOf(product.objectID))
    byArticle.set(articleOf(product.objectID), before ? joined(before, product) : product)
  }
  return toldApart([...byArticle.values()].flatMap((product) => {
    const { hierarchicalCategories, mainCategoryID, name, shortDescription } = product
    const shelf = hierarchicalCategories?.lvl1?.[0]?.split(' > ') ?? pathCalled.get(lettersOf(mainCategoryID ?? ''))
    const isFood = !NEITHER.test(`${name} ${shortDescription}`) && (shelf ? !NO_FOOD.test(shelf.join(' > ')) : isFoodOnNoShelf(product))
    return isFood ? [describedBy(product, shelf ?? (mainCategoryID ? [mainCategoryID] : []))] : []
  }))
}

export const aldi: ListedShop = {
  chain: 'Aldi',
  hosts: ['www.aldi.pl'],
  photos: ['s7g10.scene7.com', 'prd.an-pcm.com'],
  list
}
