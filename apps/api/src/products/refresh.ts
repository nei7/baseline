/**
 * Keeps the products of the shops up to date. The first time it is run by hand
 * (scripts/build-shop-products.ts), as it asks for well over two thousand pages and photographs,
 * one a second. After that the server looks once a week, by itself, and only for what is new:
 * the lists, the pages of products it does not know, those that carry a price, and the
 * photographs that are missing. Where nobody ran the script the server asks nobody.
 */
import { type LocalDate, addDays, localDateAt } from '@baseline/shared'
import { db } from '../db/client'
import { fetchPhoto } from '../leaflets/sources'
import { seedShopFoods } from '../nutrition/shop-foods'
import { SHOP_SITES, type ShopProduct, type ShopSite, forgetPictures, haveShopProducts, keyOf, shopProducts, writePicture, writeShopProducts } from './file'
import { type Listed, apart, isPriced, listedAt, productAt } from './sites'

const EVERY_DAYS = 7
/** What 100 g of a product has seldom changes: its page is read again after this long. */
const REREAD_DAYS = 90
/** Pages or photographs that did not come, one after another, before a shop is left alone. */
const MOST_MISSED = 5
/** The file is written this often, so that a stop in between loses little. */
const SAVED_EVERY = 25
/** Longer than it takes from one writing to the next. */
const BUSY_MS = 15 * 60_000

export interface Refreshed {
  products: number
  /** Pages of products read this time. */
  read: number
  pictures: number
  /** Shops that could not be looked through to the end. */
  missed: ShopSite[]
}

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Counts what does not come: one alone is skipped, too many in a row end the work with this shop. */
function patience(chain: ShopSite) {
  let missed = 0
  return async <T>(what: string, ask: () => Promise<T>): Promise<T | undefined> => {
    try {
      const answer = await ask()
      missed = 0
      return answer
    } catch (error) {
      console.warn(`[products] ${chain}: ${what} is skipped: ${reason(error)}`)
      if (++missed >= MOST_MISSED) throw new Error('it stopped answering')
      return undefined
    }
  }
}

export async function refreshShopProducts(today: LocalDate, tell: (text: string) => void = () => undefined): Promise<Refreshed> {
  const { asOf, products: before } = shopProducts()
  const done: Refreshed = { products: 0, read: 0, pictures: 0, missed: [] }
  const now = new Map<string, ShopProduct>(before.map((product) => [keyOf(product), product]))
  const save = () => writeShopProducts({ asOf, busyUntil: new Date(Date.now() + BUSY_MS).toISOString(), products: [...now.values()] })
  save()

  const look = async (chain: ShopSite) => {
    const attempt = patience(chain)
    const all = await listedAt(chain)
    if (all.length * 2 < before.filter((product) => product.chain === chain).length) throw new Error('it lists far less than before')
    tell(`${chain}: ${all.length} products listed`)
    const seen = new Set<string>()
    let since = 0
    for (const [at, listed] of all.entries()) {
      const key = keyOf({ chain, id: listed.id })
      const known = now.get(key)
      seen.add(key)
      if (known && !isPriced(chain) && known.readOn > addDays(today, -REREAD_DAYS)) {
        now.set(key, withList(known, listed))
        continue
      }
      // Read already before it was stopped.
      if (known?.readOn === today) continue
      const facts = await attempt(listed.url, () => productAt(chain, listed))
      if (facts === undefined) continue
      done.read++
      if (facts === null) now.delete(key)
      else now.set(key, { chain, ...facts, readOn: today, picture: known?.picture ?? null })
      if (++since % SAVED_EVERY === 0) save()
      if ((at + 1) % 100 === 0) tell(`${chain}: ${at + 1} of ${all.length} looked at`)
    }
    // What the shop does not list any more is gone.
    for (const [key, product] of now) if (product.chain === chain && !seen.has(key)) now.delete(key)
    save()

    for (const [key, product] of [...now].filter(([, { chain: its, photo, picture }]) => its === chain && photo !== null && photo !== picture)) {
      const webp = await attempt(product.photo!, () => fetchPhoto(chain, product.photo!))
      if (!webp) continue
      const pictured = { ...product, picture: product.photo }
      writePicture(pictured, webp)
      now.set(key, pictured)
      if (++done.pictures % SAVED_EVERY === 0) save()
      if (done.pictures % 100 === 0) tell(`${done.pictures} photographs`)
    }
  }

  // Each shop is asked one thing at a time, and the two do not wait for each other.
  await Promise.all(
    SHOP_SITES.map((chain) =>
      look(chain).catch((error: unknown) => {
        done.missed.push(chain)
        console.warn(`[products] ${chain}: ${reason(error)}`)
      })
    )
  )
  // Next time comes in a week, unless a shop did not answer.
  writeShopProducts({ asOf: done.missed.length === 0 ? today : asOf, busyUntil: null, products: [...now.values()] })
  forgetPictures([...now.values()])
  done.products = now.size
  return done
}

const withList = (known: ShopProduct, { url, facts }: Listed): ShopProduct => (facts ? { ...known, ...facts, ...apart(facts.name, known.brand), url } : { ...known, url })

const LOOK_MS = 60 * 60_000

/** Looks every hour whether a week has passed, for as long as the server runs. */
export function startShopProducts(): () => void {
  let busy = false
  let triedOn: LocalDate | null = null
  const look = async () => {
    const today = localDateAt(new Date(), 'Europe/Warsaw')
    if (busy || triedOn === today || !haveShopProducts()) return
    const { asOf, busyUntil } = shopProducts()
    // The script is at it, or another server.
    if (busyUntil !== null && busyUntil > new Date().toISOString()) return
    if (asOf !== null && asOf > addDays(today, -EVERY_DAYS)) return
    busy = true
    // A shop that does not answer is asked again tomorrow.
    triedOn = today
    try {
      const { products, read, pictures } = await refreshShopProducts(today)
      await db.transaction((tx) => seedShopFoods(tx))
      console.log(`[products] ${products} products, ${read} pages read, ${pictures} new photographs`)
    } catch (error) {
      console.error('[products] looking at the shops failed', error)
    } finally {
      busy = false
    }
  }
  const [soon, timer] = [setTimeout(() => void look(), 60_000), setInterval(() => void look(), LOOK_MS)]
  return () => {
    clearTimeout(soon)
    clearInterval(timer)
  }
}
