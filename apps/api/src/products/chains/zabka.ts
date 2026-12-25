/**
 * Żabka. What its shops sell is read at Pyszne.pl (pyszne.ts), which delivers from them. Its own site shows only what is its own:
 * its brands, the bread and the cakes it bakes, and its menu of hot food and drinks. Pyszne.pl has a part of this as well.
 *
 * On 25 December 2026 that was 262 things on 14 pages and in the 15 tabs of the menu. None has a page of its own, a number,
 * a barcode or a list of ingredients, and only what is on the menu has a price. Next to that often stands a lower one, for
 * whoever has a coupon or takes two pieces. The leaflet says what is on offer as a text for its pictures, and is not read here.
 */
import { normaliseText } from '@baseline/shared'
import { unlessGone } from '../../http/asking'
import { type Element, attributeOf, linesOf, textIn, treeOf, within } from '../html'
import { withKind } from '../kinds'
import { again, patience } from '../patience'
import type { Ask, ListedShop, Tile } from '../tiles'
import { zabka as delivered } from './pyszne'
import { together } from './together'

const SITE = 'https://www.zabka.pl'
const MENU = `${SITE}/zabka-menu/`
/** What the page of the menu itself asks for a tab. */
const TABS = `${SITE}/wp//wp-admin/admin-ajax.php`

// ---- a page -------------------------------------------------------------------------------------

const NOTHING = { children: [] }
const hasClass = (element: Element, name: RegExp): boolean => (attributeOf(element, 'class') ?? '').split(/\s+/).some((one) => name.test(one))
const partOf = (whole: Element, name: RegExp): Pick<Element, 'children'> => [...within(whole)].find((element) => hasClass(element, name)) ?? NOTHING
const tagIn = (whole: Element, name: string): Element | undefined => [...within(whole)].find(({ tag }) => tag === name)
/** The site leaves out quotes where it can: "data-filter=burgery". */
const valueOf = ({ attributes }: Element, name: string): string | null => new RegExp(`\\s${name}=["']?([\\w-]+)`).exec(attributes)?.[1] ?? null

/** The buttons above some cards, each for the things of one kind. */
const buttonsIn = (page: Element): Map<string, string> => new Map([...within(page)].flatMap((element) => {
  const kind = valueOf(element, 'data-filter')
  return kind === null ? [] : [[kind, textIn(element)] as const]
}))

// ---- a card -------------------------------------------------------------------------------------

/** The site has each photograph in many widths, up to 1920 pixels. The one that lies there only as it was made takes 34 MB. */
const WIDE_ENOUGH = 480
function photoOf(card: Element): string | null {
  const image = tagIn(card, 'img')
  const widths = image && (attributeOf(image, 'data-lazy-srcset') ?? attributeOf(image, 'srcset'))
  const all = [...(widths ?? '').matchAll(/(\S+) (\d+)w/g)].map(([, photo, width]) => ({ photo: photo!, width: Number(width) })).sort((one, other) => one.width - other.width)
  return (all.find(({ width }) => width >= WIDE_ENOUGH) ?? all.at(-1))?.photo ?? null
}

const inGrosze = (zloty: string, grosze: string): number | null => (/^\d+$/.test(zloty) ? Number(zloty) * 100 + Number(/^\d+/.exec(grosze)?.[0] ?? 0) : null)
/** "Aktywuj kupon w aplikacji", "Cena z Żappką", "Przy zakupie 2 szt." */
const CONDITION = /kupon|aplikacj|żappk|przy zakupie/i

/** Where the lower of two prices needs something, the other is what a thing costs whoever comes in. A star at the lower one means that, too. */
function pricesOf(card: Element): Pick<Tile, 'priceGr' | 'regularPriceGr'> {
  const read = (name: string): string => textIn(partOf(card, new RegExp(`__${name}$`)))
  const [now, always] = [inGrosze(read('text--main'), read('text--decimal')), inGrosze(read('base-main'), read('base-decimal'))]
  const labels = [...within(card)].filter((element) => hasClass(element, /^product-label__text$/)).map(textIn)
  return read('text--decimal').includes('*') || CONDITION.test(labels.join()) ? { priceGr: always } : { priceGr: now, regularPriceGr: always }
}

