/**
 * Photographs of the products of the listed shops (lists.ts). There are tens of thousands of them, so they are not
 * fetched ahead: the first person who looks at a product waits a moment while the server gets its photograph, and from
 * then on it is kept here for everybody. A host is asked for one a second, and what was wanted last comes
 * first: whoever scrolls has left the rest behind. Nobody waits for what no screen shows any more. Those of Biedronka, Lidl and Dino
 * come with the weekly look (refresh.ts), and here only when one was missing then.
 */
import { and, eq } from 'drizzle-orm'
import { db } from '../db/client'
import { shopProducts } from '../db/schema'
import { Refused, photographAt } from '../http/asking'
import { ApiError } from '../http/errors'
import { small } from '../leaflets/picture'
import { hostsOf } from '../leaflets/sources'
import { keepProductPicture } from '../nutrition/open-food-facts'
import { picturedAt } from '../nutrition/product-catalog'
import { LISTED_SHOPS } from './chains'
import { SHOP_SITES } from './facts'
import { writePicture } from './folder'
import { reason } from './patience'
import { photoElsewhere } from './pictures'
import { rowAt, toProduct } from './store'

interface Pictured {
  id: string
  chain: string
  number: string
  photo: string | null
}

interface Wanted extends Pictured {
  photo: string
  waiting: Set<{ resolve: (webp: Buffer | null) => void, reject: (error: unknown) => void }>
  /** Somebody who has waited long enough will ask again: until then it keeps its place without them. */
  heldUntil: number
}

let photoHosts: ReadonlyMap<string, readonly string[]> | undefined
const photosOf = (chain: string): readonly string[] => {
  photoHosts ??= new Map([...SHOP_SITES.map((site) => [site, hostsOf(site)] as const), ...LISTED_SHOPS.map((shop) => [shop.chain, shop.photos] as const)])
  return photoHosts.get(chain) ?? []
}

/** Whether a photograph that is not here yet can be had for whoever wants to see it. */
export function isWithinReach({ chain, photo }: Pick<Pictured, 'chain' | 'photo'>): boolean {
  if (photo === null) return false
  return picturedAt(photo) !== null || (URL.canParse(photo) && photosOf(chain).includes(new URL(photo).hostname))
}

/** Of each host, the last wanted at the end. */
const wanted = new Map<string, Wanted[]>()
/** Of each host, the one that is on its way. */
const coming = new Map<string, Wanted>()
/** A host that refuses is left alone for this long. */
const LEFT_ALONE_MS = 60 * 60_000
const leftAloneUntil = new Map<string, number>()

/**
 * Nobody is kept waiting for longer: a browser asks for only so many things at once, and a few slow pictures would hold
 * up everything else on the page. It asks again a little later, and by then the photograph may be here.
 */
const PATIENCE_MS = 8000
const HELD_MS = 60_000
const NOT_YET = () => new ApiError(503, 'unavailable', 'The picture has not come yet.')

/** Fetches one and keeps it. null where the shop has none there: then it is that of Open Food Facts from the next time on, or none until a list names another. */
async function fetchOne({ id, chain, number, photo }: Wanted): Promise<Buffer | null> {
  const isOfShop = picturedAt(photo) === null
  const webp = isOfShop ? await photographAt(photo, photosOf(chain)) : await ofOpenFoodFacts(photo)
  if (webp) writePicture({ chain, id: number }, webp)
  const row = webp || !isOfShop ? null : await rowAt(id)
  await db.update(shopProducts).set(webp ? { picture: photo } : { photo: row && photoElsewhere(toProduct(row)) }).where(and(eq(shopProducts.id, id), eq(shopProducts.photo, photo)))
  return webp
}
async function ofOpenFoodFacts(address: string): Promise<Buffer | null> {
  const picture = await keepProductPicture(address)
  return picture && small(Buffer.from(picture))
}

async function serve(host: string): Promise<void> {
  const line = wanted.get(host)!
  for (let next = line.pop(); next; next = line.pop()) {
    if (next.waiting.size === 0 && next.heldUntil < Date.now()) continue
    coming.set(host, next)
    try {
      const webp = await fetchOne(next)
      for (const { resolve } of next.waiting) resolve(webp)
    } catch (error) {
      console.warn(`[products] the photograph of ${next.id} did not come: ${reason(error)}`)
      for (const { reject } of next.waiting) reject(NOT_YET())
      if (error instanceof Refused) {
        leftAloneUntil.set(host, Date.now() + LEFT_ALONE_MS)
        for (const { waiting } of line.splice(0)) for (const { reject } of waiting) reject(NOT_YET())
      }
    }
  }
  wanted.delete(host)
  coming.delete(host)
}

/**
 * The photograph of a product that is not kept here yet.
 * @param signal says that nobody waits for it any more.
 * @returns null where there is none. Throws when it does not come in time: later it may.
 */
export function photographOf(product: Pictured, signal?: AbortSignal): Promise<Buffer | null> {
  const { photo } = product
  if (photo === null || !isWithinReach(product)) return Promise.resolve(null)
  const host = new URL(photo).hostname
  if ((leftAloneUntil.get(host) ?? 0) > Date.now()) return Promise.reject(NOT_YET())
  const line = wanted.get(host)
  const at = line?.findIndex(({ id }) => id === product.id) ?? -1
  const onItsWay = coming.get(host)?.id === product.id ? coming.get(host) : undefined
  const one: Wanted = onItsWay ?? (line && at >= 0 ? line.splice(at, 1)[0]! : { ...product, photo, waiting: new Set(), heldUntil: 0 })
  return new Promise((done, fail) => {
    const settle = <Value>(how: (value: Value) => void) => (value: Value) => {
      clearTimeout(timer)
      signal?.removeEventListener('abort', leave)
      one.waiting.delete(waiter)
      how(value)
    }
    const waiter = { resolve: settle(done), reject: settle(fail) }
    const leave = () => waiter.reject(NOT_YET())
    const timer = setTimeout(() => {
      one.heldUntil = Date.now() + HELD_MS
      leave()
    }, PATIENCE_MS)
    signal?.addEventListener('abort', leave)
    one.waiting.add(waiter)
    if (onItsWay) return
    if (line) line.push(one)
    else {
      wanted.set(host, [one])
      void serve(host)
    }
  })
}

/** The photographs of a chain that are not here yet, one after another: for the script, as this takes hours. */
export async function fetchPhotographs(chain: string, tell: (text: string) => void): Promise<number> {
  const { id, number, photo, picture, goneOn } = shopProducts
  const all = await db.select({ id, chain: shopProducts.chain, number, photo, picture, goneOn }).from(shopProducts).where(eq(shopProducts.chain, chain)).orderBy(id)
  const missing = all.filter((row) => row.goneOn === null && row.picture === null && isWithinReach(row))
  let [fetched, missed] = [0, 0]
  for (const row of missing) {
    try {
      if (await photographOf(row)) fetched++
      missed = 0
    } catch {
      if (++missed >= 5) throw new Error(`the photographs of ${chain} stopped coming`)
    }
    if (fetched > 0 && fetched % 100 === 0) tell(`${chain}: ${fetched} of ${missing.length} photographs`)
  }
  return fetched
}
