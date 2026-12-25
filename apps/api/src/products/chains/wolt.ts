/**
 * Lewiatan, Groszek and Chata Polska at Wolt, which delivers from their shops. What the page of a shop there shows comes from
 * a list that answers anybody: first the shelves, then what stands on one, fifty things at a time, with a name, a price,
 * a photograph and mostly a barcode. For some things there is also a page with what is printed on the pack: the ingredients,
 * and the values in 100 g.
 *
 * Seen on 25 December 2026. The shops of Lewiatan and Groszek belong to many people, and each has a range and prices of its own.
 * All that show themselves there are in Warsaw, eight of either chain. Of the 5236 foods of Lewiatan the first shop here has
 * 46 in 100, the first two 76, three 87, and then 92, 96, 97 and 99. Of the 7869 of Groszek the first three have 69, 88 and 97,
 * and the other five 3 together, so these are not asked. Chata Polska has one shop there. That is 1007, 331 and 66 questions.
 *
 * The price is that of the first shop here which has the thing. A thing has another number in every shop, so it goes by its
 * barcode, or its words. What a thing costs without the offer it is on stands next to its price, but never the last day.
 */
import { normaliseText } from '@baseline/shared'
import { sizeIn } from '../kinds'
import { readMakerPage } from '../maker-pages'
import { again } from '../patience'
import type { Ask, ListedShop, Tile } from '../tiles'
import { inShops, numberFor } from './delivered'

const LISTS = 'https://consumer-api.wolt.com/consumer-api/consumer-assortment/v1/venues/slug'
const LABELS = 'https://prodinfo.wolt.com/pl'

interface Shelf {
  name: string
  slug: string
  subcategories?: Shelf[]
}

interface Item {
  id: string
  name: string
  /** In grosze; for a kilogram of what is weighed. 0 or 99,900 where nobody has said it yet, and tiles.ts knows both. */
  price: number
  /** What it costs without the offer it is on. */
  original_price: number | null
  barcode_gtin: string | null
  images: { url: string }[]
  /** "500 g", "1 pcs" */
  unit_info: string | null
  sell_by_weight_config: object | null
  /** In thousandths. */
  alcohol_permille: number
  /** There is a page with what is printed on the pack. */
  has_extra_info: boolean
}

interface Page {
  items: Item[]
  metadata: { next_page_token: string | null }
}

// ---- the shelves --------------------------------------------------------------------------------

/** The widest shelves without food, and those of all sorts, where what little food there is stands on another one as well. */
const NO_FOOD = /^(?:akcesoria|alkohol|apteczk|artykuly (?:dla|domowe|gospodarcze)|chemia|dla zwierzat|dom |drogeria|grill|higiena|kwiaty|na prezent|okazjonalne|prezerwatywy|super ceny|suplementy|testy|torby|znicze)/
/** The narrowest. */
const NO_FOOD_THERE = /^(?:akcesoria|artykuly (?:higieniczne|szkolne)|brandy|cydr|czysty lod|gin|likier|piwo|slomki|suplementy|whiskey|wino|wodka|zabawki)/
const FOR_CHILDREN = /^(?:artykuly dzieciece|dla dzieci)/
/** The same things stand on a shelf that says what they are. */
const OF_ALL_KINDS = /^(?:produkty bio|wege)/

interface Leaf {
  slug: string
  path: string[]
}

function leavesOf(shelves: readonly Shelf[], above: readonly string[] = []): Leaf[] {
  return shelves.flatMap(({ name, slug, subcategories = [] }) => {
    const path = [...above, name.trim()]
    const isFood = above.length > 0 || !NO_FOOD.test(normaliseText(name))
    return !isFood ? [] : subcategories.length > 0 ? leavesOf(subcategories, path) : NO_FOOD_THERE.test(normaliseText(name)) ? [] : [{ slug, path }]
  })
}

const widest = ({ path: [name = ''] }: Leaf): string => normaliseText(name)

// ---- the things ---------------------------------------------------------------------------------

/** More than half a percent, but for vinegar. */
const isAlcohol = ({ alcohol_permille, name }: Item): boolean => alcohol_permille > 5 && !/(?<!\p{L})oc(?:et|tu|ty)(?!\p{L})/iu.test(name)

interface Venue {
  town: string
  slug: string
  /** Its number, which the pages of what is on the pack ask for. */
  id: string
  /** As a person would say which shop it is. */
  shop: string
}

function tileOf(item: Item, { path }: Leaf, { town, slug, shop }: Venue): Tile | null {
  if (isAlcohol(item)) return null
  const name = item.name.replace(/\s+/g, ' ').trim()
  const byWeight = item.sell_by_weight_config !== null
  const tile = { name, size: item.unit_info?.replace('pcs', 'szt.') ?? sizeIn(name), byWeight, barcode: item.barcode_gtin }
  return {
    id: numberFor(tile),
    ...tile,
    url: `https://wolt.com/pl/pol/${town}/venue/${slug}/itemid-${item.id}`,
    photo: item.images[0]?.url ?? null,
    path,
    priceGr: item.price,
    ...(item.original_price !== null && item.original_price > item.price && { regularPriceGr: item.original_price }),
    ...(FOR_CHILDREN.test(normaliseText(path[0]!)) && { forChildren: true }),
    shop,
    listedBy: 'wolt'
  }
}

