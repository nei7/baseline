/**
 * What the online shop of Biedronka and the sites of Lidl and Dino sell, read by the decision of the
 * owner of this app. All are asked as slowly as in leaflets/sources.ts, and none is an official API.
 *
 * Biedronka lists most of its food on the pages of its parts, with a photograph and the size of a
 * pack; the page of a product adds the brand, mostly the ingredients and, for about a third of
 * them, what 100 g has. It shows no prices. Lidl names what its shops sell in the map of its site,
 * among thousands of things for the house, and on the pages of its food and of its own brands. The
 * page of a product has the rest: often a price and a barcode, the kinds it is sold in, and in the
 * description of its bread and snacks the ingredients or the values. The pages of its brands also
 * show products without a page of their own, with a name, a size and a photograph but no price.
 * Dino names what is in its leaflets now, and in the map of its site as many products again, but
 * nothing of what is in them. Its pages are of two kinds. Those out of its tills have a price, a
 * barcode and mostly a shelf. The others only show what Dino has under its own names, and its meat,
 * fruit and vegetables: a name and a photograph, never a price (109 of 563 pages in December 2026).
 *
 * What the robots.txt and the terms of these sites say no longer decides what is read, by the
 * owner's decision of 2026-12-23: the data are for their own use. What keeps programs out does.
 */
import { type Aisle, type FoodCategory, type LocalDate, aisleOf, localDateAt, normaliseText, soldLoose } from '@baseline/shared'
import { type DinoProduct, LIDL_FOOD, type LidlProduct, Refused, barcodesOf, dinoBarcodes, dinoListed, dinoPhoto, dinoPlace, dinoPrice, dinoProductOn, dinoSize, isDinoFood, isDinoForChildren, isLidlFood, lidlCategory, lidlName, lidlParts, lidlPrice, nuxtData, packed, pageOf, placeWith, plain, unlessGone, whole } from '../leaflets/sources'
import { productOf } from '../nutrition/product-catalog'
import { showsOnly, showsRather } from './captions'
import type { ProductFacts, ShopSite, ShopValues } from './file'
import { type ReadValues, ingredientsIn, possible, textOf, valuesIn } from './labels'
import { type LinkedData, brandNamed, first, linkedData } from './linked-data'

/** What a list says of a product. The brand is still in the name. */
type ListedFacts = Pick<ProductFacts, 'name' | 'photo' | 'category' | 'aisle' | 'amount' | 'unit' | 'loose' | 'forChildren'>

export interface Listed {
  /** Its number. Where the list has only addresses, and nobody has read the page, the end of the address. */
  id: string
  url: string
  /** null where the list has only addresses. */
  facts: ListedFacts | null
  /** All there is to know of a product without a page of its own: nothing is asked for it. */
  whole?: ProductFacts
}

interface Site {
  /** @param known what the file has of this shop, for a list that has no numbers. */
  list(known: readonly ProductFacts[]): Promise<Listed[]>
  /** null for what is not food. */
  read(html: string, listed: Listed): ProductFacts | null
  /** The other products on the page of one, with numbers of their own. */
  kinds?(html: string, product: ProductFacts): ProductFacts[]
  /** Whether the page of a product has a price, so that it is read every time. */
  priced(product: ProductFacts): boolean
  /** Whether a page without food is remembered, not to be asked for every week. */
  remembers(isGone: boolean): boolean
  /** It names what it wants to show now: what it does not name may still be sold. */
  passing?: true
}

/** Without spaces, dots and accents, as brands are written in many ways. */
export const squeezed = (text: string) => normaliseText(text).replace(/[^\p{L}\p{N}]/gu, '')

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

/** The one the copy of Open Food Facts knows, as a pack may have two. */
const barcodeAmong = (codes: string[]): string | null => codes.find((code) => productOf(code)) ?? codes[0] ?? null

// ---- Biedronka --------------------------------------------------------------------------------

const BIEDRONKA = 'https://zakupy.biedronka.pl/'

/** The parts of the shop with food; each stands whole on one page. Food for small children is a part of the one for children, which has no other food. */
const BIEDRONKA_FOOD = ['artykuly-spozywcze', 'dania-gotowe', 'mieso', 'mrozone', 'nabial', 'napoje-2', 'owoce', 'piekarnia', 'warzywa', 'dla-dzieci/jedzenie-dla-dzieci']

