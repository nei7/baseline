/**
 * Products sold in Poland, from Open Food Facts: data/products-pl.json and, for about a fifth of
 * them, their ingredients in data/product-ingredients-pl.json, both made by
 * scripts/build-product-catalog.ts. Like the shops they have no table, and are read into memory
 * when somebody first looks at an offer. They answer which products an offer may be about: names
 * are all there is to go by, so the answer is a few candidates, never the product. And which one a
 * product of a shop surely is, by its barcode or by all the words of its name. What is sold here without being marked
 * for Poland there stands in a file of its own, in the data folder of the server.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { type LocalDate, type OfferUnit, nameKey, nameStems, normaliseText, plainWords, typedWords } from '@baseline/shared'
import { inDataFolder } from '../products/folder'

/** barcode, name, brand, quantity as printed, then per 100 g: kcal, protein, fat, carbohydrate, fibre, sugars, saturated fat, salt; and the name of the picture of the front, where there is one. */
export type ProductRow = [barcode: string, name: string, brand: string | null, quantity: string | null, kcal: number, proteinG: number, fatG: number, carbsG: number, fiberG: number | null, sugarsG: number | null, satFatG: number | null, saltG: number | null, picture: string | null]

export interface ProductFile {
  meta: { source: string, attribution: string, license: string, url: string, asOf: LocalDate }
  products: ProductRow[]
}

export interface IngredientListFile {
  meta: ProductFile['meta']
  /** barcode, and the list as printed on the pack. */
  lists: [barcode: string, list: string][]
}

interface Catalog {
  asOf: LocalDate
  rows: ProductRow[]
  byBarcode: Map<string, ProductRow>
  /** Products with the same words in their name and brand. */
  byName: Map<string, ProductRow[]>
  lists: Map<string, string>
  /** The rows every word stands in. */
  holders: Map<string, number[]>
  /** How much the words of a row weigh together. */
  weights: Float32Array
  /** The names with their brands, to be looked through letter by letter. Made when somebody first does. */
  texts: string[] | null
  /** Another one for another catalogue. Made when somebody first asks. */
  digest: string | null
  /** How a brand is written, by its letters alone. Made when somebody first asks. */
  brands: Map<string, string> | null
}

const PICTURES = 'https://images.openfoodfacts.org/images/products/'

/** Where a picture is: 5901234567890 is in 590/123/456/7890. They come 100, 200 and 400 pixels large. */
export function pictureAddress(barcode: string, picture: string, size: 200 | 400): string {
  const folder = barcode.padStart(13, '0').replace(/^(\d{3})(\d{3})(\d{3})(\d{4})$/, '$1/$2/$3/$4')
  return `${PICTURES}${folder}/${picture}.${size}.jpg`
}

/** "front_pl.4" out of the address they give for the large picture of the front of this product; null when that is not where it would be. */
export function pictureNamed(address: string, barcode: string): string | null {
  const name = /\/(front_[a-z]{2}\.\d+)\.400\.jpg$/.exec(address)?.[1]
  return name && pictureAddress(barcode, name, 400) === address ? name : null
}

/** The barcode, in 13 digits, of the product a picture of theirs is of; null for a picture from elsewhere. */
export const picturedAt = (address: string): string | null => (address.startsWith(PICTURES) ? address.slice(PICTURES.length).split('/', 4).join('') : null)

const wordsOf = (name: string, brand: string | null): Set<string> => nameStems(`${brand ?? ''} ${name}`)

const SIZE = /\d+(?:[.,]\d+)?\s*(?:x\s*\d+(?:[.,]\d+)?\s*)?(?:kg|g|ml|l|szt)(?![\p{L}])\.?/giu
const keyOf = (name: string, brand: string | null) => nameKey(`${brand ?? ''} ${name.replace(SIZE, ' ')}`)

/** A word that few products have says more than one that many have. */
const weightOf = (holders: number, all: number) => Math.log(1 + all / (1 + holders))