/** "45,66 zł/kg", "1 kg – 106,67 zł", "*dostępny w wybranych sklepach" */
const PRICES_AND_NOTES = /\d+(?:,\d+)?\s*zł\s*\/\s*(?:kg|l)|1\s*(?:kg|l)\s*[–-]\s*\d+(?:,\d+)?\s*zł|\sCO2|\*.*$/g
/** The first one counts: "zestaw: kawa na ciepło 200ml, różne rodzaje + kubek". */
const SIZE = /(\d+(?:[.,]\d+)?)\s?(kg|g|ml|l)(?!\p{L})/u
/** What the file of a photograph is called: "12025213_PANCAKES_BANANOWE_180G_MW_FRONT.png", "kawa-pink-400ml-v1.jpg". */
const SIZE_OF_FILE = /[_-](\d{2,3})[_-]?(g|ml)[_.-]/i
function sizeBy(words: RegExp, text: string | null | undefined): string | null {
  const [, count, unit] = words.exec(text ?? '') ?? []
  return unit === undefined ? null : `${count} ${unit.toLowerCase()}`
}

/** What a card does not say itself. Of its number this is the beginning (numbered). */
type Place = Pick<Tile, 'id' | 'url' | 'brand' | 'path'>

/** @param kind what the names of a brand leave out. */
function tileOf(card: Element, place: Place, kind = ''): Tile | null {
  const title = textIn(partOf(card, /__title$/))
  if (title === '') return null
  const beside = linesOf(partOf(card, /__(?:informations|grammage)$/)).map((line) => line.replace(PRICES_AND_NOTES, '')).join(';')
  const photo = photoOf(card)
  return {
    ...place,
    name: withKind(title, `${kind};${beside.replace(SIZE, '')}`),
    photo,
    size: sizeBy(SIZE, beside) ?? sizeBy(SIZE_OF_FILE, photo),
    ...pricesOf(card)
  }
}

/** All that stands on a page. One without anything has changed, and what it had is not gone. */
function tilesOn(page: Element, url: string, read: (card: Element) => Tile | null): Tile[] {
  const cards = [...within(page)].filter((element) => hasClass(element, /^(?:brand-product|pastry-item|product-item)$/))
  const tiles = cards.flatMap((card) => read(card) ?? [])
  if (tiles.length === 0) throw new Error(`Żabka shows nothing at ${url}`)
  return tiles
}

// ---- the pages ----------------------------------------------------------------------------------

/** What a brand makes, in the words of its page. The buttons there would mislead: "Bagietka" stands for sandwiches, "Makarony" for dinners. */
const MAKES: Record<string, string> = { 'good-mood': 'Słodycze i przekąski', szamamm: 'Dania gotowe', 'tomcio-paluch': 'Kanapki' }
/** "Foodini Energia" */
const KINDS: Record<string, string> = { foodini: 'smoothie' }

async function ofBrand(ask: Ask, url: string): Promise<Tile[]> {
  const html = await again(ask, url).catch(unlessGone)
  if (html === '') return []
  const page = treeOf(html)
  const id = url.split('/').at(-2)!
  // "Dobra Karma | Żabka" is food for people. As a shelf it would be one for animals, so the path does not name the brand.
  const brand = textIn(tagIn(page, 'title') ?? NOTHING).split(' | ')[0]!
  const buttons = buttonsIn(page)
  return tilesOn(page, url, (card) => tileOf(card, { id, url, brand, path: ['Marki własne', MAKES[id] ?? buttons.get(valueOf(card, 'data-terms') ?? '') ?? []].flat() }, KINDS[id]))
}