/** The parts without food. They are read only so that the pages of what they list are not asked for one by one. */
const BIEDRONKA_NOT_FOOD = ['dla-domu', 'dla-dzieci', 'dla-zwierzat', 'drogeria']

const isFoodPart = (path: string) => BIEDRONKA_FOOD.some((part) => path === part || path.startsWith(`${part}/`))

/** Food for small children, which the app does not score. On 2026-12-21 the names of 48 of the 51 there said so, and those of three fruit mousses did not. */
const FOR_CHILDREN = /^dla-dzieci\//

/** What a part has, by its path; the first that fits. The aisle is there where it is not the usual one of the category. */
const BIEDRONKA_PARTS: [RegExp, FoodCategory | null, Aisle?][] = [
  [FOR_CHILDREN, null],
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

function placeOf(path: string): Pick<ProductFacts, 'category' | 'aisle' | 'forChildren'> {
  const [, category, aisle] = BIEDRONKA_PARTS[placeAt(path)] ?? [null, null]
  // Not false: the file says it only of those, and a product moved to another part loses it all the same.
  return { category, aisle: aisle ?? aisleOf({ name: '', category }), forChildren: FOR_CHILDREN.test(path) || undefined }
}

/** "… 6 x 100 g) 600 g": the size at the end of a name is of the whole pack. The size under the name is less exact: a pack of tea has "20szt." there. */
export function sizeOf(name: string, printed: string): Pick<ProductFacts, 'amount' | 'unit' | 'loose'> {
  const atEnd = /(?<!x\s*|[\d.,])\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|szt\.?)$/i.exec(name)?.[0]
  return { ...packed(atEnd ?? printed), loose: /^ok\./i.test(printed) }
}

/** The page of a product in the map of the shop: "…/pano-pano-chleb-zytni-300-g-0000005895.html". */
const PRODUCT_PAGE = /<loc>(https:\/\/zakupy\.biedronka\.pl\/[^/<]+-(\d{10})\.html)<\/loc>/g

/** The size the parts of the shop show their photographs in. */
const TILE_PHOTO = 'sw=370&sh=370&sm=fit'

/** Where the photograph of a product is. null where there is none: the shop has a drawing for that, on the tile and on the page. */
function photoAt(path: string | undefined): URL | null {
  const url = path ? new URL(plain(path), BIEDRONKA) : null
  return url?.pathname.endsWith('/brak-zdjecia.svg') ? null : url
}

/**
 * What the page of a product no part lists says of it, as a part would: its name and photograph as
 * it tells search engines, its size under the name, and its place by the parts above it. null for
 * what is not food, and where the address leads to another product now. The tiles under it are of
 * other products. Throws where it is no page of a product: then the site has changed.
 */
function onItsPage(html: string, id: string, linked: LinkedData | null): ListedFacts | null {
  const above = html.indexOf('schema.org/BreadcrumbList')
  if (!linked?.name || above < 0) throw new Error('no product on its page')
  if (linked.sku !== undefined && String(linked.sku) !== id) return null
  const trail = [...html.slice(above).matchAll(/<a\b[^>]*\bbreadcrumb__link\b[^>]*>/g)].flatMap(([link]) => /\shref="\/([a-z0-9-]+(?:\/[a-z0-9-]+)*)\/"/.exec(link)?.[1] ?? [])
  if (!trail.some(isFoodPart)) return null
  const name = plain(linked.name).replace(/\s+/g, ' ').trim()
  const photo = photoAt(first(linked.image))
  if (photo?.search === '') photo.search = TILE_PHOTO
  // "0.4kg", now and then with a box of its own around it.
  const printed = textOf(/<div class="product-description__info\b[^"]*"[^>]*>([\s\S]*?)<\/div>/.exec(html)?.[1] ?? '')
  return { name, photo: photo?.href ?? null, ...placeOf(trail.at(-1)!), ...sizeOf(name, printed) }
}

