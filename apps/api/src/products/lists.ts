/**
 * Keeps the products of the shops whose lists say almost all of them up to date (chains/): once a week the
 * lists are read from the first page to the last, what is new or has changed is put down, and what has not been
 * there for some weeks is gone. What only the page of a product says, mostly what it is made of, is
 * read once, and again after some months, a part of the pages every week: there are tens of thousands of them, and
 * a shop is asked for one thing a second. Photographs are not fetched here, but when somebody first looks (photos.ts).
 * Then what only Open Food Facts knows of the own brands of the shop comes in next to all that (own-brand-refresh.ts).
 */
import { type LocalDate, addDays } from '@baseline/shared'
import { type Get, asked, askedInPieces, unlessGone } from '../http/asking'
import { eachInParts } from '../in-parts'
import { picturedAt } from '../nutrition/product-catalog'
import { type ShopProduct, keyOf, plainChain, pricesWith, sitePrices, withOffer } from './facts'
import { forgetPicturesOf } from './folder'
import { shareWords } from './maker-match'
import { putOwnBrandsOf } from './own-brand-refresh'
import { patience } from './patience'
import { photoElsewhere } from './pictures'
import { beginLooks, endLooks, everyOne, goOnLooking, leaveProducts, putProducts } from './store'
import { type Ask, type ListedShop, type PageSays, type Taken, type Tile, listOf, makersBarcode, nameAndBrand, takenFrom, valuesOf } from './tiles'
import { wholeName } from './words'

/** What is in a product seldom changes: its page is read again after this long. */
const REREAD_DAYS = 90
/** The most pages of one shop in a week, those never read before the others: that is about half an hour. */
export const PAGES_A_WEEK = 2000
/** What was found is put down this often, so that a stop in between loses little. */
const SAVED_EVERY = 25
/** What is sold out now stands on no list of some shops, and is back a few days later. */
const KEPT_DAYS = 30

/** The mark that somebody is at a shop is renewed while its lists come, which may take half an hour. */
const RENEWED_MS = 5 * 60_000

export interface ListRefreshed {
  chain: string
  /** On its lists today. */
  products: number
  /** Not seen for weeks, and gone by now. */
  gone: number
  /** Pages of products read this time. */
  read: number
}

/** @param pages the most pages of products to read. null when somebody else is at this shop already. */
export async function refreshList(shop: ListedShop, today: LocalDate, tell: (text: string) => void = () => undefined, pages = PAGES_A_WEEK): Promise<ListRefreshed | null> {
  const { chain } = shop
  if (!(await beginLooks([chain]))) return null
  let seenThrough = false
  try {
    const say = (text: string) => tell(`${chain}: ${text}`)
    const ask = askerFor(shop)
    const tiles = await shop.list(ask, say)
    const { products, gone } = await putList(shop, tiles, today, await shop.still?.(ask))
    say(`${products} products listed`)
    let read = 0
    try {
      read = await readPages(shop, ask, today, pages, say)
    } finally {
      // Some shops say only on the pages which barcode a product has.
      say(`${await putOwnBrandsOf(chain, today)} products of its own brands from Open Food Facts`)
    }
    seenThrough = true
    return { chain, products, gone, read }
  } finally {
    await endLooks([chain], seenThrough ? today : null)
  }
}

function askerFor({ chain, hosts, pace, certificate }: ListedShop): Ask {
  let renewed = Date.now()
  const renew = async () => {
    if (Date.now() - renewed < RENEWED_MS) return
    renewed = Date.now()
    await goOnLooking([chain])
  }
  const get = asked(hosts, pace, certificate)
  const inPieces = askedInPieces(hosts)
  const ask: Get = async (url, question) => {
    await renew()
    return get(url, question)
  }
  return Object.assign(ask, { inPieces: async (url: string, take: (piece: Buffer) => void) => (await renew(), inPieces(url, take)) })
}

/** A number may be given to another thing one day: what was known of the first one says nothing of it then. */
const isSameThing = (known: ShopProduct, { facts }: Taken): boolean =>
  known.barcode !== null && facts.barcode !== null ? known.barcode === facts.barcode : shareWords(wholeName(known), wholeName(facts))

/** A product as the list has it today, with what its page has said before and what it has cost so far. */
function onList(chain: string, taken: Taken, before: ShopProduct | undefined, today: LocalDate): ShopProduct {
  const { facts, offer } = taken
  const known = before && isSameThing(before, taken) ? before : undefined
  const by = facts.listedBy === 'brand' ? undefined : facts.listedBy
  const { prices = [] } = pricesWith(known ? sitePrices(known) : [], { ...facts, ...(by && { by }) }, today)
  const all = offer ? withOffer(prices, offer) : prices
  const { name, brand } = facts.brand === null ? nameAndBrand(facts.name, known?.brand, facts.category) : facts
  const barcode = facts.barcode ?? known?.barcode ?? null
  const photo = facts.photo ?? known?.photo ?? photoElsewhere({ ...facts, name, brand, barcode })
  return {
    chain,
    ...facts,
    name,
    brand,
    barcode,
    photo,
    per100: facts.per100 ?? known?.per100 ?? null,
    ingredients: facts.ingredients ?? known?.ingredients ?? null,
    ...((facts.forChildren || known?.forChildren) && { forChildren: true as const }),
    readOn: today,
    ...(known?.pageReadOn && { pageReadOn: known.pageReadOn }),
    // A new address is a new photograph: it comes when somebody looks.
    picture: known?.picture === photo ? photo : null,
    ...(all.length > 0 && { prices: all })
  }
}