async function ofPage(ask: Ask, id: string, brand: string | null, shelf: string): Promise<Tile[]> {
  const url = `${SITE}/${id}/`
  return tilesOn(treeOf(await again(ask, url)), url, (card) => tileOf(card, { id, url, brand, path: [shelf] }))
}

/** Its page shows the first tab of each part, and asks for the others when somebody chooses them. */
async function ofMenu(ask: Ask): Promise<Tile[]> {
  const page = treeOf(await again(ask, MENU))
  const tiles: Tile[] = []
  for (const part of [...within(page)].filter((element) => hasClass(element, /^cafe-products$/))) {
    const heading = textIn(tagIn(part, 'h2') ?? NOTHING)
    const infobox = [...within(part)].flatMap((element) => valueOf(element, 'data-enable-product-infobox') ?? [])[0] ?? 'false'
    for (const [tab, title] of buttonsIn(part)) {
      const body = new URLSearchParams({ action: 'cafe_filter', per_page: 'null', taxonomy: 'cafe_category', current_filter: tab, enable_product_infobox: infobox }).toString()
      const { items } = JSON.parse(await again(ask, TABS, { body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })) as { items: string }
      const path = ['Żabka Menu', /napoj/i.test(heading) ? heading : 'Dania gotowe', title]
      tiles.push(...tilesOn(treeOf(items), `${MENU}, ${title}`, (card) => tileOf(card, { id: 'menu', url: MENU, brand: null, path })))
    }
  }
  if (tiles.length === 0) throw new Error('Żabka has no menu')
  return tiles
}

/** The site has no numbers for its things. "own-szamamm-pierogi-ruskie-320-g" is the same every week, and nobody else can have it. */
const numbered = (tile: Tile): Tile => ({ ...tile, id: normaliseText(['own', tile.id, tile.name, tile.size ?? ''].join(' ')).replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/-$/, '') })

/** One coffee is there twice as 200 ml, for two prices, and only the photograph of the dearer one says that it has 400. */
function inItsCup(tile: Tile, _: number, all: readonly Tile[]): Tile {
  const { id, name, size, photo, priceGr } = tile
  const hasTwoPrices = all.some((other) => other.id === id && other.name === name && other.size === size && other.priceGr !== priceGr)
  return hasTwoPrices ? { ...tile, size: sizeBy(SIZE_OF_FILE, photo) ?? size } : tile
}

export async function zabkaOwn(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const map = await again(ask, `${SITE}/brand-sitemap.xml`)
  const brands = [...map.matchAll(/<loc>\s*(https:\/\/www\.zabka\.pl\/marki-wlasne\/[\w-]+\/)\s*<\/loc>/g)].map(([, url]) => url!)
  if (brands.length === 0) throw new Error('Żabka names no brands of its own')
  const tiles: Tile[] = []
  for (const url of brands) tiles.push(...(await ofBrand(ask, url)))
  tiles.push(...(await ofPage(ask, 'wypiekane-pieczywo', null, 'Wypiekane pieczywo')), ...(await ofPage(ask, 'slodka-pracownia', 'Słodka Pracownia', 'Ciasta')))
  tell(`${brands.length} brands, bread and cakes: ${tiles.length} things`)
  tiles.push(...(await ofMenu(ask)))
  const all = tiles.map(inItsCup).map(numbered)
  // Now and then a page has the same thing twice.
  return all.filter(({ id }, at) => all.findIndex((other) => other.id === id) === at)
}

/** One thing at Pyszne.pl and here goes by the same words and the same size there: with one word more it is there twice. */
export const zabka: ListedShop = {
  ...delivered,
  hosts: ['www.zabka.pl', ...delivered.hosts],
  photos: ['cdn.zabka.pl', 'www.zabka.pl', ...delivered.photos],
  async list(ask, tell) {
    // That is one thing in twenty. When its pages have changed the others need not wait for somebody to look at them, and what it had stays for a while.
    const own = await patience('Żabka')('its own site', () => zabkaOwn(ask, tell))
    return together([...(await delivered.list(ask, tell))], own ?? [])
  },
  keptDays: 90
}
