/**
 * Stand-ins for the sites of the chains, in the shape they had on 2026-12-20, for the API tests
 * and the end-to-end server. The leaflets are made up.
 */

/** The smallest PNG there is. What is "printed" on it, the stand-in for the model knows. */
export const PICTURE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

type Answer = string | Buffer | (() => Response)

/** Answers with what stands at an address, and 404 for the rest. */
export function leafletSites(sites: Record<string, Answer>) {
  const asked: string[] = []
  const stand: typeof fetch = async (input) => {
    const url = String(input)
    asked.push(url)
    const answer = sites[url]
    if (answer === undefined) return new Response('not here', { status: 404 })
    return typeof answer === 'function' ? answer() : new Response(typeof answer === 'string' ? answer : new Uint8Array(answer))
  }
  return { fetch: stand, pauseMs: 0, asked }
}

/** Nuxt writes its data as one flat list, with places in that list in place of values. */
function flat(value: unknown): string {
  const list: unknown[] = []
  const put = (item: unknown): number => {
    const at = list.push(null) - 1
    if (Array.isArray(item)) list[at] = item.map(put)
    else if (typeof item === 'object' && item !== null) list[at] = Object.fromEntries(Object.entries(item).map(([key, inner]) => [key, put(inner)]))
    else list[at] = item
    return at
  }
  put(value)
  return JSON.stringify(list)
}

/** What Dino says is on a page: the name, the barcode and the place, in percent of the page. */
export interface DinoSpot {
  name: string
  ean: string
  x: number
  y: number
}

export interface DinoLeaflet {
  id: number
  name: string
  from: string
  to: string
  pages: string[]
  type?: string
  /** By the name of the page. */
  spots?: Record<string, DinoSpot[]>
}

export const DINO = 'https://marketdino.pl/gazetki/lista/standard'
export const dinoPage = (name: string) => `https://api.marketdino.pl/media/pdf/promo_news_pages/${name}.webp`

export function dinoList(...leaflets: DinoLeaflet[]): string {
  const data = leaflets.map(({ id, name, from, to, pages, type = 'in_store', spots = {} }) => ({
    id,
    name,
    activeFrom: `${from} 00:00:00`,
    activeTo: `${to} 23:00:00`,
    promoNewsType: type,
    pages: pages.map((page) => ({
      file: { file: dinoPage(page) },
      isAlcohol: page.startsWith('alcohol'),
      hotspots: (spots[page] ?? []).map((spot) => ({ ean: spot.ean, product: { name: spot.name, price: '9.99' }, xPosition: spot.x, yPosition: spot.y, isAlcohol: false }))
    }))
  }))
  return `<html><script type="application/json" id="__NUXT_DATA__">${flat({ data })}</script></html>`
}
