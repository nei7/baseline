/**
 * Społem in Kielce (sklep.spolemkielce.pl), a shop made with WooCommerce. On 25 December 2026 it had 63 shelves one beside
 * another, those of food and of beer with 394 pages of 24 things, the most it gives but for a whole shelf at once. A name ends
 * with who has made the thing, and has "kg" in it where the price is that of a kilogram. What is in a thing, and its
 * barcode, only its page says, in words that people have typed.
 */
import { textIn, treeOf } from '../html'
import { sizeIn } from '../kinds'
import { textOf } from '../labels'
import type { Ask, PageSays, Tile } from '../tiles'
import { groszeIn, insideOf, isNoFood, pieceOf, typedIn } from './in-words'
import { thingsOn } from './shelf-by-shelf'

const SITE = 'https://sklep.spolemkielce.pl'

// ---- the shelves --------------------------------------------------------------------------------

const LINK = /<a\s[^>]*href="https:\/\/sklep\.spolemkielce\.pl\/kategoria-produktu\/([\w-]+)\/"[^>]*>([\s\S]*?)<\/a>/g
/** By their addresses. The first page of the shop leaves two of them out that stand next to every list. */
function learnShelves(html: string, names: Map<string, string>): void {
  // The first link to a shelf has its name, another may say "see more".
  for (const [, shelf, name] of html.matchAll(LINK)) if (!names.has(shelf!)) names.set(shelf!, textIn(treeOf(name!)))
}

const NO_FOOD = /alkohol|wino|agd|kuchenne|szkoln|chemia|higiena|kosmetyk|karma|odzież|odżywk|prezent|dla domu|znicz/i
/** Beer with and without alcohol stands together. */
const BEER = /piwo/i
const WITHOUT_ALCOHOL = /bezalkohol|(?<![\d,.])0(?:[.,][05])? ?%/i
const isFood = (name: string, shelves: readonly string[]): boolean =>
  !shelves.some((shelf) => NO_FOOD.test(shelf)) && (!shelves.some((shelf) => BEER.test(shelf)) || WITHOUT_ALCOHOL.test(name)) && !isNoFood(name)

/** Shelves of several kinds, and those that say who has made a thing, when it is eaten or that it is new. Most of what stands there stands on one of its kind as well. */
const VAGUE = [/cukier, mąka|zdrowa/i, /święta|nowości|najlepiej|bez |marka|lokalnych|wielopaki/i]
const vagueness = (shelf: string): number => 1 + VAGUE.findIndex((words) => words.test(shelf))

// ---- what stands on them ------------------------------------------------------------------------

/** "Filet z kurczaka kg", "Szynka z beczki kg JBB Bałdyga" */
const FOR_A_KILOGRAM = /(?<!\d)\skg\.?(?=\s|$)/i
/** "Chałwa waniliowa luz": the pages of all sixteen that say no more than this have the price of a kilogram. */
const LOOSE = /(?<!\p{L})luz(?!\p{L})/iu

/** The classes of a tile name all its shelves. */
function tileOf(html: string, names: ReadonlyMap<string, string>): Tile | null {
  const classes = html.slice(0, html.indexOf('"'))
  const id = /post-(\d+)/.exec(classes)?.[1]
  const [, url, title] = /<h2><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(html) ?? []
  if (!id || !url || !title) return null
  const name = textOf(title)
  const shelves = [...classes.matchAll(/product_cat-([\w-]+)/g)].map(([, shelf]) => names.get(shelf!) ?? shelf!)
  if (!isFood(name, shelves)) return null
  const price = pieceOf(html, /<span class="price">/, '</li>')
  const [now, always] = [groszeIn(pieceOf(price, /<ins\b/, '</ins>') || price), groszeIn(pieceOf(price, /<del\b/, '</del>'))]
  // "39,27 zł / kg"
  const each = textOf(pieceOf(html, /<div class="whole_unit_price_archive">/, '</div>'))
  const photos = [...(/srcset="([^"]*)"/.exec(html)?.[1] ?? '').matchAll(/(\S+) (\d+)w/g)].toSorted((a, b) => Number(b[2]) - Number(a[2]))
  return {
    id: `kielce-${id}`,
    name,
    url,
    photo: photos[0]?.[1] ?? /<img\s[^>]*src="([^"]+)"/.exec(html)?.[1] ?? null,
    path: shelves.toSorted((a, b) => vagueness(a) - vagueness(b)).slice(0, 1),
    size: sizeIn(name),
    byWeight: FOR_A_KILOGRAM.test(name) || (sizeIn(name) === null && (LOOSE.test(name) || (each.endsWith('kg') && groszeIn(each) === now))),
    priceGr: now,
    ...(always !== null && { regularPriceGr: always }),
    ...(shelves.some((shelf) => /dzieci/i.test(shelf)) && { forChildren: true }),
    shop: 'Kielce'
  }
}

export async function tilesOfKielce(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const names = new Map<string, string>()
  learnShelves(await ask(`${SITE}/`), names)
  const tiles = new Map<string, Tile>()
  // Those that only the lists name join the others while these are read.
  for (const [shelf, name] of names) {
    if (NO_FOOD.test(name)) continue
    const found = await thingsOn(ask, {
      addressOf: (page) => `${SITE}/kategoria-produktu/${shelf}/${page > 1 ? `page/${page}/` : ''}?products-per-page=24`,
      mark: 'class="product-categories"',
      read(html, page) {
        learnShelves(html, names)
        const things = html.slice(html.indexOf('<ul class="products')).split('<li class="entry ').slice(1)
        return { things: things.map((thing) => tileOf(thing, names)), last: html.includes(`/kategoria-produktu/${shelf}/page/${page + 1}/`) ? page + 1 : page }
      }
    })
    for (const tile of found) if (tile) tiles.set(tile.id, tile)
    tell(`Kielce, ${name}: ${found.length} products`)
  }
  if (tiles.size === 0) throw new Error('Społem in Kielce has no food on its shelves')
  return [...tiles.values()]
}

// ---- what is in them ----------------------------------------------------------------------------

/** The description, and rows as "Skład", "Wartości odżywcze (w 100g produktu)" and "Waga". Either may have the list. */
export function readKielce(html: string): PageSays | null {
  if (!html.includes('product_title')) return null
  const rows = [...html.matchAll(/product-attributes-item__label"[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map(([, label, value]) => [textOf(label!), value!] as const)
  const barcode = textIn(treeOf(rows.find(([label]) => label === 'Kod kreskowy')?.[1] ?? ''))
  const typed = `${pieceOf(html, /id="tab-description"[^>]*>/, '<div class="woocommerce-Tabs-panel')}${rows.map(([label, value]) => `<p>${label}:</p>${value}`).join('')}`
  return { barcode: barcode || null, ...insideOf(typedIn(typed), { per100: true }) }
}
