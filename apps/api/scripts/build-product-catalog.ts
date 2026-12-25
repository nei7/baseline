/**
 * Builds data/products-pl.json, the products sold in Poland that Open Food Facts knows,
 * data/product-ingredients-pl.json, what they are made of, and data/own-brand-products.json, those of
 * the own brands of the chains, from its daily export (1.6 GB):
 *
 *   https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz
 *
 *   pnpm --filter @baseline/api catalog:products <products.csv.gz> [polish-lists.jsonl]
 *
 * That export has one list of ingredients for a product, the English one where somebody typed in
 * several: on 2026-12-22 a Polish one was lost for about 1800 products of this copy. Their other
 * export has all of them (https://huggingface.co/datasets/openfoodfacts/product-database, 8 GB, of
 * which DuckDB fetches only the columns it is asked for, about 350 MB). The second file is made of it:
 *
 *   COPY (SELECT code, list_filter(ingredients_text, lambda x: x.lang = 'pl')[1].text AS text
 *         FROM 'https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/food.parquet'
 *         WHERE (list_contains(countries_tags, 'en:poland') OR regexp_matches(code, '^0?590[0-9]{10}$')) AND text <> '')
 *   TO 'polish-lists.jsonl' (FORMAT json);
 *
 * The export is meant for this: their search is not to be asked product by product, and it finds
 * few of the names that stand in leaflets. The data are © Open Food Facts contributors, under the
 * Open Database License (ODbL) 1.0. The files made here are databases derived from theirs and are
 * under the same licence. The pictures are not in it, only where they are (CC BY-SA 3.0).
 *
 * What is kept: products marked as sold in Poland or with a Polish barcode (590), with a name and
 * the energy, protein, fat and carbohydrate of 100 g, for that is what the app shows of them. The
 * picture of the front is kept where there is one. On 2026-12-20 the copy without the barcodes
 * and with pictures only knew 65 of the 229 barcodes of food in a leaflet of Dino. A list of
 * ingredients is kept when at least half of it is in the table of ingredients of this app: those
 * are the ones in Polish that somebody has typed in with care. Which products of the own brands are kept,
 * out of those in the first file, stands in src/products/own-brand-sieve.ts: about 2300 on 2026-12-25. A change of
 * those rules needs the export again. With the same one the other two files come out as they were, but for lists of
 * what the table of ingredients has learnt since.
 *
 * The result is committed. The server reads it into memory when somebody looks at an offer or at
 * the products of the shops (src/nutrition/product-catalog.ts).
 */
import { createReadStream, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import { barcodeOf } from '@baseline/shared'
import { toProduct } from '../src/nutrition/open-food-facts'
import { listIn } from '../src/nutrition/printed-list'
import { type IngredientListFile, type ProductFile, type ProductRow, pictureNamed } from '../src/nutrition/product-catalog'
import type { OwnBrandRow } from '../src/products/own-brand-products'
import { type ExportedProduct, ownBrandRows } from '../src/products/own-brand-sieve'

const [given, givenLists] = process.argv.slice(2)
if (!given) {
  console.error('Usage: pnpm --filter @baseline/api catalog:products <products.csv.gz> [polish-lists.jsonl]')
  process.exit(1)
}
const path = resolve(process.env.INIT_CWD ?? '.', given)

const COLUMNS = ['code', 'product_name', 'quantity', 'brands', 'stores', 'categories_tags', 'countries_tags', 'image_url', 'last_image_datetime', 'last_modified_datetime', 'ingredients_text', 'energy-kcal_100g', 'energy-kj_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g', 'sugars_100g', 'saturated-fat_100g', 'salt_100g'] as const
type Column = (typeof COLUMNS)[number]

/** What stands in the field for Polish, by barcode. */
const polishTexts = new Map<string, string>()
if (givenLists) {
  for (const line of readFileSync(resolve(process.env.INIT_CWD ?? '.', givenLists), 'utf8').split('\n')) {
    if (line === '') continue
    const { code, text } = JSON.parse(line) as { code: string, text: string }
    const barcode = barcodeOf(code)
    if (barcode) polishTexts.set(barcode, text)
  }
}

const rows = new Map<string, ExportedProduct>()
const lists = new Map<string, string>()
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
  const picture = pictureNamed(cell('image_url'), barcode)
  if (!picture) left.noPicture++
  const { kcal, proteinG, fatG, carbsG } = product
  if (kcal === null || proteinG === null || fatG === null || carbsG === null || proteinG + fatG + carbsG > 101) {
    left.noValues++
    continue
  }
  const quantity = cell('quantity').replace(/\s+/g, ' ').trim()
  const list = listIn(polishTexts.get(barcode) ?? '', barcode) ?? listIn(cell('ingredients_text'), barcode)
  if (list) lists.set(barcode, list)
  else lists.delete(barcode)
  const row: ProductRow = [barcode, product.name, product.brand, quantity === '' || quantity.length > 24 ? null : quantity, kcal, proteinG, fatG, carbsG, product.fiberG, product.sugarsG, product.satFatG, product.saltG, picture]
  rows.set(barcode, { row, brands: cell('brands'), stores: cell('stores'), tags: cell('categories_tags'), photographedOn: cell('last_image_datetime').slice(0, 10) || null })
}

const file: Omit<ProductFile, 'products'> = {
  meta: { source: 'Open Food Facts', attribution: '© Open Food Facts contributors', license: 'ODbL-1.0', url: 'https://world.openfoodfacts.org/terms-of-use', asOf: newest.slice(0, 10) }
}

/** A product on a line and in order, so that a later version of the file can be compared with this one. */
function write(name: string, head: string, items: Iterable<ProductRow | IngredientListFile['lists'][number] | OwnBrandRow>): string {
  const out = resolve(import.meta.dirname, '../data', name)
  const lines = [...items].sort((a, b) => a[0].localeCompare(b[0])).map((item) => JSON.stringify(item))
  writeFileSync(out, `${JSON.stringify(file).slice(0, -1)},"${head}":[\n${lines.join(',\n')}\n]}\n`)
  return `${(statSync(out).size / 1_000_000).toFixed(1)} MB`
}
const all = [...rows.values()]
console.log(`${rows.size} products as of ${file.meta.asOf}, ${write('products-pl.json', 'products', all.map(({ row }) => row))}; left out: ${JSON.stringify(left)}`)
console.log(`${lists.size} lists of ingredients, ${write('product-ingredients-pl.json', 'lists', lists)}`)
const own = ownBrandRows(all)
console.log(`${own.length} products of own brands, ${write('own-brand-products.json', 'products', own)}`)
