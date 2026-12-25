/**
 * What Lewiatan sells under its own brands, as its own site shows it (lewiatan.pl). On 25 December 2026 there were 18 shelves of food
 * with some 420 things, none of them longer than the one page of 72 that it gives. There is no price on it, no barcode and nothing on what is in
 * a thing, so all this only stands beside what Wolt has from its shops (together.ts).
 */
import { normaliseText } from '@baseline/shared'
import { textOf } from '../labels'
import type { Ask, Tile } from '../tiles'
import { isNoFood, pieceOf } from './in-words'
import { thingsOn } from './shelf-by-shelf'

const SITE = 'https://lewiatan.pl'

// ---- the shelves --------------------------------------------------------------------------------

/** On the shelf for the grill there is coal, and there are paper plates. */
const NO_FOOD = /alkohol|higien|przemysłow|wyposażeni|chemia|kosmetyk|grillowe|zwierząt|tytoni/i
/** On the one of what is on sale besides, for a while, things of every kind stand together. */
const THINGS = /klej|packa na|papier|zapalark|bateri|żarów|znicz|świec|worki|foli[ae]/i

/** The menu next to every list has the brands first, and then the shelves. Only these have a title. */
const LINK = /<a href="(\/produkty\/[^"]+)" class="[^"]*"( title="[^"]*")?\s*>([\s\S]*?)<\/a>/g
function menuOn(html: string) {
  const links = [...pieceOf(html, /<nav class="nav-side[^"]*">/, '</nav>').matchAll(LINK)].map(([, address, title, name]) => ({ address: address!, name: textOf(name!), isShelf: title !== undefined }))
  return { shelves: links.filter(({ isShelf, name }) => isShelf && !NO_FOOD.test(name)), brands: links.filter(({ isShelf }) => !isShelf).map(({ name }) => name) }
}

// ---- what stands on them ------------------------------------------------------------------------

const OF_THE_CHAIN = 'Lewiatan'
const inWords = (text: string): string => ` ${normaliseText(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
/** The site calls all of this "Produkty marki Lewiatan". A word with a capital letter, as in "Kawa mielona KIMBO", may be a brand of somebody else. */
const brandIn = (name: string, brands: readonly string[]): string | null =>
  [...brands, OF_THE_CHAIN].find((brand) => inWords(name).includes(inWords(brand))) ?? (/\s\p{Lu}/u.test(name) ? null : OF_THE_CHAIN)

function tileOf(html: string, shelf: string, brands: readonly string[]): Tile | null {
  const id = /data-basket-id="(\d+)"/.exec(html)?.[1]
  const name = textOf(pieceOf(html, /<h3 class="product-list-item-title">/, '<span'))
  const url = /<a href="(\/produkty\/[^"]+)"/.exec(html)?.[1]
  if (!id || !name || !url || THINGS.test(name) || isNoFood(name)) return null
  const photo = /data-image="(\/[^"]+)"/.exec(html)?.[1]
  return {
    id: `lewiatan-${id}`,
    name,
    brand: brandIn(name, brands),
    url: SITE + url,
    photo: photo ? SITE + photo : null,
    path: [shelf],
    size: textOf(pieceOf(html, /<span class="product-list-item-param">/, '</span>')) || null
  }
}

/** Without a price. Its numbers are not those of Wolt. */
export async function lewiatanOwn(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const { shelves, brands } = menuOn(await ask(`${SITE}/produkty`))
  const tiles = new Map<string, Tile>()
  for (const { address, name } of shelves) {
    const found = await thingsOn(ask, {
      addressOf: (page) => `${SITE}${address}?items_per_page=72&page=${page - 1}`,
      mark: '<nav class="nav-side',
      read: (html) => ({
        things: html.split('<div class="product-list-item ').slice(1).map((thing) => tileOf(thing, name, brands)),
        last: Math.max(0, ...[...html.matchAll(/items_per_page=72&(?:amp;)?page=(\d+)/g)].map(([, page]) => Number(page))) + 1
      })
    })
    for (const tile of found) if (tile && !tiles.has(tile.id)) tiles.set(tile.id, tile)
    tell(`lewiatan.pl, ${name}: ${found.length} products`)
  }
  if (tiles.size === 0) throw new Error('lewiatan.pl has no food on its shelves')
  return [...tiles.values()]
}
