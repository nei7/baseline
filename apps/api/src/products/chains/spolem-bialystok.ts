/**
 * Społem in Białystok (esklep.spolembialystok.pl), a shop made with PrestaShop. On 25 December 2026 its 76 shelves of food had 361
 * pages of 16 things, the one number it gives. A wide shelf has most of what stands on those below it once more, but not all, and
 * a few things of its own, so all of them are read. Names are in capitals, and say what is weighed.
 * The barcode is on the lists, and in the description on the page of a product what is in it.
 */
import { barcodeOf } from '@baseline/shared'
import { plain } from '../../leaflets/sources'
import { type Element, attributeOf, textIn, treeOf } from '../html'
import { sizeIn } from '../kinds'
import { textOf } from '../labels'
import type { Ask, PageSays, Tile } from '../tiles'
import { groszeIn, insideOf, isNoFood, pieceOf, typedIn } from './in-words'
import { thingsOn } from './shelf-by-shelf'

const SITE = 'https://esklep.spolembialystok.pl'

// ---- the shelves --------------------------------------------------------------------------------

const NO_FOOD = /karma|zwierz|chemia|czystości|higiena|kosmetyk|(?<!bez)alkohol|wino|wódk|piwo(?! bezalkohol)|papiernicz/i
const FOR_CHILDREN = /dla dzieci/i
/** Most of what stands there stands on a shelf of its kind as well. */
const HEALTHY = /^zdrowa/i

interface Shelf {
  address: string
  path: string[]
}

/** From the menu, which every page has: lists one in another. The narrow shelves come before the wide ones. */
function shelvesIn(menu: Element, above: readonly string[] = []): Shelf[] {
  return menu.children.flatMap((item) => {
    if (typeof item === 'string' || item.tag !== 'li') return []
    const [link, below] = ['a', 'ul'].map((tag) => item.children.find((child): child is Element => typeof child !== 'string' && child.tag === tag))
    if (!link) return []
    const path = [...above, textIn(link)]
    return [...(below ? shelvesIn(below, path) : []), { address: attributeOf(link, 'href')!, path }]
  })
}

/** Where a thing stands on several, the first of them is its path: one of its kind before a healthy one, and a narrow one before a wide one. */
function shelvesOf(html: string): Shelf[] {
  const menu = treeOf(pieceOf(html, /<ul class="tree dhtml">/, '</div>'))
  return shelvesIn(menu)
    .filter(({ path }) => !NO_FOOD.test(path[0]!))
    .toSorted((a, b) => Number(HEALTHY.test(a.path[0]!)) - Number(HEALTHY.test(b.path[0]!)) || b.path.length - a.path.length)
}

// ---- what stands on them ------------------------------------------------------------------------

/** What is weighed. The price is that of 100 g, also where the name says "(KG)": apples for 0.36 zł, and a smoked eel for 12. */
const WEIGHED = /\s*\((?:kg|100 ?g)\)/i
/** "CHLEB Z ŻURAWINĄ LUZ", "TORT ŚMIETANOWY (NA WAGĘ)": how much of it the price is for stands nowhere. */
const OF_ANY_WEIGHT = /(?<!\p{L})(?:luz|na wagę)(?!\p{L})/iu
/** How many come in a box: "JOGURT SKYR JAGODA 150G/12 PIĄTNICA" */
const IN_A_BOX = /(?<=[\p{L}%.]) ?\/ ?\d{1,3}(?=\s|$)/gu

/** "Marka" is whoever sells it to the shop, as often a wholesaler as not. It is a brand where the name says so too. */
function brandIn(name: string, said: string): string | null {
  const words = new Set(name.split(/[^\p{L}\d]+/u))
  return said !== '' && said.split(/[^\p{L}\d]+/u).every((word) => word === '' || words.has(word)) ? said : null
}

function tileOf(html: string, path: string[]): Tile | null {
  const id = /data-id-product="(\d+)"/.exec(html)?.[1]
  const [, url, title] = /<h3 class="h3 product-title"><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(html) ?? []
  if (!id || !url || !title) return null
  const name = textOf(title)
  if (isNoFood(name)) return null
  const isWeighed = WEIGHED.test(name)
  const [always, now] = [/<span class="regular-price"/, /<span class="price"/].map((mark) => {
    const price = groszeIn(pieceOf(html, mark, '</span>'))
    return !isWeighed && OF_ANY_WEIGHT.test(name) ? null : price && isWeighed ? price * 10 : price
  })
  return {
    id: `bialystok-${id}`,
    name: name.replace(WEIGHED, '').replace(IN_A_BOX, ''),
    brand: brandIn(name, textOf(pieceOf(html, /<p class="pl_manufacturer">\s*Marka:/, '</p>')).replace(/[\s/]+$/, '')),
    url,
    photo: /data-full-size-image-url\s*=\s*"([^"]+)"/.exec(html)?.[1] ?? null,
    path,
    size: sizeIn(name),
    byWeight: isWeighed,
    priceGr: now ?? null,
    ...(always && { regularPriceGr: always }),
    // What the shop weighs or makes itself has a short number of its own there.
    barcode: barcodeOf(textOf(pieceOf(html, /<p class="pl_reference">\s*Indeks:/, '</strong>'))),
    shop: 'Białystok'
  }
}

export async function tilesOfBialystok(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const shelves = shelvesOf(await ask(`${SITE}/`))
  const tiles = new Map<string, Tile>()
  for (const { address, path } of shelves) {
    const found = await thingsOn(ask, {
      addressOf: (page) => (page === 1 ? address : `${address}?page=${page}`),
      mark: '<ul class="tree dhtml">',
      read: (html) => ({
        things: html.split('<article class="product-miniature').slice(1).map((thing) => tileOf(thing, path)),
        last: Math.max(1, ...[...html.matchAll(/\?page=(\d+)"/g)].map(([, page]) => Number(page)))
      })
    })
    for (const tile of found) if (tile) tiles.set(tile.id, { ...(tiles.get(tile.id) ?? tile), ...(FOR_CHILDREN.test(path[0]!) && { forChildren: true }) })
    tell(`Białystok, ${path.join(' > ')}: ${found.length} products`)
  }
  if (tiles.size === 0) throw new Error('Społem in Białystok has no food on its shelves')
  return [...tiles.values()]
}

// ---- what is in them ----------------------------------------------------------------------------

/** The page has the whole product, as the program of the shop knows it, in one attribute. */
export function readBialystok(html: string): PageSays | null {
  const product = /data-product="([^"]*)"/.exec(html)?.[1]
  if (product === undefined) return null
  const { description } = JSON.parse(plain(product)) as { description: string | null }
  return insideOf(typedIn(description ?? ''), { per100: true })
}
