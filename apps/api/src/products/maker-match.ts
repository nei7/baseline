/**
 * Which page of a maker a product or an offer is about. The barcode says it. Without one
 * the name has to: the brand of the maker is in it, and all the other words that tell products
 * apart are the same on both sides. A list of ingredients is what people with allergies go by, so
 * whatever could be two things is none.
 *
 * Measured on 2026-12-22 with 5186 products of 48 makers. The names of products whose barcode a page has were looked
 * up without it: of 20 in the shops 8 led to the right page, none to another and 12 nowhere; of 528 in Open Food
 * Facts 95, 4 and 429, the four being names there that leave out "Zero Cukru", "bez laktozy", a percentage or the size. Of 37
 * things of the shops that have a list of their own and a page by their name alone, 32 had much the same list, and
 * the others another recipe or other words. 63 pairs by name alone were read by eye: none was of another thing.
 */
import { type OfferUnit, nameKey, nameStems, normaliseText } from '@baseline/shared'
import { packed } from '../leaflets/sources'
import { type MakerProductFile, makerProducts } from './maker-file'
import type { MakerFacts } from './maker-pages'
import { type Maker, makers } from './makers'

export interface PageSays {
  maker: Maker
  url: string
  facts: MakerFacts
}

export interface Named {
  name: string
  brand: string | null
  amount: number | null
  unit: OfferUnit | null
  barcode: string | null
}

// ---- the words of a name ------------------------------------------------------------------------

/** A brand however it is written: "kit kat" is KitKat and Kit-Kat, and no part of another word. */
const patternOf = (brand: string): string => `(?<![\\p{L}\\p{N}])(?:${brand.split('|').map((way) => normaliseText(way).split(' ').join('[^\\p{L}\\p{N}]*')).join('|')})(?![\\p{L}\\p{N}])`

const patterns = new WeakMap<Maker, RegExp[]>()
function brandsOf(maker: Maker): RegExp[] {
  const known = patterns.get(maker) ?? maker.brands.map((brand) => new RegExp(patternOf(brand), 'gu'))
  patterns.set(maker, known)
  return known
}

/** "150 g", "4 x 100 g", "860/600g": with and without what it lies in. */
const SIZE = /(?:\d+ ?(?:g|ml)? ?[x×*/] ?)?\d+(?:[.,]\d+)? ?(?:kg|dag|g|ml|cl|l|szt)(?!\p{L})\.?(?: ?[x×*] ?\d+)?/gu

/** What nameKey passes over, as it says little about what to cook with, and yet makes another product of it: "bez cukru" and "z cukrem", organic, salted, dark. */
const TELLING = /(?<!\p{L})(?:bez|(bio|eko(?:log\p{L}*)?|organic)|(nie ?solon\p{L}*)|(e[kx]stra)|premium|(deser)ow\p{L}*|(polsk)\p{L}*|(krajow)\p{L}*|(duz)\p{L}*|(mal)[aeyi]\p{L}*|(sur)ow\p{L}*|(such)\p{L}*|(swiez)\p{L}*|(cal)[aeyi]|(uniwers)\p{L}*|(skor|kosc)\p{L}*|(jodowan|kuchen)\p{L}*)(?!\p{L})/gu
const tellingIn = (text: string): string[] => [...text.matchAll(TELLING)].map(([whole, ...parts]) => (parts[0] !== undefined ? 'bio' : (parts.find((part) => typeof part === 'string' && part.length > 1) ?? whole)))

/** "B6", "7 zbóż", "XL", "WW": numbers that are no size and no share, and the shortest words, which nameKey leaves out. */
const LETTERS = /(?<![\p{L}\p{N}])(?:\p{L}{0,3}\d[\p{L}\d]*|xxl|(?!(?:na|do|od|po|ze|we|za|tl)(?!\p{L}))\p{L}{2}|[b-hj-nprtyx])(?![\p{L}\p{N}])/gu

/** All that tells a product from the others of its brand. The same for two names of one thing, whatever the order and the endings of their words. */
function restOf(text: string, brands: RegExp[]): string {
  // What stands in brackets counts as well: "(z laktozą)".
  const bare = brands.reduce((rest, brand) => rest.replace(brand, ' '), text).replace(SIZE, ' ').replace(/[()]/g, ' ')
  const numbered = bare.replace(/\d+(?:[.,]\d+)? ?%|\btyp \d+/gu, ' ')
  return [nameKey(bare) ?? '', ...new Set(tellingIn(bare)), ...new Set(numbered.match(LETTERS) ?? [])].sort().join(' ').trim()
}

/** Whether two names say the same thing, whatever the order and the endings of their words and the size: "Banan Bio" is not "Banan", nor are eggs M eggs L. */
export const saysTheSame = (name: string, other: string): boolean => restOf(normaliseText(name), []) === restOf(normaliseText(other), [])

/**
 * Of several things, or of any of several: "różne rodzaje", "2 rodzaje", "Borówka, żurawina cała". The barcode at
 * such a product is of one of them. After a comma there may also be what the one thing is like: "w plastrach", "XXL".
 */
const SEVERAL = /(?<!\p{L})(?:lub|albo|rozne|wybrane|wszystkie|rodzaj\p{L}*|do wyboru|zestaw|smaki|mix)(?!\p{L})|,\s*(?!(?:w|z|ze|o|na|bez|xxl|luzem|schlodzon\p{L}*|opak)(?!\p{L}))\p{L}/u
export const isOfSeveral = (name: string): boolean => SEVERAL.test(normaliseText(name))

