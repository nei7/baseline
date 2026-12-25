/**
 * Organic Market (organic24.pl), food from organic farms. On 25 December 2026 its 14 shelves of food had 129 pages of 50 things,
 * the one number it gives, and each thing there names the narrow shelf it belongs to. A name begins with the brand in capitals,
 * and has the size, and marks that only the shop needs, in brackets. Who has made a thing, its barcode and what is in it stand on
 * its own page, the last in a description that somebody has typed.
 */
import { squeezed } from '../../nutrition/product-catalog'
import { textIn, treeOf } from '../html'
import { sizeIn } from '../kinds'
import { textOf } from '../labels'
import type { Ask, ListedShop, PageSays, Tile } from '../tiles'
import { boxOf, groszeIn, insideOf, isNoFood, isSupplement, pieceOf, typedIn } from './in-words'
import { shelvesIn, thingsOn } from './shelf-by-shelf'

const SITE = 'https://organic24.pl'

// ---- the shelves --------------------------------------------------------------------------------

const NO_FOOD = /suplement|odporność|drogeri|olejki|mydła|chusteczki|proszki|czystości|winnica|prezent|zabawk/i
/** Linseed, algae and shots of ginger, which stand among the supplements. */
const SUPERFOODS = /^superfoods$/i
const isFood = (path: readonly string[]): boolean => SUPERFOODS.test(path.at(-1)!) || !path.some((shelf) => NO_FOOD.test(shelf))
/** What stands there stands on a shelf of its kind as well. */
const MIXED = /świąteczn|diet/i
const FOR_CHILDREN = /dla dzieci/i

// ---- what stands on them ------------------------------------------------------------------------

/** Toys, by what their wood and their cotton are certified to be, hay for the table of Christmas Eve, and supplements that are not called so. */
const NOT_EATEN = /(?<!\p{L})(?:fsc|gots|sianko|health labs|propolis|collagen)(?!\p{L})/iu
/** "(280g)", "(24 x 1,5 g)", "(355 g/200 g)", "(ok.250 g)", "[30szt.]" */
const SIZES = /[([](?:ok\.? ?)?(\d[\d\s.,x/gkml]*(?:g|l|szt\.?))\s*[)\]]/gi
/** "(f)", "(PL)", "(zbiorcze)", "[na wagę]", "(dostępność: wt-pt)": how a thing is kept, sold and brought. */
const MARKS = /[([\]]\s*(?:\p{L}{1,2}|zbiorcze|na wagę|na zamówienie|produkt sezonowy|18\+|(?:dostępność|dostawa|sprzedaż)[^)\]]*)\s*[)\]]/giu
/** "BOGUTTI (WEEKESY) Kruche ciasteczka" */
const SERIES = /\((\p{Lu}[\p{Lu}. ]{3,})\)/gu
/** "ENGLISH TEA SHOP Herbata czarna", but of "POLSKA RÓŻA SHOT żurawina" the first two words. */
const BRAND = /^\p{Lu}[\p{Lu}\d&!'’.-]*(?: (?!SHOT )[\p{Lu}\d&!'’.][\p{Lu}\d&!'’.-]*){0,3}(?= (?:SHOT |(?:\([\p{Lu}. ]+\) )?\S*\p{Ll}))/u

function tileOf(html: string, path: (address: string, name: string) => string[]): Tile | null {
  const id = /^\d+/.exec(html)?.[0]
  const [, url, title] = /<p class="name">\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(html) ?? []
  const [, shelf, called] = /<p class="category">\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(html) ?? []
  if (!id || !url || !title || !shelf || !called) return null
  const on = path(shelf, textOf(called))
  const written = textOf(title).replace(/^[\s*%]+/, '')
  if (!isFood(on) || isNoFood(written) || isSupplement(written) || NOT_EATEN.test(written)) return null
  const named = written.replace(SIZES, ' ').replace(MARKS, ' ').replace(/ - ?(?=BIO(?!\p{L}))/iu, ' ').replace(/\s+/g, ' ').replace(/[\s,-]+$/, '')
  const { name, size } = boxOf(named, [...written.matchAll(SIZES)].at(-1)?.[1] ?? sizeIn(written))
  const [now, always] = [/<div class="price nowrap">/, /<div class="price old_price">/].map((mark) => groszeIn(pieceOf(html, mark, '</div>')))
  const photo = /<img\s[^>]*?src="(\/media\/products\/[^"]+)"/.exec(html)?.[1]
  return {
    id,
    name: name.replace(SERIES, '$1'),
    brand: BRAND.exec(name)?.[0] ?? null,
    url: SITE + url,
    photo: photo ? SITE + photo.replace('/small_', '/big_') : null,
    path: on,
    size,
    priceGr: now ?? null,
    ...(always && { regularPriceGr: always }),
    ...(on.some((name) => FOR_CHILDREN.test(name)) && { forChildren: true })
  }
}

async function list(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const menu = shelvesIn(treeOf(pieceOf(await ask(`${SITE}/`), /<ul class="nav navbar-nav horizontal-categories">/, '<ul class="mobileMenu')))
  const paths = new Map(menu.map(({ address, path }) => [address, path]))
  const shelves = menu.filter(({ path }) => path.length === 1 && isFood(path)).toSorted((a, b) => Number(MIXED.test(a.path[0]!)) - Number(MIXED.test(b.path[0]!)))
  const tiles = new Map<string, Tile>()
  for (const { address, path } of shelves) {
    const found = await thingsOn(ask, {
      addressOf: (page) => `${SITE}${address}${page > 1 ? `/${page}` : ''}`,
      mark: 'data-sk-pd-list-id=',
      read: (html) => ({
        // Some of the narrow shelves are not in the menu.
        things: html.split(/<div class="product(?: [^"]*)?"[^>]*? data-product-id="/).slice(1).map((thing) => tileOf(thing, (shelf, name) => paths.get(shelf) ?? [...path, name])),
        last: Math.max(1, ...[...html.matchAll(/<a href="\/category\/[\w-]+\/(\d+)"/g)].map(([, page]) => Number(page)))
      })
    })
    for (const tile of found) if (tile) tiles.set(tile.id, { ...(tiles.get(tile.id) ?? tile), ...((tile.forChildren || FOR_CHILDREN.test(path[0]!)) && { forChildren: true }) })
    tell(`Organic Market, ${path[0]}: ${found.length} products`)
  }
  if (tiles.size === 0) throw new Error('Organic Market has no food on its shelves')
  return [...tiles.values()]
}

// ---- what is in them ----------------------------------------------------------------------------

/** Under the maker stand also wholesalers and words as "WARZYWA I OWOCE BIO". It is a brand where the name says so too. */
function readOrganic(html: string, name: string): PageSays | null {
  if (!html.includes('id="productCard"')) return null
  const maker = textIn(treeOf(pieceOf(html, /<a href="\/manufacturer\/[^>]*class="producer_name"[^>]*>/, '</a>'))).replace(/ *(?:\(| - ).*$/, '')
  return {
    brand: maker !== '' && squeezed(name).includes(squeezed(maker)) ? maker : null,
    barcode: textIn(treeOf(pieceOf(html, /<span class="product_code"[^>]*>/, '</span>'))) || null,
    ...insideOf(typedIn(pieceOf(html, /id="product-tab-description-long"[^>]*>/, '<p id="producer-infromation"')), { per100: true })
  }
}

export const organic: ListedShop = {
  chain: 'Organic Market',
  hosts: ['organic24.pl'],
  photos: ['organic24.pl'],
  list,
  page: { of: ({ url }) => url, read: (html, { name }) => readOrganic(html, name) }
}
