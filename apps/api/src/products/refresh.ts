/**
 * Keeps the products of Biedronka, Lidl and Dino up to date; those of the other chains are kept by
 * lists.ts. The first time it is run by hand (scripts/build-shop-products.ts), as it asks for well over two
 * thousand pages and photographs, one a second. After that the server looks once a week, by itself (weekly.ts),
 * and only for what is new: the lists, the pages of products it does not know, those that carry a price, and
 * the photographs that are missing. Where a shop has none, that of the same product in Open Food Facts
 * is kept (pictures.ts). A page found to have no food on it is known as well, but for those of
 * Lidl. What Dino names comes and goes with its leaflets, so its products gather week by week, and one not seen
 * for long is forgotten. After the site of Biedronka its shop at Glovo is looked at (glovo.ts), for prices,
 * barcodes and what the site does not list. Products of the own brands of the chains that none of them lists come
 * from a file (own-brand-products.ts), anew every time.
 */
import { type LocalDate, addDays, namesakeFinder, sameSize } from '@baseline/shared'
import { fetchPhoto } from '../leaflets/sources'
import { picturedAt } from '../nutrition/product-catalog'
import { type ProductFacts, SHOP_SITES, type ShopProduct, type ShopSite, keptPrices, keyOf, plainChain, pricesWith, sitePrices } from './facts'
import { forgetPicturesOf, writePicture } from './folder'
import { keepingGlovo, listedAtGlovo, withGlovo } from './glovo'
import { ownBrandProducts } from './own-brand-products'
import { patience, reason } from './patience'
import { pictureElsewhere } from './pictures'
import { type Listed, apart, isPassing, isPriced, isRemembered, listedAt, productAt } from './sites'
import { type PageWithout, beginLooks, endLooks, goOnLooking, leaveProducts, putPagesWithout, putProducts, shelfOf } from './store'
import { wholeName } from './words'

/** All that is looked at here, each with a day of its own. */
export const SOURCES = [...SHOP_SITES, 'Glovo'] as const
export type Source = (typeof SOURCES)[number]

/** What 100 g of a product has seldom changes: its page is read again after this long. One that is not named any more, by a shop that names what comes and goes, is kept as long. */
const REREAD_DAYS = 90
/** What was found is put down this often, so that a stop in between loses little. */
const SAVED_EVERY = 25

export interface Refreshed {
  products: number
  /** Pages of products read this time. */
  read: number
  pictures: number
  /** Shops that could not be looked through to the end. */
  missed: Source[]
}

/**
 * @param sources those that are looked at. null when somebody else is at them already.
 * @param atGlovo what Glovo had of Biedronka on that day, where it has been read before (scripts/take-shop-lists.ts). Then nobody is asked for
 * anything, and photographs come when somebody first looks (photos.ts).
 */
export async function refreshShopProducts(today: LocalDate, tell: (text: string) => void = () => undefined, sources: readonly Source[] = SOURCES, atGlovo?: readonly ProductFacts[]): Promise<Refreshed | null> {
  // All of them are held, also where one alone is looked at: what Glovo has goes to the products of Biedronka.
  if (!(await beginLooks(SOURCES))) return null
  const seenThrough = new Set<Source>()
  try {
    const refreshed = await look(today, tell, sources, atGlovo)
    for (const source of sources) if (!refreshed.missed.includes(source)) seenThrough.add(source)
    return refreshed
  } finally {
    // One that did not answer is asked again tomorrow, and the others next week.
    await endLooks([...seenThrough], today)
    await endLooks(SOURCES.filter((source) => !seenThrough.has(source)), null)
  }
}

