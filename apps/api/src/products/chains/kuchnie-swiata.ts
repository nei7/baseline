/**
 * Kuchnie Świata (sklep.kuchnieswiata.com.pl), food from all over the world, in a shop made with IdoSell. On 25 December 2026 the
 * 111 shelves of its catalogue had 217 pages of 20 or 30 things. A wide shelf has all that stands on the narrow ones below it, and
 * now and then a thing of its own, so all of them are read. Most names end with the brand, behind the size. Which words are the brand
 * only the page of a thing says, with its barcode, what is in it and the values, each in a field of its own.
 */
import { squeezed } from '../../nutrition/product-catalog'
import type { ProductFacts } from '../facts'
import { treeOf } from '../html'
import { sizeIn } from '../kinds'
import { textOf } from '../labels'
import type { ListedShop, PageSays, Tile } from '../tiles'
import { boxOf, groszeIn, insideOf, isNoFood, pieceOf, tableOf, typedIn } from './in-words'
import { type Place, shelvesIn, thingsOn } from './shelf-by-shelf'

const SITE = 'https://sklep.kuchnieswiata.com.pl'

// ---- the shelves --------------------------------------------------------------------------------

const NO_FOOD = /^akcesoria/i
/** They say something else than what a thing is, and most of what is there stands on one of its kind as well. */
const VAGUE = /bezglutenowe|gastronomii|^zdrowa|^zestawy/i

/** The catalogue is a part of the menu that every page has. A list in it begins with a way back, and ends with "+ Pokaż wszystkie". */
function shelvesOf(html: string): Place[] {
  const menu = treeOf(pieceOf(html, /<ul class="navbar-subnav">/, '</nav>'))
  return shelvesIn(menu)
    .filter(({ address, path }) => address.startsWith('/pol_m_KATALOG') && !path.at(-1)!.startsWith('+') && !NO_FOOD.test(path[0]!))
    .toSorted((a, b) => Number(VAGUE.test(a.path[0]!)) - Number(VAGUE.test(b.path[0]!)) || b.path.length - a.path.length)
}

// ---- what stands on them ------------------------------------------------------------------------

/** What has to go soon costs less. */
const GOES_SOON = /\s*termin przydatności.*$/iu

function tileOf(html: string, path: string[]): Tile | null {
  const id = /data-product_id="(\d+)"/.exec(html)?.[1]
  const [, url, title] = /<a class="product__name" href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(html) ?? []
  if (!id || !url || !title) return null
  const written = textOf(title)
  if (isNoFood(written)) return null
  const named = written.replace(GOES_SOON, '')
  const [now, always] = [/<strong class="price --main[^"]*">/, /<span class="price --max[^"]*">[\s\S]*?<del>/].map((mark) => groszeIn(pieceOf(html, mark, '</')))
  const photo = /<source [^>]*type="image\/jpeg" srcset="([^"]+)"/.exec(html)?.[1] ?? /<img\s[^>]*src="([^"]+)"/.exec(html)?.[1]
  return {
    id,
    ...boxOf(named, sizeIn(named)),
    url,
    photo: photo ? new URL(photo, SITE).href : null,
    path,
    priceGr: (named === written ? now : always && now) ?? null,
    ...(always && { regularPriceGr: always })
  }
}

// ---- what is in them ----------------------------------------------------------------------------

/** "Kuchnie Świata S. A.", "Healthy Boy Brand", "Asian Home Gourmet (AHG)" */
const OF_A_COMPANY = /\s*(?:\(.*\)|S\. ?A\.|S\.r\.l\.?|Co\.|(?:Co\. )?Ltd\.?|Company|Brand)\s*$/i
/** "Krabstiki mrożone 250g Epic", which the page has under the company that sells it. "397g LKK" is no more than the letters of the brand. */
const BEHIND_THE_SIZE = /\d ?(?:kg|g|ml|[lL]) (\p{L}*\p{Ll}[^\d,(]*?)(?: EKO)?$/u

function brandOf(name: string, said: string): string | null {
  const brand = said.replace(OF_A_COMPANY, '')
  if (squeezed(name).includes(squeezed(brand))) return brand || null
  return BEHIND_THE_SIZE.exec(name)?.[1] ?? brand
}

const ROWS = [['Tłuszcz', 'tluszcz'], ['w tym kwasy nasycone', 'tnasycone'], ['Węglowodany', 'weglowodany'], ['w tym cukry', 'cukry'], ['Błonnik', 'blonnik'], ['Białko', 'bialko'], ['Sól', 'sol']] as const

function read(html: string, { name }: ProductFacts): PageSays | null {
  if (!html.includes('id="projector_form"')) return null
  const field = (id: string) => pieceOf(html, new RegExp(`<span id=['"]${id}['"]>`), '</span>')
  const values = tableOf([['', field('wartosci-ilosc') || '100 g'], ['Wartość energetyczna', `${field('energia2')} kcal`], ...ROWS.map(([row, id]) => [row, field(id)])])
  return {
    brand: brandOf(name, textOf(/"brand":\s*\{\s*"@type":\s*"Brand",\s*"name":\s*"([^"]*)"/.exec(html)?.[1] ?? '')),
    barcode: /"code_producer":\s*"(\d+)"/.exec(html)?.[1] ?? null,
    ...insideOf({ list: typedIn(`<p>Składniki:</p>${field('sklad')}`).list, rest: values }, { per100: true })
  }
}

export const kuchnieSwiata: ListedShop = {
  chain: 'Kuchnie Świata',
  hosts: ['sklep.kuchnieswiata.com.pl'],
  photos: ['sklep.kuchnieswiata.com.pl'],
  async list(ask, tell) {
    const tiles = new Map<string, Tile>()
    for (const { address, path } of shelvesOf(await ask(`${SITE}/`))) {
      const found = await thingsOn(ask, {
        addressOf: (page) => `${SITE}${address}${page > 1 ? `?counter=${page - 1}` : ''}`,
        mark: '<section id="search"',
        read(html) {
          // A shelf with one page does not count what is on it.
          const [, all = 0, onAPage = 1] = /data-total="(\d+)"[^>]* data-portions="(\d+)"/.exec(html) ?? []
          return { things: html.split('<div class="product col-').slice(1).map((thing) => tileOf(thing, path)), last: Math.ceil(Number(all) / Number(onAPage)) }
        }
      })
      for (const tile of found) if (tile && !tiles.has(tile.id)) tiles.set(tile.id, tile)
      tell(`Kuchnie Świata, ${path.join(' > ')}: ${found.length} products`)
    }
    if (tiles.size === 0) throw new Error('Kuchnie Świata has nothing on its shelves')
    return tiles.values()
  },
  page: { of: ({ url }) => url, read }
}
