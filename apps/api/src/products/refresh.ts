/**
 * Keeps the products of the shops up to date. The first time it is run by hand
 * (scripts/build-shop-products.ts), as it asks for well over two thousand pages and photographs,
 * one a second. After that the server looks once a week, by itself, and only for what is new:
 * the lists, the pages of products it does not know, those that carry a price, and the
 * photographs that are missing. Where a shop has none, that of the same product in Open Food Facts
 * is kept (pictures.ts). A page found to have no food on it is known as well, but for those of
 * Lidl. Where nobody ran the script the server asks nobody. What Dino names comes and goes with its
 * leaflets, so its products gather week by week, and one not seen for long is forgotten. After the site
 * of Biedronka its shop at Glovo is looked at (glovo.ts), for prices, barcodes and what the site does not
 * list. Products of the own brands of the chains that none of them lists come from a file
 * (own-brand-products.ts), anew every time. After the shops the makers are looked at (maker-refresh.ts),
 * where that was begun by hand as well.
 */
import { type LocalDate, addDays, localDateAt, namesakeFinder, sameSize } from '@baseline/shared'
import { fetchPhoto } from '../leaflets/sources'
import { picturedAt } from '../nutrition/product-catalog'
import { type PageWithout, type ProductFacts, SHOP_SITES, type ShopProduct, type ShopProductFile, type ShopSite, forgetPictures, haveShopProducts, keptPrices, keyOf, pricesWith, shopProducts, sitePrices, writePicture, writeShopProducts } from './file'
import { keepingGlovo, listedAtGlovo, withGlovo } from './glovo'
import { isMakersDue, refreshMakerProducts } from './maker-refresh'
import { ownBrandProducts } from './own-brand-products'
import { patience, reason } from './patience'
import { pictureElsewhere } from './pictures'
import { listShopProducts } from './service'
import { type Listed, apart, isPassing, isPriced, isRemembered, listedAt, productAt } from './sites'

const EVERY_DAYS = 7
/** What 100 g of a product has seldom changes: its page is read again after this long. One that is not named any more, by a shop that names what comes and goes, is kept as long. */
const REREAD_DAYS = 90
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
  missed: (ShopSite | 'Glovo')[]
}

