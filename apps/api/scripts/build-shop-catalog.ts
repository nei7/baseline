/**
 * Builds data/shops-pl.json, the supermarkets and convenience stores of Poland, from answers of
 * the Overpass API to these two queries (https://overpass-api.de/api/interpreter):
 *
 *   [out:json][timeout:300];area["ISO3166-1"="PL"][admin_level=2]->.pl;nwr(area.pl)["shop"="supermarket"];out center tags;
 *   [out:json][timeout:300];area["ISO3166-1"="PL"][admin_level=2]->.pl;nwr(area.pl)["shop"="convenience"];out center tags;
 *
 * When the server is busy it refuses the second one. Ask for it in parts then, with a box after the
 * shop, such as (48.9,14.0,50.4,24.3), and a smaller [maxsize:268435456]. Any number of files will do.
 *
 *   pnpm --filter @baseline/api catalog:shops <supermarket.json> <convenience.json>
 *
 * The data are © OpenStreetMap contributors, under the Open Database License (ODbL) 1.0. The file
 * made here is a database derived from theirs and is under the same licence. The public server is
 * shared by everybody: download by hand, seldom, and never from the app.
 *
 * What is kept: the name, the brand, the address, the place and the opening hours. What is left
 * out: shops with neither a name nor a brand, those marked as closed, and the second of two entries
 * for one shop (a point and an outline).
 *
 * The result is committed. The server reads it into memory when somebody looks for a shop
 * (src/shops/catalog.ts).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { distanceM } from '../src/shops/distance'
import type { ShopFile, ShopRow } from '../src/shops/catalog'

interface Element {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number, lon: number }
  tags?: Record<string, string>
}
interface Answer {
  osm3s?: { timestamp_osm_base?: string }
  remark?: string
  elements: Element[]
}

/** Two entries of one brand closer than this are one shop. */
const SAME_SHOP_M = 40

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('Usage: pnpm --filter @baseline/api catalog:shops <supermarket.json> <convenience.json>')
  process.exit(1)
}

const clean = (text: string | undefined, max: number): string | null => {
  const words = (text ?? '').replace(/\s+/g, ' ').trim()
  return words === '' || words.length > max ? null : words
}

const answers = files.map((file) => {
  const answer = JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? '.', file), 'utf8')) as Answer
  // The server says so when it ran out of time or memory, and sends what it had until then.
  if (answer.remark) throw new Error(`${file} is not whole: ${answer.remark}`)
  return answer
})
const asOf = answers.map((answer) => answer.osm3s?.timestamp_osm_base?.slice(0, 10) ?? '').sort()[0]
if (!asOf) throw new Error('The files do not say what day they are from')

const rows: ShopRow[] = []
const left = { nameless: 0, closed: 0, twice: 0 }
/** Shops already taken, by brand and by a square of about a kilometre. */
const taken = new Map<string, { lat: number, lon: number }[]>()

for (const { type, id, lat = null, lon = null, center, tags = {} } of answers.flatMap((answer) => answer.elements).sort((a, b) => a.type.localeCompare(b.type) || a.id - b.id)) {
  const at = center ?? (lat !== null && lon !== null ? { lat, lon } : null)
  const brand = clean(tags.brand, 60)
  const name = clean(tags.name, 80) ?? brand
  if (!at || !name) {
    left.nameless++
    continue
  }
  if (tags.opening_hours === 'closed' || tags.opening_hours === 'off' || tags.abandoned === 'yes' || tags.disused === 'yes') {
    left.closed++
    continue
  }
  const chain = brand ?? name.slice(0, 60)
  const square = (dLat: number, dLon: number) => `${chain.toLowerCase()}|${Math.floor(at.lat * 100) + dLat}|${Math.floor(at.lon * 100) + dLon}`
  const near = [-1, 0, 1].flatMap((dLat) => [-1, 0, 1].flatMap((dLon) => taken.get(square(dLat, dLon)) ?? []))
  if (near.some((other) => distanceM(at, other) < SAME_SHOP_M)) {
    left.twice++
    continue
  }
  taken.set(square(0, 0), [...(taken.get(square(0, 0)) ?? []), at])

  const town = clean(tags['addr:city'] ?? tags['addr:place'], 60)
  const street = clean([tags['addr:street'] ?? (tags['addr:city'] ? tags['addr:place'] : undefined), tags['addr:housenumber']].filter(Boolean).join(' '), 80)
  rows.push([
    `${type}/${id}`,
    name,
    chain === name ? 0 : chain,
    tags.shop === 'supermarket' ? 's' : 'c',
    street,
    town,
    /^\d{2}-\d{3}$/.test(tags['addr:postcode'] ?? '') ? tags['addr:postcode']! : null,
    Number(at.lat.toFixed(5)),
    Number(at.lon.toFixed(5)),
    clean(tags.opening_hours, 160)
  ])
}

const file: Omit<ShopFile, 'shops'> = {
  meta: { source: 'OpenStreetMap', attribution: '© OpenStreetMap contributors', license: 'ODbL-1.0', url: 'https://www.openstreetmap.org/copyright', asOf }
}
const path = resolve(import.meta.dirname, '../data/shops-pl.json')
// A shop on a line, so that a later version of the file can be compared with this one.
writeFileSync(path, `${JSON.stringify(file).slice(0, -1)},"shops":[\n${rows.map((row) => JSON.stringify(row)).join(',\n')}\n]}\n`)
const share = (index: number) => `${Math.round((100 * rows.filter((row) => row[index] !== null).length) / rows.length)}%`
console.log(`${rows.length} shops as of ${asOf}; left out: ${JSON.stringify(left)}`)
console.log(`with a street or number: ${share(4)}, a town: ${share(5)}, a postcode: ${share(6)}, hours: ${share(9)}`)