function read({ meta, products: rows }: ProductFile, { lists }: Pick<IngredientListFile, 'lists'>): Catalog {
  const holders = new Map<string, number[]>()
  rows.forEach(([, name, brand], at) => {
    for (const word of wordsOf(name, brand)) {
      const list = holders.get(word)
      if (list) list.push(at)
      else holders.set(word, [at])
    }
  })
  const weights = new Float32Array(rows.length)
  for (const list of holders.values()) for (const at of list) weights[at]! += weightOf(list.length, rows.length)
  const byName = new Map<string, ProductRow[]>()
  for (const row of rows) {
    const key = keyOf(row[1], row[2])
    if (key !== null) byName.set(key, [...(byName.get(key) ?? []), row])
  }
  return { asOf: meta.asOf, rows, byBarcode: new Map(rows.map((row) => [row[0], row])), byName, lists: new Map(lists), holders, weights, texts: null, digest: null, brands: null }
}

let loaded: Catalog | null = null
const fileOf = (name: string): unknown => JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data', name), 'utf8'))
const catalog = (): Catalog => (loaded ??= read(fileOf('products-pl.json') as ProductFile, fileOf('product-ingredients-pl.json') as IngredientListFile))

/** Tests look in a small file of their own. null: back to the real one. */
export function replaceProductCatalog(file: (ProductFile & Partial<Pick<IngredientListFile, 'lists'>>) | null): void {
  loaded = file && read(file, { lists: file.lists ?? [] })
}

export const productOf = (barcode: string): ProductRow | undefined => catalog().byBarcode.get(barcode)
export const ingredientsOf = (barcode: string): string | null => catalog().lists.get(barcode) ?? null
/** Everything of which both the values and the ingredients are known. It is the same map until the catalogue is replaced. */
export const listedProducts = (): Map<string, string> => catalog().lists
export const productsAsOf = (): LocalDate => catalog().asOf

/** The same for the same catalogue and its supplement, also after a restart: what was worked out of them holds for as long as that. */
export function catalogDigest(): string {
  const known = catalog()
  known.digest ??= createHash('sha1').update(JSON.stringify([known.rows, [...known.lists]])).digest('hex')
  const { digest } = supplement()
  return digest === null ? known.digest : `${known.digest} ${digest}`
}

// ---- what else is sold here ---------------------------------------------------------------------

/**
 * What stands under the barcodes of things the shops here sell, though nobody has marked them as sold in Poland: pasta
 * from Italy, chocolate from Germany. Which ones those are is known from the lists of the shops, so this is not in the
 * repository: scripts/build-product-supplement.ts puts it in the data folder, and without it the app works as before.
 *
 * The values are as good as those of the others. On 2026-12-25 the shops had values of their own for 1260 of these things,
 * and 90 in 100 were about the same; of those marked for Poland it was 89 in 100 of 4290. But the names are in any
 * language, so nothing is looked for by them here, nor shown: these are found by the barcode alone.
 */
export type SupplementFile = ProductFile & Pick<IngredientListFile, 'lists'>

export const supplementPath = (): string => inDataFolder('product-supplement.json')

interface Supplement extends Pick<Catalog, 'byBarcode' | 'lists' | 'digest'> {
  /** The file it was read from, and when that was written. */
  at: string
}
let supplemented: Supplement | null = null

/** Read again when the file has changed. */
function supplement(): Supplement {
  const path = supplementPath()
  const at = existsSync(path) ? `${path} ${statSync(path).mtimeMs}` : path
  if (supplemented?.at !== at) {
    const text = at === path ? null : readFileSync(path, 'utf8')
    const { products, lists } = text === null ? { products: [], lists: [] } : (JSON.parse(text) as SupplementFile)
    supplemented = { at, byBarcode: new Map(products.map((row) => [row[0], row])), lists: new Map(lists), digest: text && createHash('sha1').update(text).digest('hex') }
  }
  return supplemented
}