/** @param sites those whose own site is looked at. Glovo is looked at every time: without a site, it alone. */
export async function refreshShopProducts(today: LocalDate, tell: (text: string) => void = () => undefined, sites: readonly ShopSite[] = SHOP_SITES): Promise<Refreshed> {
  const { asOf, products: before, notFood: without = [], past: gone = {} } = shopProducts()
  let { glovoAsOf } = shopProducts()
  const done: Refreshed = { products: 0, read: 0, pictures: 0, missed: [] }
  const now = new Map<string, ShopProduct>(before.map((product) => [keyOf(product), product]))
  const notFood = new Map<string, PageWithout>(without.map((page) => [keyOf(page), page]))
  const past = new Map(Object.entries(gone).flatMap(([key, prices]) => (keptPrices(prices, today).length === 0 ? [] : [[key, prices] as const])))
  const longAgo = addDays(today, -REREAD_DAYS)
  const written = (busyUntil: string | null): ShopProductFile => ({ asOf, busyUntil, products: [...now.values()], notFood: [...notFood.values()], past: Object.fromEntries(past), ...(glovoAsOf && { glovoAsOf }) })
  /** A product as its shop has it today. */
  const put = (chain: ShopSite, facts: ProductFacts, isOnCard = false) => {
    const key = keyOf({ chain, id: facts.id })
    const known = now.get(key)
    const product = { chain, ...facts, ...pricesWith(known ? sitePrices(known) : (past.get(key) ?? []), facts, today), readOn: today, picture: pictureOf(facts, known, isOnCard) }
    now.set(key, keepingGlovo(product, known))
    past.delete(key)
  }
  /** What it has cost stays, for it may come back. */
  const leave = (key: string) => {
    const known = now.get(key)
    if (known && sitePrices(known).length > 0) past.set(key, sitePrices(known))
    now.delete(key)
  }
  const save = () => writeShopProducts(written(new Date(Date.now() + BUSY_MS).toISOString()))
  save()
  const show = (key: string, picture: string, webp: Buffer) => {
    const product = { ...now.get(key)!, picture }
    writePicture(product, webp)
    now.set(key, product)
    if (++done.pictures % SAVED_EVERY === 0) save()
    if (done.pictures % 100 === 0) tell(`${done.pictures} photographs`)
  }
  /** What the shops have no photograph of. */
  const bare: string[] = []

  /** Puts in what of its own brands nobody lists, and takes out what somebody lists by now. Gives those without a photograph. */
  const putOwnBrands = (chain: ShopSite): string[] => {
    const all = [...now.values()].filter((product) => product.chain === chain)
    const own = ownBrandProducts(chain, all.filter(({ listedBy }) => listedBy !== 'brand'))
    const keys = own.map(({ id }) => keyOf({ chain, id }))
    for (const key of all.filter(({ listedBy }) => listedBy === 'brand').map(keyOf)) if (!keys.includes(key)) leave(key)
    own.forEach((facts) => put(chain, facts))
    return keys.filter((key) => now.get(key)!.picture === null)
  }

  const look = async (chain: ShopSite) => {
    const attempt = patience(chain)
    const had = before.filter(isOnSiteOf(chain))
    const all = await listedAt(chain, had)
    if (!isPassing(chain) && all.length * 2 < had.length) throw new Error('it lists far less than before')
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
      if (whole && !isPriced(chain, known) && known.readOn > longAgo) {
        now.set(key, keepingGlovo(withList(known, listed), known))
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
      const page = await attempt(listed.url, () => productAt(chain, listed))
      if (page === undefined) {
        keep(listed.id)
        continue
      }
      const found = page ?? []
      done.read++
      notFood.delete(key)
      const fresh = new Set(found.map(({ id }) => keyOf({ chain, id })))
      for (const its of onPage(listed.id)) if (!fresh.has(its)) leave(its)
      for (const facts of found) {
        seen.add(keyOf({ chain, id: facts.id }))
        put(chain, facts)
      }
      if (found.length === 0 && isRemembered(chain, page === null)) notFood.set(key, { chain, id: listed.id, readOn: today })
      if (++since % SAVED_EVERY === 0) save()
      if ((at + 1) % 100 === 0) tell(`${chain}: ${at + 1} of ${all.length} looked at`)
    }
    // One without a page of its own may be one that has a page: the same words and size. Then it is the page that tells about it.
    const paged = namesakeFinder([...now].flatMap(([key, product]) => (product.chain === chain && seen.has(key) ? [product] : [])), nameOf)
    for (const { id, whole: facts } of all) {
      if (!facts || paged(nameOf(facts)).some((product) => sameSize(facts, product))) continue
      seen.add(keyOf({ chain, id }))
      put(chain, facts, true)
    }
    // What the shop does not list any more is gone.
    for (const [key, product] of now) if (isOnSiteOf(chain)(product) && !seen.has(key) && (!isPassing(chain) || product.readOn <= longAgo)) leave(key)
    // A page without food that the shop does not list any more is forgotten, unless it comes and goes.
    const listedNow = new Set(all.map(({ id }) => keyOf({ chain, id })))
    for (const [key, page] of notFood) if (page.chain === chain && !listedNow.has(key) && (!isPassing(chain) || page.readOn <= longAgo)) notFood.delete(key)
    save()

    for (const [key, { photo, picture }] of [...now].filter(([, product]) => isOnSiteOf(chain)(product))) {
      const wanted = photo === picture ? null : photo
      const webp = wanted === null ? null : await attempt(wanted, () => fetchPhoto(chain, wanted))
      if (wanted !== null && webp) show(key, wanted, webp)
      // Not one that did not come: next time it may.
      else if (webp === null && picture === null) bare.push(key)
    }
  }

  const lookAtGlovo = async () => {
    const ofBiedronka = [...now.values()].filter(({ chain, listedBy }) => chain === 'Biedronka' && (listedBy === undefined || listedBy === 'glovo'))
    const tiles = await listedAtGlovo(ofBiedronka.flatMap(({ brand }) => brand ?? []))
    const lastOn = before.reduce((last, { glovo }) => (glovo?.pricedOn && glovo.pricedOn > last ? glovo.pricedOn : last), '')
    // It may be a smaller shop of theirs than the last time (glovo.ts).
    if (tiles.length * 4 < before.filter(({ glovo }) => glovo?.pricedOn === lastOn).length) throw new Error('it lists far less than before')
    tell(`Glovo: ${tiles.length} products listed`)
    const all = new Map(withGlovo({ products: ofBiedronka, before, past }, tiles, today).map((product) => [keyOf(product), product]))
    for (const key of ofBiedronka.map(keyOf)) if (!all.has(key)) leave(key)
    for (const [key, product] of all) {
      now.set(key, product)
      past.delete(key)
    }
    save()

    const attempt = patience('Glovo')
    const photos = new Map(tiles.map(({ id, photo }) => [id, photo]))
    for (const [key, { glovo, listedBy, picture }] of all) {
      const photo = (glovo && photos.get(glovo.id)) ?? null
      // The shop's own is of its product for certain, and one of Open Food Facts gives way to that of a shop.
      const isWanted = photo !== null && photo !== picture && (listedBy === 'glovo' || picture === null || picturedAt(picture) !== null)
      const webp = isWanted ? await attempt(photo, () => fetchPhoto('Biedronka', photo)) : null
      if (webp) show(key, photo!, webp)
      else if (webp === null && picture === null && listedBy === 'glovo') bare.push(key)
    }
    glovoAsOf = today
  }

  const missed = (name: ShopSite | 'Glovo') => (error: unknown) => {
    done.missed.push(name)
    console.warn(`[products] ${name}: ${reason(error)}`)
  }
  // Each shop is asked one thing at a time, and they do not wait for each other.
  await Promise.all(
    SHOP_SITES.map(async (chain) => {
      if (sites.includes(chain)) await look(chain).catch(missed(chain))
      if (chain === 'Biedronka') await lookAtGlovo().catch(missed('Glovo'))
    })
  )
  for (const chain of SHOP_SITES) bare.push(...putOwnBrands(chain))
  // Glovo has another number for some of them by now, and photographs.
  for (const [at, key] of bare.filter((key) => now.get(key)?.picture === null).entries()) {
    if (at % SAVED_EVERY === 0) save()
    const found = await pictureElsewhere(now.get(key)!).catch((error: unknown) => console.warn(`[products] ${key}: a photograph is skipped: ${reason(error)}`))
    if (found) show(key, found.address, found.webp)
    else tell(`no photograph of ${key}, ${nameOf(now.get(key)!)}`)
  }
  // Next time comes in a week, unless a shop did not answer. Glovo has a day of its own: for it alone the shops are not asked again.
  const areAllSeen = sites.length === SHOP_SITES.length && done.missed.every((name) => name === 'Glovo')
  writeShopProducts({ ...written(null), asOf: areAllSeen ? today : asOf })
  forgetPictures([...now.values()])
  done.products = now.size
  return done
}

