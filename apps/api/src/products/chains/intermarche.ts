/**
 * Intermarché. Its shops take orders at zakupy.intermarche.pl, each of them with a range and prices of its own, and the site
 * answered a program like anybody else on 25 December 2026. Two shops near Poznań are read: Luboń had 9,100 foods, and Swarzędz
 * 2,200 more that Luboń has not. What both have is taken from Luboń. The numbers of things are the same in both, and
 * mostly they are the barcode.
 *
 * There are 36 products to a page, which takes 510 questions, and a page is 5 MB of script and pictures of arrows (300 kB as it
 * comes). What stands on it says the shelf, the brand and the price of a thing. The page of a thing has its ingredients as well,
 * and its values, but those are not always of 100 g (isOf100).
 */
import { unlessGone } from '../../http/asking'
import { plain } from '../../leaflets/sources'
import type { ShopValues } from '../facts'
import { sizeIn } from '../kinds'
import { textOf } from '../labels'
import { readMakerPage } from '../maker-pages'
import { again } from '../patience'
import type { Ask, ListedShop, PageSays, Tile } from '../tiles'

const SITE = 'https://zakupy.intermarche.pl'

/** Its shops by their place in an address, the one whose word counts first. */
const SHOPS = [{ slug: '14-lubon', shop: 'Luboń' }, { slug: '71-swarzedz', shop: 'Swarzędz' }] as const

// ---- shelves ------------------------------------------------------------------------------------

/** The widest shelves with nothing but food. Drinks and food for children stand next to wine and nappies, so theirs are one further down. */
const FOOD = /^(?:nabial|owoce-i-warzywa|pieczywo|wedliny|ryby|dania-gotowe|mrozonki|spozywcze)[^/]*$|^napoje-i-alkohole\/(?!alkohole)[^/]+$|^matka-i-dziecko\/zywnosc[^/]*$/
/** What stands among food all the same: flowers, cups, baskets with presents. */
const NO_FOOD = /Alkohole >|> Kwiaty|> Akcesoria|> Kosze okolicznościowe|> [Ss]uplementy/
/** Sweeteners come as tablets, too. */
const NOT_EATEN = /suplement\w* diety|^(?!.*słodzik).*\d ?tablet|tabletki musuj|mata bambusowa|pałeczki \d+ par/i
const FOR_CHILDREN = /^Matka i dziecko|po \d+\.? miesi/i

/** The shelves in the menu of every page of a shop. */
const shelvesIn = (html: string, slug: string): string[] => [...new Set([...html.matchAll(new RegExp(`href="${SITE}/${slug}/([a-z0-9/-]+)\\.html"`, 'g'))].map(([, shelf]) => shelf!))].filter((shelf) => FOOD.test(shelf))

/** What the site notes down of a thing on every page it stands on. */
interface Item {
  /** Its barcode, one of eight digits with zeros in front, or a number of the chain. */
  item_id: string
  item_name: string
  brand?: string
  /** "Butelka 1 l", but also "Torebka 2 g" of a box with twenty. */
  package?: string | null
  /** "kg", or a number. */
  unit?: string
  item_category?: string
  item_category2?: string
  item_category3?: string
  item_category4?: string
}
const NOTE = /data-ga4-item="([^"]*)"/
const noted = (note: string): Item => JSON.parse(plain(note)) as Item
const pathOf = (item: Item): string[] => [item.item_category, item.item_category2, item.item_category3, item.item_category4].flatMap((shelf) => shelf?.trim() || [])

/** A photograph is 240 pixels wide on a shelf. The page of a thing shows the same one at 580, and that differs only in the name of the size. */
const [ON_A_SHELF, ON_ITS_PAGE] = ['f9e9f9ce1aca9ea659f99b39ea31316f', '5fd38e3da7a576d3547d574f789a1680']

/** One of eight digits has five zeros in front, and is a number of the chain itself when it begins with 0 or 2. Those of thirteen that are its own are known by their 2 (makersBarcode). */
const barcodeIn = (number: string): string | null => (/^0{5}/.test(number) ? (/^0{5}([13-9]\d{7})$/.exec(number)?.[1] ?? null) : number)