/**
 * Puts in what the lists of a shop have today. Throws when that is less than half of what they had the last
 * time: then the site has changed, and nothing of it is gone. Throws as well when the shop has been looked at since,
 * for lists kept in a file (scripts/take-shop-lists.ts) would put back what was there before.
 * @param still the numbers of what stands on no list, but is still there.
 */
export async function putList({ chain, keptDays = KEPT_DAYS }: Pick<ListedShop, 'chain' | 'keptDays'>, tiles: Iterable<Tile>, today: LocalDate, still: ReadonlySet<string> = new Set()): Promise<{ products: number, gone: number }> {
  const before = await everyOne(chain)
  const standing = [...before.values()].filter(({ product, goneOn }) => goneOn === null && product.listedBy !== 'brand')
  const lastRead = standing.reduce((last, { product }) => (product.readOn > last ? product.readOn : last), '')
  if (today < lastRead) throw new Error(`${chain} has been looked at since, on ${lastRead}`)
  // One may stand on several shelves: that one counts that says what kind of thing it is.
  const taken = new Map<string, Taken>()
  await eachInParts(tiles, (tile) => {
    const one = takenFrom(tile, today)
    if (one && (taken.get(one.facts.id)?.facts.category ?? null) === null) taken.set(one.facts.id, one)
  })
  const missing = standing.flatMap(({ product }) => (taken.has(product.id) ? [] : [product]))
  const staying = missing.filter(({ id }) => still.has(id)).map((product) => ({ ...product, readOn: today }))
  if (taken.size === 0 || (taken.size + staying.length) * 2 < standing.filter(({ product }) => product.readOn === lastRead).length) throw new Error(`${chain} lists far less than before`)
  const listed: ShopProduct[] = []
  await eachInParts(taken.values(), (one) => void listed.push(onList(chain, one, before.get(keyOf({ chain, id: one.facts.id }))?.product, today)))
  await putProducts(listed)
  await putProducts(staying)
  const longAgo = addDays(today, -keptDays)
  const left = missing.filter(({ id, readOn }) => !still.has(id) && readOn <= longAgo).map(keyOf)
  await leaveProducts(left, today)
  const isLeft = new Set(left)
  forgetPicturesOf(plainChain(chain), new Set([...before].flatMap(([key, { product, goneOn }]) => (goneOn === null && product.picture !== null && !isLeft.has(key) ? [key] : []))))
  return { products: taken.size, gone: left.length }
}

/** What the page of a product says goes before what the list said. */
export function withPage(product: ShopProduct, says: PageSays | null, today: LocalDate): ShopProduct {
  const read = { ...product, pageReadOn: today }
  if (says === null) return read
  const { name, brand } = product.brand === null ? nameAndBrand(product.name, says.brand, product.category) : product
  const barcode = makersBarcode(says.barcode) ?? product.barcode
  const ofShop = product.photo !== null && picturedAt(product.photo) === null ? product.photo : (says.photo ?? null)
  const photo = ofShop ?? photoElsewhere({ ...product, name, brand, barcode })
  return {
    ...read,
    name,
    brand,
    barcode,
    per100: valuesOf(says.per100) ?? product.per100,
    ingredients: listOf(says.ingredients) ?? product.ingredients,
    photo,
    picture: product.picture === photo ? photo : null,
    ...((product.forChildren || says.forChildren) && { forChildren: true as const })
  }
}

/** Reads the pages of what the list has today, as many as may be: those never read first, then the ones read longest ago. */
async function readPages({ chain, page }: ListedShop, ask: Get, today: LocalDate, most: number, tell: (text: string) => void): Promise<number> {
  if (!page) return 0
  const longAgo = addDays(today, -REREAD_DAYS)
  const due = [...(await everyOne(chain)).values()]
    .filter(({ product: { listedBy, readOn, pageReadOn }, goneOn }) => goneOn === null && listedBy !== 'brand' && readOn === today && (pageReadOn === undefined || pageReadOn <= longAgo))
    .map(({ product }) => product)
    .toSorted((a, b) => ((a.pageReadOn ?? '') < (b.pageReadOn ?? '') ? -1 : (a.pageReadOn ?? '') > (b.pageReadOn ?? '') ? 1 : 0))
  const waiting = new Map(due.map((product) => [product.id, product]))
  const attempt = patience(chain)
  let found: ShopProduct[] = []
  let read = 0
  const save = async () => {
    await putProducts(found)
    found = []
    await goOnLooking([chain])
  }
  const put = (id: string, says: PageSays | null) => {
    const product = waiting.get(id)
    if (!product) return
    waiting.delete(id)
    found.push(withPage(product, says, today))
  }
  try {
    for (const product of due) {
      if (read >= most) break
      const address = waiting.has(product.id) ? page.of(product) : null
      if (address === null) continue
      const html = await attempt(address, () => ask(address, page.headers && { headers: page.headers(product) }).catch(unlessGone))
      if (html === undefined) continue
      read++
      put(product.id, html === '' ? null : page.read(html, product))
      for (const [id, says] of page.others?.(html) ?? []) put(id, says)
      if (found.length >= SAVED_EVERY) await save()
      if (read % 100 === 0) tell(`${read} of ${Math.min(read + waiting.size, most)} pages read`)
    }
  } finally {
    await save()
  }
  return read
}
