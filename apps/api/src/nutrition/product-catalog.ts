/**
 * Products sold in Poland, from Open Food Facts: data/products-pl.json, made by
 * scripts/build-product-catalog.ts. Like the shops it has no table, and is read into memory when
 * the first person looks at an offer. It answers one question: which products may an offer be
 * about. Names are all there is to go by, so the answer is a few candidates, never the product.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type LocalDate, type OfferUnit, nameStems } from '@baseline/shared'

/** barcode, name, brand, quantity as printed, then per 100 g: kcal, protein, fat, carbohydrate, fibre, sugars, saturated fat, salt; and the name of the picture of the front, where there is one. */
export type ProductRow = [barcode: string, name: string, brand: string | null, quantity: string | null, kcal: number, proteinG: number, fatG: number, carbsG: number, fiberG: number | null, sugarsG: number | null, satFatG: number | null, saltG: number | null, picture: string | null]

export interface ProductFile {
  meta: { source: string, attribution: string, license: string, url: string, asOf: LocalDate }
  products: ProductRow[]
}

interface Catalog {
  asOf: LocalDate
  rows: ProductRow[]
  byBarcode: Map<string, ProductRow>
  /** The rows every word stands in. */
  holders: Map<string, number[]>
  /** How much the words of a row weigh together. */
  weights: Float32Array
}

const PICTURES = 'https://images.openfoodfacts.org/images/products/'

/** Where a picture is: 5901234567890 is in 590/123/456/7890. They come 100, 200 and 400 pixels large. */
export function pictureAddress(barcode: string, picture: string, size: 200 | 400): string {
  const folder = barcode.padStart(13, '0').replace(/^(\d{3})(\d{3})(\d{3})(\d{4})$/, '$1/$2/$3/$4')
  return `${PICTURES}${folder}/${picture}.${size}.jpg`
}

const wordsOf = (name: string, brand: string | null): Set<string> => nameStems(`${brand ?? ''} ${name}`)

/** A word that few products have says more than one that many have. */
const weightOf = (holders: number, all: number) => Math.log(1 + all / (1 + holders))

function read({ meta, products: rows }: ProductFile): Catalog {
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
  return { asOf: meta.asOf, rows, byBarcode: new Map(rows.map((row) => [row[0], row])), holders, weights }
}

let loaded: Catalog | null = null
const catalog = (): Catalog => (loaded ??= read(JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/products-pl.json'), 'utf8')) as ProductFile))

/** Tests look in a small file of their own. null: back to the real one. */
export function replaceProductCatalog(file: ProductFile | null): void {
  loaded = file && read(file)
}

export const productOf = (barcode: string): ProductRow | undefined => catalog().byBarcode.get(barcode)
export const productsAsOf = (): LocalDate => catalog().asOf

/** "4 x 125 g" is 500 g, "0,5 l" is 500 ml. */
export function amountOf(quantity: string | null): { amount: number, unit: 'g' | 'ml' } | null {
  const found = /(?:(\d{1,2})\s*[x×*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|cl|l)\b/i.exec(quantity ?? '')
  if (!found) return null
  const [, packs, number, unit] = found
  const [times, base] = ({ kg: [1000, 'g'], g: [1, 'g'], ml: [1, 'ml'], cl: [10, 'ml'], l: [1000, 'ml'] } as const)[unit!.toLowerCase() as 'kg' | 'g' | 'ml' | 'cl' | 'l']
  return { amount: Number(packs ?? 1) * Number(number!.replace(',', '.')) * times, unit: base }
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