/** "Jabłko krajowe, produkt wagowy", "Limonka, produkt sztukowy" */
const HOW_IT_IS_SOLD = /[\s,(–-]*produkt (?:wagowy|sztukowy).*$/i
/** What stands in the place of a brand and is none: "_", or what kind of meat it is, which the name begins with as well: "Mięso wołowe Szponder wołowy". */
const NO_BRAND = /^(?:\P{L}*|mięso .*)$/iu
function named(name: string, brand = ''): Pick<Tile, 'name' | 'brand'> {
  const said = brand.trim()
  if (!NO_BRAND.test(said)) return { name, brand: said }
  return { name: name.startsWith(`${said} `) ? name.slice(said.length + 1) : name, brand: null }
}

const inGrosze = (zloty: number): number | null => (Number.isFinite(zloty) ? Math.round(zloty * 100) : null)

function tileOf(html: string, shop: string): Tile | null {
  const note = /^[^"]*/.exec(html)![0]
  const find = (words: RegExp): string | undefined => words.exec(html)?.[1]
  const [url, title] = [find(/href="([^"]+)"\s+class="product photo/), find(/class="product-item-link[^>]*>([\s\S]*?)<\/a>/)]
  const item = noted(note)
  if (!url || !title || !item.item_id) return null
  const path = pathOf(item)
  const name = textOf(title)
  if (NO_FOOD.test(`${path.join(' > ')} >`) || NOT_EATEN.test(name)) return null
  const priceOf = (type: string): number => Number(find(new RegExp(`data-price-amount="([\\d.]+)"\\s+data-price-type="${type}"`)) ?? NaN)
  const [now, always] = [priceOf('finalPrice'), priceOf('oldPrice')]
  // Of what is weighed that is the price of 100 or 200 g, and the one of a kilogram stands next to it.
  const byWeight = item.unit === 'kg' || /produkt wagowy/i.test(name)
  const ofKilogram = Number(/formatPrice\(([\d.]+)\)[^/]*<\/div>\s*<div>\s*\/kg/.exec(html)?.[1] ?? NaN)
  const times = byWeight ? ofKilogram / now : 1
  const photo = find(/product-image-photo[\s\S]{0,300}?\ssrc="([^"?]+)/)
  return {
    id: item.item_id,
    ...named(name.replace(HOW_IT_IS_SOLD, ''), item.brand),
    url,
    photo: photo && !photo.includes('placeholder') ? photo : null,
    path,
    size: /produkt sztukowy/i.test(name) ? '1 szt.' : (sizeIn(name) ?? (item.package?.trim() || null)),
    byWeight,
    priceGr: inGrosze(now * times),
    regularPriceGr: inGrosze(always * times),
    barcode: barcodeIn(item.item_id),
    ...(FOR_CHILDREN.test([...path, name].join()) && { forChildren: true }),
    shop
  }
}

/** All that stands on a shelf, page by page. */
async function tilesOn(ask: Ask, { slug, shop }: (typeof SHOPS)[number], shelf: string): Promise<{ tiles: Tile[], seen: number }> {
  const tiles: Tile[] = []
  let seen = 0
  for (let page = 1, pages = 1; page <= pages; page++) {
    const html = await again(ask, `${SITE}/${slug}/${shelf}.html${page === 1 ? '' : `?p=${page}`}`)
    const things = html.split('data-ga4-item="').slice(1).filter((part) => part.includes('product-item-link'))
    // A shelf with nothing on it has the menu all the same.
    if (things.length === 0 && (page > 1 || shelvesIn(html, slug).length === 0)) throw new Error(`Intermarché ${shop} has nothing on page ${page} of ${shelf}`)
    seen += things.length
    // Words cut out of a page keep all of that page in memory, and 500 pages of 5 MB are more than fit there. Copies of them do not.
    tiles.push(...structuredClone(things.flatMap((part) => tileOf(part, shop) ?? [])))
    pages = Math.max(page, ...[...html.matchAll(/\.html\?p=(\d+)/g)].map(([, number]) => Number(number)))
  }
  return { tiles, seen }
}

async function list(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const byId = new Map<string, Tile>()
  for (const place of SHOPS) {
    const shelves = shelvesIn(await again(ask, `${SITE}/${place.slug}/spozywcze.html`), place.slug)
    let all = 0
    for (const shelf of shelves) {
      const { tiles, seen } = await tilesOn(ask, place, shelf)
      all += seen
      for (const tile of tiles) if (!byId.has(tile.id)) byId.set(tile.id, tile)
      tell(`${place.shop}: ${shelf}, ${byId.size} foods so far`)
    }
    if (all === 0) throw new Error(`Intermarché ${place.shop} has no food on its shelves`)
  }
  const tiles = [...byId.values()]
  // One is looked at, so that nobody asks for ten thousand that are not there once the size has another name.
  const larger = (photo: string): string => photo.replace(ON_A_SHELF, ON_ITS_PAGE)
  const photo = tiles.find((tile) => tile.photo?.includes(ON_A_SHELF))?.photo
  const isThere = photo ? (await ask(larger(photo)).catch(unlessGone)) !== '' : false
  return isThere ? tiles.map((tile) => (tile.photo ? { ...tile, photo: larger(tile.photo) } : tile)) : tiles
}

