/**
 * Reads what the makers say of their products (makers.ts), and then asks Lisek and Open Food Facts for the barcodes
 * of which that and the shops leave something open. The first time it is run by hand (scripts/build-maker-products.ts),
 * as it asks for some thousands of pages; after that it is a part of the weekly look at the shops
 * (weekly.ts), and only what is new is asked for. A page read once, with something on it or not,
 * is not asked for again for 90 days, nor is a barcode. Where nobody ran the script the server asks nobody.
 */
import { type LocalDate, addDays, barcodeOf } from '@baseline/shared'
import { type Get, asked, unlessGone } from '../http/asking'
import { plain } from '../leaflets/sources'
import { askForLabel, isOpenFoodFactsAsked } from '../nutrition/open-food-facts'
import { ingredientsUnder, productUnder } from '../nutrition/product-catalog'
import { SHOP_SITES, type ShopProduct, isOwnNumber } from './facts'
import { possible } from './labels'
import { LISEK, lisek } from './lisek'
import { type BarcodeAnswer, haveMakerProducts, makerProducts, writeMakerProducts } from './maker-file'
import { isOfSeveral, makerPageOf } from './maker-match'
import { readMakerPage } from './maker-pages'
import { type Maker, makers } from './makers'
import { patience, reason } from './patience'
import { productsOf } from './store'

const EVERY_DAYS = 7
const REREAD_DAYS = 90
/** Sites asked side by side, each for one thing at a time. */
const SIDE_BY_SIDE = 6
/** The file is written this often, so that a stop in between loses little. It is some megabytes. */
const SAVED_EVERY_MS = 60_000
/** Longer than it takes from one writing to the next. */
const BUSY_MS = 15 * 60_000
/** A map of a site with more parts than this is not one of its products. */
const MOST_LISTS = 60

export interface MakersRefreshed {
  /** Pages of makers read this time, and barcodes asked for. */
  read: number
  asked: number
  /** Products there is a list of ingredients or values for, in all. */
  products: number
  /** Who did not answer to the end. */
  missed: string[]
}

// ---- which pages --------------------------------------------------------------------------------