async function look(today: LocalDate, tell: (text: string) => void, sources: readonly Source[], atGlovo?: readonly ProductFacts[]): Promise<Refreshed> {
  const { products: before, past: gone, notFood: without } = await shelfOf(SHOP_SITES)
  const done: Refreshed = { products: 0, read: 0, pictures: 0, missed: [] }
  const now = new Map<string, ShopProduct>(before.map((product) => [keyOf(product), product]))
  const notFood = new Map<string, PageWithout>(without.map((page) => [keyOf(page), page]))
  const past = new Map([...gone].map(([key, prices]) => [key, keptPrices(prices, today)]))
  const longAgo = addDays(today, -REREAD_DAYS)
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
    if (known) past.set(key, sitePrices(known))
    now.delete(key)
  }

  // What is in the database by now. Shops are looked at side by side, and written down one after another.
  const kept = new Map(now)
  let pagesKept = new Map(notFood)
  let writing = Promise.resolve()
  const write = async () => {
    const [changed, left] = [[...now].filter(([key, product]) => kept.get(key) !== product), [...kept.keys()].filter((key) => !now.has(key))]
    const pages = new Map(notFood)
    await putProducts(changed.map(([, product]) => product))
    await leaveProducts(left, today)
    for (const [key, product] of changed) kept.set(key, product)
    for (const key of left) kept.delete(key)
    for (const chain of SHOP_SITES) {
      const its = (all: Map<string, PageWithout>) => [...all.values()].filter((page) => page.chain === chain)
      const [known, next] = [its(pagesKept), its(pages)]
      if (next.length !== known.length || next.some((page, at) => page !== known[at])) await putPagesWithout(chain, next)
    }
    pagesKept = pages
    await goOnLooking(SOURCES)
  }
  const save = (): Promise<void> => (writing = writing.then(write))

  const show = async (key: string, picture: string, webp: Buffer) => {
    const product = { ...now.get(key)!, picture }
    writePicture(product, webp)
    now.set(key, product)
    if (++done.pictures % SAVED_EVERY === 0) await save()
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

  const lookAt = async (chain: ShopSite) => {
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
      if (known && !isPriced(chain, known) && known.readOn > longAgo) {
        now.set(key, keepingGlovo(withList(known, listed), known))
        keep(listed.id)
        continue
      }
      // A page without food is read again as seldom, unless a list of food has it now.
      const none = notFood.get(key)
      if (none && listed.facts === null && none.readOn > longAgo) continue
      // Read already before it was stopped.
      if (known?.readOn === today) {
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
      if (++since % SAVED_EVERY === 0) await save()
      if ((at + 1) % 100 === 0) tell(`${chain}: ${at + 1} of ${all.length} looked at`)
    }
    // One without a page of its own may be one that has a page: the same words and size. Then it is the page that tells about it.
    const paged = namesakeFinder([...now].flatMap(([key, product]) => (product.chain === chain && seen.has(key) ? [product] : [])), wholeName)
    for (const { id, whole: facts } of all) {
      if (!facts || paged(wholeName(facts)).some((product) => sameSize(facts, product))) continue
      seen.add(keyOf({ chain, id }))
      put(chain, facts, true)
    }
    // What the shop does not list any more is gone.
    for (const [key, product] of now) if (isOnSiteOf(chain)(product) && !seen.has(key) && (!isPassing(chain) || product.readOn <= longAgo)) leave(key)
    // A page without food that the shop does not list any more is forgotten, unless it comes and goes.
    const listedNow = new Set(all.map(({ id }) => keyOf({ chain, id })))
    for (const [key, page] of notFood) if (page.chain === chain && !listedNow.has(key) && (!isPassing(chain) || page.readOn <= longAgo)) notFood.delete(key)
    await save()

    for (const [key, { photo, picture }] of [...now].filter(([, product]) => isOnSiteOf(chain)(product))) {
      const wanted = photo === picture ? null : photo
      const webp = wanted === null ? null : await attempt(wanted, () => fetchPhoto(chain, wanted))
      if (wanted !== null && webp) await show(key, wanted, webp)
      // Not one that did not come: next time it may.
      else if (webp === null && picture === null) bare.push(key)
    }
  }

  const lookAtGlovo = async () => {
    const ofBiedronka = [...now.values()].filter(({ chain, listedBy }) => chain === 'Biedronka' && (listedBy === undefined || listedBy === 'glovo'))
    const lastOn = before.reduce((last, { glovo }) => (glovo?.pricedOn && glovo.pricedOn > last ? glovo.pricedOn : last), '')
    if (today < lastOn) throw new Error(`it has been looked at since, on ${lastOn}`)
    const tiles = atGlovo ?? (await listedAtGlovo(ofBiedronka.flatMap(({ brand }) => brand ?? []), missed('Glovo')))
    // It may be a smaller shop of theirs than the last time (glovo.ts).
    if (tiles.length * 4 < before.filter(({ glovo }) => glovo?.pricedOn === lastOn).length) throw new Error('it lists far less than before')
    tell(`Glovo: ${tiles.length} products listed`)
    const all = new Map(withGlovo({ products: ofBiedronka, before, past }, tiles, today).map((product) => [keyOf(product), product]))
    for (const key of ofBiedronka.map(keyOf)) if (!all.has(key)) leave(key)
    for (const [key, product] of all) {
      now.set(key, product)
      past.delete(key)
    }
    await save()
    if (atGlovo) return

    const attempt = patience('Glovo')
    const photos = new Map(tiles.map(({ id, photo }) => [id, photo]))
    for (const [key, { glovo, listedBy, picture }] of all) {
      const photo = (glovo && photos.get(glovo.id)) ?? null
      // The shop's own is of its product for certain, and one of Open Food Facts gives way to that of a shop.
      const isWanted = photo !== null && photo !== picture && (listedBy === 'glovo' || picture === null || picturedAt(picture) !== null)
      const webp = isWanted ? await attempt(photo, () => fetchPhoto('Biedronka', photo)) : null
      if (webp) await show(key, photo!, webp)
      else if (webp === null && picture === null && listedBy === 'glovo') bare.push(key)
    }
  }

  const missed = (name: Source) => (error: unknown) => {
    done.missed.push(name)
    console.warn(`[products] ${name}: ${reason(error)}`)
  }
  // Each shop is asked one thing at a time, and they do not wait for each other.
  await Promise.all(
    SHOP_SITES.map(async (chain) => {
      if (sources.includes(chain)) await lookAt(chain).catch(missed(chain))
      if (chain === 'Biedronka' && sources.includes('Glovo')) await lookAtGlovo().catch(missed('Glovo'))
    })
  )
  for (const chain of SHOP_SITES) bare.push(...putOwnBrands(chain))
  // Glovo has another number for some of them by now, and photographs.
  for (const [at, key] of (atGlovo ? [] : bare).filter((key) => now.get(key)?.picture === null).entries()) {
    if (at % SAVED_EVERY === 0) await save()
    const found = await pictureElsewhere(now.get(key)!).catch((error: unknown) => console.warn(`[products] ${key}: a photograph is skipped: ${reason(error)}`))
    if (found) await show(key, found.address, found.webp)
    else tell(`no photograph of ${key}, ${wholeName(now.get(key)!)}`)
  }
  await save()
  const pictured = new Set([...now].flatMap(([key, { picture }]) => (picture === null ? [] : [key])))
  for (const chain of SHOP_SITES) forgetPicturesOf(plainChain(chain), pictured)
  done.products = now.size
  return done
}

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
