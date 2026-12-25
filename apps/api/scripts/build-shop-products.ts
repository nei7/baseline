/**
 * Fills the database of this server with the products of the chains, and its data folder (.data, not in
 * the repository) with small photographs of them.
 *
 *   pnpm --filter @baseline/api catalog:shop-products                    all of them
 *   pnpm --filter @baseline/api catalog:shop-products Frisco Aldi        only these; "Biedronka" is with its shop at Glovo
 *   pnpm --filter @baseline/api catalog:shop-products --photographs      also every photograph, one a second of each host
 *
 * Of the chains whose lists no program can read, as Carrefour, there is only what Open Food Facts knows of their own brands.
 *
 * It asks each shop for one thing a second, and several shops side by side, so the first time it takes hours. Stopped in
 * between, it goes on from there. What a shop has no photograph of gets that of Open Food Facts,
 * where there is one: as on the server, barcodes are looked up only with OPENFOODFACTS_CONTACT.
 * Afterwards the server looks for what is new once a week by itself (src/products/weekly.ts), at those that were looked through
 * here, and fetches a photograph when somebody first looks at the product (src/products/photos.ts).
 */
import { localDateAt } from '@baseline/shared'
import { closeDb } from '../src/db/client'
import { runMigrations } from '../src/db/migrate'
import { LISTED_SHOPS } from '../src/products/chains'
import { SHOP_SITES } from '../src/products/facts'
import { refreshList } from '../src/products/lists'
import { takeOverFile } from '../src/products/older-file'
import { chainsWithoutList, putOwnBrandsOf } from '../src/products/own-brand-refresh'
import { reason } from '../src/products/patience'
import { fetchPhotographs } from '../src/products/photos'
import { SOURCES, refreshShopProducts } from '../src/products/refresh'
import { workOut } from '../src/products/worked'

const tell = (text: string) => console.log(text)
const today = localDateAt(new Date(), 'Europe/Warsaw')
/** Every one of them holds the products of its shop while it is at them. */
const SIDE_BY_SIDE = 4

const words = process.argv.slice(2)
const names = words.filter((word) => !word.startsWith('--'))
const known = [...SHOP_SITES, ...LISTED_SHOPS.map(({ chain }) => chain), ...chainsWithoutList()]
const strange = names.filter((name) => !known.includes(name))
if (strange.length > 0) {
  console.error(`Not known: ${strange.join(', ')}. There are: ${known.join(', ')}.`)
  process.exit(1)
}
const isWanted = (chain: string) => names.length === 0 || names.includes(chain)

await runMigrations()
const taken = await takeOverFile()
if (taken !== null) tell(`${taken} products taken over from the file`)

const missed: string[] = []
const sources = SOURCES.filter((source) => isWanted(source === 'Glovo' ? 'Biedronka' : source))
if (sources.length > 0) {
  const done = await refreshShopProducts(today, tell, sources)
  if (done) tell(`${done.products} products, ${done.read} pages read, ${done.pictures} new photographs`)
  missed.push(...(done?.missed ?? sources))
}

const waiting = LISTED_SHOPS.filter(({ chain }) => isWanted(chain))
await Promise.all(
  Array.from({ length: SIDE_BY_SIDE }, async () => {
    for (let shop = waiting.shift(); shop; shop = waiting.shift()) {
      const done = await refreshList(shop, today, tell, Infinity).catch((error: unknown) => console.error(`${shop!.chain}: ${reason(error)}`))
      if (done) tell(`${done.chain}: ${done.products} products, ${done.read} pages read`)
      else missed.push(shop.chain)
    }
  })
)

for (const chain of chainsWithoutList().filter(isWanted)) tell(`${chain}: ${await putOwnBrandsOf(chain, today)} products of its own brands from Open Food Facts`)

await workOut(tell)
if (words.includes('--photographs')) {
  await Promise.all([...LISTED_SHOPS.map(({ chain }) => chain), ...chainsWithoutList()].filter(isWanted).map((chain) => fetchPhotographs(chain, tell).then((count) => tell(`${chain}: ${count} new photographs`), (error: unknown) => console.error(`${chain}: ${reason(error)}`))))
}
if (missed.length > 0) console.error(`Not to the end, or somebody else is at them now: ${missed.join(', ')}. Run it again later.`)
await closeDb()
process.exit(missed.length === 0 ? 0 : 1)
