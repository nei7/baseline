/**
 * Builds biedronka-foods.json in the data folder of this server (.data, not in the repository):
 * the food of zakupy.biedronka.pl with its values per 100 g.
 *
 *   pnpm --filter @baseline/api catalog:biedronka
 *
 * It asks for the nine pages of parts with food and then for the page of every product, one a
 * second, so it takes about 20 minutes. Run it by hand, seldom, and never from the app. Products
 * without a table of values, such as fruit, are left out: those are in the catalogue already.
 * The server writes the file to `foods` when it starts (src/nutrition/shop-foods.ts).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { FoodCategory, LocalDate } from '@baseline/shared'
import { catalogOf } from '../src/leaflets/sources'
import { config } from '../src/config'
import { SHOP_FOODS, type ShopFood, type ShopFoodFile, valuesOf } from '../src/nutrition/shop-foods'

const CATEGORIES: Record<string, FoodCategory> = { 'dania-gotowe': 'meals', nabial: 'dairy_eggs', 'napoje-2': 'beverages', owoce: 'fruits', piekarnia: 'baked', warzywa: 'vegetables' }

const products = await catalogOf('Biedronka')
console.log(`${products.length} products`)
const found: ShopFood[] = []
let missed = 0
let inARow = 0
for (const [at, { id, name, url, part }] of products.entries()) {
  await new Promise((done) => setTimeout(done, 1000))
  try {
    const response = await fetch(url, { headers: { 'User-Agent': `Baseline/${config.version}` }, redirect: 'error', signal: AbortSignal.timeout(20_000) })
    if (!response.ok) throw new Error(`answered ${response.status}`)
    const html = await response.text()
    inARow = 0
    const values = valuesOf(html)
    if (!values) continue
    const data = /<script[^>]*application\/ld\+json[^>]*>(\{[^<]*"@type":"Product"[^<]*\})<\/script>/.exec(html)?.[1]
    const brand = data ? ((JSON.parse(data) as { brand?: { name?: string } }).brand?.name?.trim() ?? null) : null
    // The app shows the brand next to the name.
    const bare = brand && name.toLowerCase().startsWith(`${brand.toLowerCase()} `) ? name.slice(brand.length).trim() : name
    found.push({ id, name: bare, brand: brand || null, category: CATEGORIES[part] ?? null, ...values })
  } catch (error) {
    missed++
    console.warn(`${url}: ${error instanceof Error ? error.message : String(error)}`)
    if (++inARow >= 5) throw new Error('the shop stopped answering')
  }
  if (at % 100 === 99) console.log(`${at + 1} asked, ${found.length} with values`)
}
const file: ShopFoodFile = { meta: { source: 'https://zakupy.biedronka.pl', asOf: new Date().toISOString().slice(0, 10) as LocalDate }, foods: found }
mkdirSync(dirname(SHOP_FOODS), { recursive: true })
writeFileSync(SHOP_FOODS, `${JSON.stringify(file)}\n`)
console.log(`${found.length} products with values, ${missed} pages missed: ${SHOP_FOODS}`)
process.exit(0)
