/**
 * Netto. Its leaflets are pictures from the service of somebody else, which wants a key, so they are not asked for. Its own
 * site shows what it sells under brands of its own, each brand on a page, as cards with a photograph and a size but no
 * price; a table of all that it bakes; and two or three offers of the month, of any kind. On 25 December 2026 these were
 * 260 foods of eight brands, 71 baked things and one food on offer.
 *
 * The file of a photograph is often called by the barcode of what it shows: "5900000000015_1.png". On 169 cards it was, and
 * the 41 of these barcodes that Open Food Facts knew were all of the thing on the card.
 */
import { type LocalDate, barcodeOf, normaliseText } from '@baseline/shared'
import { unlessGone } from '../../http/asking'
import { plain } from '../../leaflets/sources'
import { type Element, attributeOf, textIn, treeOf, within } from '../html'
import { type Described, sized, toldApart, withKind } from '../kinds'
import type { Ask, ListedShop, Tile } from '../tiles'

const SITE = 'https://netto.pl'
const BRANDS = 'marki-wlasne'
const BAKERY = 'prosto-z-pieca'

/** A page right under the home page, as that of each brand is. Two in five are about a shop that has opened. */
const pageAt = (address: string): string | null => /^(?:https:\/\/netto\.pl)?\/((?!otwarcie-)[\w-]+)\/?$/.exec(plain(address))?.[1] ?? null

const LETTERS = /\p{L}/u
/** Pages of brands have nappies and creams too. */
const NO_FOOD = /pieluch|chusteczk|kosmety|akcesori|higien|papier|karma |dla (?:psów|kotów|zwierząt)|czyszcz|do prania|znicz/i
const SIZE = /(?:\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|l|szt)(?!\p{L})(?:\s*\/\s*\d+\s*(?:k?g|m?l)(?!\p{L}))?|\d+\s*sztuk/iu
/** "22 g białka na 100 g produktu" is no size. */
const OF_NUTRIENT = /białk|tłuszcz|błonnik/i

/** How much is in a pack: on the photograph, at the end of the name, or in one of the lines below, mostly the last. */
const sizeIn = (texts: readonly string[]): string | null => texts.flatMap((text) => (OF_NUTRIENT.test(text) ? [] : (SIZE.exec(text)?.[0] ?? [])))[0] ?? null

/** The text of an element with its lines as they were typed, which the page keeps. */
const typedIn = ({ children }: Pick<Element, 'children'>): string => children.map((child) => (typeof child === 'string' ? child : child.tag === 'br' ? '\n' : typedIn(child))).join('')

/** The days of the group a card stands in: "Oferty od: 28-11-2026 do 31-12-2026". Those of brands are of the whole year. */
function daysIn(text: string): [from: LocalDate, to: LocalDate] | null {
  const [, day, month, year, lastDay, lastMonth, lastYear] = /(\d\d)-(\d\d)-(\d{4}) do (\d\d)-(\d\d)-(\d{4})/.exec(text) ?? []
  return lastYear === undefined ? null : [`${year}-${month}-${day}`, `${lastYear}-${lastMonth}-${lastDay}`]
}

/** What the file of a photograph is called by, when that is a barcode. */
function barcodeIn(photo: string): string | null {
  const file = decodeURIComponent(new URL(photo).pathname.split('/').at(-1)!)
  return file.match(/(?<!\d)\d{13}(?!\d)/g)?.map(barcodeOf).find((barcode) => barcode !== null) ?? null
}

interface Group {
  heading: string
  days: ReturnType<typeof daysIn>
}

/** null for a card of something that is no food. */
function described(card: Element, { heading, days }: Group, page: string, title: string): Described | null {
  const all = [...within(card)]
  const [called, picture] = [all.find(({ tag }) => tag === 'h4'), all.find(({ tag }) => tag === 'img')]
  if (!called) return null
  const whole = textIn(called)
  const name = whole.replace(/\s+\d+\s*(?:g|ml)$/, '')
  const beside = called.parent!.children.find((child) => typeof child !== 'string' && child.tag === 'p')
  const words = typeof beside === 'object' ? plain(typedIn(beside)) : ''
  const badges = all.slice(0, all.indexOf(picture ?? called)).flatMap((element) => (element.tag === 'span' ? [textIn(element)] : []))
  const size = sizeIn([...badges, whole, ...words.split('\n').reverse()])
  const [, zloty, grosze] = /(\d+)\s*\.\s*(\d\d)/.exec(textIn({ children: all.filter(({ tag }) => tag === 'h3') })) ?? []
  // What has a price is on offer and of any brand. The crossed-out price is only the lowest of 30 days.
  const isOffer = grosze !== undefined
  if (NO_FOOD.test(`${heading} ${name} ${words}`) || (isOffer && !/\d\s*(?:kg|g|ml|l)$/i.test(size ?? ''))) return null
  const eggs = /^\W*(rozmiar \p{L}+)/imu.exec(words)?.[1]
  const kind = isOffer ? withKind(name, words) : name === name.toUpperCase() ? name.charAt(0) + name.slice(1).toLowerCase() : name
  const photo = picture ? attributeOf(picture, 'src') : null
  const tile: Tile = {
    id: page,
    ...sized(eggs ? `${kind} ${eggs}` : kind, size),
    brand: isOffer ? null : title,
    url: `${SITE}/${page}/`,
    photo: photo && `${photo.split('?')[0]}?width=480&format=webp`,
    path: isOffer ? [] : [heading],
    ...(isOffer && days && { priceGr: Number(zloty) * 100 + Number(grosze), offerFrom: days[0], offerTo: days[1] }),
    barcode: photo && barcodeIn(photo)
  }
  return { tile, beside: words }
}