const biedronka: Site = {
  priced: () => false,
  remembers: () => true,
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
        found.set(id, { id, url: page.href, facts: { name: title, photo: photoAt(photo)?.href ?? null, ...placeOf(part), ...sizeOf(title, printed) } })
      }
    }
    // A part that is gone costs only the pages of what it listed.
    const elsewhere = new Set<string>()
    for (const part of BIEDRONKA_NOT_FOOD) for (const tile of (await pageOf('Biedronka', `${BIEDRONKA}${part}/`).catch(unlessGone)).split('data-itemid="').slice(1)) elsewhere.add(tile.slice(0, tile.indexOf('"')))
    // The map names more than the parts do: on 2026-12-21, 233 of 1709 products, mostly food. The page of each says where it belongs.
    for (const [, url, id] of map.matchAll(PRODUCT_PAGE)) if (!found.has(id!) && !elsewhere.has(id!)) found.set(id!, { id: id!, url: new URL(plain(url!)).href, facts: null })
    return [...found.values()]
  },
  read(html, { id, url, facts }) {
    const linked = linkedData(html)
    const listed = facts ?? onItsPage(html, id, linked)
    if (!listed) return null
    const made = linked ? brandNamed(linked) : undefined
    // Its own things without a brand carry the name of the shop.
    const list = /Składniki:\s*<\/span>\s*<span[^>]*>([\s\S]*?)<\/span>/.exec(html)?.[1]
    return { ...listed, id, url, ...apart(listed.name, made && made !== 'Biedronka' ? made : null), barcode: null, priceGr: null, per100: valuesOf(html), ingredients: list ? ingredientsIn(`Składniki: ${textOf(list)}`) : null }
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
  const read: ReadValues = {}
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
  return per100 ? possible(read) : null
}

// ---- Lidl -------------------------------------------------------------------------------------

const LIDL = 'https://www.lidl.pl/'

/** Food for pets is most of what is left out of the list by its address: every page costs a second. */
const LIDL_PETS = /\/p\/(?:mil+a-s-world|max-s-world|max-mila)/

/** The photographs of a page or of a kind in their order, each with what it shows in words. A kind has those of the page, unless it has its own. */
interface LidlMedia {
  gallery?: { havingOwnImages?: boolean, images?: unknown[] }
  imageMap?: Record<string, { largeUrl?: string, accessibility?: string } | undefined>
}

/** One of the kinds a product is sold in ("z grzybami", "Trufle"), with a number of 11 digits, a barcode and at times a photograph of its own. */
interface LidlKind extends LidlProduct {
  title?: string
  ean?: string
  media?: LidlMedia
}

interface LidlPage extends LidlProduct {
  eans?: string[]
  media?: LidlMedia
  variants?: Record<string, LidlKind>
  /** The number of the kind the page shows first. */
  selected?: string
}

/** The product a page is about. The brand and the photograph are only in what is meant for search engines. */
function lidlProductOn(html: string): LidlPage | null {
  const flat = nuxtData(html)
  const at = flat ? placeWith(flat, 'regionsPrices', 'keyfacts') : -1
  if (at < 0) return null
  const product = whole(flat!, at) as LidlPage
  const store = placeWith(flat!, 'selected', 'byId')
  const selected = store < 0 ? null : whole(flat!, (flat![store] as { selected: unknown }).selected)
  const { image, gtin13, ...linked } = linkedData(html) ?? {}
  const name = brandNamed(linked)
  return { ...product, fullTitle: product.fullTitle ?? '', brand: name === undefined ? undefined : { name }, image: first(image), eans: [...(product.eans ?? []), ...[gtin13 ?? []].flat()], selected: typeof selected === 'string' ? selected : undefined }
}

/**
 * The kinds of the product of a page. The product of the page is itself one of them when it is the
 * only one, or the one the page shows first ("Coca-Cola (regularny)"); otherwise it stands for all
 * of them ("Pierogi z łososiem" of four kinds).
 */
function lidlKinds({ variants, selected }: LidlPage): { all: LidlKind[], itself: LidlKind | null, others: LidlKind[] } {
  const all = Object.values(variants ?? {}).filter((kind) => /^\d{11}$/.test(kind.erpNumber ?? ''))
  const itself = all.length === 1 ? all[0]! : (all.find((kind) => kind.erpNumber === selected) ?? null)
  return { all, itself, others: all.filter((kind) => kind !== itself && kind.canonicalPath?.endsWith(`/p${kind.erpNumber}`)) }
}

