/**
 * Bolt Market: small shops without customers, from which Bolt brings what one orders. The app of Bolt asks for their shelves,
 * and then for what stands on one, and the same answers come to anybody without a key. A thing has a number that is the same
 * in all of them, a name, a price, what a kilogram of it costs and a photograph, but no barcode and not a word of what is in it.
 *
 * Seen on 25 December 2026. The shop in the middle of Warsaw showed 1979 foods on 27 shelves. Asked faster than every five
 * seconds, Bolt soon says that it is too much.
 */
import { normaliseText } from '@baseline/shared'
import { sizeIn } from '../kinds'
import { again } from '../patience'
import type { Ask, ListedShop, Tile } from '../tiles'
import { inShops } from './delivered'

const HOST = 'deliveryuser.live.boltsvc.net'
/** Who asks. The place is the middle of Warsaw, as it wants one. */
const ASKING = 'delivery_lat=52.2297&delivery_lng=21.0122&deviceId=grocery-list&deviceType=web&device_name=grocery-list&device_os_version=1.0&language=pl-PL&version=1.0'

interface Shelf {
  type: 'menu' | 'category'
  id: number
  parent_id: number | null
  name?: { value: string }
}

interface Dish {
  type: 'dish'
  id: number
  parent_id: number
  /** The same in every shop. */
  product_id: string
  name: { value: string }
  /** In złoty; of a piece, whatever is for sale. */
  price: { value: number, original_value?: number | null }
  images?: { menu_item_list_v1?: { aspect_ratio_map: { original?: Record<string, string> } } } | null
}

interface Answer {
  code: number
  message: string
  data?: { items: Record<string, Shelf | Dish> }
}

/** Shelves without food. "Uratuj nas" has things on their last day, cheaper and under other numbers, that stand elsewhere as well. */
const NO_FOOD = /^(?:uratuj nas|srodki czystosci|drogeria|zwierzeta|dom$|zabawki)/
/** Those that say for whom or for when it is. The same things stand on others too. */
const OF_ALL_KINDS = /^(?:brainer|bio i|wege|dla aktywnych|kuchnie swiata|zdrowie)/
/** Narrower ones: food for small children stands next to nappies, and vitamins next to bars. */
const NO_FOOD_THERE = /^(?:pieluchy|pielegnacja|akcesoria|zabawki|zdrowie|ciaza|produkty pierwszej|leki|witaminy|suplementy|srodki)/

/** "🍞 Piekarnia" */
const called = ({ name }: Shelf): string => name?.value.replace(/^[^\p{L}\d]+/u, '').trim() ?? ''
const isAbout = (words: RegExp, name: string | undefined): boolean => words.test(normaliseText(name ?? ''))

async function shelfOf(ask: Ask, question: string): Promise<(Shelf | Dish)[]> {
  const { code, message, data } = JSON.parse(await again(ask, `https://${HOST}/deliveryClient/public/${question}&${ASKING}`)) as Answer
  // What goes wrong there is told in an answer like any other.
  if (code !== 0 || !data) throw new Error(`Bolt: ${message}`)
  return Object.values(data.items)
}

function tileOf({ product_id, name, price, images }: Dish, path: string[], provider: number, shop: string): Tile {
  const said = name.value.replace(/\s+/g, ' ').trim()
  return {
    id: product_id,
    name: said,
    size: sizeIn(said),
    url: `https://food.bolt.eu/pl-pl/325-warsaw/p/${provider}/`,
    photo: images?.menu_item_list_v1?.aspect_ratio_map.original?.['3x'] || null,
    path,
    priceGr: Math.round(price.value * 100),
    ...(price.original_value && price.original_value > price.value && { regularPriceGr: Math.round(price.original_value * 100) }),
    ...(isAbout(/^dziecko/, path[0]) && { forChildren: true }),
    shop,
    listedBy: 'bolt'
  }
}

async function tilesIn(ask: Ask, provider: number, shop: string): Promise<Tile[]> {
  const menu = await shelfOf(ask, `getMenuCategories?provider_id=${provider}`)
  const root = menu.find(({ type }) => type === 'menu')
  const shelves = menu.filter((one): one is Shelf => one.type === 'category' && one.parent_id === root?.id && !isAbout(NO_FOOD, called(one)))
  const tiles: Tile[] = []
  for (const shelf of shelves.toSorted((a, b) => Number(isAbout(OF_ALL_KINDS, called(a))) - Number(isAbout(OF_ALL_KINDS, called(b))))) {
    const items = await shelfOf(ask, `getMenuDishes?provider_id=${provider}&category_id=${shelf.id}`)
    const narrower = new Map(items.flatMap((one) => (one.type === 'category' && one.id !== shelf.id ? [[one.id, called(one)]] : [])))
    for (const one of items) {
      if (one.type !== 'dish') continue
      const within = narrower.get(one.parent_id)
      if (!isAbout(NO_FOOD_THERE, within)) tiles.push(tileOf(one, [called(shelf), ...(within ? [within] : [])], provider, shop))
    }
  }
  return tiles
}

export const boltMarket: ListedShop = {
  chain: 'Bolt Market',
  hosts: [HOST],
  photos: ['images.bolt.eu'],
  pace: 5,
  list: (ask, tell) => inShops([41_744], (provider) => tilesIn(ask, provider, 'Warszawa, Śródmieście'), tell)
}