const nameOf = ({ brand, name }: Pick<ShopProduct, 'brand' | 'name'>) => `${brand ?? ''} ${name}`

/** Whether the chain lists it itself: what others say it has does not go when its site does not name it. */
const isOnSiteOf = (chain: ShopSite) => (product: ShopProduct): boolean => product.chain === chain && product.listedBy === undefined

/**
 * The photograph a product keeps until there is another one. That of a kind, or of a card of a
 * brand, goes when the shop does not show it there any more: it may have turned out to be of
 * another product. One of Open Food Facts is of this product, whatever the shop shows.
 */
function pictureOf({ photo, kindOf }: ProductFacts, known: ShopProduct | undefined, isOnCard: boolean): string | null {
  const picture = known?.picture ?? null
  const isOfShop = picture !== null && picturedAt(picture) === null
  return photo === null && isOfShop && (isOnCard || kindOf !== undefined) ? null : picture
}

const withList = (known: ShopProduct, { url, facts }: Listed): ShopProduct => (facts ? { ...known, ...facts, ...apart(facts.name, known.brand), url } : { ...known, url })

const LOOK_MS = 60 * 60_000
/** What is known of the products is worked out this long after the start, so that the first one to open them does not wait and the search for food knows them. */
const WARM_UP_MS = 10_000
const warmUp = () => void listShopProducts().catch((error: unknown) => console.error('[products] working out what is known of them failed', error))

const isWeekOver = (day: LocalDate | null | undefined, today: LocalDate) => !day || day <= addDays(today, -EVERY_DAYS)

/** The sites to look at today: all of them, or none where Glovo alone did not answer the last time. null: nobody is to be asked. */
export function sitesDue(today: LocalDate): readonly ShopSite[] | null {
  const { asOf, glovoAsOf } = shopProducts()
  return isWeekOver(asOf, today) ? SHOP_SITES : isWeekOver(glovoAsOf, today) ? [] : null
}

/** Looks every hour whether a week has passed, for as long as the server runs. */
export function startShopProducts(): () => void {
  let busy = false
  let triedOn: LocalDate | null = null
  const look = async () => {
    const today = localDateAt(new Date(), 'Europe/Warsaw')
    if (busy || triedOn === today || !haveShopProducts()) return
    const { busyUntil } = shopProducts()
    // The script is at it, or another server.
    if (busyUntil !== null && busyUntil > new Date().toISOString()) return
    const sites = sitesDue(today)
    if (sites === null && !isMakersDue(today)) return
    busy = true
    // A shop that does not answer is asked again tomorrow.
    triedOn = today
    try {
      if (sites !== null) {
        const { products, read, pictures } = await refreshShopProducts(today, undefined, sites)
        console.log(`[products] ${products} products, ${read} pages read, ${pictures} new photographs`)
      }
      if (isMakersDue(today)) {
        const { products, read, asked } = await refreshMakerProducts(today)
        console.log(`[products] ${products} products by their makers and barcodes, ${read} pages read, ${asked} barcodes asked for`)
      }
      warmUp()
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
