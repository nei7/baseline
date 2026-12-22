/**
 * Builds data/products-pl.json, the products sold in Poland that Open Food Facts knows, and
 * data/product-ingredients-pl.json, what they are made of, from its daily export (1.6 GB):
 *
 *   https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz
 *
 *   pnpm --filter @baseline/api catalog:products <products.csv.gz>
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
 * are the ones in Polish that somebody has typed in with care.
 *
 * The result is committed. The server reads it into memory when somebody looks at an offer or at
 * the products of the shops (src/nutrition/product-catalog.ts).
 */
import { createReadStream, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import { barcodeOf, readIngredients } from '@baseline/shared'
import { knownAs } from '../src/nutrition/composition'
import { toProduct } from '../src/nutrition/open-food-facts'
import { type IngredientListFile, type ProductFile, type ProductRow, pictureNamed } from '../src/nutrition/product-catalog'

const [given] = process.argv.slice(2)
if (!given) {
  console.error('Usage: pnpm --filter @baseline/api catalog:products <products.csv.gz>')
  process.exit(1)
}
const path = resolve(process.env.INIT_CWD ?? '.', given)

const COLUMNS = ['code', 'product_name', 'quantity', 'brands', 'countries_tags', 'image_url', 'last_modified_datetime', 'ingredients_text', 'energy-kcal_100g', 'energy-kj_100g', 'proteins_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g', 'sugars_100g', 'saturated-fat_100g', 'salt_100g'] as const
type Column = (typeof COLUMNS)[number]

/** Longer than this it is a page of a shop, not a list. */
const LONGEST_LIST = 1500

/** With its own barcode in it, a text is everything that stands on the pack, as a machine has read it. */
const isWholePack = (text: string, barcode: string): boolean => text.replace(/(?<=\d)[^\p{L}\d]+(?=\d)/gu, '').includes(barcode)

/** Allergens stand between underscores there. null for a list that is not in Polish, or was not read well. */
function listIn(text: string, barcode: string): string | null {
  const list = text.replaceAll('_', '').replaceAll('&quot;', '"').replace(/\s+/g, ' ').trim().slice(0, LONGEST_LIST)
  if (isWholePack(list, barcode)) return null
  const things = readIngredients(list).filter(({ additive }) => !additive)
  const known = things.filter(({ name, parts }) => knownAs(name) !== null || parts.some((part) => knownAs(part.name) !== null))
  return things.length > 0 && known.length * 2 >= things.length ? list : null
}

const rows = new Map<string, ProductRow>()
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
  const list = listIn(cell('ingredients_text'), barcode)
  if (list) lists.set(barcode, list)
  else lists.delete(barcode)
  rows.set(barcode, [barcode, product.name, product.brand, quantity === '' || quantity.length > 24 ? null : quantity, kcal, proteinG, fatG, carbsG, product.fiberG, product.sugarsG, product.satFatG, product.saltG, picture])
}

const file: Omit<ProductFile, 'products'> = {
  meta: { source: 'Open Food Facts', attribution: '© Open Food Facts contributors', license: 'ODbL-1.0', url: 'https://world.openfoodfacts.org/terms-of-use', asOf: newest.slice(0, 10) }
}

/** A product on a line and in order, so that a later version of the file can be compared with this one. */
function write(name: string, head: string, items: Iterable<ProductRow | IngredientListFile['lists'][number]>): string {
  const out = resolve(import.meta.dirname, '../data', name)
  const lines = [...items].sort((a, b) => a[0].localeCompare(b[0])).map((item) => JSON.stringify(item))
  writeFileSync(out, `${JSON.stringify(file).slice(0, -1)},"${head}":[\n${lines.join(',\n')}\n]}\n`)
  return `${(statSync(out).size / 1_000_000).toFixed(1)} MB`
}
console.log(`${rows.size} products as of ${file.meta.asOf}, ${write('products-pl.json', 'products', rows.values())}; left out: ${JSON.stringify(left)}`)
console.log(`${lists.size} lists of ingredients, ${write('product-ingredients-pl.json', 'lists', lists)}`)