/** As productOf, but for the name: also what is sold here without being marked for Poland. */
export const productUnder = (barcode: string): ProductRow | undefined => productOf(barcode) ?? supplement().byBarcode.get(barcode)
export const ingredientsUnder = (barcode: string): string | null => ingredientsOf(barcode) ?? supplement().lists.get(barcode) ?? null

/** Without spaces, dots and accents, as brands are written in many ways. */
export const squeezed = (text: string): string => normaliseText(text).replace(/[^\p{L}\p{N}]/gu, '')

/** The way most people write a brand that a shop shouts: "COCA-COLA" is "Coca-Cola". null for one nobody there knows, or everybody shouts. */
export function brandAsWritten(brand: string): string | null {
  const known = catalog()
  if (!known.brands) {
    const ways = new Map<string, Map<string, number>>()
    for (const [, , written] of known.rows) {
      if (written === null || written === written.toUpperCase() || written === written.toLowerCase()) continue
      const key = squeezed(written)
      const counts = ways.get(key) ?? new Map<string, number>()
      ways.set(key, counts.set(written, (counts.get(written) ?? 0) + 1))
    }
    known.brands = new Map([...ways].map(([key, counts]) => [key, [...counts].sort(([a, many], [b, more]) => more - many || (a < b ? -1 : 1))[0]![0]]))
  }
  return known.brands.get(squeezed(brand)) ?? null
}

/** "4 x 125 g" is 500 g, "0,5 l" is 500 ml. */
export function amountOf(quantity: string | null): { amount: number, unit: 'g' | 'ml' } | null {
  const found = /(?:(\d{1,2})\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l)\b/i.exec(quantity ?? '')
  if (!found) return null
  const [, packs, number, unit] = found
  const [times, base] = ({ kg: [1000, 'g'], g: [1, 'g'], ml: [1, 'ml'], cl: [10, 'ml'], l: [1000, 'ml'] } as const)[unit!.toLowerCase() as 'kg' | 'g' | 'ml' | 'cl' | 'l']
  return { amount: Number(packs ?? 1) * Number(number!.replace(',', '.')) * times, unit: base }
}

/**
 * The products that have just the words of this one in their name and brand, and are of the same
 * size where both say it. Tried on 2026-12-21 on products of Biedronka whose page has the values:
 * for 85 in 100 the values were the same, and the rest were older recipes or slips of a pen.
 */
export function sameProducts({ name, brand, amount, unit }: { name: string, brand: string | null, amount: number | null, unit: OfferUnit | null }): ProductRow[] {
  const key = keyOf(name, brand)
  return (key === null ? [] : (catalog().byName.get(key) ?? [])).filter(([, , , quantity]) => {
    const size = amountOf(quantity)
    return size === null || amount === null || (size.amount === amount && size.unit === unit)
  })
}

/** Fewer letters find something in every other name. */
const LEAST_LETTERS = 3

/**
 * The products with every word of the query in their name or brand, as somebody types it: "czek
 * gorz" finds "Czekolada gorzka", and "jajka" are "Jaja" too. First those where the words begin a word, then the shortest
 * names, which have the least besides; those with a photograph before the others. Many are there
 * more than once, under barcodes of older packs: of one name and size only the first is taken.
 */
export function productsNamed(query: string, most: number, isWanted: (barcode: string) => boolean = () => true): ProductRow[] {
  const known = catalog()
  const words = typedWords(query).map(({ word, stem }) => ({ word, holders: new Set(stem === null ? [] : known.holders.get(stem)) }))
  if (words.map(({ word }) => word).join('').length < LEAST_LETTERS) return []
  const texts = (known.texts ??= known.rows.map(([, name, brand]) => ` ${plainWords(`${name} ${brand ?? ''}`)}`))
  const twice = new Set<string>()
  return known.rows
    .flatMap((row, at) => {
      const text = texts[at]!
      if (!words.every(({ word, holders }) => text.includes(word) || holders.has(at)) || !isWanted(row[0])) return []
      return [{ row, inside: words.filter(({ word, holders }) => !text.includes(` ${word}`) && !holders.has(at)).length, length: text.length }]
    })
    .sort((a, b) => a.inside - b.inside || Number(a.row[12] === null) - Number(b.row[12] === null) || a.length - b.length || a.row[0].localeCompare(b.row[0]))
    .filter(({ row: [, name, brand, quantity] }) => {
      const size = amountOf(quantity)
      const key = [keyOf(name, brand) ?? name, size?.amount, size?.unit].join(' ')
      return !twice.has(key) && twice.add(key)
    })
    .slice(0, most)
    .map(({ row }) => row)
}