/** The food on the cards of a page. Most pages have none. */
function cardsOn(html: string, page: string): Described[] {
  const root = treeOf(html)
  const title = attributeOf([...within(root)].find((element) => element.tag === 'meta' && attributeOf(element, 'property') === 'og:title') ?? root, 'content') ?? ''
  const cards: Described[] = []
  let group: Group = { heading: '', days: null }
  const look = (element: Element) => {
    for (const child of element.children) {
      if (typeof child === 'string') continue
      if (/^product-\d+$/.test(attributeOf(child, 'aria-label') ?? '')) cards.push(...[described(child, group, page, title)].filter((card) => card !== null))
      else if (/^h[1-6]$/.test(child.tag)) group = { heading: textIn(child), days: null }
      else if (child.tag === 'span' && daysIn(textIn(child))) group = { ...group, days: daysIn(textIn(child)) }
      else look(child)
    }
  }
  look(root)
  return cards
}

/** All that is baked in the shops: a row for each, "20. Kajzerka" and "55 g", and now and then one above some of them, "DONUTY I PĄCZKI". */
function bakedOn(html: string): Described[] {
  const baked: Described[] = []
  let group = ''
  for (const row of within(treeOf(html))) {
    if (row.tag !== 'tr') continue
    const [called = '', size] = [...within(row)].flatMap((element) => (element.tag === 'td' ? [textIn(element)] : []))
    const [, number, name] = /^(\d+)\. (.+)$/.exec(called) ?? []
    if (size === undefined && LETTERS.test(called)) group = called.replace(/^[^\p{L}]+/u, '')
    if (!name || !size) continue
    if (Number(number) !== baked.length + 1) throw new Error(`The list of what Netto bakes is out of step at ${called}`)
    baked.push({ tile: { id: BAKERY, name, url: `${SITE}/${BAKERY}/`, path: ['Prosto z pieca', group], size }, beside: null })
  }
  if (baked.length === 0) throw new Error('Netto does not list what it bakes')
  return baked
}

/** The site has no numbers for its things. "happy-vege-tofu-naturalne-200-g" is the same every week. */
const numbered = (tile: Tile): Tile => ({ ...tile, id: normaliseText([tile.id, tile.name, tile.size].join(' ')).replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/-$/, '') })

async function list(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  // That of one brand is not in the map, and those of two are not linked from the page of brands.
  const [map, brands] = [await ask(`${SITE}/sitemap.xml`), await ask(`${SITE}/${BRANDS}/`)]
  const pages = new Set([...map.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g), ...brands.matchAll(/\shref="([^"]+)"/g)].flatMap(([, address]) => pageAt(address!) ?? []))
  pages.delete(BRANDS)
  const cards: Described[] = []
  const baked: Described[] = []
  for (const page of pages) {
    const html = await ask(`${SITE}/${page}/`).catch(unlessGone)
    if (html === '') continue
    if (page === BAKERY) baked.push(...bakedOn(html))
    else cards.push(...cardsOn(html, page))
  }
  tell(`${pages.size} pages read`)
  if (cards.length === 0) throw new Error('Netto shows nothing of its brands')
  // A photograph on two cards is of one of them at the most.
  const times = new Map<string, number>()
  for (const { tile: { barcode } } of cards) if (barcode) times.set(barcode, (times.get(barcode) ?? 0) + 1)
  const sure = cards.map(({ tile, beside }) => ({ tile: { ...tile, barcode: tile.barcode && times.get(tile.barcode) === 1 ? tile.barcode : null }, beside }))
  return toldApart([...sure, ...baked]).map(numbered)
}

export const netto: ListedShop = {
  chain: 'Netto',
  hosts: ['netto.pl'],
  photos: ['media.umbraco.io'],
  list
}
