/**
 * Puts product-supplement.json in the data folder of this server (.data, not in the repository): what Open Food Facts
 * has under the barcodes of the things the shops here sell, though nobody there has marked them as sold in Poland. On
 * 2026-12-25 it had values for 17,443 of the 46,521 barcodes of the shops, and 7,086 of those were not marked.
 *
 *   pnpm --filter @baseline/api catalog:product-supplement <products.csv.gz>
 *
 * The export is the one that build-product-catalog.ts tells about, and going through all of it takes some minutes. The
 * barcodes are those in the database, so it is run once the lists of the shops are in it, and again when there are many
 * new ones. When the server starts with another file, it works out anew what is known of every product.
 *
 * What is kept is in src/products/supplement-sieve.ts. The data are © Open Food Facts contributors, under the Open
 * Database License (ODbL) 1.0. Which things are sold here is known from the shops, whose lists are for one's own use,
 * so the file is too.
 */
import { resolve } from 'node:path'
import { barcodeOf } from '@baseline/shared'
import { and, isNotNull, sql } from 'drizzle-orm'
import { closeDb, db } from '../src/db/client'
import { shopProducts } from '../src/db/schema'
import { type ProductRow, type SupplementFile, productOf, supplementPath } from '../src/nutrition/product-catalog'
import { isOwnNumber } from '../src/products/facts'
import { writeWhole } from '../src/products/folder'
import { isListed } from '../src/products/store'
import { type Sold, sieved } from '../src/products/supplement-sieve'
import { exported, productIn } from './exported-products'

const [given] = process.argv.slice(2)
if (!given) {
  console.error('Usage: pnpm --filter @baseline/api catalog:product-supplement <products.csv.gz>')
  process.exit(1)
}

/** By the barcode, what the shops have and the copy does not know. */
async function soldWithout(): Promise<Map<string, Sold>> {
  const { barcode, name, category, label, ingredients } = shopProducts
  const rows = await db.select({ barcode, name, category, hasValues: sql<boolean>`${label} is not null`, hasList: sql<boolean>`${ingredients} is not null` }).from(shopProducts).where(and(isListed, isNotNull(barcode)))
  const sold = new Map<string, Sold>()
  for (const { barcode, name, category, hasValues, hasList } of rows) {
    if (barcode === null || isOwnNumber(barcode) || productOf(barcode)) continue
    const known = sold.get(barcode)
    sold.set(barcode, { as: [...(known?.as ?? []), { name, category }], hasValues: hasValues || known?.hasValues === true, hasList: hasList || known?.hasList === true })
  }
  return sold
}

const sold = await soldWithout()
await closeDb()
console.log(`${sold.size} barcodes of the shops are not in the copy`)

const rows = new Map<string, ProductRow>()
const lists = new Map<string, string>()
const left = { noName: 0, noValues: 0, impossible: 0, saidByShops: 0 }
let newest = ''
for await (const product of exported(resolve(process.env.INIT_CWD ?? '.', given))) {
  const barcode = barcodeOf(product.code)
  const its = barcode === null ? undefined : sold.get(barcode)
  if (barcode === null || !its) continue
  const row = productIn(product, barcode)
  const kept = typeof row === 'string' ? row : sieved(row, product.cell('ingredients_text'), its)
  if (typeof kept === 'string') {
    left[kept]++
    continue
  }
  const modified = product.cell('last_modified_datetime')
  if (modified > newest) newest = modified
  rows.set(barcode, kept.row)
  if (kept.list === null) lists.delete(barcode)
  else lists.set(barcode, kept.list)
}

/** In order, so that the same things make the same file. */
const sorted = <Item extends [barcode: string, ...rest: unknown[]]>(items: Iterable<Item>): Item[] => [...items].sort(([a], [b]) => (a < b ? -1 : 1))
const file: SupplementFile = {
  meta: { source: 'Open Food Facts', attribution: '© Open Food Facts contributors', license: 'ODbL-1.0', url: 'https://world.openfoodfacts.org/terms-of-use', asOf: newest.slice(0, 10) },
  products: sorted(rows.values()),
  lists: sorted(lists)
}
writeWhole(supplementPath(), file)
console.log(`${rows.size} products and ${lists.size} lists of ingredients in ${supplementPath()}; left out: ${JSON.stringify(left)}`)
