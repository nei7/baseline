/**
 * Builds data/prices-pl.json, prices in złoty from Open Prices (Open Food Facts), from its public
 * API and the category names of Open Food Facts:
 *
 *   https://prices.openfoodfacts.org/api/v1/prices?currency=PLN&order_by=-date
 *   https://static.openfoodfacts.org/data/taxonomies/categories.json
 *
 *   pnpm --filter @baseline/api catalog:prices
 *
 * People type the prices in from price tags and receipts. The data are © Open Food Facts
 * contributors, under the Open Database License (ODbL) 1.0. The file made here is a database
 * derived from theirs and is under the same licence. The pictures of receipts are not in it.
 *
 * The script asks for one page of 100 prices a second. It says who asks in the User-Agent with
 * OPENFOODFACTS_CONTACT, if that is set. Run it by hand, seldom, and never from the app.
 *
 * What is kept: prices of the last 12 months in shops that sell food, and only the newest of one
 * product (or one category) in one shop. A price of a product needs its name, from the copy of
 * the products (data/products-pl.json) or from Open Prices. A price of a category ("apples, per
 * kilogram") needs a Polish name of the category. A price on offer is kept as the price before the
 * offer when they give it, and left out when they do not: offers come from leaflets. Who typed a
 * price in is not kept.
 *
 * The result is committed. The server reads it into memory when somebody looks at the cost of
 * their shopping (src/prices/open-prices.ts).
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type LocalDate, addDays, barcodeOf } from '@baseline/shared'
import { amountOf, productOf } from '../src/nutrition/product-catalog'
import type { OpenPriceFile, OpenPriceRow } from '../src/prices/open-prices'
import { shopOf } from '../src/shops/catalog'

const PRICES = 'https://prices.openfoodfacts.org/api/v1/prices'
const CATEGORIES = 'https://static.openfoodfacts.org/data/taxonomies/categories.json'
const KEPT_DAYS = 365
/** What a shop of OpenStreetMap that sells food is called, when it is not in the copy of the shops. */
const FOOD_SHOPS = new Set(['supermarket', 'convenience', 'greengrocer', 'butcher', 'bakery', 'deli', 'grocery', 'department_store', 'marketplace', 'dairy', 'seafood', 'farm', 'health_food', 'wholesale'])

interface Item {
  id: number
  type: 'PRODUCT' | 'CATEGORY'
  product_code: string | null
  product_name: string | null
  category_tag: string | null
  price: number
  price_is_discounted: boolean
  price_without_discount: number | null
  price_per: 'KILOGRAM' | 'UNIT' | null
  currency: string
  date: string
  location_osm_id: number | null
  location_osm_type: 'NODE' | 'WAY' | 'RELATION' | null
  product: { product_name: string | null, product_quantity: number | null, product_quantity_unit: string | null, quantity: string | null } | null
  location: { osm_name: string | null, osm_brand: string | null, osm_tag_value: string | null, osm_address_country_code: string | null } | null
}
interface Page {
  items: Item[]
  page: number
  pages: number
  total: number
}

const contact = process.env.OPENFOODFACTS_CONTACT?.trim()
const headers = { 'User-Agent': `open-prices-copy/1.0${contact ? ` (${contact})` : ''}`, Accept: 'application/json' }
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) })
  if (!response.ok) throw new Error(`${url} answered ${response.status}`)
  return (await response.json()) as T
}

const today = new Date().toISOString().slice(0, 10) as LocalDate
const since = addDays(today, -KEPT_DAYS)

const taxonomy = await fetchJson<Record<string, { name?: Record<string, string> }>>(CATEGORIES)
const polishName = (tag: string | null): string | null => (tag ? (taxonomy[tag]?.name?.pl?.trim() ?? null) : null)

const clean = (text: string | null | undefined): string | null => {
  const words = (text ?? '').replace(/\s+/g, ' ').trim()
  return words === '' || words.length > 120 ? null : words
}

