/**
 * What the online shop of Biedronka and the site of Lidl sell, read by the decision of the owner
 * of this app. Both are asked as slowly as in leaflets/sources.ts, and neither is an official API.
 *
 * Biedronka lists all its food on the pages of its parts, with a photograph and the size of a
 * pack; the page of a product adds the brand and, for about a third of them, what 100 g has. It
 * shows no prices. Lidl names what its shops sell only in the map of its site, among thousands of
 * things for the house, and the page of a product has the rest: often a price and a barcode, never
 * the values. The parts of its lists its robots.txt keeps programs from are not asked for.
 */
import { type Aisle, type FoodCategory, aisleOf, barcodeOf, normaliseText, soldLoose } from '@baseline/shared'
import { type LidlProduct, Refused, isLidlFood, lidlCategory, lidlName, lidlPrice, packed, pageOf, plain } from '../leaflets/sources'
import { productOf } from '../nutrition/product-catalog'
import type { ProductFacts, ShopSite, ShopValues } from './file'

/** What a list says of a product. The brand is still in the name. */
type ListedFacts = Pick<ProductFacts, 'name' | 'photo' | 'category' | 'aisle' | 'amount' | 'unit' | 'loose'>

export interface Listed {
  id: string
  url: string
  /** null where the list has only addresses. */
  facts: ListedFacts | null
}

interface Site {
  list(): Promise<Listed[]>
  /** null for what is not food. */
  read(html: string, listed: Listed): ProductFacts | null
  /** Its pages have prices, so they are read every time. */
  priced: boolean
}

const squeezed = (text: string) => normaliseText(text).replace(/[^\p{L}\p{N}]/gu, '')

/**
 * The shops write the brand before the name, now and then in another way ("Gusto Bello Sos" of
 * GustoBello), and the app shows it next to it. Where nothing but a size would be left, the whole
 * is the name.
 */
export function apart(name: string, brand: string | null): { name: string, brand: string | null } {
  const words = name.split(/\s+/)
  const long = brand === null ? 0 : words.findIndex((_, at) => squeezed(words.slice(0, at + 1).join(' ')) === squeezed(brand)) + 1
  const bare = words.slice(long).join(' ')
  const [shown, by] = /\p{L}{3}/u.test(bare) ? [bare, brand] : [name, null]
  return { name: shown.charAt(0).toUpperCase() + shown.slice(1), brand: by }
}

/** Lidl shouts its brands: "RYNECZEK LIDLA" is Ryneczek Lidla. Three letters may be a name made of letters. */
export const spoken = (brand: string | null): string | null =>
  brand === null || brand !== brand.toUpperCase() ? brand : brand.split(' ').map((word, at) => (word.length > 3 ? word.charAt(0) + word.slice(1).toLowerCase() : word.length < 3 && at > 0 ? word.toLowerCase() : word)).join(' ')

interface LinkedData {
  '@type'?: string
  brand?: { name?: string }
  image?: string | string[]
  gtin13?: string | string[]
}

/** What a page says of its product to search engines. */
function linkedData(html: string): LinkedData | null {
  for (const [, text] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      const data = JSON.parse(text!) as LinkedData | LinkedData[]
      const product = [data].flat().find((entry) => entry?.['@type'] === 'Product')
      if (product) return product
    } catch {
      // Another part of the page, written badly.
    }
  }
  return null
}

const first = <T>(value: T | T[] | undefined): T | undefined => (Array.isArray(value) ? value[0] : value)

// ---- Biedronka --------------------------------------------------------------------------------

const BIEDRONKA = 'https://zakupy.biedronka.pl/'

/** The parts of the shop with food; each stands whole on one page. */
const BIEDRONKA_FOOD = ['artykuly-spozywcze', 'dania-gotowe', 'mieso', 'mrozone', 'nabial', 'napoje-2', 'owoce', 'piekarnia', 'warzywa']

