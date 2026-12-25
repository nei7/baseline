/**
 * What Lewiatan sells under its own brands, as its own site shows it (lewiatan.pl). On 25 December 2026 there were 18 shelves of food
 * with some 420 things, none of them longer than the one page of 72 that it gives. There is no price on it, no barcode and nothing on what is in
 * a thing, so all this only stands beside what Wolt has from its shops.
 */
import { normaliseText } from '@baseline/shared'
import { textOf } from '../labels'
import { patience } from '../patience'
import { type Ask, type ListedShop, type Tile, calledIn } from '../tiles'
import { sameWords } from '../words'
import { isNoFood, pieceOf } from './in-words'
import { thingsOn } from './shelf-by-shelf'
import { together } from './together'
import { lewiatan as delivered } from './wolt'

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
/** Before its numbers, which are not those of Wolt. */
const MARK = 'lewiatan-'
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
    id: MARK + id,
    name,
    brand: brandIn(name, brands),
    url: SITE + url,
    photo: photo ? SITE + photo : null,
    path: [shelf],
    size: textOf(pieceOf(html, /<span class="product-list-item-param">/, '</span>')) || null
  }
}

/** Without a price. */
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

// ---- next to what Wolt has ----------------------------------------------------------------------

/** They stand before a name in one place, and are left out in the other. */
const SAID_BESIDES = [OF_THE_CHAIN, 'Grand', 'Napój']

/**
 * Wolt has all of it as Lewiatan, with the brand behind that or without: "Lewiatan Kwasek Cytrynowy Ale Dobre" is "Kwasek cytrynowy Ale Dobre!"
 * here. So the brands do not count. Of 416 things 111 were found that way on 25 December 2026, and all of them were right.
 */
function withoutBrands(own: readonly Tile[]): (tile: Tile) => string | null {
  const besides = new Set([...own.flatMap(({ brand }) => brand ?? []), ...SAID_BESIDES].flatMap((words) => inWords(words).trim().split(' ')))
  return (tile) => {
    const called = calledIn(tile)
    const words = sameWords(called).split(' ')
    if (called.amount === null || !(tile.id.startsWith(MARK) || words.includes('lewiatan'))) return null
    const left = words.filter((word) => !besides.has(word))
    return left.length === 0 ? null : `${left.join(' ')} | ${called.amount} ${called.unit}`
  }
}

export const bothOfLewiatan = (delivered: readonly Tile[], own: readonly Tile[]): Tile[] => together(delivered, own, { inCommon: withoutBrands(own) })

export const lewiatan: ListedShop = {
  ...delivered,
  hosts: ['lewiatan.pl', ...delivered.hosts],
  photos: ['lewiatan.pl', ...delivered.photos],
  async list(ask, tell) {
    // It adds one thing to twenty. When its pages have changed the others need not wait for somebody to look at them, and what it had stays for a while.
    const own = await patience('Lewiatan')('its own site', () => lewiatanOwn(ask, tell))
    return bothOfLewiatan([...(await delivered.list(ask, tell))], own ?? [])
  }
}
