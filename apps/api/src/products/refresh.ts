/**
 * Keeps the products of the shops up to date. The first time it is run by hand
 * (scripts/build-shop-products.ts), as it asks for well over two thousand pages and photographs,
 * one a second. After that the server looks once a week, by itself, and only for what is new:
 * the lists, the pages of products it does not know, those that carry a price, and the
 * photographs that are missing. A page found to have no food on it is known as well, where pages
 * have no prices. Where nobody ran the script the server asks nobody. Dino names only
 * what is on offer, so its products gather week by week, and one not seen for long is forgotten.
 */
import { type LocalDate, addDays, localDateAt, namesakeFinder, sameSize } from '@baseline/shared'
import { db } from '../db/client'
import { fetchPhoto } from '../leaflets/sources'
import { seedShopFoods } from '../nutrition/shop-foods'
import { type PageWithout, SHOP_SITES, type ShopProduct, type ShopProductFile, type ShopSite, forgetPictures, haveShopProducts, keyOf, shopProducts, writePicture, writeShopProducts } from './file'
import { listShopProducts } from './service'
import { type Listed, apart, isPassing, isPriced, listedAt, productAt } from './sites'

const EVERY_DAYS = 7
/** What 100 g of a product has seldom changes: its page is read again after this long. One that is not named any more, by a shop that names only offers, is kept as long. */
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
  const { asOf, products: before, notFood: without = [] } = shopProducts()
  const done: Refreshed = { products: 0, read: 0, pictures: 0, missed: [] }
  const now = new Map<string, ShopProduct>(before.map((product) => [keyOf(product), product]))
  const notFood = new Map<string, PageWithout>(without.map((page) => [keyOf(page), page]))
  const longAgo = addDays(today, -REREAD_DAYS)
  const written = (busyUntil: string | null): ShopProductFile => ({ asOf, busyUntil, products: [...now.values()], notFood: [...notFood.values()] })
  const save = () => writeShopProducts(written(new Date(Date.now() + BUSY_MS).toISOString()))
  save()

  const look = async (chain: ShopSite) => {
    const attempt = patience(chain)
    const all = await listedAt(chain)
    if (!isPassing(chain) && all.length * 2 < before.filter((product) => product.chain === chain).length) throw new Error('it lists far less than before')
    tell(`${chain}: ${all.length} products listed`)
    const seen = new Set<string>()
    // The kinds of a product stand on its page: they stay and go with it.
    const kinds = new Map<string, string[]>()
    for (const [key, { chain: its, kindOf }] of now) if (its === chain && kindOf !== undefined) kinds.set(kindOf, [...(kinds.get(kindOf) ?? []), key])
    const onPage = (id: string) => [keyOf({ chain, id }), ...(kinds.get(id) ?? [])]
    const keep = (id: string) => onPage(id).forEach((key) => seen.add(key))
    let since = 0
    for (const [at, listed] of all.entries()) {
      if (listed.whole) continue
      const key = keyOf({ chain, id: listed.id })
      const known = now.get(key)
      // One read before the ingredients were of any use is read once more.
      const whole = known !== undefined && known.ingredients !== undefined
      if (whole && !isPriced(chain) && known.readOn > longAgo) {
        now.set(key, withList(known, listed))
        keep(listed.id)
        continue
      }
      // A page without food is read again as seldom, unless a list of food has it now.
      const none = notFood.get(key)
      if (none && listed.facts === null && none.readOn > longAgo) continue
      // Read already before it was stopped.
      if (whole && known.readOn === today) {
        keep(listed.id)
        continue
      }
      const found = await attempt(listed.url, () => productAt(chain, listed))
      if (found === undefined) {
        keep(listed.id)
        continue
      }
      done.read++
      notFood.delete(key)
      const fresh = new Set(found.map(({ id }) => keyOf({ chain, id })))
      for (const gone of onPage(listed.id)) if (!fresh.has(gone)) now.delete(gone)
      for (const facts of found) {
        const its = keyOf({ chain, id: facts.id })
        seen.add(its)
        now.set(its, { chain, ...facts, readOn: today, picture: now.get(its)?.picture ?? null })
      }
      if (found.length === 0 && !isPriced(chain)) notFood.set(key, { chain, id: listed.id, readOn: today })
      if (++since % SAVED_EVERY === 0) save()
      if ((at + 1) % 100 === 0) tell(`${chain}: ${at + 1} of ${all.length} looked at`)
    }
    // One without a page of its own may be one that has a page: the same words and size. Then it is the page that tells about it.
    const paged = namesakeFinder([...now].flatMap(([key, product]) => (product.chain === chain && seen.has(key) ? [product] : [])), nameOf)
    for (const { id, whole: facts } of all) {
      if (!facts || paged(nameOf(facts)).some((product) => sameSize(facts, product))) continue
      const key = keyOf({ chain, id })
      seen.add(key)
      now.set(key, { chain, ...facts, readOn: today, picture: now.get(key)?.picture ?? null })
    }
    // What the shop does not list any more is gone.
    for (const [key, product] of now) if (product.chain === chain && !seen.has(key) && (!isPassing(chain) || product.readOn <= longAgo)) now.delete(key)
    // A page without food that the shop does not list any more is forgotten.
    const listedNow = new Set(all.map(({ id }) => keyOf({ chain, id })))
    for (const [key, page] of notFood) if (page.chain === chain && !listedNow.has(key)) notFood.delete(key)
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

  // Each shop is asked one thing at a time, and they do not wait for each other.
  await Promise.all(
    SHOP_SITES.map((chain) =>
      look(chain).catch((error: unknown) => {
        done.missed.push(chain)
        console.warn(`[products] ${chain}: ${reason(error)}`)
      })
    )
  )
  // Next time comes in a week, unless a shop did not answer.
  writeShopProducts({ ...written(null), asOf: done.missed.length === 0 ? today : asOf })
  forgetPictures([...now.values()])
  done.products = now.size
  return done
}

const nameOf = ({ brand, name }: Pick<ShopProduct, 'brand' | 'name'>) => `${brand ?? ''} ${name}`

const withList = (known: ShopProduct, { url, facts }: Listed): ShopProduct => (facts ? { ...known, ...facts, ...apart(facts.name, known.brand), url } : { ...known, url })

const LOOK_MS = 60 * 60_000
/** What is known of the products is worked out this long after the start, so that the first one to open them does not wait. */
const WARM_UP_MS = 10_000
const warmUp = () => void listShopProducts().catch((error: unknown) => console.error('[products] working out what is known of them failed', error))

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
      warmUp()
      console.log(`[products] ${products} products, ${read} pages read, ${pictures} new photographs`)
    } catch (error) {
      console.error('[products] looking at the shops failed', error)
    } finally {
      busy = false
    }
  }
  const [warm, soon, timer] = [setTimeout(warmUp, WARM_UP_MS), setTimeout(() => void look(), 60_000), setInterval(() => void look(), LOOK_MS)]
  return () => {
    clearTimeout(warm)
    clearTimeout(soon)
    clearInterval(timer)
  }
}