/** "z grzybami" of "Pasztet wieprzowy (z grzybami)". */
const lidlWhich = ({ fullTitle, title }: LidlKind): string => /\(([^()]+)\)\s*$/.exec(fullTitle ?? '')?.[1] ?? title ?? fullTitle ?? ''

const photosIn = ({ gallery, imageMap }: LidlMedia = {}) => (gallery?.images ?? []).flatMap((id) => {
  const { largeUrl, accessibility = '' } = imageMap?.[String(id)] ?? {}
  return largeUrl ? [{ url: largeUrl, caption: accessibility }] : []
})

/**
 * The photograph of a kind: its own or, where it has none, one of the page that is of no other kind
 * and that is said to show just this one. Tried on 2026-12-22 on all 17 pages with several kinds: of
 * the 35 photographs that belong to a kind, 19 were known by what is said of them, and none was
 * taken for another; and 7 of the 13 kinds without one got theirs. What is said of bread is only
 * what it looks like, as there is no label to read: a roll with skyr was taken for a wheat one.
 */
function lidlPhoto(kind: LidlKind, { media, variants }: LidlPage, { category }: ProductFacts): string | null {
  if (kind.media?.gallery?.havingOwnImages) return photosIn(kind.media)[0]?.url ?? null
  if (category === 'baked') return null
  const others = Object.values(variants ?? {}).filter((other) => other !== kind)
  const taken = new Set(others.flatMap((other) => (other.media?.gallery?.havingOwnImages ? photosIn(other.media) : [])).map(({ url }) => url))
  return photosIn(media).find(({ url, caption }) => !taken.has(url) && showsOnly(caption, lidlWhich(kind), others.map(lidlWhich)))?.url ?? null
}

const inPoland = (moment: string | null | undefined): LocalDate | undefined => (moment === undefined || moment === null ? undefined : localDateAt(new Date(moment), 'Europe/Warsaw'))

/**
 * What it costs outside an offer, and how much that is for. A price that is not reduced has days as
 * well, the same ones offers have: it is what the product costs until then, and no longer.
 */
function lidlRegular(product: LidlProduct, pack?: string): Pick<ProductFacts, 'amount' | 'unit' | 'priceGr' | 'priceFrom' | 'priceTo'> {
  const priced = lidlPrice(product)
  const ends = { priceFrom: undefined, priceTo: undefined }
  const size = packed(priced?.price.packaging?.text ?? pack)
  if (priced === null || priced.regularPriceGr !== null) return { ...size, ...ends, priceGr: priced && priced.regularPriceGr }
  // An offer that does not say what it costs otherwise says nothing about that.
  const reduced = priced.condition !== null || priced.price.oldPrice !== undefined || priced.price.discount?.showDiscount === true
  if (reduced) return { ...size, ...ends, priceGr: null }
  const priceTo = inPoland(priced.price.endDate)
  return { ...size, priceGr: priced.priceGr, priceFrom: priceTo && inPoland(priced.price.startDate), priceTo }
}

/** "Skórka miodowa" and "Brzoskwinia-marakuja" after another word; "Coca-Cola" and "BIO" stay as they are. */
const lowered = (text: string) => text.replace(/^\p{Lu}(?=\p{Ll}*(?:[\s,]|-\p{Ll}|$))/u, (letter) => letter.toLowerCase())

/**
 * A kind as a product of its own. Its name says which kind it is outside the brackets, where the
 * names of offers do not look. The description, and the values in it, are of the page, so of no
 * kind in particular.
 */
function lidlKind(kind: LidlKind, product: LidlPage, page: ProductFacts): ProductFacts | null {
  const { brand, bare: title } = lidlName({ ...kind, fullTitle: kind.fullTitle ?? kind.title ?? '', keyfacts: undefined })
  const name = title.replace(/\s*\(([^()]+?)\.?\)$/, (_, which: string) => `, ${lowered(which)}`)
  if (!/\p{L}{3}/u.test(name)) return null
  return {
    ...page,
    id: kind.erpNumber,
    ...apart(name, spoken(brand) ?? page.brand),
    url: new URL(kind.canonicalPath, LIDL).href,
    photo: lidlPhoto(kind, product, page),
    ...lidlRegular(kind, lidlPrice(product)?.price.packaging?.text),
    loose: soldLoose(name),
    barcode: barcodeAmong(barcodesOf(kind.ean ? [kind.ean] : [])),
    per100: null,
    ingredients: null,
    kindOf: page.id
  }
}

