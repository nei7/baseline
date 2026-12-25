/**
 * Carrefour, Auchan and Żabka at Pyszne.pl, which delivers from their shops. The page of a shop there takes all of its range
 * from two files that lie open on the net: one has the shelves with the numbers of what stands on them, the other the things,
 * with a name, a price, a photograph, a size and a barcode. What a thing is made of neither says, nor what is on offer, and
 * no thing has a page of its own.
 *
 * Seen on 25 December 2026. Carrefour has 133 shops there and Auchan 99, and their prices are the same everywhere: all but 187
 * of a million of Carrefour, all but 5204 of 860 thousand of Auchan. In what they have the shops differ. Of all the food in
 * the 133 the first one here has 77 in 100, the first two 86, ten 95, twenty 97 and all forty 99. The first shop of Auchan has
 * 99 in 100, and with the other two 99.8. That is without two shops, in Racibórz and in Zielona Góra, which have their things
 * without barcodes and under other names. Of Żabka it is the shops that only deliver, 28 of them: one has 99.7 in 100 of what
 * four had, and as only six prices in ten are the same in another town, it is the only one.
 */
import { barcodeOf } from '@baseline/shared'
import { sizeIn } from '../kinds'
import { again } from '../patience'
import type { Ask, ListedShop, Tile } from '../tiles'
import { inShops, numberFor } from './delivered'

const FILES = 'https://globalmenucdn.eu-central-1.production.jet-external.com'

interface Shelf {
  Id: string
  Name: string
  /** The shelf it is a part of. */
  ParentIds?: string[]
  ItemIds?: string[]
}

interface Measure {
  Value: number
  Unit: string
}

interface Item {
  Id: string
  Name: string
  /** Carrefour begins it with the brand. */
  Description?: string
  ImageSources?: { Path: string }[]
  Variations: {
    /** In złoty. */
    BasePrice: number
    Gtin?: string
    InitialProductInformation?: { NetWeight?: Measure, NetVolume?: Measure, ABV?: { Value: number } }
  }[]
}

// ---- the shelves --------------------------------------------------------------------------------

const NO_FOOD = /drogeri|kosmety|pielęgn|higien|apteczk|chemia|pranie|czystości|zwierz|papierniczy|kwiaty|zabawk|pieluch|suplement|empiku|sfd|^dom(?: |$)|^dla domu|^ogród|^rtv|^sport|> (?:dla (?:kobiet|mężczyzn)|lód |świąteczne podarunki)/i
const ALCOHOL = /^(?:piwa|wina|alkohole)(?!.*bezalkoholowe)|żubra|heinekena/i
/** What is eaten at Christmas, given away or chosen by somebody stands here a second time, next to the shelf that says what it is. */
const CHOSEN = /^(?:świąteczn|na prezent|prezenty|produkty tygodnia|marki auchan|diety|top hity|dobre odżywianie|włącz zabawę|kultowe klasyki)/i
const FOR_CHILDREN = /^(?:żywność dla dzieci|dla dzieci|dla dziecka)/i

/** The shelves every thing stands on, each from the widest. */
function placesIn(shelves: readonly Shelf[]): Map<string, string[][]> {
  const byId = new Map(shelves.map((shelf) => [shelf.Id, shelf]))
  const pathOf = ({ Id, Name, ParentIds: [parent] = [] }: Shelf): string[] => {
    const wider = parent === undefined || parent === Id ? undefined : byId.get(parent)
    return [...(wider ? pathOf(wider) : []), Name.trim()]
  }
  const places = new Map<string, string[][]>()
  for (const shelf of byId.values()) {
    const path = pathOf(shelf)
    for (const id of shelf.ItemIds ?? []) places.set(id, [...(places.get(id) ?? []), path])
  }
  return places
}

/** The shelf that says what a thing is. null where it stands on none with food. */
function placeAmong(paths: readonly string[][]): string[] | null {
  const food = paths.filter((path) => !NO_FOOD.test(path.join(' > ')) && !ALCOHOL.test(path.join(' > ')))
  return food.find(([widest = '']) => !CHOSEN.test(widest)) ?? food[0] ?? null
}

// ---- the things ---------------------------------------------------------------------------------

/** Żabka lists the names of its shelves among the things, for a grosz each. */
const LEAST_PRICE = 0.1
/** Drinks of Carrefour without alcohol have "100" there, so only Żabka is believed. What it calls free of it has half a percent at most. */
const MOST_ALCOHOL = 0.5

/** "Marchew ważona, waga od 0,5 kg", "na wagę ok. 500g": the price is for so much of it. */
const WEIGHED = /[\s,]*(?:waga od|na wagę(?: ok\.)?)\s*(\d+(?:[.,]\d+)?)\s*(k?g)$/i
function costOf(name: string, price: number): Pick<Tile, 'priceGr' | 'byWeight'> {
  const [, count, unit = ''] = WEIGHED.exec(name) ?? []
  if (count === undefined) return { priceGr: Math.round(price * 100) }
  return { priceGr: Math.round((price * 100) / (Number(count.replace(',', '.')) / (unit.toLowerCase() === 'kg' ? 1 : 1000))), byWeight: true }
}

type Named = Pick<Tile, 'name' | 'brand' | 'size'>

