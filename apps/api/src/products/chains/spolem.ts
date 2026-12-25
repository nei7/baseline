/**
 * Społem. Every cooperative of that name has shops, a range and prices of its own, and a few of them sell online. Three answered a
 * program on 25 December 2026 and had their prices next to the things: Warsaw, where it is one shop, the Hale Banacha, with 6,000 things
 * to eat and drink, Kielce with 7,100 and Białystok with 2,400. What more than one of them sells is not put together
 * here: the app does that itself, by the barcode or by the same words and size.
 */
import { plain } from '../../leaflets/sources'
import { textOf } from '../labels'
import type { ListedShop, PageSays } from '../tiles'
import { insideOf, pieceOf, tablesIn } from './in-words'
import { type TownShop, tilesOf } from './spar-and-spolem'
import { readBialystok, tilesOfBialystok } from './spolem-bialystok'
import { readKielce, tilesOfKielce } from './spolem-kielce'

const WARSAW: TownShop = { site: 'https://www.espolem.pl/halebanacha', shop: 'Warszawa, Hale Banacha', mark: 'banacha-' }

/** The page shows what is in a thing in any order. The product its script gets has the same with a number at each, and by these it comes out of an object. */
function readWarsaw(html: string): PageSays | null {
  const product = /<product-view-content[^>]*?:product="([^"]*)"/.exec(html)?.[1]
  if (product === undefined) return null
  const { barcode, properties } = JSON.parse(plain(product)) as { barcode: string | null, properties: { Składniki?: Record<string, string> } }
  const things = Object.values(properties.Składniki ?? {}).map((thing) => textOf(thing.replace(/<[^>]*>/g, '')).replace(/[\s,;]+$/, ''))
  const list = things.filter((thing) => thing !== '').join(', ')
  return { barcode, ...insideOf({ list: list || null, rest: tablesIn(pieceOf(html, /<div class="product-view-overview">/, '</section>')) }) }
}

export const spolem: ListedShop = {
  chain: 'Społem',
  hosts: ['www.espolem.pl', 'sklep.spolemkielce.pl', 'esklep.spolembialystok.pl'],
  // The first of them sends to the second.
  photos: ['espolem.pl', 'www.espolem.pl', 'sklep.spolemkielce.pl', 'esklep.spolembialystok.pl'],
  list: async (ask, tell) => [...(await tilesOf(ask, tell, WARSAW)), ...(await tilesOfKielce(ask, tell)), ...(await tilesOfBialystok(ask, tell))],
  page: {
    of: ({ url }) => url,
    read: (html, { id }) => (id.startsWith('kielce-') ? readKielce(html) : id.startsWith('bialystok-') ? readBialystok(html) : readWarsaw(html))
  }
}