/** Lidl's own brands of food, each with what most of what it makes is. Their pages show the products they have, many without a page of their own. */
const LIDL_BRANDS: [page: string, brand: string | null, category: FoodCategory, aisle?: Aisle][] = [
  ['c/pilos/s10015077', 'Pilos', 'dairy_eggs'],
  ['c/pikok/s10012365', 'Pikok', 'sausages'],
  ['c/piratki/s10014600', 'Piratki', 'sausages'],
  ['c/produkty-roslinne/s10033872', 'Vemondo', 'meals'],
  ['c/baresa/s10021178', 'Baresa', 'vegetables', 'canned'],
  ['c/freshona-konserwy/s10021912', 'Freshona', 'vegetables', 'canned'],
  ['c/alesto/s10098747', 'Alesto', 'nuts_seeds', 'dry'],
  ['c/crownfield/s10008991', 'Crownfield', 'grains'],
  ['c/piekarnia-lidla/s10008570', null, 'baked']
]

/** What a product of such a page is, where that is not what most of its brand is; the first that fits. */
const LIDL_NAMED: [RegExp, FoodCategory, Aisle?][] = [
  [/jogurt|kefir|maślank|skyr|serek|twar[oó]|mleko|śmietan|deser|(^| )ser( |$)/i, 'dairy_eggs'],
  [/napój|smoothie|(^| )sok( |$)|nektar/i, 'beverages'],
  [/makaron|płatki/i, 'grains'],
  [/^(fasol|ciecierzyc|soczewic)/i, 'legumes'],
  [/^(ananas|brzoskwini|pulpa z mango|żurawin|miechunk|wiśni)/i, 'fruits'],
  [/pesto|mleczko kokosowe/i, 'soups_sauces'],
  [/paluszki/i, 'snacks'],
  [/konserwa|w sosie własnym|gulasz/i, 'sausages', 'canned']
]

/** "W plastrach, 300 g", "Opakowanie 4 x 150 g", "Twaróg chudy 250 g": the words, and the size at the end. */
function sizeApart(text: string): [words: string, size: string | null] {
  const [, words = text, size = null] = /^(.*?)[\s,]*(?:opakowanie\s+)?((?:\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l))\.?$/i.exec(text) ?? []
  return [words.trim(), size]
}

/** Cards of what the brand is about rather than of a product: what it promises ("Prosty skład"), or what its products have or have not ("Bez glutenu", "60% owoców"). */
const LIDL_NO_PRODUCT = /^(bez |z dodatkiem |wysoka zawartość|prosty skład|\d+\s*%)/i

const textIn = (html: string, place: RegExp) => bare(place.exec(html)?.[1] ?? '')

/**
 * The products a page of a brand shows, each on a card: a name, under it often what kind or how much,
 * and a photograph, but no price. A card with a link is about something else: a recipe, a page, or
 * a product with a page of its own, which is listed by that. Its number is that of the card.
 */
