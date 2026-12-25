/**
 * Stokrotka. Its online shop (sklep.stokrotka.pl) gets orders ready in 42 of its shops, most of them in the east of Poland, and
 * answered a program like anybody else on 25 December 2026. What there is stands in two places:
 *
 * In a file for Google with 5,600 products, a third of them no food. It has most barcodes, shelves and brands, and the price
 * without an offer next to the one of today. It is made for one shop in Lublin, and names what is sold out there as well.
 *
 * On the shelves, a hundred products to a page, which show what one of the shops has. The widest range was 4,000 of the 6,500
 * foods that all of them have together. So eight shops are looked at in a week, with some 370 questions: three always, the others
 * by turns. That and the file is nine of ten foods, and after eight weeks each shop has been seen. A price without
 * an offer was the same in all of them, and nobody says until when an offer lasts.
 *
 * What a thing is made of is only on its own page, and there only for a shop that has it.
 */
import { squeezed } from '../../nutrition/product-catalog'
import { sizeIn } from '../kinds'
import { textOf } from '../labels'
import { isOfSeveral } from '../maker-match'
import { readMakerPage } from '../maker-pages'
import { again } from '../patience'
import type { Ask, ListedShop, PageSays, Tile } from '../tiles'

const SITE = 'https://sklep.stokrotka.pl'
const FILE = `${SITE}/xml/google_products.xml`

// ---- its shops ----------------------------------------------------------------------------------

/** A shop by its two numbers there: that of the place where orders wait, and that of its prices. */
type Shop = readonly [place: number, prices: number]

/** What these have together is most of what there is. */
const ALWAYS: readonly Shop[] = [[114, 163], [79, 730], [52, 109]]
/** The one the file is made for. */
const OF_THE_FILE: Shop = [4, 428]
const BY_TURNS: readonly Shop[] = [
  OF_THE_FILE, [80, 731], [26, 33], [98, 44], [100, 115], [116, 746], [119, 261], [124, 251], [5, 70], [21, 213], [24, 200], [35, 227], [63, 675],
  [75, 738], [84, 210], [89, 739], [99, 27], [111, 676], [128, 1300], [132, 483], [6, 656], [15, 183], [28, 100], [46, 430], [77, 247], [85, 254],
  [7, 545], [30, 37], [51, 64], [102, 551], [101, 503], [122, 78], [19, 240], [67, 705], [117, 98], [126, 479], [16, 489], [118, 809], [123, 1172]
]
const A_WEEK = 5
const WEEK_MS = 7 * 86_400_000

function shopsOfTheWeek(): Shop[] {
  const turns = Math.ceil(BY_TURNS.length / A_WEEK)
  const from = (Math.floor(Date.now() / WEEK_MS) % turns) * A_WEEK
  return [...ALWAYS, ...BY_TURNS.slice(from, from + A_WEEK)]
}

/**
 * Before anything else the site asks everybody where they want to fetch what they order, and keeps the answer in two cookies.
 * They say that and no more: they are nobody's, and the same for all. Until then every shelf is empty.
 */
const fetchedAt = ([place, prices]: Shop): { headers: Record<string, string> } => ({ headers: { Cookie: `shop_id=${place}; shop_erp_id=${prices}` } })

// ---- shelves ------------------------------------------------------------------------------------

/** What a shelf of food is called, wherever in the menu it is: some of it stands next to beer, nappies, or what is for Christmas. */
const FOOD = /spożywcz|nabiał|mięso|pieczywo|ryby|warzywa|wędliny|bezalkohol|słodycze|dania|kaszki|mleka w proszku|soczki/i
/** What animals eat, what is for the house, and the shop's own brands: but for two of 475 things, those stand on the shelves of their kind as well. */
const NO_FOOD = /zwierz|przemysł|chemia|kupisz tylko/i
const isFood = (path: readonly string[]): boolean => path.some((shelf) => FOOD.test(shelf)) && !path.some((shelf) => NO_FOOD.test(shelf))
/** "OFERTA ŚWIĄTECZNA" is when it is eaten, and not what it is. */
const OF_A_SEASON = /^oferta/i
const FOR_CHILDREN = /dla dzieci|po \d+\.? miesi/i