export interface Wanted {
  /** As in the leaflet, with the brand. */
  name: string
  /** In plain words. */
  product: string
  amount: number | null
  unit: OfferUnit | null
  /** One pack as printed, "4 x 100 g": the price may be for several. */
  pack?: string | null
}

/**
 * Less alike than this is another product. From 0, nothing in common, to 1, the same words. Tried
 * on 2026-12-20 on the names in the leaflet of Dino, which come with barcodes: for 40 of the 66
 * products that are in the catalogue, the right one was among the four.
 */
const ALIKE = 0.45
/** "Baton Kit Kat chunky" is "Chunky" by Kit Kat there. Without the word for what it is, the rest has to say more: from 0.5 down, bread "w stylu włoskim" finds ham. */
const ALIKE_UNNAMED = 0.6
/** The same size of pack decides between two that are equally alike. */
const SAME_SIZE = 0.08
/** For the model, which looks at every one of them, a few less alike are shown too. */
const LOOSER = 0.12

/** How much two sets of words have in common, a rare word saying more than one many products have: from 0 to 1. */
export function alikeInWords(a: Set<string>, b: Set<string>): number {
  const { rows, holders } = catalog()
  const sum = (words: Iterable<string>) => [...words].reduce((all, word) => all + weightOf(holders.get(word)?.length ?? 0, rows.length), 0)
  const both = sum([...a].filter((word) => b.has(word)))
  return both === 0 ? 0 : both / Math.sqrt(sum(a) * sum(b))
}

/** Products an offer may be about, the most alike first. `loose`: a few less alike too, for somebody who will look at each. */
export function similarProducts({ name, product, amount, unit, pack = null }: Wanted, most = 4, loose = false): ProductRow[] {
  const packed = amountOf(pack) ?? (amount !== null && unit !== null && unit !== 'piece' ? { amount, unit } : null)
  const { rows, holders, weights } = catalog()
  const words = nameStems(`${name} ${product}`)
  const what = nameStems(product)
  const shared = new Map<number, number>()
  const named = new Set<number>()
  let whole = 0
  for (const word of words) {
    const list = holders.get(word) ?? []
    const weight = weightOf(list.length, rows.length)
    whole += weight
    for (const at of list) {
      shared.set(at, (shared.get(at) ?? 0) + weight)
      if (what.has(word)) named.add(at)
    }
  }
  const twice = new Set<string>()
  return [...shared.keys()]
    .map((at) => {
      const row = rows[at]!
      const size = amountOf(row[3])
      const same = size !== null && packed !== null && size.unit === packed.unit && size.amount === packed.amount
      const alike = shared.get(at)! / Math.sqrt(whole * weights[at]!)
      return { row, alike, enough: (named.has(at) ? ALIKE : ALIKE_UNNAMED) - (loose ? LOOSER : 0), score: alike + (same ? SAME_SIZE : 0) }
    })
    .filter(({ alike, enough }) => alike >= enough)
    .sort((a, b) => b.score - a.score || a.row[0].localeCompare(b.row[0]))
    .filter(({ row: [, title, brand, quantity] }) => {
      // Many products are there more than once, under barcodes of older packs.
      const size = amountOf(quantity)
      const key = [...[...wordsOf(title, brand)].sort(), size?.amount, size?.unit].join(' ')
      return !twice.has(key) && twice.add(key)
    })
    .slice(0, most)
    .map(({ row }) => row)
}
