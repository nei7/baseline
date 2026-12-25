/** The daily export of Open Food Facts, read a line at a time, for the scripts that make files of it (build-product-catalog.ts, build-product-supplement.ts). */
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import { toProduct } from '../src/nutrition/open-food-facts'
import { type ProductRow, pictureNamed } from '../src/nutrition/product-catalog'

const COLUMNS = ['code', 'product_name', 'quantity', 'brands', 'stores', 'categories_tags', 'countries_tags', 'image_url', 'last_image_datetime', 'last_modified_datetime', 'ingredients_text', 'energy-kcal_100g', 'energy-kj_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g', 'sugars_100g', 'saturated-fat_100g', 'salt_100g'] as const
type Column = (typeof COLUMNS)[number]

export interface Exported {
  code: string
  /** What stands in a column. A line is taken apart when somebody first asks: there are five million of them. */
  cell: (name: Column) => string
}

export async function* exported(path: string): AsyncGenerator<Exported> {
  let places: Record<Column, number> | null = null
  for await (const line of createInterface({ input: createReadStream(path).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (!places) {
      const names = line.split('\t')
      const missing = COLUMNS.filter((name) => !names.includes(name))
      if (missing.length > 0) throw new Error(`The export has no columns ${missing.join(', ')}`)
      places = Object.fromEntries(COLUMNS.map((name) => [name, names.indexOf(name)])) as Record<Column, number>
      continue
    }
    const at = places
    let cells: string[] | null = null
    const cell = (name: Column) => (cells ??= line.split('\t'))[at[name]] ?? ''
    yield { code: at.code === 0 ? line.slice(0, line.indexOf('\t')) : cell('code'), cell }
  }
}

/** What the app keeps of a product; or what it has not, without which it keeps none. */
export function productIn({ cell }: Exported, barcode: string): ProductRow | 'noName' | 'noValues' {
  const nutriments = Object.fromEntries(COLUMNS.filter((name) => name.endsWith('_100g')).map((name) => [name, cell(name)]))
  const product = toProduct({ product: { product_name: cell('product_name'), brands: cell('brands'), nutriments } })
  if (!product?.name) return 'noName'
  const { name, brand, kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG } = product
  if (kcal === null || proteinG === null || fatG === null || carbsG === null || proteinG + fatG + carbsG > 101) return 'noValues'
  const quantity = cell('quantity').replace(/\s+/g, ' ').trim()
  return [barcode, name, brand, quantity === '' || quantity.length > 24 ? null : quantity, kcal, proteinG, fatG, carbsG, fiberG, sugarsG, satFatG, saltG, pictureNamed(cell('image_url'), barcode)]
}
