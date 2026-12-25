/** Stand-ins for the sites of the shops that are read from their lists (src/products/chains). What they say is made up, in the shape they had on 2026-12-25. */
import { asked, askedInPieces, replaceSites } from '../../src/http/asking'
import { type ListedShop, type Taken, type Tile, takenFrom } from '../../src/products/tiles'
import { leafletSites } from './leaflets'

export const TODAY = '2026-12-25'

type Sites = Parameters<typeof leafletSites>[0]

/** What a shop lists when its site answers so, and what it was asked for. Only its own hosts can be asked, as in lists.ts. */
export async function listedBy(shop: ListedShop, sites: Sites): Promise<{ tiles: Tile[], asked: string[] }> {
  const site = leafletSites(sites)
  replaceSites(site)
  try {
    const ask = Object.assign(asked(shop.hosts), { inPieces: askedInPieces(shop.hosts) })
    return { tiles: [...(await shop.list(ask, () => undefined))], asked: site.asked }
  } finally {
    replaceSites(null)
  }
}

/** The product the app makes of a tile. */
export const factsOf = (tile: Tile | undefined): Taken['facts'] | undefined => (tile && takenFrom(tile, TODAY)?.facts)

export const refusal = () => new Response('', { status: 403 })

/** A page of a shop made with Next.js: what a person reads there is in what its scripts carry, in pieces that break anywhere. */
export function carriedPage(carried: string): string {
  const pieces = carried.match(/[\s\S]{1,400}/g) ?? []
  return `<!DOCTYPE html><html><body>${pieces.map((piece) => `<script>self.__next_f.push([1,${JSON.stringify(piece)}])</script>`).join('')}</body></html>`
}
