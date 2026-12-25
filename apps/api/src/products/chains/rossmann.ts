/**
 * Rossmann (rossmann.pl), a chain of drugstores: 2,950 things to eat and drink on 25 December 2026, every fifth of them for small
 * children. All that its lists and pages show is carried in their scripts as well, and that is what is read. The prices are those of its
 * online shop: "ceny online i w drogeriach stacjonarnych mogą się różnić".
 */
import { type ListedShop, type PageSays, type Tile, makersBarcode } from '../tiles'
import { insideOf, isNoFood, pieceOf, tableOf, typedIn } from './in-words'
import { thingsOn } from './shelf-by-shelf'

const SITE = 'https://www.rossmann.pl'
const SHELVES = ['zywnosc,14075', 'dziecko/jedzenie-dla-dzieci,14023']
/** Spoons and pills stand on these shelves as well. */
const NO_FOOD = /^(?:Dom i ogród|Zdrowie)-/
const FOR_CHILDREN = /^Dziecko-/

interface Item {
  id: number
  brand: string
  /** What the maker calls it, if anything: "BIO od pokoleń". What it is stands in the caption. */
  name: string
  caption: string
  /** "20x2 g", "1 000 g" with a space that does not break. */
  unit: string
  /** Of every pack it has come in. */
  eanNumber?: string[]
  navigateUrl: string
  /** "Żywność-Słodycze-Batony i wafelki" */
  category: string
  price: number
  oldPrice?: number
  promotionFrom?: string
  promotionTo?: string
  pictures?: { large: string }[]
}

/** What the script of a list carries, and that of the page of a product. */
interface Carried {
  pageProps?: { dehydratedFilters: { queries: { queryKey: { page?: number }[], state: { data: { items: Item[], totalPages: number } } }[] } }
  initialState?: { product?: { product: object | null, productDetails: { data: { type: string, html?: string, table?: string[][] }[] } | null } }
}
function carriedOn(html: string): Carried {
  const script = pieceOf(html, /<script id="__NEXT_DATA__"[^>]*>/, '</script>')
  return script === '' ? {} : (JSON.parse(script) as { props: { pageProps: Carried } }).props.pageProps
}

/** Most of what a chain of drugstores calls that is protein in powder and shots. By law some teas, juices and syrups are called that too. */
const isSupplement = (name: string): boolean => /suplement diety/i.test(name) && !/(?<!\p{L})(?:herbat\p{L}*|sok|syrop|ziół)(?!\p{L})/iu.test(name)

const inGrosze = (zloty: number): number => Math.round(zloty * 100)
const nameOf = ({ name, caption }: Item): string => `${name.trim()} ${caption}`.trim()
const isFood = (item: Item): boolean => !NO_FOOD.test(item.category) && !isNoFood(nameOf(item)) && !isSupplement(nameOf(item))

function tileOf(item: Item): Tile {
  const { id, brand, unit, eanNumber = [], navigateUrl, category, price, oldPrice = 0, promotionFrom, promotionTo, pictures } = item
  return {
    id: String(id),
    name: nameOf(item),
    brand,
    url: new URL(navigateUrl, SITE).href,
    photo: pictures?.[0]?.large ?? null,
    path: category.split('-'),
    size: unit.replace(/(?<=\d)\s(?=\d{3}(?!\d))/, ''),
    priceGr: inGrosze(price),
    ...(oldPrice > price && { regularPriceGr: inGrosze(oldPrice), offerFrom: promotionFrom?.slice(0, 10) ?? null, offerTo: promotionTo?.slice(0, 10) ?? null }),
    barcode: eanNumber.map(makersBarcode).find((barcode) => barcode !== null) ?? null,
    ...(FOR_CHILDREN.test(category) && { forChildren: true })
  }
}

function read(html: string): PageSays | null {
  const { product: shown } = carriedOn(html).initialState ?? {}
  if (!shown?.product) return null
  const blocks = shown.productDetails?.data ?? []
  const list = blocks.find(({ type }) => type === 'CharacterComponents')?.html ?? ''
  // A row with one cell is a note under the table.
  const rows = blocks.find(({ type }) => type === 'NutritionalValues')?.table?.filter((row) => row.length > 1) ?? []
  return insideOf({ list: typedIn(`<p>Składniki:</p>${list}`).list, rest: tableOf(rows) }, { per100: true })
}

export const rossmann: ListedShop = {
  chain: 'Rossmann',
  hosts: ['www.rossmann.pl'],
  photos: ['pro-fra-s3-productsassets.rossmann.pl'],
  async list(ask, tell) {
    const products = new Map<string, Tile>()
    for (const shelf of SHELVES) {
      const items = await thingsOn<Item>(ask, {
        addressOf: (page) => `${SITE}/kategoria/${shelf}?Page=${page}`,
        mark: '"dehydratedFilters"',
        read: (html, page) => {
          const { queryKey = [], state } = carriedOn(html).pageProps?.dehydratedFilters.queries[0] ?? {}
          // The number of the page is in what the script has asked for: a site that does not mind it shows the first one again and again.
          return { things: queryKey.some((asked) => asked?.page === page) ? state!.data.items : [], last: state?.data.totalPages ?? 0 }
        }
      })
      const foods = items.filter(isFood)
      if (foods.length === 0) throw new Error(`Rossmann has no food in ${shelf}`)
      for (const food of foods) products.set(String(food.id), tileOf(food))
      tell(`${shelf}: ${products.size} products so far`)
    }
    return products.values()
  },
  page: { of: ({ url }) => url, read }
}
