/**
 * Bee.pl, an online shop with healthy food that sends it in parcels. Its lists have 28 products a page, each with the
 * barcode, the brand and the whole path of its shelf, so a week costs some 185 questions. What a product is made of is
 * on its own page. Of two prices next to today's one is what the maker would like it to cost, and the other the lowest of
 * 30 days: neither is what it costs without an offer, and nobody says how long today's stays.
 */
import { unlessGone } from '../../http/asking'
import { plain } from '../../leaflets/sources'
import { textOf } from '../labels'
import { readMakerPage } from '../maker-pages'
import type { Ask, ListedShop, Tile } from '../tiles'

const SITE = 'https://www.bee.pl'

// ---- the shelves --------------------------------------------------------------------------------

/** Those of food, as the menu calls them. Of 408 on the two for children 135 stood nowhere else on 2026-12-25. */
const SHELVES = new Set(['Produkty spożywcze i Delikatesy', 'Woda, napoje, soki', 'Napoje roślinne', 'Żywienie dziecka', 'Mleka modyfikowane i produkty na bazie mleka'])

const LINK = /<a\s[^>]*?href="(?:https:\/\/www\.bee\.pl)?(\/\d+-[^"?#]+)"[^>]*>([\s\S]*?)<\/a>/g

/** By their addresses, as "/9000-produkty-spozywcze-i-delikatesy". */
const shelvesOn = (html: string): Set<string> => new Set([...html.matchAll(LINK)].flatMap(([, address, text]) => (SHELVES.has(textOf(text!)) ? [address!] : [])))

// ---- what stands on them ------------------------------------------------------------------------

const TILE = /(<a\s+class="product_img_link[^>]*>)\s*<img\s+src="([^"]*)"/g
const inTile = (link: string, name: string): string => plain(new RegExp(`\\s${name}="([^"]*)"`).exec(link)?.[1] ?? '').trim()

/** "Rodzynki sułtanki 1 kg Bio" */
const SIZE_THEN_BIO = /\s(\d+(?:[.,]\d+)?(?:\s?[x×]\s?\d+(?:[.,]\d+)?)*\s?(?:kg|g|ml|l|szt\.|sasz\.))\s+Bio$/iu

const isFood = (name: string, path: string[]): boolean => !path[0]?.startsWith('Suplementy') && !/suplement diety/i.test(name)

function tileOf(link: string, photo: string): Tile | null {
  const name = inTile(link, 'data-name').replace(SIZE_THEN_BIO, ' Bio $1')
  const path = inTile(link, 'data-category').split(' / ').map((part) => part.trim())
  if (!isFood(name, path)) return null
  return {
    id: inTile(link, 'data-id'),
    name,
    brand: inTile(link, 'data-brand'),
    url: SITE + inTile(link, 'href'),
    photo: photo.replace('/images/medium/', '/images/large/'),
    path,
    priceGr: Math.round(Number(inTile(link, 'data-price')) * 100),
    barcode: inTile(link, 'data-model'),
    ...(path[0] === 'Mama i dziecko' && { forChildren: true })
  }
}

/** All that stands on a shelf; nothing where the shelf is gone. */
async function productsOn(ask: Ask, address: string): Promise<Tile[]> {
  const number = /\d+/.exec(address)![0]
  const further = new RegExp(`href="${address}/page-(\\d+)"`, 'g')
  const tiles: Tile[] = []
  for (let [page, last] = [1, 1]; page <= last; page++) {
    const html = await (page === 1 ? ask(SITE + address).catch(unlessGone) : ask(`${SITE}${address}/page-${page}`))
    if (html === '') return []
    // Rows of other products stand above and below. One of the shelf says "cat_9000", or "cat_11247_11517" with the shelf above it.
    const own = [...html.matchAll(TILE)].filter(([, link]) => inTile(link!, 'data-list').split('_').at(-1) === number)
    if (own.length === 0) throw new Error(`${address} has no products on page ${page}`)
    // Words cut out of a page would hold on to all of it.
    tiles.push(...structuredClone(own.flatMap(([, link, photo]) => tileOf(link!, photo!) ?? [])))
    last = Math.max(1, ...[...html.matchAll(further)].map(([, at]) => Number(at)))
  }
  return tiles
}

// ---- what is in them ----------------------------------------------------------------------------

const tab = (name: string): RegExp => new RegExp(`id="tab_${name}">([\\s\\S]*?)<h2 class="accordion-heading`)
const INGREDIENTS = tab('skladniki')
const VALUES = tab('wartosci_odzywcze')

/** The page as it was meant: the first letter of a list may stand before a mark, as in "M<span>ąka", and one table in ten says "571/2371 Kcal/Kj", some "Weglowodany". */
const asMeant = (html: string): string =>
  html
    .replace(/(?<!\p{L})(\p{Lu})((?:<span[^>]*>)+)(?=\p{Ll})/gu, '$2$1')
    .replace(/(\d[\d.,]*)\s?\/\s?(\d[\d.,]*)\s?(kcal|kJ)\s?\/\s?(kJ|kcal)/gi, '$1 $3 / $2 $4')
    .replace(/(?<!\p{L})w[eę]?gl?owodan/giu, 'węglowodan')

export const bee: ListedShop = {
  chain: 'Bee.pl',
  hosts: ['www.bee.pl'],
  photos: ['cf-bee.statiki.pl'],
  async list(ask, tell) {
    const tiles = new Map<string, Tile>()
    for (const address of shelvesOn(await ask(`${SITE}/`))) {
      const found = await productsOn(ask, address)
      for (const tile of found) tiles.set(tile.id, tile)
      tell(`${found.length} on ${address}`)
    }
    if (tiles.size === 0) throw new Error('Bee.pl lists no food')
    return tiles.values()
  },
  page: {
    of: ({ url }) => url,
    read(html) {
      // Some of the tables do not say that they are of 100 g. One of a portion says so.
      const isOf100 = !/porcj/i.test(VALUES.exec(html)?.[1] ?? '')
      const [said] = readMakerPage(asMeant(html), { ingredients: INGREDIENTS, values: VALUES, ...(isOf100 && { per100: true }) })
      return said ? { ingredients: said.ingredients, per100: said.per100 } : null
    }
  }
}