/** What a part has, by its path; the first that fits. The aisle is there where it is not the usual one of the category. */
const BIEDRONKA_PARTS: [RegExp, FoodCategory | null, Aisle?][] = [
  [/^mrozone\/lody/, 'sweets', 'frozen'],
  [/^mrozone\/.*owoce/, 'fruits', 'frozen'],
  [/^mrozone\/.*ryb/, 'fish', 'frozen'],
  [/^mrozone\/.*warzywa/, 'vegetables', 'frozen'],
  [/^mrozone|\/dania-mrozone/, 'meals', 'frozen'],
  [/^dania-gotowe|\/sushi/, 'meals'],
  [/^mieso\/ryby/, 'fish'],
  [/^mieso\/drob/, 'poultry'],
  [/^mieso\/wieprzowina/, 'pork'],
  [/^mieso\/wolowina/, 'beef'],
  [/^mieso\//, 'sausages'],
  [/^mieso/, null, 'meat'],
  [/^nabial\/margaryna/, 'fats_oils', 'dairy'],
  [/^nabial/, 'dairy_eggs'],
  [/^napoje|\/(herbaty|kawy)|\/produkty-roslinne\/napoje/, 'beverages'],
  [/^owoce/, 'fruits'],
  [/^warzywa\/ziola/, 'spices', 'produce'],
  [/^warzywa/, 'vegetables'],
  [/^piekarnia|\/ciasto$/, 'baked'],
  [/\/jogurty-vege/, 'dairy_eggs'],
  [/\/(olej|oliwa|ocet-i-smalec)$/, 'fats_oils'],
  [/\/(gotowe-mieszanki|produkty-sypkie\/(kasza|maka|makaron|platki-sniadaniowe|ryz))/, 'grains'],
  [/\/konserwy-rybne/, 'fish', 'canned'],
  [/\/(konserwy-miesne|pasztety|mieso-w-sloiku)/, 'sausages', 'canned'],
  [/\/(warzywa-i-owoce-konserwowe|przeciery-i-koncentraty)/, 'vegetables', 'canned'],
  [/\/dania-w-proszku/, 'meals', 'dry'],
  [/\/(zakwasy|ketchup|majonez|musztarda|chrzan|bulion|sosy)/, 'soups_sauces'],
  [/\/(maslo-orzechowe|orzeszki)/, 'nuts_seeds'],
  [/\/bakalie/, 'fruits', 'dry'],
  [/\/(przyprawy|dodatki-do-ciast)/, 'spices'],
  [/\/(slodycze|galaretki|cukier|budyn|kisiel|dzem|miod|kremy-do-smarowania)/, 'sweets'],
  [/\/(slone-przekaski|chipsy)/, 'snacks']
]

const placeAt = (path: string) => BIEDRONKA_PARTS.findIndex(([part]) => part.test(path))

function placeOf(path: string): { category: FoodCategory | null, aisle: Aisle } {
  const [, category, aisle] = BIEDRONKA_PARTS[placeAt(path)] ?? [null, null]
  return { category, aisle: aisle ?? aisleOf({ name: '', category }) }
}

/** "… 6 x 100 g) 600 g": the size at the end of a name is of the whole pack. The size under the name is less exact: a pack of tea has "20szt." there. */
function sizeOf(name: string, printed: string): Pick<ProductFacts, 'amount' | 'unit' | 'loose'> {
  const atEnd = /(?<!x\s*|[\d.,])\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|szt\.?)$/i.exec(name)?.[0]
  return { ...packed(atEnd ?? printed), loose: /^ok\./i.test(printed) }
}