/** Some sites make a link of any element, and have ">" in the values of its attributes. */
const LINKS = /<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]]+)|<[a-z](?:[^>"']|"[^"]*"|'[^']*')*?\s(?:data-)?href\s*=\s*["']([^"'#]+)/gi

const bare = (host: string) => host.replace(/^www\./, '')

/** The addresses on this host, with "www" or not, that a map of the site or a page names, with what comes after the "?" but without what comes after the "#". */
function linksIn(text: string, from: string): URL[] {
  const { host } = new URL(from)
  return [...text.matchAll(LINKS)].flatMap(([, named, linked]) => {
    const url = URL.parse(plain((named ?? linked)!.trim()), from)
    if (!url || bare(url.host) !== bare(host)) return []
    url.host = host
    url.hash = ''
    url.protocol = 'https:'
    return [url]
  })
}

const pathOf = ({ pathname, search }: URL) => `${pathname}${search}`

/** The addresses of all the pages of products a site names. Throws when there are none: then the site has changed. */
async function pagesOf({ lists, more, page }: Maker, get: Get): Promise<string[]> {
  const pages = new Set<string>()
  const waiting = [...lists]
  const known = new Set(waiting)
  for (let list = waiting.shift(); list !== undefined; list = waiting.shift()) {
    for (const url of linksIn(await get(list), list)) {
      if (page.test(pathOf(url))) pages.add(url.href)
      else if (more?.test(pathOf(url)) && !known.has(url.href) && known.size < MOST_LISTS) {
        known.add(url.href)
        waiting.push(url.href)
      }
    }
  }
  // Where the products stand on the pages with the list itself.
  for (const list of lists) if (page.test(pathOf(new URL(list)))) pages.add(list)
  if (pages.size === 0) throw new Error('it names no products')
  return [...pages]
}

// ---- what is still not known --------------------------------------------------------------------

/** The numbers Lidl gives its things itself are the same in all its countries, so Open Food Facts knows them. Under one of Dino it has something else (29006106: carrots here, coconut sugar there). */
const IS_OF_LIDL = /^20\d{6}$/

type Part = 'ingredients' | 'per100'

/**
 * The barcodes of the products of which the list or the values are open: neither the shop, nor the maker, nor whoever else is given tells them.
 * Not of those only Open Food Facts knows of: they have what stands there, and nobody else is asked for a thing that may not be sold any more.
 */
function barcodesOpen(products: readonly ShopProduct[], isTold: (barcode: string, part: Part) => boolean = () => false): string[] {
  const open = products.flatMap((product) => {
    const { barcode, listedBy } = product
    if (barcode === null || listedBy === 'brand' || isOfSeveral(product.name)) return []
    const maker = makerPageOf(product)?.facts
    const isKnown = (part: Part) => Boolean(product[part] ?? maker?.[part]) || isTold(barcode, part)
    return isKnown('ingredients') && isKnown('per100') ? [] : [barcode]
  })
  return [...new Set(open)]
}

// ---- reading ------------------------------------------------------------------------------------

const isDue = (looked: LocalDate | undefined, today: LocalDate) => looked === undefined || looked <= addDays(today, -EVERY_DAYS)

/** Whether there is a maker to look at today. */
export function isMakersDue(today: LocalDate): boolean {
  const { looked, busyUntil } = makerProducts()
  const isBusy = busyUntil !== null && busyUntil > new Date().toISOString()
  return haveMakerProducts() && !isBusy && makers().some(({ host }) => isDue(looked[host], today))
}

export async function refreshMakerProducts(today: LocalDate, tell: (text: string) => void = () => undefined): Promise<MakersRefreshed> {
  const before = makerProducts()
  const hosts = new Set(makers().map(({ host }) => host))
  // What a maker said that is not asked any more goes with it.
  const pages = new Map(before.pages.filter(({ host }) => hosts.has(host)).map((page) => [page.url, page]))
  const looked = Object.fromEntries(Object.entries(before.looked).filter(([host]) => hosts.has(host)))
  const answers = { lisek: { ...before.lisek }, openFoodFacts: { ...before.openFoodFacts } }
  const longAgo = addDays(today, -REREAD_DAYS)
  const isFresh = (said: { readOn: LocalDate } | undefined) => said !== undefined && said.readOn > longAgo
  const done: MakersRefreshed = { read: 0, asked: 0, products: 0, missed: [] }

  let saved = 0
  const save = (busyUntil: string | null = new Date(Date.now() + BUSY_MS).toISOString()) => {
    saved = Date.now()
    writeMakerProducts({ busyUntil, looked, pages: [...pages.values()], ...answers })
  }
  const saveNowAndThen = () => {
    if (Date.now() - saved >= SAVED_EVERY_MS) save()
  }
  save()

  const look = async ({ name, host, pace, page, hint, ...maker }: Maker) => {
    const get = asked([bare(host), `www.${bare(host)}`], pace)
    const attempt = patience(name)
    const listed = new Set(await pagesOf({ name, host, page, ...maker }, get))
    const known = [...pages.values()].filter((page) => page.host === host)
    if (listed.size * 2 < known.length) throw new Error('it names far less than before')
    // What is not named any more may still be sold, but not for ever.
    for (const page of known) if (!listed.has(page.url) && !isFresh(page)) pages.delete(page.url)
    const todo = [...listed].filter((url) => !isFresh(pages.get(url)))
    tell(`${name}: ${todo.length} pages to read of ${listed.size}`)
    for (const url of todo) {
      await attempt(url, async () => {
        const html = await get(url).catch(unlessGone)
        const barcode = barcodeOf(page.exec(pathOf(new URL(url)))?.[1] ?? '')
        const products = html === '' ? [] : readMakerPage(html, hint).map((facts) => (barcode ? { ...facts, barcodes: [barcode] } : facts))
        pages.set(url, { host, url, readOn: today, products: products.filter(({ ingredients, per100 }) => ingredients !== null || per100 !== null) })
        done.read++
      })
      saveNowAndThen()
    }
    looked[host] = today
  }

  const missed = (name: string) => (error: unknown) => {
    done.missed.push(name)
    console.warn(`[products] ${name}: ${reason(error)}`)
  }

  // One that does not answer does not stop the others, and is asked again tomorrow.
  const waiting = makers().filter(({ host }) => isDue(looked[host], today))
  await Promise.all(
    Array.from({ length: SIDE_BY_SIDE }, async () => {
      for (let maker = waiting.shift(); maker !== undefined; maker = waiting.shift()) await look(maker).catch(missed(maker.name))
    })
  )
  save()

  // Of the other chains nobody is asked: they say it themselves, or somebody else says it of the same barcode.
  const products = await productsOf(SHOP_SITES)
  const sold = new Set(products.map(({ barcode }) => barcode))
  const askFor = async (name: string, barcodes: string[], known: Record<string, BarcodeAnswer>, ask: (barcode: string) => Promise<Omit<BarcodeAnswer, 'readOn'> | null>) => {
    const attempt = patience(name)
    const todo = barcodes.filter((barcode) => !isFresh(known[barcode]))
    tell(`${name}: ${todo.length} barcodes to ask for of ${barcodes.length}`)
    for (const barcode of todo) {
      await attempt(barcode, async () => {
        known[barcode] = { readOn: today, ...((await ask(barcode)) ?? { name: null, ingredients: null, per100: null }) }
        done.asked++
      })
      saveNowAndThen()
    }
    // Of what no shop has any more nothing is kept for ever.
    for (const [barcode, answer] of Object.entries(known)) if (!sold.has(barcode) && !isFresh(answer)) delete known[barcode]
    save()
  }

  const askLisek = lisek()
  await askFor(LISEK, barcodesOpen(products).filter((barcode) => !isOwnNumber(barcode)), answers.lisek, async (barcode) => {
    const facts = await askLisek(barcode)
    return facts && { name: facts.name, ingredients: facts.ingredients, per100: facts.per100 }
  }).catch(missed(LISEK))

  const isTold = (barcode: string, part: Part) => Boolean(answers.lisek[barcode]?.[part]) || (part === 'ingredients' ? ingredientsUnder(barcode) !== null : productUnder(barcode) !== undefined)
  if (isOpenFoodFactsAsked()) {
    const barcodes = barcodesOpen(products, isTold).filter((barcode) => !isOwnNumber(barcode) || IS_OF_LIDL.test(barcode))
    await askFor('Open Food Facts', barcodes, answers.openFoodFacts, async (barcode) => {
      const answer = await askForLabel(barcode)
      if (answer.outcome === 'unknown') return null
      if (answer.outcome !== 'found') throw new Error('no answer')
      return { name: answer.product?.name ?? null, ingredients: answer.ingredients, per100: answer.product && possible(answer.product) }
    }).catch(missed('Open Food Facts'))
  }

  save(null)
  done.products = [...pages.values()].reduce((sum, { products }) => sum + products.length, 0) + Object.values(answers).flatMap(Object.values<BarcodeAnswer>).filter(({ ingredients, per100 }) => ingredients !== null || per100 !== null).length
  return done
}
