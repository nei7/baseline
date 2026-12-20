/**
 * Builds data/products-pl.json, the products sold in Poland that Open Food Facts knows, from its
 * daily export (1.6 GB):
 *
 *   https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz
 *
 *   pnpm --filter @baseline/api catalog:products <products.csv.gz>
 *
 * The export is meant for this: their search is not to be asked product by product, and it finds
 * few of the names that stand in leaflets. The data are © Open Food Facts contributors, under the
 * Open Database License (ODbL) 1.0. The file made here is a database derived from theirs and is
 * under the same licence. The pictures are not in it, only where they are (CC BY-SA 3.0).
 *
 * What is kept: products marked as sold in Poland or with a Polish barcode (590), with a name and
 * the energy, protein, fat and carbohydrate of 100 g, for that is what the app shows of them. The
 * picture of the front is kept where there is one. On 2026-12-20 the copy without the barcodes
 * and with pictures only knew 65 of the 229 barcodes of food in a leaflet of Dino.
 *
 * The result is committed. The server reads it into memory when somebody looks at an offer
 * (src/nutrition/product-catalog.ts).
 */
import { createReadStream, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import { barcodeOf } from '@baseline/shared'
import { toProduct } from '../src/nutrition/open-food-facts'
import { type ProductFile, type ProductRow, pictureAddress } from '../src/nutrition/product-catalog'

const [given] = process.argv.slice(2)
if (!given) {
  console.error('Usage: pnpm --filter @baseline/api catalog:products <products.csv.gz>')
  process.exit(1)
}
const path = resolve(process.env.INIT_CWD ?? '.', given)

const COLUMNS = ['code', 'product_name', 'quantity', 'brands', 'countries_tags', 'image_url', 'last_modified_datetime', 'energy-kcal_100g', 'energy-kj_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g', 'sugars_100g', 'saturated-fat_100g', 'salt_100g'] as const
type Column = (typeof COLUMNS)[number]

const rows = new Map<string, ProductRow>()
/** noPicture are kept, without one. */
const left = { noBarcode: 0, noName: 0, noValues: 0, noPicture: 0 }
let places: Record<Column, number> | null = null
let newest = ''

for await (const line of createInterface({ input: createReadStream(path).pipe(createGunzip()), crlfDelay: Infinity })) {
  const cells = line.split('\t')
  if (!places) {
    places = Object.fromEntries(COLUMNS.map((name) => [name, cells.indexOf(name)])) as Record<Column, number>
    const missing = COLUMNS.filter((name) => places![name] < 0)
    if (missing.length > 0) throw new Error(`The export has no columns ${missing.join(', ')}`)
    continue
  }
  const cell = (name: Column) => cells[places![name]] ?? ''
  const code = cell('code')
  const polish = cell('countries_tags').split(',').includes('en:poland') || /^0?590\d{10}$/.test(code)
  if (!polish) continue
  if (cell('last_modified_datetime') > newest) newest = cell('last_modified_datetime')

  const barcode = barcodeOf(code)
  if (!barcode) {
    left.noBarcode++
    continue
  }
  const nutriments = Object.fromEntries(COLUMNS.filter((name) => name.endsWith('_100g')).map((name) => [name, cell(name)]))
  const product = toProduct({ product: { product_name: cell('product_name'), brands: cell('brands'), nutriments } })
  if (!product?.name) {
    left.noName++
    continue
  }
  const found = /\/(front_[a-z]{2}\.\d+)\.\d+\.jpg$/.exec(cell('image_url'))?.[1]
  const picture = found && pictureAddress(barcode, found, 400) === cell('image_url') ? found : null
  if (!picture) left.noPicture++
  const { kcal, proteinG, fatG, carbsG } = product
  if (kcal === null || proteinG === null || fatG === null || carbsG === null || proteinG + fatG + carbsG > 101) {
    left.noValues++
    continue
  }
  const quantity = cell('quantity').replace(/\s+/g, ' ').trim()
  rows.set(barcode, [barcode, product.name, product.brand, quantity === '' || quantity.length > 24 ? null : quantity, kcal, proteinG, fatG, carbsG, product.fiberG, product.sugarsG, product.satFatG, product.saltG, picture])
}

const file: Omit<ProductFile, 'products'> = {
  meta: { source: 'Open Food Facts', attribution: '© Open Food Facts contributors', license: 'ODbL-1.0', url: 'https://world.openfoodfacts.org/terms-of-use', asOf: newest.slice(0, 10) }
}
const out = resolve(import.meta.dirname, '../data/products-pl.json')
// A product on a line and in order, so that a later version of the file can be compared with this one.
const lines = [...rows.values()].sort((a, b) => a[0].localeCompare(b[0])).map((row) => JSON.stringify(row))
writeFileSync(out, `${JSON.stringify(file).slice(0, -1)},"products":[\n${lines.join(',\n')}\n]}\n`)
console.log(`${rows.size} products as of ${file.meta.asOf}, ${(statSync(out).size / 1_000_000).toFixed(1)} MB; left out: ${JSON.stringify(left)}`)