const biedronka: Site = {
  priced: false,
  async list() {
    const map = await pageOf('Biedronka', `${BIEDRONKA}sitemap.xml`)
    const paths = [...map.matchAll(/<loc>https:\/\/zakupy\.biedronka\.pl\/([a-z0-9-]+(?:\/[a-z0-9-]+)*)\/<\/loc>/g)].map(([, path]) => path!)
    // A smaller part is asked for only where it says more than the one it belongs to.
    const smaller = paths.filter((path) => path.includes('/') && BIEDRONKA_FOOD.includes(path.split('/')[0]!) && placeAt(path) !== placeAt(path.slice(0, path.lastIndexOf('/'))))
    const depth = (path: string) => path.split('/').length
    const found = new Map<string, Listed>()
    for (const part of [...BIEDRONKA_FOOD, ...new Set(smaller.sort((a, b) => depth(a) - depth(b)))]) {
      const html = await pageOf('Biedronka', `${BIEDRONKA}${part}/`).catch((error: unknown) => {
        // The map may be older than the shop. Without a whole part of it, though, half of the food would seem gone.
        if (part.includes('/') && error instanceof Refused) return ''
        throw error
      })
      for (const tile of html.split('data-itemid="').slice(1)) {
        const id = tile.slice(0, tile.indexOf('"'))
        const name = /itemprop="name">\s*([^<]*?)\s*</.exec(tile)?.[1]
        const photo = /\ssrc="([^"]+)"/.exec(/<img[^>]*tile-image__img[^>]*>/.exec(tile)?.[0] ?? '')?.[1]
        const at = (path: string) => new URL(plain(path), BIEDRONKA)
        const page = [...tile.matchAll(/href="([^"]+\.html)"/g)].map(([, path]) => at(path!)).find(({ origin, pathname }) => `${origin}/` === BIEDRONKA && pathname.endsWith(`-${id}.html`))
        if (!/^\d+$/.test(id) || !name || !page) continue
        const title = plain(name).replace(/\s+/g, ' ')
        const printed = /packaging-details">\s*([^<]*?)\s*</.exec(tile)?.[1] ?? ''
        found.set(id, { id, url: page.href, facts: { name: title, photo: photo ? at(photo).href : null, ...placeOf(part), ...sizeOf(title, printed) } })
      }
    }
    return [...found.values()]
  },
  read(html, { id, url, facts }) {
    const made = linkedData(html)?.brand?.name?.trim()
    // Its own things without a brand carry the name of the shop.
    return facts && { ...facts, id, url, ...apart(facts.name, made && made !== 'Biedronka' ? made : null), barcode: null, priceGr: null, per100: valuesOf(html) }
  }
}

const bare = (html: string) => plain(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()

/** The first that fits a row. The parts of fat and carbohydrate stand before the whole. */
const ROWS: [RegExp, keyof ShopValues][] = [
  [/nasycone/i, 'satFatG'],
  [/cukry/i, 'sugarsG'],
  [/błonnik/i, 'fiberG'],
  [/białk|białek/i, 'proteinG'],
  [/^(zawartość )?(soli|sól)/i, 'saltG'],
  [/węglowodan/i, 'carbsG'],
  [/^(zawartość )?tłuszcz/i, 'fatG']
]

const ENERGY = /energetyczna|wartość odżywcza/i
const PER_100 = /100\s*(g|ml)/i

/**
 * What the page of a product of Biedronka says 100 g of it has. The shop writes "W 100 g" over the
 * numbers or, in an older table, in the name of the row with the energy. null when it does not
 * say, or says something impossible.
 */
export function valuesOf(html: string): ShopValues | null {
  const table = [...html.matchAll(/<table class="product-description__table[\s\S]*?<\/table>/g)].map(([text]) => text).find((text) => ENERGY.test(text))
  if (!table) return null
  let per100 = PER_100.test(bare(/<thead>[\s\S]*?<\/thead>/.exec(table)?.[0] ?? ''))
  const read: Partial<Record<keyof ShopValues, number>> = {}
  for (const [, row] of table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const [label = '', value = ''] = [...row!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, cell]) => bare(cell!))
    if (ENERGY.test(label)) {
      per100 ||= PER_100.test(label)
      const kcal = /(\d+(?:[.,]\d+)?)\s*kcal/i.exec(value)?.[1]
      if (kcal) read.kcal ??= Number(kcal.replace(',', '.'))
      continue
    }
    const grams = /^<?\s*(\d+(?:[.,]\d+)?)\s*g\b/i.exec(value)?.[1]
    const field = ROWS.find(([name]) => name.test(label))?.[1]
    if (grams && field) read[field] ??= Number(grams.replace(',', '.'))
  }
  const { kcal, proteinG, fatG, carbsG, fiberG = null, sugarsG = null, satFatG = null, saltG = null } = read
  if (!per100 || kcal === undefined || proteinG === undefined || fatG === undefined || carbsG === undefined) return null
  if (kcal > 905 || proteinG + fatG + carbsG > 101.5) return null
  // A slipped decimal point: far more or far less energy than its parts have. Fibre and alcohol explain the rest.
  const parts = 4 * proteinG + 9 * fatG + 4 * carbsG
  if (Math.abs(kcal - parts) > Math.max(60, 0.35 * parts)) return null
  return { kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG }
}

// ---- Lidl -------------------------------------------------------------------------------------

/** Food for pets is most of what is left out of the list by its address: every page costs a second. */
const LIDL_PETS = /\/p\/(?:mil+a-s-world|max-s-world|max-mila)/

/** Nuxt writes its data as one flat list, with places in that list in place of values. */
function whole(flat: unknown[], at: unknown, depth = 0): unknown {
  const value = flat[at as number]
  if (typeof value !== 'object' || value === null || depth > 8) return value
  // ["Reactive", 7] only says how the page holds what is at 7.
  if (Array.isArray(value)) return typeof value[0] === 'string' ? whole(flat, value[1], depth) : value.map((inner) => whole(flat, inner, depth + 1))
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, whole(flat, inner, depth + 1)]))
}