/**
 * The brands of a maker that stand in a name, by their places in its list. The one called as the maker itself says
 * nothing next to another: "Mlekovita Gouda Kuchmistrza" is "Gouda Kuchmistrza" on its own page.
 */
function brandsIn(text: string, maker: Maker): number[] {
  const found = brandsOf(maker).flatMap((brand, at) => (text.search(brand) >= 0 ? [at] : []))
  const others = found.filter((at) => at !== houseOf(maker))
  return others.length > 0 ? others : found
}
const houseOf = (maker: Maker): number => brandsOf(maker).findIndex((brand) => normaliseText(maker.name).search(brand) >= 0)

/** What a name says to one maker. */
const keyOf = (host: string, brands: number[], rest: string) => `${host}\u0000${brands.join()}\u0000${rest}`

// ---- the pages ----------------------------------------------------------------------------------

interface Index {
  of: MakerProductFile
  makers: readonly Maker[]
  byBarcode: Map<string, PageSays[]>
  byName: Map<string, PageSays[]>
}

let index: Index | null = null

function pagesNow(): Index {
  const of = makerProducts()
  const all = makers()
  if (index?.of === of && index.makers === all) return index
  const next: Index = { of, makers: all, byBarcode: new Map(), byName: new Map() }
  const byHost = new Map(all.map((maker) => [maker.host, maker]))
  const note = (map: Map<string, PageSays[]>, key: string, says: PageSays) => {
    const list = map.get(key)
    if (list) list.push(says)
    else map.set(key, [says])
  }
  for (const { host, url, products } of of.pages) {
    const maker = byHost.get(host)
    if (!maker) continue
    for (const facts of products) {
      const says = { maker, url, facts }
      for (const barcode of facts.barcodes) note(next.byBarcode, barcode, says)
      const text = normaliseText(`${facts.brand ?? ''} ${facts.name}`)
      if (isOfSeveral(facts.name)) continue
      const brands = brandsOf(maker)
      const named = brandsIn(text, maker)
      // A page that names no brand is of the one the maker is called by. Where there is none, it does not say which one it is.
      const house = brands.length === 1 ? 0 : houseOf(maker)
      if (named.length === 0 && house < 0) continue
      note(next.byName, keyOf(host, named.length === 0 ? [house] : named, restOf(text, brands)), says)
    }
  }
  return (index = next)
}

// ---- the one page -------------------------------------------------------------------------------

const wordsIn = (list: string) => normaliseText(list).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** The one that tells the most, where none tells anything else: neither another list nor other values. */
function agreed(found: PageSays[]): PageSays | null {
  const lists = new Set(found.flatMap(({ facts: { ingredients } }) => (ingredients === null ? [] : [wordsIn(ingredients)])))
  const values = new Set(found.flatMap(({ facts: { per100 } }) => (per100 === null ? [] : [JSON.stringify(per100)])))
  if (lists.size > 1 || (lists.size === 0 && values.size > 1)) return null
  const told = ({ facts: { ingredients, per100 } }: PageSays) => (ingredients === null ? 0 : 2) + (per100 === null ? 0 : 1)
  return found.filter((says) => told(says) > 0).toSorted((a, b) => told(b) - told(a))[0] ?? null
}

/** Whether two names could be of one thing at all: somebody may have put the barcode of another product at it. */
export function shareWords(name: string, other: string, brands: RegExp[] = []): boolean {
  const without = (text: string) => nameStems(brands.reduce((rest, brand) => rest.replace(brand, ' '), normaliseText(text)))
  const [words, its] = [without(name), without(other)]
  return words.size === 0 || its.size === 0 || [...words].some((word) => its.has(word))
}

function byNameOf({ byName }: Index, { name, amount, unit, barcode }: Named, text: string, maker: Maker): PageSays[] {
  const brands = brandsOf(maker)
  const named = brandsIn(text, maker)
  if (named.length === 0) return []
  const all = byName.get(keyOf(maker.host, named, restOf(text, brands))) ?? []
  const size = amount === null ? packed(name) : { amount, unit }
  // Millilitres are not grams: a drink and the powder for it.
  if (all.some(({ facts }) => facts.unit !== null && size.unit !== null && size.unit !== 'piece' && facts.unit !== 'piece' && facts.unit !== size.unit)) return []
  const same = all.filter(({ facts }) => facts.amount !== null && facts.amount === size.amount && facts.unit === size.unit)
  // Under another barcode, a product of just this size is another one, or an older one.
  if (barcode !== null && same.some(({ facts: { barcodes } }) => barcodes.length > 0)) return []
  return same.length > 0 ? same : all
}

/** What its maker says of a product. null where no page is surely about it. */
export function makerPageOf(product: Named): PageSays | null {
  const now = pagesNow()
  const whole = `${product.brand ?? ''} ${product.name}`
  if (now.of.pages.length === 0 || isOfSeveral(product.name)) return null
  const coded = (product.barcode === null ? undefined : now.byBarcode.get(product.barcode)) ?? []
  if (coded.length > 0) return coded.every(({ maker, facts }) => shareWords(whole, facts.name, brandsOf(maker))) ? agreed(coded) : null
  const text = normaliseText(whole)
  return agreed(now.makers.flatMap((maker) => byNameOf(now, product, text, maker)))
}