function lidlCards(html: string, url: string, [, brand, usual, shelf]: (typeof LIDL_BRANDS)[number]): ProductFacts[] {
  const found: ProductFacts[] = []
  /** What each photograph is said to show. */
  const captions = new Map<string, string>()
  for (const [card] of html.matchAll(/<li [^>]*class="ATheContentPageCardList__Item[^"]*"[^>]*>[\s\S]*?<\/li>/g)) {
    const claim = textIn(card, /ATheContentPageCard__Claim[^>]*>([\s\S]*?)<\/div>/)
    const under = textIn(card, /ATheContentPageCard__Subclaim[^>]*>([\s\S]*?)<\/p>/)
    const prose = /[.!?]$/.test(under) && under.split(' ').length > 5
    if (/<a\s[^>]*href=/.test(card) || !/\p{Ll}/u.test(claim) || LIDL_NO_PRODUCT.test(claim) || prose) continue
    let number: unknown
    try {
      number = (JSON.parse(decodeURIComponent(/data-unified-impression="([^"]*)"/.exec(card)?.[1] ?? '')) as { promotionId?: unknown }).promotionId
    } catch {
      number = null
    }
    const [img = ''] = /<img[^>]*>/.exec(card) ?? []
    const src = /\ssrc="([^"]+)"/.exec(img)?.[1]
    const picture = src ? new URL(plain(src), LIDL) : null
    if (picture) captions.set(picture.href, plain(/\salt="([^"]*)"/.exec(img)?.[1] ?? ''))
    // No number of a product starts with 0. Without one of the card, that of its picture.
    const asset = /-(\d{1,12})\.\w+$/.exec(picture?.pathname ?? '')?.[1]
    const id = /^\d{1,12}$/.test(String(number)) ? `0${String(number)}` : asset && `00${asset}`
    if (!id) continue
    const [title, size] = sizeApart(claim)
    const [kind, packSize] = sizeApart(under)
    // "BIO Organic" says in English what "BIO" does.
    const which = kind.replace(/\s+organic$/i, '')
    const says = which.split(' ').length <= 4 && /^\p{L}/u.test(which) ? ` ${lowered(which)}` : ''
    const name = `${title}${says}`.replace(/(?<!\p{L})\p{Lu}{4,}(?!\p{L})/gu, (shouted) => shouted.toLowerCase())
    const [, category = usual, aisle = shelf] = LIDL_NAMED.find(([words]) => words.test(name)) ?? []
    found.push({
      id,
      ...apart(name, brand),
      url,
      photo: picture?.origin === new URL(LIDL).origin ? picture.href : null,
      category,
      aisle: aisle ?? aisleOf({ name, category }),
      ...packed(size ?? packSize ?? ''),
      loose: soldLoose(name),
      barcode: null,
      priceGr: null,
      per100: null,
      ingredients: null
    })
  }
  // Now and then the photograph of one product is left on the card of another as well.
  return found.map((product) => {
    const others = found.filter(({ photo, name }) => photo !== null && photo === product.photo && name !== product.name).map(({ name }) => name)
    return others.length === 0 || showsRather(captions.get(product.photo!) ?? '', product.name, others) ? product : { ...product, photo: null }
  })
}

const lidl: Site = {
  priced: () => true,
  // Not of a shop whose pages are read every week anyway.
  remembers: () => false,
  async list() {
    const pages = new Map<string, Listed>()
    const add = (url: string, id: string) => {
      if (!pages.has(id) && !LIDL_PETS.test(url)) pages.set(id, { id, url, facts: null })
    }
    const map = await pageOf('Lidl', `${LIDL}p/export/PL/pl/product_sitemap.xml.gz`)
    // What the shops sell has a number of 8 digits; what is only sent home, of 9.
    for (const [, url, id] of map.matchAll(/<loc>(https:\/\/www\.lidl\.pl\/p\/[^<]+\/p(\d{8}))<\/loc>/g)) add(url!, id!)
    // The map does not name all of it: the pages of its food and of its brands link to more.
    const lists = new Map<string, string>()
    for (const page of new Set([...LIDL_FOOD, ...LIDL_BRANDS.map(([path]) => path)])) {
      for await (const html of lidlParts((url) => pageOf('Lidl', url), page)) lists.set(page, (lists.get(page) ?? '') + html)
    }
    for (const html of lists.values()) for (const [, slug, id] of html.matchAll(/\/p\/([a-z0-9-]+)\/p(\d{8})(?!\d)/g)) add(`${LIDL}p/${slug}/p${id}`, id!)
    // A page may show one product twice, and two pages the same card.
    const cards = new Map<string, Listed>()
    const shown = new Set<string>()
    for (const brand of LIDL_BRANDS) {
      const url = `${LIDL}${brand[0]}`
      for (const card of lidlCards(lists.get(brand[0]) ?? '', url, brand)) {
        const same = [normaliseText(`${card.brand ?? ''} ${card.name}`), card.amount, card.unit].join(' ')
        if (cards.has(card.id) || shown.has(same)) continue
        cards.set(card.id, { id: card.id, url, facts: null, whole: card })
        shown.add(same)
      }
    }
    return [...pages.values(), ...cards.values()]
  },
  read(html, { id, url }) {
    const product = lidlProductOn(html)
    if (!product || !isLidlFood(product)) return null
    const { brand, bare: name } = lidlName(product)
    const category = lidlCategory(product)
    const { all, itself } = lidlKinds(product)
    // The barcodes of a page with kinds are theirs: only that of the kind it is about is its own.
    const codes = all.length === 0 ? (product.eans ?? []) : itself?.ean ? [itself.ean] : []
    const description = textOf(product.keyfacts?.description ?? '')
    return {
      id,
      ...apart(name, spoken(brand)),
      url,
      photo: product.image ?? null,
      category,
      aisle: /mrożon/i.test(product.keyfacts?.wonCategoryPrimary ?? '') ? 'frozen' : aisleOf({ name: '', category }),
      ...lidlRegular(product),
      loose: soldLoose(name),
      barcode: barcodeAmong(barcodesOf(codes)),
      per100: valuesIn(description),
      ingredients: ingredientsIn(description)
    }
  },
  kinds(html, page) {
    const product = lidlProductOn(html)
    return product ? lidlKinds(product).others.flatMap((kind) => lidlKind(kind, product, page) ?? []) : []
  }
}

