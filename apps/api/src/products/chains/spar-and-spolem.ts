/**
 * SPAR in Warsaw (e-spar.com.pl) and Społem in its Hale Banacha (www.espolem.pl) sell through one and the same program. Its lists
 * come as JSON, for anybody who asks. On 25 December 2026 they came 200 products at a time, and all of them without naming a
 * shelf: 12,365 of SPAR on 62 pages, 6,846 of Społem on 35. Each product has the number of its shelf, and next to every page
 * stands the whole tree of shelves. What is in a product, and its barcode, only its page says.
 */
import type { Ask, Tile } from '../tiles'
import { isNoFood } from './in-words'

export interface TownShop {
  /** With the town in it, which stands for the shop. */
  site: string
  /** As people know it: "Warszawa". */
  shop: string
  /** In front of its numbers, where the chain is read in other places as well. */
  mark?: string
}

interface Shelf {
  label: string
  category_id: number
  /** Those below it. */
  items_expanded?: Shelf[] | null
}

interface Item {
  product_id: number
  name: string
  brand: string | null
  url: string
  category_id: number
  /** In grosze. */
  current_price: number
  old_price: number
  /** "price_deal" for one that is in the leaflet. */
  flags: string[] | null
  /** "SZT", or "KG" for what is weighed. */
  unit: string
  /** How much of what its price is also given for is in it: "0,250" of "KG". */
  pack_count: string
  pack_unit: string
  photos: { url: string, width: number | string }[] | null
}

interface Page {
  products: Item[]
  records: number
  facets: Shelf[]
}

const AT_A_TIME = 200

const NO_FOOD = /(?<!bez)alkohol|monopolow|zwierz|dla (?:kot|ps)ów|przemysłow|szkoln|szkoła|chemi|kosmety|higieni|drogeri|perfum|stalco|zabawk|dla domu|dom i ogr|kuchnia i łaz|moda i|okoliczności|okazjonal|prezentow|siłowni|kwiaty|suplement/i
const FOR_CHILDREN = /^(?:artykuły dziecięce|dla dzieci)/i
/** What stands next to nappies and toys. */
const FED_TO_CHILDREN = /spożyw|kaszk|deser|soczk|obiad/i
const isFood = ([widest = '', next, ...rest]: readonly string[]): boolean =>
  widest !== '' && !NO_FOOD.test([widest, next, ...rest].join(' / ')) && (!FOR_CHILDREN.test(widest) || next === undefined || FED_TO_CHILDREN.test(next))

const pathsOf = (shelves: readonly Shelf[], above: readonly string[] = []): [number, string[]][] =>
  shelves.flatMap(({ label, category_id: id, items_expanded: below }) => {
    const path = [...above, label.replace(/\s+/g, ' ').trim()]
    return [[id, path], ...pathsOf(below ?? [], path)]
  })

/** What stands in place of a brand: a shelf, "producer of meat", "other producers", or a country, as with most fruit. */
const NO_BRAND = /^(?:|brak|ow|owoce|warzywa|pozostali producenci|producent \p{L}+|mix brands|import)$/iu
const COUNTRY = /^(?:polska|hiszpania|włochy|grecja|holandia|niemcy|francja|turcja|maroko|egipt|izrael|rpa|chiny|indie|tajlandia|wietnam|brazylia|chile|peru|ekwador|kolumbia|kostaryka|meksyk|argentyna)$/i
/** "w BURAKI KG.", "W KIWI SZT.": a sign for vegetables and fruit, which people do not need. */
const SIGN = /^[wW] (?=\p{Lu}{2})/u

/** One price is below the other when it is on offer. Of what the leaflet has at one price alone nobody says how long it costs that, or what it costs else. */
function pricesOf({ current_price: now, old_price: always, flags }: Item): Pick<Tile, 'priceGr' | 'regularPriceGr'> {
  if (always > now) return { priceGr: now, regularPriceGr: always }
  return { priceGr: flags?.includes('price_deal') ? null : now }
}

function tileOf(item: Item, path: string[], { site, shop, mark = '' }: TownShop): Tile {
  const brand = item.brand?.trim() ?? ''
  const photos = (item.photos ?? []).filter(({ url }) => !/\/brak\w*\.\w+$/.test(url)).toSorted((a, b) => Number(b.width) - Number(a.width))
  return {
    id: `${mark}${item.product_id}`,
    name: item.name.replace(SIGN, ''),
    brand: NO_BRAND.test(brand) || COUNTRY.test(brand) ? null : brand,
    url: `${site}${item.url}`,
    photo: photos[0]?.url ?? null,
    path,
    size: item.pack_count && item.pack_unit ? `${item.pack_count} ${item.pack_unit}` : null,
    byWeight: item.unit === 'KG',
    ...pricesOf(item),
    ...(FOR_CHILDREN.test(path[0]!) && { forChildren: true }),
    shop
  }
}

/** All the food of the shop. */
export async function tilesOf(ask: Ask, tell: (text: string) => void, town: TownShop): Promise<Tile[]> {
  const items = new Map<number, Item>()
  const paths = new Map<number, string[]>()
  for (let page = 1, came = 0, all = 1; came < all; page++) {
    const { products, records, facets } = JSON.parse(await ask(`${town.site}/products/getDataProvidersData?sort=name.asc&page=${page}&page-size=${AT_A_TIME}`)) as Page
    came += products.length
    all = records
    // It counts some dozens of things that it does not show.
    if (products.length === 0 && came > all * 0.9) break
    if (products.length === 0) throw new Error(`${town.site} has shown ${came} of its ${all} products`)
    if (page === 1) for (const [id, path] of pathsOf(facets)) paths.set(id, path)
    for (const item of products) items.set(item.product_id, item)
    if (page % 10 === 0) tell(`${town.shop}: ${came} of ${all} products read`)
  }
  return [...items.values()].flatMap((item) => {
    const path = paths.get(item.category_id) ?? []
    return isFood(path) && !isNoFood(item.name) ? [tileOf(item, path, town)] : []
  })
}
