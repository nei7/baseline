/**
 * Puts lists that have been read before into the database of this server, so that no shop is asked for the same
 * twice: the first time a chain is added, or on another server.
 *
 *   pnpm --filter @baseline/api catalog:take-lists --day 2026-12-25 ../../.data/shop-lists/*.jsonl
 *
 * One product a line, as the readers of src/products/chains give them (Tile), with the chain and, where the page of the
 * product was read as well, the day of that; packed or not (.gz). All files of a chain have to be there at once: what is in none
 * of them is taken for sold out. Those of Biedronka hold what Glovo had of it (ProductFacts), which goes to the products of its own site
 * (src/products/glovo.ts). The shops let their content be kept for one's own use, not passed on, so the files
 * are not in the repository. Next to them come the own brands of the shops that only Open Food Facts knows of. From then
 * on the server looks at these shops by itself once a week (src/products/weekly.ts).
 */
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'
import { createGunzip } from 'node:zlib'
import type { LocalDate } from '@baseline/shared'
import { sql } from 'drizzle-orm'
import { closeDb, db } from '../src/db/client'
import { runMigrations } from '../src/db/migrate'
import { LISTED_SHOPS } from '../src/products/chains'
import type { ProductFacts } from '../src/products/facts'
import { putList } from '../src/products/lists'
import { takeOverFile } from '../src/products/older-file'
import { putOwnBrandsOf, refreshOwnBrands } from '../src/products/own-brand-refresh'
import { reason } from '../src/products/patience'
import { refreshShopProducts } from '../src/products/refresh'
import { beginLooks, endLooks, putPageDays } from '../src/products/store'
import type { Tile } from '../src/products/tiles'
import { workOut } from '../src/products/worked'

type Line = Tile & { chain: string, pageReadOn?: LocalDate | null }

const words = process.argv.slice(2)
const day = words[0] === '--day' ? words[1] : undefined
const files = words.slice(2)
if (!day || !/^\d{4}-\d\d-\d\d$/.test(day) || files.length === 0) {
  console.error('Say the day they were read, and where they are: --day 2026-12-25 ../../.data/shop-lists/*.jsonl')
  process.exit(1)
}

const linesOf = (file: string) => createInterface({ input: file.endsWith('.gz') ? createReadStream(file).pipe(createGunzip()) : createReadStream(file), crlfDelay: Infinity })
const chainOf = (line: string) => /"chain":"([^"]+)"/.exec(line)?.[1]

const filesOf = new Map<string, Set<string>>()
for (const file of files) {
  for await (const line of linesOf(file)) {
    const chain = chainOf(line)
    if (chain) filesOf.set(chain, (filesOf.get(chain) ?? new Set()).add(file))
  }
}

/** One chain at a time, as all of them together are too much to hold. */
async function read<Said>(chain: string, theirs: Iterable<string>): Promise<Said[]> {
  const all: Said[] = []
  for (const file of theirs) for await (const line of linesOf(file)) if (chainOf(line) === chain) all.push(JSON.parse(line) as Said)
  return all
}

async function take(chain: string, theirs: Iterable<string>): Promise<string> {
  const tiles = await read<Line>(chain, theirs)
  const pages = new Map(tiles.flatMap(({ id, pageReadOn }) => (pageReadOn ? [[id, pageReadOn] as const] : [])))
  const keptDays = LISTED_SHOPS.find((shop) => shop.chain === chain)?.keptDays
  const { products } = await putList({ chain, ...(keptDays && { keptDays }) }, tiles, day!)
  await putPageDays(chain, pages)
  return `${tiles.length} lines, ${products} products, ${pages.size} with their pages, and ${await putOwnBrandsOf(chain, day!)} of its own brands from Open Food Facts`
}

await runMigrations()
const taken = await takeOverFile()
if (taken !== null) console.log(`${taken} products taken over from the file`)

const missed: string[] = []
for (const [chain, theirs] of filesOf) {
  if (chain === 'Biedronka') {
    const done = await refreshShopProducts(day, (text) => console.log(text), ['Glovo'], await read<ProductFacts>(chain, theirs))
    if (done === null || done.missed.length > 0) missed.push(chain)
    continue
  }
  if (!(await beginLooks([chain]))) {
    missed.push(chain)
    continue
  }
  let isIn = false
  try {
    console.log(`${chain}: ${await take(chain, theirs)}`)
    isIn = true
  } catch (error) {
    console.error(`${chain}: ${reason(error)}`)
    missed.push(chain)
  } finally {
    await endLooks([chain], isIn ? day : null)
  }
}
const ownBrands = await refreshOwnBrands(day)
if (ownBrands !== null) console.log(`${ownBrands} products of the chains without a list, from Open Food Facts`)
await workOut((text) => console.log(text))
// Every row was written twice, and half of the table is what was there before. This takes seconds, in which nobody can read it.
await db.execute(sql`vacuum (full, analyze) shop_products`)
if (missed.length > 0) console.error(`Not taken: ${missed.join(', ')}.`)
await closeDb()
process.exit(missed.length === 0 ? 0 : 1)