/** The product a page is about. The brand and the photograph are only in what is meant for search engines. */
function lidlProductOn(html: string): (LidlProduct & { eans?: string[] }) | null {
  const payload = /<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1]
  if (!payload) return null
  const flat = JSON.parse(payload) as unknown[]
  const at = flat.findIndex((entry) => typeof entry === 'object' && entry !== null && 'regionsPrices' in entry && 'keyfacts' in entry)
  if (at < 0) return null
  const product = whole(flat, at) as LidlProduct & { eans?: string[] }
  const { brand, image, gtin13 } = linkedData(html) ?? {}
  return { ...product, fullTitle: product.fullTitle ?? '', brand, image: first(image), eans: [...(product.eans ?? []), ...[gtin13 ?? []].flat()] }
}

/** A number of 13 digits that begins with 2 is the shop's own, for its scales. */
const isBarcode = (code: string | null): code is string => code !== null && !(code.length === 13 && code.startsWith('2'))

const lidl: Site = {
  priced: true,
  async list() {
    const map = await pageOf('Lidl', 'https://www.lidl.pl/p/export/PL/pl/product_sitemap.xml.gz')
    // What the shops sell has a number of 8 digits; what is only sent home, of 9.
    return [...map.matchAll(/<loc>(https:\/\/www\.lidl\.pl\/p\/[^<]+\/p(\d{8}))<\/loc>/g)].filter(([, url]) => !LIDL_PETS.test(url!)).map(([, url, id]) => ({ id: id!, url: url!, facts: null }))
  },
  read(html, { id, url }) {
    const product = lidlProductOn(html)
    if (!product || !isLidlFood(product)) return null
    const { brand, bare: name } = lidlName(product)
    const category = lidlCategory(product)
    const priced = lidlPrice(product)
    const reduced = priced !== null && (priced.condition !== null || priced.price.oldPrice !== undefined || priced.price.discount?.showDiscount === true)
    const barcodes = (product.eans ?? []).map(barcodeOf).filter(isBarcode)
    return {
      id,
      ...apart(name, spoken(brand)),
      url,
      photo: product.image ?? null,
      category,
      aisle: /mrożon/i.test(product.keyfacts?.wonCategoryPrimary ?? '') ? 'frozen' : aisleOf({ name: '', category }),
      ...packed(priced?.price.packaging?.text),
      loose: soldLoose(name),
      // The one the copy of Open Food Facts knows, as a pack may have two.
      barcode: barcodes.find((code) => productOf(code)) ?? barcodes[0] ?? null,
      // An offer that does not say what it costs otherwise says nothing about that.
      priceGr: priced === null ? null : (priced.regularPriceGr ?? (reduced ? null : priced.priceGr)),
      per100: null
    }
  }
}

// ---- both -------------------------------------------------------------------------------------

const SITES: Record<ShopSite, Site> = { Biedronka: biedronka, Lidl: lidl }

export const isPriced = (chain: ShopSite): boolean => SITES[chain].priced

/** Everything the shop lists. Throws when there is nothing to be seen: then the site has changed. */
export async function listedAt(chain: ShopSite): Promise<Listed[]> {
  const all = await SITES[chain].list()
  if (all.length === 0) throw new Error(`no products found at ${chain}`)
  return all
}

/** What the page of a product says. null when it is gone, or is not food. */
export async function productAt(chain: ShopSite, listed: Listed): Promise<ProductFacts | null> {
  try {
    return SITES[chain].read(await pageOf(chain, listed.url), listed)
  } catch (error) {
    if (error instanceof Refused && (error.status === 404 || error.status === 410)) return null
    throw error
  }
}