interface Shelf { slug: string, path: string[] }

/** The widest shelves of food in the menu of every page. What stands on those below stands on them, too. */
function shelvesIn(html: string): Shelf[] {
  // The column on the left has the shelves below one, as if there were none above.
  const menu = html.split('<div id="left">')[0]!
  let path: string[] = []
  const all = [...menu.matchAll(/<li class="level(\d)[^"]*"\s*><a href="([a-z0-9-]+)\/"\s+title="([^"]*)"/g)].map(([, level, slug = '', title = '']) => {
    path = [...path.slice(0, Number(level) - 1), textOf(title)]
    return { slug, path }
  })
  // What stands both on a shelf of its kind and on one for Christmas is taken from the first.
  return all.filter((shelf) => isFood(shelf.path) && !isFood(shelf.path.slice(0, -1))).toSorted((a, b) => a.path.length - b.path.length)
}

const inGrosze = (zloty: string): number | null => (/\d/.test(zloty) ? Math.round(Number(zloty.replace(/[^\d,.]/g, '').replace(',', '.')) * 100) : null)

interface Thing {
  id: string
  slug: string
  name: string
  photo: string | null
  priceGr: number | null
  regularPriceGr: number | null
}
/** As it stands on a shelf. */
interface Shelved extends Thing {
  byWeight: boolean
  /** One of several kinds can be chosen: "Smak: wanilia". */
  hasKinds: boolean
}

function shelvedOn(html: string): Shelved[] {
  return html.slice(html.indexOf('<div id="right">')).split('<div class="product js__fbProduct"').slice(1).flatMap((tile) => {
    const find = (words: RegExp): string | undefined => words.exec(tile)?.[1]
    const [id, slug, name] = [find(/data-id="(\d+)"/), find(/<a href="[a-z0-9-]+\/([^"?]+)\.html/), find(/js__fbProductName">([^<]*)/)]
    if (!id || !slug || !name) return []
    const [now, always] = [inGrosze(find(/js__fbProductPrice"[^>]*>([^<]*)/) ?? ''), inGrosze(find(/<s>([^<]*)<\/s>/) ?? '')]
    const photo = find(/<img alt="[^"]*" src="([^"?]+)/)
    return {
      id,
      slug,
      name: textOf(name),
      // The larger one is that in the file.
      photo: photo && !photo.includes('no_photo') ? photo.replace('/fotom/', '/fotob/') : null,
      priceGr: now,
      regularPriceGr: always,
      byWeight: find(/data-jm="([^"]*)"/) === 'kg',
      hasKinds: /<div class="addition[^>]*>\s*<div>Smak:/.test(tile)
    }
  })
}

/** All of a shelf, as one of the shops has it. */
async function shelvedAt(ask: Ask, shop: Shop, { slug }: Shelf): Promise<Shelved[]> {
  const all: Shelved[] = []
  for (let page = 1, pages = 1; page <= pages; page++) {
    const html = await again(ask, `${SITE}/${slug}/${page === 1 ? '' : `strona-${page}/`}?pp=100`, fetchedAt(shop))
    const found = shelvedOn(html)
    if (found.length === 0 && (page > 1 || !html.includes('Nie znaleziono produktów'))) throw new Error(`Stokrotka has nothing on page ${page} of ${slug}`)
    // Words cut out of a page keep all of that page in memory. Copies of them do not.
    all.push(...structuredClone(found))
    pages = Math.max(page, ...[...html.matchAll(/\/strona-(\d+)\//g)].map(([, number]) => Number(number)))
  }
  return all
}

// ---- the file -----------------------------------------------------------------------------------

/** As it stands in the file, which does not say what is sold by weight. */
interface Filed extends Thing {
  path: string[]
  brand: string
  barcode: string | null
  isThere: boolean
}

function filedIn(xml: string): Map<string, Filed> {
  const all = xml.split('<item>').slice(1).flatMap((item) => {
    const field = (tag: string): string => textOf(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`).exec(item)?.[1] ?? '')
    const [id, name, slug] = [field('g:id'), field('title'), /\/produkt\/([^/]+)\.html/.exec(field('link'))?.[1]]
    if (!id || !name || !slug) return []
    const [always, offered] = [inGrosze(field('g:price')), inGrosze(field('g:sale_price'))]
    return {
      id,
      slug,
      name,
      photo: field('g:image_link') || null,
      priceGr: offered ?? always,
      regularPriceGr: offered === null ? null : always,
      path: field('g:product_type').split(' > '),
      brand: field('g:brand').replace(/^MW /, ''),
      barcode: field('g:gtin') || null,
      isThere: field('g:availability') === 'in stock'
    }
  })
  return new Map(all.map((thing) => [thing.id, thing]))
}

// ---- both together ------------------------------------------------------------------------------

const wordsIn = (text: string): string => ` ${text.split(/[^\p{L}\p{N}]+/u).map(squeezed).filter(Boolean).join(' ')} `
/** Now and then the file has the company in place of a brand, as Maspex for Lubella, or the shelf: "OWOCE". Nobody looks for a thing under that. */
const isItsBrand = ({ name, brand, path }: Filed): boolean => /\p{L}{2}/u.test(brand) && wordsIn(name).includes(wordsIn(brand)) && !path.some((shelf) => squeezed(shelf) === squeezed(brand))

const LONGEST_BRAND = 6
/** The longest front of a name that is a brand, written as it is there: "Mio&Rio", which the file has in capitals. */
function brandInFront(name: string, brands: ReadonlySet<string>): string | null {
  const words = name.split(' ')
  const counts = Array.from({ length: Math.min(LONGEST_BRAND, words.length - 1) }, (_, at) => at + 1)
  return counts.map((count) => words.slice(0, count).join(' ')).findLast((front) => brands.has(squeezed(front))) ?? null
}

/** What one of them weighs, more or less, and what is good about it: "Banan (średnia waga ok. 0,3 kg) – słodki owoc". The price is for a kilogram. */
const EACH_WEIGHS = /\s*\([^)]*wa(?:ga|ży) .*$|\s+ok\.? ?[\d.,]+ ?kg$/i
/** How it lies in the shop: "Rzodkiewka folia 125 g", "Ziemniaki luz", "Czosnek szt." The film around a radish is no foil for the kitchen. */
const PACKED = /(?<!\d)\s+(?:folia|luz|szt\.?|sztuka)(?=\s|$)/i
/** Where a mango, a head of lettuce and a bunch of dill are, each for its price. How many heads of garlic are in a net, nobody says. */
const ONE_BY_ONE = 'WARZYWA I OWOCE'
const IN_A_NET = /siatka/i
const NOT_EATEN = /suplement\w* diety|pałeczki \d+ par|mata bambusowa|woreczki na |(?:siatka|nici) wędliniarsk|^rózga|(?<!\p{L})ozdobna|pedigree/iu

function tileOf({ on, filed, shelf, brands }: { on: Shelved | undefined, filed: Filed | undefined, shelf: string[], brands: ReadonlySet<string> }): Tile | null {
  const thing = on ?? filed!
  if (NOT_EATEN.test(thing.name)) return null
  const path = filed && isFood(filed.path) && !(on && OF_A_SEASON.test(filed.path[0]!)) ? filed.path : shelf
  const byWeight = on?.byWeight ?? (EACH_WEIGHS.test(thing.name) || path.some((name) => /na wagę/i.test(name)))
  const size = sizeIn(thing.name)
  // Of the others only a shelf says if the price is that of one or of a kilogram.
  if (!on && !byWeight && size === null) return null
  const name = (byWeight ? thing.name.replace(EACH_WEIGHS, '') : thing.name).replace(PACKED, '')
  const isOne = !byWeight && path[0] === ONE_BY_ONE && !IN_A_NET.test(name)
  return {
    id: thing.id,
    name: on?.hasKinds && !isOfSeveral(name) ? `${name} (różne smaki)` : name,
    brand: brandInFront(name, brands) ?? (filed && isItsBrand(filed) ? filed.brand : null),
    url: `${SITE}/produkt/${thing.slug}.html`,
    photo: thing.photo,
    path,
    size: size ?? (isOne ? '1 szt.' : null),
    byWeight,
    priceGr: thing.priceGr,
    regularPriceGr: thing.regularPriceGr,
    // That of one kind says nothing of the others, and only a shelf tells whether there are any.
    barcode: on && !on.hasKinds ? (filed?.barcode ?? null) : null,
    ...(FOR_CHILDREN.test([...path, name].join()) && { forChildren: true })
  }
}

/** Where to ask for the page of a thing, of those with one kind only. Known from the last time the lists were read, right before the pages are. */
const askAt = new Map<string, Shop>()

async function list(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const filed = filedIn(await again(ask, FILE))
  const shelves = shelvesIn(await again(ask, `${SITE}/`, fetchedAt(OF_THE_FILE)))
  if (filed.size === 0 || shelves.length === 0) throw new Error('Stokrotka has nothing in its file, or no food in its menu')
  tell(`${filed.size} products in the file, ${shelves.length} shelves of food`)
  askAt.clear()
  const shelved = new Map<string, { on: Shelved, shelf: string[] }>()
  for (const shop of shopsOfTheWeek()) {
    let here = 0
    for (const shelf of shelves) {
      for (const on of await shelvedAt(ask, shop, shelf)) {
        here++
        if (!shelved.has(on.id)) shelved.set(on.id, { on, shelf: shelf.path })
        if (!on.hasKinds && !askAt.has(on.id)) askAt.set(on.id, shop)
      }
    }
    // One that is closed for a while does not stop the others.
    if (here === 0) console.warn(`[products] Stokrotka: shop ${shop[0]} has nothing on its shelves`)
    tell(`shop ${shop[0]}: ${here} products, ${shelved.size} so far`)
  }
  if (shelved.size === 0) throw new Error('Stokrotka has nothing on its shelves')
  const brands = new Set([...filed.values()].filter(isItsBrand).map(({ brand }) => squeezed(brand)))
  const onlyFiled = [...filed.values()].filter(({ id, path }) => !shelved.has(id) && isFood(path))
  for (const { id, isThere } of onlyFiled) if (isThere) askAt.set(id, OF_THE_FILE)
  return [
    ...[...shelved].flatMap(([id, { on, shelf }]) => tileOf({ on, filed: filed.get(id), shelf, brands }) ?? []),
    ...onlyFiled.flatMap((thing) => tileOf({ on: undefined, filed: thing, shelf: thing.path, brands }) ?? [])
  ]
}

// ---- the page of a product ----------------------------------------------------------------------

const under = (heading: string): RegExp => new RegExp(`<h2[^>]*>\\s*${heading}\\s*</h2>([\\s\\S]*?)(?=<div class="desc_item|$)`)

function read(html: string): PageSays | null {
  const from = html.indexOf('<div class="product js__fbProduct" id="product"')
  if (from < 0) return null
  const to = html.indexOf('composition_info', from)
  // What some people must not eat stands in braces.
  const page = html.slice(from, to < 0 ? undefined : to).replace(/[{}]/g, '')
  // Of 23 tables that did not say how much they are of, ten were of a soup, a cake or a milk made at home. So these are left out.
  const [facts] = readMakerPage(page, { ingredients: under('Składniki'), values: under('Wartości odżywcze') })
  return {
    barcode: /<span class="name">Ean:<\/span><span class="value"><strong>(\d+)/.exec(page)?.[1] ?? null,
    ingredients: facts?.ingredients ?? null,
    per100: facts?.per100 ?? null
  }
}

export const stokrotka: ListedShop = {
  chain: 'Stokrotka',
  hosts: ['sklep.stokrotka.pl'],
  photos: ['sklep.stokrotka.pl'],
  list,
  page: {
    of: ({ id, url }) => (askAt.has(id) ? url : null),
    headers: ({ id }) => fetchedAt(askAt.get(id)!).headers,
    read
  },
  // What only one of the last shops has is seen every eighth week.
  keptDays: 60
}