/** "Hortex               Źródło potasu", which the name begins with as well. */
function leading(name: string, description = ''): Named {
  const [, brand = null] = /^\s*(\S(?:.{0,48}?\S)?)\s{2,}/.exec(description) ?? []
  return { name: name.replace(WEIGHED, ''), brand: brand && name.toLowerCase().startsWith(brand.toLowerCase()) ? brand : null }
}

/** "Hortex - Jagody leśne - 280g", "Warzywa Auchan - Ziemniaki - na wagę ok. 1kg", and "Woda szt - 1.2l" without a brand. */
function inThree(name: string): Named {
  const parts = name.split(' - ').map((part) => part.replace(/^[\s–-]+|[\s–-]+$/g, ''))
  if (parts.length === 1) return { name }
  const size = parts.pop()!
  return { brand: parts.length > 1 ? parts.shift()!.replace(/^(?:owoce|warzywa) (?=auchan)/i, '') : null, name: parts.join(' - '), size }
}

interface AtPyszne {
  chain: string
  shops: readonly string[]
  /** Where the prices are of one shop. */
  shop?: string
  /** How it says the brand. */
  named?: (name: string, description?: string) => Named
  /** Whether it says rightly how strong a drink is. */
  saysAlcohol?: true
}

/** A code that begins with zeros has lost them there: that of Twinings has eleven digits. */
const inFull = (code: string): string => (/^\d{9,11}$/.test(code) ? code.padStart(13, '0') : code)

function tileOf(item: Item, path: string[], shop: string, { named = (name) => ({ name }), shop: place, saysAlcohol }: AtPyszne): Tile | null {
  const { Name, Description, ImageSources: [image] = [], Variations: [variation] } = item
  if (!variation || variation.BasePrice < LEAST_PRICE) return null
  const { BasePrice, Gtin, InitialProductInformation: { NetWeight, NetVolume, ABV } = {} } = variation
  if (saysAlcohol && (ABV?.Value ?? 0) > MOST_ALCOHOL) return null
  const net = NetWeight ?? NetVolume
  const whole = Name.replace(/\s+/g, ' ').trim()
  const said = named(whole, Description)
  const barcode = Gtin ? inFull(Gtin) : null
  const tile = { ...said, size: said.size ?? (net ? `${net.Value} ${net.Unit}` : sizeIn(whole)), ...costOf(whole, BasePrice), barcode }
  return {
    ...tile,
    // What the shop weighs has a number of the chain in the place of a barcode, the same in all of its shops.
    id: barcode === null ? numberFor(tile) : (barcodeOf(barcode) ?? barcode),
    url: `https://www.pyszne.pl/menu/${shop}`,
    // Where its size should stand; without one it comes as it is.
    photo: image?.Path.replace('{transformations}/', '') ?? null,
    path,
    ...(FOR_CHILDREN.test(path[0]!) && { forChildren: true }),
    ...(place && { shop: place }),
    listedBy: 'pyszne'
  }
}

async function tilesIn(ask: Ask, shop: string, chain: AtPyszne): Promise<Tile[]> {
  const { Menus } = JSON.parse(await again(ask, `${FILES}/${shop}_pl_manifest.json`)) as { Menus: { Categories: Shelf[] }[] }
  const { Items } = JSON.parse(await again(ask, `${FILES}/${shop}_pl_items.json`)) as { Items: Item[] }
  const places = placesIn(Menus.flatMap(({ Categories }) => Categories))
  return Items.flatMap((item) => {
    const path = placeAmong(places.get(item.Id) ?? [])
    return (path && tileOf(item, path, shop, chain)) ?? []
  })
}

const listed = (chain: AtPyszne): ListedShop => ({
  chain: chain.chain,
  hosts: [new URL(FILES).hostname],
  photos: ['just-eat-prod-eu-res.cloudinary.com'],
  list: (ask, tell) => inShops(chain.shops, (shop) => tilesIn(ask, shop, chain), tell)
})

/** Those that add the most to the ones before them, in this order. */
const SHOPS_OF_CARREFOUR = `
  warszawa-jana-pawla-ii wroclaw-aleja-hallera torun al-jerozolimskie mickiewicza-ostrowiec-swietokrzyski schuberta rozdzienskiego sobieskiego
  warszawa-glebocka kalisz-poznanska zakopianska-krakow byslawska-byslawska medweckiego-krakow szczecin-wiosenna gorzow-wielkopolski kolumny
  wroclaw-legnicka warszawa-woloska geodetow aleja-bohaterow-warszawy jana-pawla-ii-bydgoszcz warszawa-pulawska targowa warszawa-swiatowida-18
  warszawska-sochaczew nowodabrowska warszawa-swiatowida lubin-paderewskiego minsk-mazowiecki-warszawska sarni-stok wroclaw-czekoladowa parkowa-chorzow
  zabrze kozielska-kedzierzyn-kozle pleszewska-poznan drogowcow palucka warszawa-powsinska grudziadz-konarskiego wysockiego
`

export const carrefour = listed({ chain: 'Carrefour', shops: SHOPS_OF_CARREFOUR.trim().split(/\s+/).map((shop) => `carrefour-${shop}`), named: leading })
export const auchan = listed({ chain: 'Auchan', shops: ['auchan-warszawa-ursynow', 'auchan-walbrzych', 'auchan-szczecin-galaxy'], named: inThree })
export const zabka = listed({ chain: 'Żabka', shops: ['zabka-jush-ursus-warszawa-sosnkowskiego'], shop: 'Warszawa, Ursus', saysAlcohol: true })