/** The things of one shop with something to eat or to drink on its shelves. */
async function tilesIn(ask: Ask, venue: Venue, labelled: Set<string>): Promise<Tile[]> {
  const list = `${LISTS}/${venue.slug}/assortment`
  const { categories } = JSON.parse(await again(ask, `${list}?language=pl`)) as { categories: Shelf[] }
  const leaves = leavesOf(categories).toSorted((a, b) => Number(OF_ALL_KINDS.test(widest(a))) - Number(OF_ALL_KINDS.test(widest(b))))
  const tiles: Tile[] = []
  for (const leaf of leaves) {
    let next: string | null = null
    do {
      const further = next === null ? '' : `&page_token=${encodeURIComponent(next)}`
      const { items, metadata } = JSON.parse(await again(ask, `${list}/categories/slug/${leaf.slug}?language=pl${further}`)) as Page
      for (const item of items) {
        const tile = tileOf(item, leaf, venue)
        if (tile) tiles.push(tile)
        if (tile && item.has_extra_info) labelled.add(tile.url)
      }
      // After fifty things that are the last there is one more page, with nothing on it.
      next = items.length > 0 ? metadata.next_page_token : null
    } while (next !== null)
  }
  return tiles
}

// ---- what is on the pack ------------------------------------------------------------------------

const NAME = /<h2[^>]*>([\s\S]*?)<\/h2>/
const BARCODE = />GTIN<\/h3><p[^>]*>(\d+)/
/** Without it "Zawiera: mleko" of the allergens would look like the list. */
const INGREDIENTS = />Składniki<\/h3>([\s\S]*?)<\/div>/
/** The values are of the tea in the cup, and not of what is in the box. */
const BREWED = /napar/i

function listed(chain: string, venues: readonly Venue[]): ListedShop {
  /** The addresses of what has such a page, known once the lists are read. */
  const labelled = new Set<string>()
  const numbers = new Map(venues.map(({ slug, id }) => [slug, id]))
  return {
    chain,
    hosts: [LISTS, LABELS].map((address) => new URL(address).hostname),
    photos: ['imageproxy.wolt.com', 'wolt-menu-images-cdn.wolt.com'],
    list: (ask, tell) => inShops(venues, (venue) => tilesIn(ask, venue, labelled), tell),
    page: {
      of({ url }) {
        const [, slug = '', item] = /\/venue\/([^/]+)\/itemid-(\w+)$/.exec(url) ?? []
        return labelled.has(url) ? `${LABELS}/${numbers.get(slug)}/${item}` : null
      },
      read(html) {
        const [label] = readMakerPage(html, { name: NAME, ingredients: INGREDIENTS, barcode: BARCODE })
        if (!label) return null
        return { barcode: label.barcodes[0] ?? null, ingredients: INGREDIENTS.test(html) ? label.ingredients : null, per100: BREWED.test(html) ? null : label.per100 }
      }
    }
  }
}

const inWarsaw = (slug: string, id: string, place: string): Venue => ({ town: 'warsaw', slug, id, shop: `Warszawa, ${place}` })

/** Those that add the most to the ones before them, in this order. */
export const lewiatan = listed('Lewiatan', [
  inWarsaw('lewiatan-podczaszyskiego', '68f8a829f7b3784fe2e05be6', 'Podczaszyńskiego'),
  inWarsaw('lewiatan-jzefosaw', '6887848d0b86379695fe5438', 'Józefosław'),
  inWarsaw('lewiatan-sluzewiec', '5fa3f0bf8501265373b1bf88', 'Służewiec'),
  inWarsaw('lewiatan-wilanow', '5fa3e1a983b0d5eae1322dd5', 'Wilanów'),
  inWarsaw('lewiatan-organic', '5f993d0670ab0155ab0d0e6c', 'Mokotów'),
  inWarsaw('lewiatan-marina-mokotw', '60bf5722c2c49c2b63c722c2', 'Marina Mokotów'),
  inWarsaw('lewiatan-wola', '63f49ba187cf1f82e66b3f64', 'Wola'),
  inWarsaw('lewiatan-zoliborz', '5fa3ed3283b0d5eae1323d52', 'Żoliborz')
])
export const groszek = listed('Groszek', [
  inWarsaw('groszek-na-mlodzieczej', '699717d5f8f50332506f6a60', 'Młodzieńcza'),
  inWarsaw('groszek-wolska', '6356b3f029aa10a4bfe09cfe', 'Wolska'),
  inWarsaw('groszek-na-jagielloskiej', '67e4138f30ea8f5ed002f610', 'Jagiellońska')
])
export const chataPolska = listed('Chata Polska', [{ town: 'wroclaw', slug: 'chata-polska', id: '68a4443eada05295461981c2', shop: 'Wrocław, Chorwacka' }])