// ---- the page of a product ----------------------------------------------------------------------

/** What it says of its product, by the name of each part. */
function partsOf(html: string): Map<string, string> {
  const starts = [...html.matchAll(/<section[^>]*id="product\.([a-z.]+)"/g)]
  return new Map(starts.map(({ 1: name = '', index }, at) => [name, html.slice(index, starts[at + 1]?.index ?? html.indexOf('</section>', index))]))
}

const ROWS: [keyof ShopValues, RegExp][] = [
  ['kcal', /energetyczna/],
  ['proteinG', /^Białko/],
  ['fatG', /^Tłuszcz/],
  ['satFatG', /nasycone/],
  ['carbsG', /^Węglowodany/],
  ['sugarsG', /cukry/],
  ['fiberG', /^Błonnik/],
  ['saltG', /^Sól/]
]

type Values = Record<keyof ShopValues, number | null>
/** The last number in each row, as kilojoules stand before kilocalories: "1550.000 / 366.000", "2,4g"; "-" for what nobody knows. */
function rowsIn(table: string): Values {
  const rows = [...table.matchAll(/([^<>]+)<span class="value">([^<]*)<\/span>/g)].map(([, label = '', value = '']) => [label.trim(), value.match(/\d+(?:[.,]\d+)?/g)?.at(-1)] as const)
  return Object.fromEntries(ROWS.map(([row, words]) => {
    const number = rows.find(([label]) => words.test(label))?.[1]
    return [row, number === undefined ? null : Number(number.replace(',', '.'))]
  })) as Values
}

/** What 100 g of has at least 50 g of protein, fat and carbohydrates. */
const DRY = /Słodycze|Słone przekąski|> (?:Desery|Ciasto) w proszku|Produkty sypkie|> Płatki|Pieczywo chrupkie|Batony i kanapki|> Bakalie, ziarna/
/** What 100 ml of has 16 g of them at most. */
const SOFT = /^Napoje i alkohole > Napoje/
const [LEAST_DRY, MOST_SOFT] = [50, 16]
/** "Liczba użyć: 5", "Ilość porcji", "1 porcja = 25 g" */
const PORTIONS = /porcj|liczba użyć/i

/**
 * Whether a table is of 100 g. All of them say so, but some are of a bar, a can or a bowl of soup. On 25 December 2026 other
 * shops had values under the same barcode for 2,300 of 4,200 tables. Those the shop types in itself have no units, and 3 in
 * 100 were off by one factor in all rows. Those of its suppliers have units, and that was so with 31 in 100: with 77 of those
 * that have more to say under the table, 18 of the others on a page that speaks of portions, and 6 of the rest. Some of these 6
 * cannot be true of such a thing, as 33 g of nutrients in a wafer. Of what is left 88 in 100 were as elsewhere, and 4 off by
 * one factor: nearly all of these are drinks and ice cream made by another recipe, mostly with less sugar.
 */
function isOf100(table: string, page: string, path: string, { proteinG, fatG, carbsG }: Values): boolean {
  if (/kcal\s*<\/span>/.test(table) && (table.includes('Dodatkowe informacje żywieniowe') || PORTIONS.test(page))) return false
  const nutrients = (proteinG ?? 0) + (fatG ?? 0) + (carbsG ?? 0)
  return !(DRY.test(path) && nutrients < LEAST_DRY) && !(SOFT.test(path) && nutrients > MOST_SOFT)
}

function read(html: string): PageSays | null {
  const [note, title] = [NOTE.exec(html)?.[1], /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)?.[1]]
  const parts = partsOf(html)
  if (!note || !title || parts.size === 0) return null
  parts.delete('manufacturer.information')
  const list = /<span class="font-normal mb-4">\s*Składniki\s*<\/span>([\s\S]*?)<\/div>/.exec(parts.get('composition') ?? '')?.[1] ?? ''
  const [facts] = readMakerPage(`<body><h1>${title}</h1><main>${list}</main></body>`, { ingredients: /<main>([\s\S]*)<\/main>/ })
  const table = parts.get('nutritional') ?? ''
  const values = rowsIn(table)
  const isSure = values.kcal !== null && isOf100(table, textOf([...parts.values()].join(' ')), pathOf(noted(note)).join(' > '), values)
  return structuredClone({ ingredients: facts?.ingredients ?? null, per100: isSure ? values : null })
}

export const intermarche: ListedShop = {
  chain: 'Intermarché',
  hosts: ['zakupy.intermarche.pl'],
  photos: ['zakupy.intermarche.pl'],
  list,
  page: { of: ({ url }) => url, read }
}
