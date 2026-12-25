/**
 * Once a week the server looks at the shops by itself (refresh.ts, lists.ts), and at the makers of what they sell
 * (maker-refresh.ts). It asks only those that somebody has looked through by hand once, with a script: a server
 * nobody did that on asks nobody. Of the chains without a list it puts in what Open Food Facts knows of
 * (own-brand-refresh.ts). Then what is new is worked out (worked.ts).
 */
import { type LocalDate, addDays, localDateAt } from '@baseline/shared'
import { LISTED_SHOPS } from './chains'
import { SHOP_SITES } from './facts'
import { refreshList } from './lists'
import { isMakersDue, refreshMakerProducts } from './maker-refresh'
import { takeOverFile } from './older-file'
import { OWN_BRANDS, refreshOwnBrands } from './own-brand-refresh'
import { reason } from './patience'
import { SOURCES, type Source, refreshShopProducts } from './refresh'
import { forgetWordCounts } from './service'
import { forgetLongGone, looks } from './store'
import type { ListedShop } from './tiles'
import { workOut } from './worked'

const EVERY_DAYS = 7
const LOOK_MS = 60 * 60_000
/** Not while the first people open the app after a new version. */
const WARM_UP_MS = 10_000

const isWeekOver = (day: LocalDate | null, today: LocalDate) => day === null || day <= addDays(today, -EVERY_DAYS)

/** Those of the first three chains to look at today, Glovo always with Biedronka, whose products its prices are of; none where somebody is at them, or nobody ever was. */
export async function sourcesDue(today: LocalDate, now: Date = new Date()): Promise<Source[]> {
  const known = await looks(now)
  const theirs = SOURCES.flatMap((source) => known.get(source) ?? [])
  if (theirs.some(({ busy }) => busy)) return []
  const isDue = (source: Source) => {
    const look = known.get(source)
    return look !== undefined && isWeekOver(look.asOf, today)
  }
  // One that did not come to its end the last time is looked at again without the others.
  const due = SHOP_SITES.filter(isDue)
  return [...due, ...(isDue('Glovo') || (due as Source[]).includes('Biedronka') ? (['Glovo'] as const) : [])]
}

/** Those of the other shops whose week is over. */
export async function listsDue(today: LocalDate, now: Date = new Date()): Promise<ListedShop[]> {
  const known = await looks(now)
  return LISTED_SHOPS.filter(({ chain }) => {
    const look = known.get(chain)
    return look !== undefined && !look.busy && isWeekOver(look.asOf, today)
  })
}

/** Whether it is time for the own brands of the chains without a list: as soon as somebody has looked at any shop, and then once a week. */
export async function areOwnBrandsDue(today: LocalDate, now: Date = new Date()): Promise<boolean> {
  const known = await looks(now)
  const look = known.get(OWN_BRANDS)
  return look ? !look.busy && isWeekOver(look.asOf, today) : [...known.values()].some(({ asOf }) => asOf !== null)
}

const tell = (text: string) => console.log(`[products] ${text}`)

/** One after another: that takes some hours, but nobody waits for it, and little is held at once. */
async function readLists(shops: readonly ListedShop[], today: LocalDate): Promise<void> {
  for (const shop of shops) {
    try {
      const done = await refreshList(shop, today)
      if (done) tell(`${done.chain}: ${done.products} products, ${done.gone} gone, ${done.read} pages read`)
    } catch (error) {
      console.warn(`[products] ${shop.chain}: ${reason(error)}`)
    }
  }
}

/** What is known of the products by now, and everything that is made of it. */
async function catchUp(): Promise<void> {
  if ((await workOut(tell)) > 0) forgetWordCounts()
}

/** Looks every hour whether a week has passed, for as long as the server runs. */
export function startShopProducts(): () => void {
  let busy = false
  let triedOn: LocalDate | null = null
  const alone = async (what: () => Promise<void>) => {
    if (busy) return
    busy = true
    try {
      await what()
    } catch (error) {
      console.error('[products] looking at the shops failed', error)
    } finally {
      busy = false
    }
  }
  const warmUp = () =>
    alone(async () => {
      const taken = await takeOverFile()
      if (taken !== null) tell(`${taken} products taken over from the file`)
      await catchUp()
    })
  const look = () =>
    alone(async () => {
      const today = localDateAt(new Date(), 'Europe/Warsaw')
      // A shop that does not answer is asked again tomorrow.
      if (triedOn === today) return
      const [sources, lists, ownBrands] = [await sourcesDue(today), await listsDue(today), await areOwnBrandsDue(today)]
      const isAnybodyDue = sources.length > 0 || lists.length > 0 || ownBrands || isMakersDue(today)
      if (!isAnybodyDue) return
      triedOn = today
      if (sources.length > 0) {
        const done = await refreshShopProducts(today, undefined, sources)
        if (done) tell(`${done.products} products, ${done.read} pages read, ${done.pictures} new photographs`)
      }
      await readLists(lists, today)
      if (ownBrands) {
        const products = await refreshOwnBrands(today)
        if (products !== null) tell(`${products} products of the chains without a list, from Open Food Facts`)
      }
      if (isMakersDue(today)) {
        const { products, read, asked } = await refreshMakerProducts(today)
        tell(`${products} products by their makers and barcodes, ${read} pages read, ${asked} barcodes asked for`)
      }
      await forgetLongGone(today)
      await catchUp()
    })
  const [warm, soon, timer] = [setTimeout(() => void warmUp(), WARM_UP_MS), setTimeout(() => void look(), 60_000), setInterval(() => void look(), LOOK_MS)]
  return () => {
    clearTimeout(warm)
    clearTimeout(soon)
    clearInterval(timer)
  }
}