/** grams and millilitres: kilograms and litres are turned into them. */
function packOf(product: Item['product']): { amount: number, unit: 'g' | 'ml' } | null {
  const amount = product?.product_quantity
  const unit = product?.product_quantity_unit?.toLowerCase()
  if (!amount || amount <= 0 || !unit) return null
  const known = ({ g: [1, 'g'], kg: [1000, 'g'], ml: [1, 'ml'], cl: [10, 'ml'], l: [1000, 'ml'] } as const)[unit as 'g']
  return known ? { amount: Math.round(amount * known[0] * 10) / 10, unit: known[1] } : null
}

const rows: OpenPriceRow[] = []
const left = { notFood: 0, nameless: 0, onOffer: 0, older: 0, unknownPack: 0 }
const seen = new Set<string>()
const shops = new Set<string>()
let total = 0

for (let page = 1, pages = 1; page <= pages; page++) {
  const answer = await fetchJson<Page>(`${PRICES}?currency=PLN&order_by=-date&date__gte=${since}&size=100&page=${page}`)
  pages = answer.pages
  total = answer.total
  for (const item of answer.items) {
    if (item.currency !== 'PLN' || !item.location_osm_id || !item.location_osm_type || item.location?.osm_address_country_code !== 'PL') {
      left.notFood++
      continue
    }
    const shopId = `${item.location_osm_type.toLowerCase()}/${item.location_osm_id}`
    const known = shopOf(shopId)
    const chain = known?.chain ?? (FOOD_SHOPS.has(item.location.osm_tag_value ?? '') ? clean(item.location.osm_brand) ?? clean(item.location.osm_name) : null)
    if (!chain) {
      left.notFood++
      continue
    }
    const priced = item.price_is_discounted ? item.price_without_discount : item.price
    if (!priced || priced <= 0) {
      left.onOffer++
      continue
    }
    const barcode = item.type === 'PRODUCT' ? barcodeOf(item.product_code ?? '') : null
    const local = barcode ? productOf(barcode) : undefined
    const name = item.type === 'PRODUCT' ? clean(local?.[1]) ?? clean(item.product?.product_name ?? item.product_name) : clean(polishName(item.category_tag))
    if (!name) {
      left.nameless++
      continue
    }
    // Pages come newest first: an older price of the same thing in the same shop is left out.
    const what = `${shopId}|${barcode ?? item.category_tag ?? name}`
    if (seen.has(what)) {
      left.older++
      continue
    }
    seen.add(what)
    let amount: number | 0 = 0
    let unit: OpenPriceRow[7] = 0
    let loose: 0 | 1 = 0
    if (item.type === 'CATEGORY') {
      if (item.price_per === 'KILOGRAM') [amount, unit, loose] = [1000, 'g', 1]
      else [amount, unit] = [1, 'piece']
    } else {
      // "GROSZEK KONSERWOWY 400g" says it in its name.
      const pack = packOf(item.product) ?? amountOf(item.product?.quantity ?? null) ?? amountOf(local?.[3] ?? null) ?? amountOf(name)
      if (pack) [amount, unit] = [pack.amount, pack.unit]
      else left.unknownPack++
    }
    shops.add(shopId)
    rows.push([item.id, chain, shopId, name, barcode ?? 0, Math.round(priced * 100), amount, unit, loose, item.date.slice(0, 10) as LocalDate])
  }
  if (page < pages) await wait(1000)
}

rows.sort((a, b) => a[0] - b[0])
const file: OpenPriceFile = {
  meta: { source: 'Open Prices', attribution: '© Open Food Facts contributors', license: 'ODbL-1.0', url: 'https://prices.openfoodfacts.org', asOf: today },
  prices: rows
}
const out = resolve(import.meta.dirname, '../data/prices-pl.json')
writeFileSync(out, `{"meta":${JSON.stringify(file.meta)},"prices":[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]}\n`)

const chains = new Map<string, number>()
for (const row of rows) chains.set(row[1], (chains.get(row[1]) ?? 0) + 1)
console.log(`${rows.length} of ${total} prices since ${since}, in ${shops.size} shops; left out: ${JSON.stringify(left)}`)
console.log([...chains].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([chain, count]) => `${chain} ${count}`).join(', '))
