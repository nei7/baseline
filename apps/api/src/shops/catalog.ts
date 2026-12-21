/**
 * The shops of Poland: data/shops-pl.json, made by scripts/build-shop-catalog.ts. Unlike the other
 * catalogues it has no table. Nothing points at its rows (a shop somebody goes to is copied), and
 * writing fifty thousand of them at every start would cost more than it gives. It is read into
 * memory when the first person looks for a shop, and stays there.
 *
 * Where a person is never leaves this server, and is not kept here either.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { type LocalDate, type NearbyShop, type PlaceList, normaliseText } from '@baseline/shared'
import { type Point, distanceM } from './distance'

/** id, name, chain (0: the same as the name), kind, street and number, town, postcode, latitude, longitude, opening hours. */
export type ShopRow = [id: string, name: string, chain: string | 0, kind: 's' | 'c', street: string | null, town: string | null, postcode: string | null, lat: number, lon: number, hours: string | null]

export interface ShopFile {
  meta: { source: string, attribution: string, license: string, url: string, asOf: LocalDate }
  shops: ShopRow[]
}

export type CatalogShop = Omit<NearbyShop, 'distanceM'>

interface Entry {
  shop: CatalogShop
  street: string | null
  town: string | null
  postcode: string | null
  townWords: string[]
  streetWords: string[]
}

interface Catalog {
  asOf: LocalDate
  entries: Entry[]
  byId: Map<string, CatalogShop>
}

const wordsIn = (text: string | null): string[] => (text === null ? [] : normaliseText(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean))

function read({ meta, shops }: ShopFile): Catalog {
  const entries = shops.map(([sourceId, name, chain, kind, address, town, postcode, lat, lon, openingHours]): Entry => ({
    shop: { sourceId, name, chain: chain === 0 ? name : chain, kind: kind === 's' ? 'supermarket' : 'convenience', address: [address, town].filter(Boolean).join(', ') || null, lat, lon, openingHours },
    // "Projektowa 1" is on Projektowa.
    street: address?.replace(/\s+\d+\s?[a-z]?(?:\/\d+)?$/iu, '') || null,
    town,
    postcode,
    townWords: wordsIn(town),
    streetWords: wordsIn(address)
  }))
  return { asOf: meta.asOf, entries, byId: new Map(entries.map(({ shop }) => [shop.sourceId, shop])) }
}

let loaded: Catalog | null = null
const catalog = (): Catalog => (loaded ??= read(JSON.parse(readFileSync(resolve(import.meta.dirname, '../../data/shops-pl.json'), 'utf8')) as ShopFile))

/** Tests look for shops in a small file of their own. null: back to the real one. */
export function replaceShopCatalog(file: ShopFile | null): void {
  loaded = file && read(file)
}

export const shopOf = (sourceId: string): CatalogShop | undefined => catalog().byId.get(sourceId)

const MOST_OF_A_KIND = 60

/** Shops around a point, the nearest first. Each kind has its own limit: in a city centre the small ones alone would leave no room for a supermarket. */
export function shopsNear(at: Point, radiusM: number): { items: NearbyShop[], asOf: LocalDate } {
  const { entries, asOf } = catalog()
  // A degree of latitude is 111 km: most shops are out without any trigonometry.
  const reach = radiusM / 111_000
  const all = entries
    .filter(({ shop }) => Math.abs(shop.lat - at.lat) <= reach)
    .map(({ shop }) => ({ ...shop, distanceM: Math.round(distanceM(at, shop)) }))
    .filter((shop) => shop.distanceM <= radiusM)
    .sort((a, b) => a.distanceM - b.distanceM)
  const left = { supermarket: MOST_OF_A_KIND, convenience: MOST_OF_A_KIND }
  return { items: all.filter((shop) => left[shop.kind]-- > 0), asOf }
}

const MOST_PLACES = 8
/** Shops of one town name farther apart than this are in two towns of that name. */
const TOWN_M = 25_000
const NOT_A_NAME = new Set(['ul', 'ulica', 'al', 'aleja', 'os', 'osiedle', 'pl', 'plac'])

const middle = (values: number[]): number => values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)]!

/**
 * Places for what somebody typed: a town, a town with a street, or a postcode. There is no list of
 * places behind it, only the addresses of the shops, which is enough: a place without a shop has
 * nothing to show.
 */
export function placesFor(query: string): PlaceList['places'] {
  const postcode = /\b(\d{2}-\d{3})\b/.exec(query)?.[1] ?? null
  // The number of a house is not needed, and many shops have none.
  const words = wordsIn(query.replace(/\b\d{2}-\d{3}\b/g, ' ')).filter((word) => !/^\d/.test(word) && !NOT_A_NAME.has(word))
  if (words.length === 0 && postcode === null) return []

  const found = placesWith(words, postcode)
  if (found.length > 0 || postcode !== null) return found
  // Half of the shops have no address, so a street nobody wrote down is common. The town is a good second best.
  let town: string[] = []
  for (const { townWords } of catalog().entries) if (townWords.length > town.length && townWords.every((word) => words.includes(word))) town = townWords
  return town.length > 0 ? placesWith(town, null) : []
}

function placesWith(words: string[], postcode: string | null): PlaceList['places'] {
  const groups = new Map<string, { label: string, exact: boolean, towns: Entry[][] }>()
  for (const entry of catalog().entries) {
    if (entry.town === null || (postcode !== null && entry.postcode !== postcode)) continue
    const inTown = (word: string) => entry.townWords.some((part) => part.startsWith(word))
    const onStreet = (word: string) => entry.streetWords.some((part) => part.startsWith(word))
    if (!words.some(inTown) && postcode === null) continue
    if (!words.every((word) => inTown(word) || onStreet(word))) continue
    const label = words.length === 0 ? `${postcode} ${entry.town}` : words.every(inTown) || entry.street === null ? entry.town : `${entry.town}, ${entry.street}`
    const key = wordsIn(label).join(' ')
    const group = groups.get(key) ?? { label, exact: words.every((word) => entry.townWords.includes(word) || entry.streetWords.includes(word)), towns: [] }
    const town = group.towns.find(([first]) => distanceM(first!.shop, entry.shop) <= TOWN_M)
    if (town) town.push(entry)
    else group.towns.push([entry])
    groups.set(key, group)
  }

  // Somebody who typed the whole name of a town does not mean the ones that have it in theirs.
  const whole = groups.get(words.join(' '))
  return (whole ? [whole] : [...groups.values()])
    .flatMap(({ label, exact, towns }) =>
      towns.map((shops) => {
        const code = shops.find((shop) => shop.postcode !== null)?.postcode
        return {
          exact,
          count: shops.length,
          // Many towns share a name; the postcode tells them apart.
          label: towns.length > 1 && code && postcode === null ? `${label} (${code})` : label,
          lat: middle(shops.map(({ shop }) => shop.lat)),
          lon: middle(shops.map(({ shop }) => shop.lon))
        }
      })
    )
    .sort((a, b) => Number(b.exact) - Number(a.exact) || b.count - a.count || a.label.localeCompare(b.label, 'pl'))
    .slice(0, MOST_PLACES)
    .map(({ label, lat, lon }) => ({ label, lat, lon }))
}
