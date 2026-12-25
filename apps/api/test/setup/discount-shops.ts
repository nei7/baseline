/** Stand-ins for the sites of Aldi, Netto and Kaufland (src/products/chains). What is on them is made up, in the shape they had on 2026-12-25. */
import { asked, askedInPieces, replaceSites } from '../../src/http/asking'
import { type ListedShop, type Taken, type Tile, takenFrom } from '../../src/products/tiles'
import { leafletSites } from './leaflets'

/** What a shop lists when these are its pages, and the addresses it was asked for. As in lists.ts, only its own hosts can be. */
export async function readFrom(shop: ListedShop, pages: Parameters<typeof leafletSites>[0]): Promise<{ tiles: Tile[], asked: string[] }> {
  const site = leafletSites(pages)
  replaceSites(site)
  try {
    const tiles = await shop.list(Object.assign(asked(shop.hosts), { inPieces: askedInPieces(shop.hosts) }), () => undefined)
    return { tiles: [...tiles], asked: site.asked }
  } finally {
    replaceSites(null)
  }
}

/** What the app makes of a tile on the day the sites were looked at. */
export const factsOf = (tile: Tile | undefined): Taken['facts'] | undefined => (tile && takenFrom(tile, '2026-12-25')?.facts)

export const refusal = () => new Response('', { status: 403 })