// ---- Dino -------------------------------------------------------------------------------------

/**
 * What it costs outside an offer. The pages give no days for a price, but it is that of today: when
 * a leaflet ended on 22 December 2026, the pages of 260 of its 280 foods were gone the same night,
 * and those that stayed had their regular price again. One that asks for two and does not say what
 * one costs says nothing about that.
 */
function dinoRegular(product: DinoProduct): number | null {
  const price = dinoPrice(product)
  return price && (price.regularPriceGr ?? (price.condition === null ? price.priceGr : null))
}

/**
 * Passing, although the map names more than the leaflets do: both are renewed with every leaflet, and
 * what leaves them is still sold. So a product stays while either names it, and for 90 days after
 * its page was last read.
 */
const dino: Site = {
  // The pages that only show a product never have a price: it is enough to read them now and then.
  priced: ({ priceGr, barcode }) => priceGr !== null || barcode !== null,
  // One that is gone may come back with the next leaflet.
  remembers: (isGone) => !isGone,
  passing: true,
  async list(known) {
    const numbers = new Map(known.map(({ url, id }) => [url, id]))
    return (await dinoListed((url) => pageOf('Dino', url))).map(({ slug, url }) => ({ id: numbers.get(url) ?? slug, url, facts: null }))
  },
  read(html, { url }) {
    const product = dinoProductOn(html)
    // Not a page without food, which would not be asked for again for months.
    if (!product) throw new Error('no product on the page')
    if (!isDinoFood(product)) return null
    const { title, ...size } = dinoSize(product)
    // The brand stands somewhere in the name, and nothing tells where.
    return { id: String(product.id), ...apart(title, null), url, photo: dinoPhoto(product), ...dinoPlace(product), ...size, barcode: barcodeAmong(dinoBarcodes(product)), priceGr: dinoRegular(product), per100: null, ingredients: null, ...(isDinoForChildren(product) && { forChildren: true }) }
  }
}

// ---- all --------------------------------------------------------------------------------------

const SITES: Record<ShopSite, Site> = { Biedronka: biedronka, Lidl: lidl, Dino: dino }

export const isPriced = (chain: ShopSite, product: ProductFacts): boolean => SITES[chain].priced(product)
export const isRemembered = (chain: ShopSite, isGone: boolean): boolean => SITES[chain].remembers(isGone)
export const isPassing = (chain: ShopSite): boolean => SITES[chain].passing === true

/** Everything the shop lists. Throws when there is nothing to be seen: then the site has changed. */
export async function listedAt(chain: ShopSite, known: readonly ProductFacts[]): Promise<Listed[]> {
  const all = await SITES[chain].list(known)
  if (all.length === 0) throw new Error(`no products found at ${chain}`)
  return all
}

/** What the page of a product says, of it and of its kinds. None when it is not food, and null when it is gone. */
export async function productAt(chain: ShopSite, listed: Listed): Promise<ProductFacts[] | null> {
  const html = await pageOf(chain, listed.url).catch(unlessGone)
  if (html === '') return null
  const site = SITES[chain]
  const product = site.read(html, listed)
  return product === null ? [] : [product, ...(site.kinds?.(html, product) ?? [])]
}
