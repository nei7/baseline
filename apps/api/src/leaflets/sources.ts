/**
 * Where the chains put their leaflets, and how to find the pages in them. Every chain has a page
 * for people with a list of leaflets, and shows each leaflet as one picture per page: this reads
 * the same two things a browser would. Nothing here is an official API, so any of it can stop
 * working when a chain changes its site. Then that chain is reported, and the others go on.
 *
 * Left out on purpose: Kaufland, which refuses programs, and Carrefour, whose robots.txt excludes
 * AI. Looked at on 2026-12-20. Lidl is here by the decision of the owner of this app, although the
 * terms of its site ask for consent before anything is copied from it.
 *
 * Two of them also have a site with products, read by the decision of the owner too. Lidl shows
 * the food on offer with its price, days and photograph, so no model is needed. Its robots.txt
 * keeps programs from the further parts of a list, so only the plain pages are read. The shop of
 * Biedronka shows no prices at all: it only lends photographs.
 */
import { request } from 'node:https'
import { Readable } from 'node:stream'
import { type FoodCategory, type LeafletChain, type LocalDate, type OfferDraft, type OfferUnit, addDays, barcodeOf, isLocalDate, localDateAt } from '@baseline/shared'
import { config } from '../config'
import type { PageImage } from '../offers/leaflet'
import { fitted, small } from './picture'

/** A product the chain itself says is on a page, with the place on it. Only Dino says so. */
export interface ChainProduct {
  /** Checked: 8 or 13 digits. The chain's own numbers for goods sold by weight are not barcodes. */
  barcode: string | null
  name: string
  /** As a share of the width and the height of the page, from its top left corner. */
  x: number
  y: number
}

export interface Leaflet {
  /** The same for as long as the leaflet is the same. */
  key: string
  title: string
  /** For a person to look at. */
  url: string
  validFrom: LocalDate | null
  validTo: LocalDate | null
  /** Addresses of the pictures, in order. */
  pages: string[]
  /** What the chain says is on them, by the address of the page. */
  products?: Record<string, ChainProduct[]>
}

/** An offer as the site of a chain has it, with nothing left to read by the model. */
export interface SiteOffer {
  /** The same for as long as it is the same offer. */
  key: string
  /** The page of the product, for a person to look at. */
  url: string
  draft: OfferDraft & { validFrom: LocalDate, validTo: LocalDate }
  photo: string | null
}

export interface CatalogProduct {
  /** Its number in the shop. */
  id: string
  name: string
  photo: string
  url: string
  /** The part of the shop it stands in. */
  part: string
}

type Get = (url: string) => Promise<string>

interface Source {
  /** The only hosts asked, also when a page or a redirect points elsewhere. */
  hosts: string[]
  list(get: Get, today: LocalDate): Promise<Leaflet[]>
  /** Of the site itself, next to the leaflets. */
  offers?(get: Get): Promise<SiteOffer[]>
  /** What the chain sells, without prices. */
  catalog?(get: Get): Promise<CatalogProduct[]>
}

// ---- asking -----------------------------------------------------------------------------------

interface Connection {
  fetch: (url: string, init: { headers: Record<string, string>, signal: AbortSignal }) => Promise<Response>
  /** Between two questions, so that a shop's server is not hurried. */
  pauseMs: number
}

/** Like `fetch` without following redirects, for sites with longer headers than the 16 kB it puts up with: the policy of Lidl alone has 21. */
const patient: Connection['fetch'] = (url, { headers, signal }) =>
  new Promise((resolve, reject) => {
    request(url, { headers, signal, maxHeaderSize: 65_536 }, (answer) => {
      const { statusCode = 500, headers: { location } } = answer
      const empty = statusCode === 204 || statusCode === 304
      if (empty) answer.resume()
      resolve(new Response(empty ? null : (Readable.toWeb(answer) as ReadableStream<Uint8Array>), { status: statusCode, headers: location ? { location } : {} }))
    })
      .on('error', reject)
      .end()
  })
const real: Connection = { fetch: patient, pauseMs: 1000 }
let connection = real

/** Tests answer in place of the shops. */
export function replaceLeafletSites(stand: Connection | null): void {
  connection = stand ?? real
}

const PATIENCE_MS = 20_000
const MOST_REDIRECTS = 3
const LARGEST_PAGE = 8_000_000
/** Made lighter before it goes to the model, when it has to be. */
const LARGEST_PICTURE = 16_000_000

class Refused extends Error {
  constructor(host: string, readonly status: number) {
    super(`${host} answered ${status}`)
  }
}

async function ask(address: string, hosts: string[], largest: number): Promise<Buffer> {
  let url = new URL(address)
  for (let redirects = 0; redirects <= MOST_REDIRECTS; redirects++) {
    if (url.protocol !== 'https:' || !hosts.includes(url.hostname)) throw new Error(`${url.hostname} is not a host of this chain`)
    if (connection.pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, connection.pauseMs))
    const response = await connection.fetch(url.href, { headers: { 'User-Agent': `Baseline/${config.version}` }, signal: AbortSignal.timeout(PATIENCE_MS) })
    const next = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null
    if (next) {
      await response.body?.cancel()
      url = new URL(next, url)
      continue
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      throw new Refused(url.hostname, response.status)
    }
    const parts: Uint8Array[] = []
    let size = 0
    for await (const part of response.body) {
      size += part.length
      if (size > largest) throw new Error(`${url.hostname} sent more than ${largest} bytes`)
      parts.push(part)
    }
    return Buffer.concat(parts)
  }
  throw new Error(`${url.hostname} redirects too many times`)
}

function typeOf(picture: Buffer): PageImage['type'] | null {
  if (picture[0] === 0xff && picture[1] === 0xd8) return 'image/jpeg'
  if (picture.toString('latin1', 1, 4) === 'PNG') return 'image/png'
  return picture.toString('latin1', 0, 4) === 'RIFF' && picture.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : null
}

async function pictureAt(chain: LeafletChain, url: string): Promise<Required<Pick<PageImage, 'type'>> & { picture: Buffer }> {
  const picture = await ask(url, SOURCES[chain].hosts, LARGEST_PICTURE)
  const type = typeOf(picture)
  if (!type) throw new Error(`a page of ${chain} is not a picture`)
  return { picture, type }
}

export async function fetchPage(chain: LeafletChain, url: string): Promise<Required<PageImage>> {
  const { picture, type } = await pictureAt(chain, url)
  return fitted(picture, type)
}

/** The photograph of one product, as the small WebP that is kept with an offer. */
export async function fetchPhoto(chain: LeafletChain, url: string): Promise<Buffer> {
  return small((await pictureAt(chain, url)).picture)
}

// ---- reading what they answer -----------------------------------------------------------------

/** Leaflets without groceries, by what the chains call them. Reading them would only cost. */
const NOT_GROCERIES = /alkohol|wina|mocne|fajerwerk|wystrza[łl]|zabawk|non-?food|dekorac|prezent/i

/** Text out of an attribute or an element. */
const plain = (html: string) => html.replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&')
const unescaped = (html: string) => html.replaceAll('\\u002F', '/').replaceAll('&amp;', '&')
const unique = <T>(items: Iterable<T>): T[] => [...new Set(items)]

/** "20-12" without a year: the one that is closest to today. */
export function nearest(today: LocalDate, day: string, month: string): LocalDate | null {
  const year = Number(today.slice(0, 4))
  const distance = (date: LocalDate) => Math.abs(Date.parse(date) - Date.parse(today))
  const dates = [year - 1, year, year + 1].map((y) => `${y}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`).filter(isLocalDate)
  return dates.sort((a, b) => distance(a) - distance(b))[0] ?? null
}

/** The array or object that starts at `at`, out of a longer text. */
function jsonAt(text: string, at: number): unknown {
  let depth = 0
  let quoted = false
  for (let i = at; i < text.length; i++) {
    const c = text[i]!
    if (quoted) {
      if (c === '\\') i++
      else if (c === '"') quoted = false
    } else if (c === '"') quoted = true
    else if (c === '[' || c === '{') depth++
    else if ((c === ']' || c === '}') && --depth === 0) return JSON.parse(text.slice(at, i + 1))
  }
  throw new Error('the data on the page is cut off')
}

/** The parts of its shop with food; each stands whole on one page. */
const BIEDRONKA_FOOD = ['artykuly-spozywcze', 'dania-gotowe', 'mieso', 'mrozone', 'nabial', 'napoje-2', 'owoce', 'piekarnia', 'warzywa']

const biedronka: Source = {
  hosts: ['www.biedronka.pl', 'leaflet-api.prod.biedronka.cloud', 'images.biedronka.cloud', 'zakupy.biedronka.pl'],
  async catalog(get) {
    const found = new Map<string, CatalogProduct>()
    for (const part of BIEDRONKA_FOOD) {
      for (const tile of (await get(`https://zakupy.biedronka.pl/${part}/`)).split('data-itemid="').slice(1)) {
        const name = /itemprop="name">\s*([^<]*?)\s*</.exec(tile)?.[1]
        const image = /<img[^>]*tile-image__img[^>]*>/.exec(tile)?.[0]
        const photo = /\ssrc="([^"]+)"/.exec(image ?? '')?.[1]
        const id = tile.slice(0, tile.indexOf('"'))
        const at = (path: string) => new URL(plain(path), 'https://zakupy.biedronka.pl')
        const page = [...tile.matchAll(/href="([^"]+\.html)"/g)].map(([, path]) => at(path!)).find(({ hostname, pathname }) => hostname === 'zakupy.biedronka.pl' && pathname.endsWith(`-${id}.html`))
        // The special parts say more about it than the general one.
        if (name && photo && page) found.set(id, { id, name: plain(name), photo: at(photo).href, url: page.href, part })
      }
    }
    return [...found.values()]
  },
  async list(get, today) {
    const links = unescaped(await get('https://www.biedronka.pl/pl/gazetki')).matchAll(/https:\/\/www\.biedronka\.pl\/pl\/press,id,([a-z0-9]+),title,[a-z0-9-]*oferta-od-(\d{1,2})-(\d{1,2})/g)
    const found = new Map([...links].map((link) => [link[1]!, link]))
    const leaflets: Leaflet[] = []
    for (const [key, [url, , day, month]] of found) {
      const id = /galleryLeaflet\.init\("([0-9a-f-]{36})"\)/.exec(await get(url))?.[1]
      if (!id) continue
      const { images_mobile: images } = JSON.parse(await get(`https://leaflet-api.prod.biedronka.cloud/api/leaflets/${id}?ctx=web`)) as { images_mobile: { image: string }[] }
      const pages = unique(images.map(({ image }) => image)).filter((image) => image && !/NONFOOD|GODZINY_OTWARCIA|VOUCHER/i.test(image))
      leaflets.push({ key, title: 'Codziennie niskie ceny', url, validFrom: nearest(today, day!, month!), validTo: null, pages })
    }
    return leaflets
  }
}

/**
 * Goods that are not food, by the first words of the names Dino gives them. A page with nothing
 * but these is not read: as of 2026-12-20 that was a quarter of its leaflet. A name missing here
 * costs only the reading of a page; food named here would be lost, so the list is of whole kinds.
 */
const NOT_FOOD = /^(zabawk|kwiat|drzewko|jodła|świerk|choink[ai] sztuczn|lampki|girlanda|bombka choinkow|długopis|kolorowank|naklejki|ozdoby do włosów|dekoracja (ceramiczn|z filcu)|czapka|świec|latarenk|czubek na choink|rękawiczki|termofor|bateri|zimne ognie|petard|rzymskie ognie|bieżnik|ręcznik|rajstopy|skarpet|uchwyt|torba|znicz|wkład|płyn|proszek do prania|kapsułki do (prania|zmyw)|żel do (prania|mycia)|mydło|szampon|pasta do zębów|papier|serwetki|worki|zmywak|gąbk|pierogownica|rękaw do pieczenia|folia|karma|żwirek|przekąska dla (psa|kota)|pieluch|chusteczki|wkładki|podpaski|maszynk|dezodorant|krem do (rąk|twarzy)|balsam)/i

const products = (flat: unknown[], read: (holder: unknown, key: string) => unknown, page: unknown): ChainProduct[] =>
  ((read(page, 'hotspots') as number[] | undefined) ?? []).flatMap((at) => {
    const spot = flat[at]
    const product = read(spot, 'product')
    const [x, y] = [Number(read(spot, 'xPosition')), Number(read(spot, 'yPosition'))]
    if (!product || read(spot, 'isAlcohol') === true || !(x >= 0 && x <= 100 && y >= 0 && y <= 100)) return []
    return [{ barcode: barcodeOf(String(read(spot, 'ean'))), name: String(read(product, 'name')).trim().slice(0, 160), x: x / 100, y: y / 100 }]
  })

const dino: Source = {
  hosts: ['marketdino.pl', 'api.marketdino.pl'],
  async list(get) {
    const url = 'https://marketdino.pl/gazetki/lista/standard'
    const payload = /<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(await get(url))?.[1]
    if (!payload) throw new Error('no data on the page')
    // One flat list: a number inside an object is the place of the value in that list.
    const flat = JSON.parse(payload) as unknown[]
    const read = (holder: unknown, key: string): unknown => (holder && typeof holder === 'object' ? flat[(holder as Record<string, number>)[key]!] : undefined)
    return flat
      .filter((entry) => typeof entry === 'object' && entry !== null && 'promoNewsType' in entry && 'pages' in entry)
      .filter((entry) => read(entry, 'promoNewsType') !== 'alcohol_catalog')
      .map((entry) => {
        const pages = (read(entry, 'pages') as number[])
          .map((at) => flat[at])
          .filter((page) => read(page, 'isAlcohol') !== true)
          .map((page) => ({ url: String(read(read(page, 'file'), 'file')), products: products(flat, read, page) }))
          .filter(({ products: on }) => on.length === 0 || !on.every(({ name }) => NOT_FOOD.test(name)))
        return {
          key: String(read(entry, 'id')),
          title: String(read(entry, 'name')),
          url,
          validFrom: String(read(entry, 'activeFrom')).slice(0, 10),
          validTo: String(read(entry, 'activeTo')).slice(0, 10),
          pages: pages.map(({ url: page }) => page),
          products: Object.fromEntries(pages.filter(({ products: on }) => on.length > 0).map(({ url: page, products: on }) => [page, on]))
        }
      })
  }
}

interface NettoLeaflet {
  catalog: { id: string, label: string, run_from: string, run_till: string, tags: string[] }
  pages: { zoom: string }[]
}
const netto: Source = {
  hosts: ['netto.pl', 'www.netto.pl', 'image-transformer-api.tjek.com'],
  async list(get) {
    const html = await get('https://netto.pl/gazetka-netto/')
    const data = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((part) => JSON.parse(part[1]!) as string).join('')
    const at = data.indexOf('"leaflets":[')
    if (at < 0) throw new Error('no data on the page')
    const all = (jsonAt(data, at + '"leaflets":'.length) as NettoLeaflet[]).filter(({ catalog }) => !catalog.tags.includes('restricted') && /gazetka|oferta/i.test(catalog.label))
    // The same leaflet stands there whole and once more as its food part: the part is enough.
    const whole = new Set(all.filter(({ catalog }) => / Food\b/.test(catalog.label)).map(({ catalog }) => catalog.label.replace(/ Food\b/, '')))
    const day = (moment: string) => localDateAt(new Date(moment.replace(/\+0000$/, 'Z')), 'Europe/Warsaw')
    return all
      .filter(({ catalog }) => !whole.has(catalog.label))
      .map(({ catalog, pages }) => ({
        key: catalog.id,
        title: catalog.label,
        url: `https://netto.pl/gazetka-netto/?leafletid=${encodeURIComponent(catalog.id)}`,
        validFrom: day(catalog.run_from),
        validTo: day(catalog.run_till),
        pages: pages.map(({ zoom }) => zoom)
      }))
  }
}

const stokrotka: Source = {
  hosts: ['stokrotka.pl'],
  async list(get) {
    const list = await get('https://stokrotka.pl/oferta/gazetki-promocyjne/')
    const iso = (date: string) => date.split('-').reverse().join('-')
    const leaflets: Leaflet[] = []
    for (const [url, key] of new Map([...list.matchAll(/https:\/\/stokrotka\.pl\/oferta\/gazetki-promocyjne\/(supermarket-\d+)\.html/g)].map((link) => [link[0], link[1]!]))) {
      // Its days stand under its name, before the next leaflet begins.
      const own = list.slice(list.indexOf(url)).split('CGP_IMAGE_LIST')[0]!
      const [, from, to] = /OD (\d{2}-\d{2}-\d{4}) DO (\d{2}-\d{2}-\d{4})/.exec(own) ?? []
      const pictures = (await get(url)).matchAll(/\/data\/domains\/[\w/]*c_browser_press_online\/[\w/]+\/images\/(?!m_)[\w.-]+\.jpg/g)
      const pages = unique([...pictures].map(([path]) => `https://stokrotka.pl${path}`)).filter((page) => !page.includes('pustka'))
      leaflets.push({ key, title: 'Supermarket', url, validFrom: from ? iso(from) : null, validTo: to ? iso(to) : null, pages })
    }
    return leaflets
  }
}

const WEEKDAYS = ['mo', 'tu', 'we', 'th', 'fr', 'sa', 'su']

/** "2026_cw52_mo": the Monday of the 52nd week. The first week of a year is the one with 4 January. */
export function dayOfWeek(year: string, week: string, weekday: string): LocalDate {
  const fourth = `${year}-01-04`
  const monday = addDays(fourth, -((new Date(`${fourth}T12:00:00Z`).getUTCDay() + 6) % 7))
  return addDays(monday, (Number(week) - 1) * 7 + WEEKDAYS.indexOf(weekday))
}

const aldi: Source = {
  hosts: ['www.aldi.pl', 'ipaper.ipapercms.dk', 'cdn.ipaper.io'],
  async list(get, today) {
    const tiles = (await get('https://www.aldi.pl/gazetki.html')).matchAll(/"path":"\/gazetki\/((\d{4})_cw(\d{2})_(mo|tu|we|th|fr|sa|su)_promotion_[\w-]+)"\}[^{}]*?"title":"([^"]*)"/g)
    const leaflets: Leaflet[] = []
    for (const [, key, year, week, weekday, title] of new Map([...tiles].map((tile) => [tile[1]!, tile])).values()) {
      if (NOT_GROCERIES.test(key!)) continue
      const validFrom = dayOfWeek(year!, week!, weekday!)
      const until = /^\d{1,2}(?:\.\d{1,2})?\s*[-–]\s*(\d{1,2})\.(\d{1,2})/.exec(title!)
      const leaflet: Leaflet = { key: key!, title: title!.replace(/^[\d.\s–-]+/, '') || title!, url: `https://www.aldi.pl/gazetki/${key}.html`, validFrom, validTo: until ? nearest(today, until[1]!, until[2]!) : null, pages: [] }
      if (!isCurrent(leaflet, today)) continue
      const pages = unescaped(await get(leaflet.url)).matchAll(/https:\/\/ipaper\.ipapercms\.dk\/[\w/-]+\/Image\.ashx\?PageNumber=\d+/g)
      leaflets.push({ ...leaflet, pages: unique([...pages].map(([page]) => `${page}&ImageType=Zoom`)) })
    }
    return leaflets
  }
}

const polomarket: Source = {
  hosts: ['polomarket.pl', 'gazetki.polomarket.pl'],
  async list(get, today) {
    const links = unescaped(await get('https://polomarket.pl/gazetka')).matchAll(/name:"([^"]*)",[^{}]*?link:"(https:\/\/gazetki\.polomarket\.pl\/gazetki\/(oferta-[a-z0-9-]*?od-(\d{1,2})-(\d{1,2})[a-z0-9-]*)\/)",availabilityDateRange:(?:"[^"]*?- (\d{1,2})\.(\d{1,2})")?/g)
    const leaflets: Leaflet[] = []
    for (const [, title, url, key, day, month, lastDay, lastMonth] of new Map([...links].map((link) => [link[3]!, link])).values()) {
      const numbers = [...(await get(url!)).matchAll(/href="\.\/(\d+)\/"/g)].map((page) => Number(page[1]))
      const count = Math.min(Math.max(1, ...numbers), 200)
      const pages = Array.from({ length: count }, (_, index) => `${url}files/assets/common/page-html5-substrates/page${String(index + 1).padStart(4, '0')}_4.jpg`)
      leaflets.push({ key: key!, title: title!, url: url!, validFrom: nearest(today, day!, month!), validTo: lastDay ? nearest(today, lastDay, lastMonth!) : null, pages })
    }
    return leaflets
  }
}

interface LidlLeaflet {
  flyer: { id: string, name: string, title: string, offerStartDate: string, offerEndDate: string, pages: { image: string, altText?: string | null }[] }
}

/** By what Lidl says of every page of its own: praise, comparisons with other shops and news, and the pages with beer or with things for the house only. */
const LIDL_WITHOUT_GROCERIES = /^(porównanie (cen|kosztów) |informacj|podziękowani|zaproszenie|oficjaln|prezentacja)|^\S+( promocyjna)?( na)? piw|żywych drzewek|roślin ozdobnych|narzędzi|pościel|bielizny|livarno|silvercrest|parkside/i

/** The pages with food. One without a product at the moment answers 404. */
const LIDL_FOOD = [
  'c/zywnosc-i-napoje/s10068374',
  ...['owoce-i-warzywa/h10071012', 'mieso-i-drob/h10095752', 'sery-nabial-i-jaja/h10095761', 'ryby-i-owoce-morza/h10071050', 'mrozonki-mrozona-zywnosc/h10071049', 'napoje/h10071022', 'piekarnia/h10096086', 'spizarnia/h10096095', 'slodycze-i-przekaski/h10096205', 'dania-gotowe/h10071020', 'kawa-herbata-i-kakao/h10071683'].map((page) => `h/${page}`)
]

interface LidlPrice {
  price?: number
  oldPrice?: number
  endDate?: string
  packaging?: { text?: string }
  basePrice?: { text?: string }
  discount?: { discountText?: string }
}
interface LidlProduct {
  erpNumber: string
  fullTitle: string
  canonicalPath: string
  image?: string
  brand?: { name?: string }
  ageRestriction?: boolean
  keyfacts?: { title?: string, wonCategoryPrimary?: string }
  regionsPrices?: Record<string, { currentPrice?: LidlPrice, currentLidlPlusPrice?: { price?: LidlPrice, highlightText?: string } }>
  /** Seconds. */
  storeStartDate?: number
  storeEndDate?: number
}

/** By the path of its category; the first that fits. */
const LIDL_CATEGORIES: [RegExp, FoodCategory][] = [
  [/dania gotowe|pizza/i, 'meals'],
  [/lody|słodk|słodycze.*(czekolad|ciast|cukier)/i, 'sweets'],
  [/orzech/i, 'nuts_seeds'],
  [/słodycze/i, 'snacks'],
  [/ryby/i, 'fish'],
  [/\/drób/i, 'poultry'],
  [/wołow/i, 'beef'],
  [/wieprzow/i, 'pork'],
  [/jagnięc/i, 'lamb_game'],
  [/wędlin/i, 'sausages'],
  [/nabiał/i, 'dairy_eggs'],
  [/\/owoce$/i, 'fruits'],
  [/warzyw|marynowan/i, 'vegetables'],
  [/napoje|kawa/i, 'beverages'],
  [/piekarnia/i, 'baked']
]

const LIDL_UNITS: Record<string, [number, OfferUnit]> = { kg: [1000, 'g'], g: [1, 'g'], l: [1000, 'ml'], ml: [1, 'ml'], szt: [1, 'piece'] }

/** "1,5 kg", "2 x 100 g", "Czterosztuk, 4 x 2 L", "1 szt.": how much the price is for. */
function packed(text = ''): { amount: number, unit: OfferUnit } | { amount: null, unit: null } {
  const [, times, size, unit] = /(?:(\d+)\s*x\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|szt)(?![a-ząćęłńóśźż])/i.exec(text) ?? []
  if (!size || !unit) return { amount: null, unit: null }
  const [base, counted] = LIDL_UNITS[unit.toLowerCase()]!
  const amount = Math.round(Number(times ?? 1) * Number(size.replace(',', '.')) * base * 10) / 10
  return amount > 0 ? { amount, unit: counted } : { amount: null, unit: null }
}

const grosze = (zloty: number | undefined) => (typeof zloty === 'number' && zloty > 0 ? Math.round(zloty * 100) : null)

function lidlOffer(product: LidlProduct): SiteOffer | null {
  const category = product.keyfacts?.wonCategoryPrimary ?? ''
  if (!/żywność/i.test(category) || /zwierz|(?<!bez)alkohol|\/(wino|wina|piwo|piwa|wódk)/i.test(category) || product.ageRestriction) return null
  const { currentPrice, currentLidlPlusPrice: plus } = Object.values(product.regionsPrices ?? {})[0] ?? {}
  // With the coupon of its app it is the lower one.
  const price = plus?.price ?? currentPrice
  const now = grosze(price?.price)
  const day = (moment: number | string | undefined) => (moment === undefined || moment === null ? null : localDateAt(new Date(typeof moment === 'number' ? moment * 1000 : moment), 'Europe/Warsaw'))
  const ends = [day(product.storeEndDate), day(price?.endDate)].filter((date) => date !== null).sort()
  const validFrom = day(product.storeStartDate)
  if (!price || now === null || !validFrom || !ends[0] || validFrom > ends[0]) return null

  const words = `${plus?.highlightText ?? ''} ${price.discount?.discountText ?? ''}`
  const about = price.basePrice?.text ?? ''
  const free = /(\d+)\s*\+\s*(\d+) gratis/i.exec(words)
  const several = /przy zakupie (\d+)/i.exec(about)?.[1] ?? /przy zakupie (\d+)/i.exec(words)?.[1]
  // The lowest price of 30 days is not the price before, unless Lidl says it is both.
  const before = /najniższa cena/i.test(about) && !/poza promocj/i.test(about) ? null : grosze(price.oldPrice)
  const priceGr = free ? Math.floor((now * Number(free[1])) / (Number(free[1]) + Number(free[2]))) : now
  const regularPriceGr = free ? now : before
  const condition = [free ? `${free[1]} + ${free[2]} gratis` : several && `przy zakupie ${several}`, plus && 'z aplikacją Lidl Plus'].filter(Boolean).join(', ')

  const brand = product.brand?.name?.trim() ?? ''
  const title = (product.keyfacts?.title ?? product.fullTitle).trim()
  const branded = brand !== '' && title.toLowerCase().startsWith(brand.toLowerCase())
  const bare = (branded ? title.slice(brand.length) : title).replace(/,?\s*(X+L|luzem)\b/gi, '').trim()
  return {
    key: `${product.erpNumber}:${ends[0]}`,
    url: new URL(product.canonicalPath, 'https://www.lidl.pl').href,
    photo: product.image ?? null,
    draft: {
      name: (branded || !brand ? title : `${brand} ${title}`).slice(0, 160),
      product: (bare || title).toLowerCase().slice(0, 80),
      category: LIDL_CATEGORIES.find(([path]) => path.test(category))?.[1] ?? null,
      ...packed(price.packaging?.text),
      priceGr,
      regularPriceGr: regularPriceGr !== null && regularPriceGr > priceGr ? regularPriceGr : null,
      condition: condition || null,
      validFrom,
      validTo: ends[0]
    }
  }
}

const lidl: Source = {
  hosts: ['www.lidl.pl', 'endpoints.leaflets.schwarz', 'imgproxy.leaflets.schwarz'],
  async offers(get) {
    const found = new Map<string, SiteOffer>()
    for (const page of LIDL_FOOD) {
      const html = await get(`https://www.lidl.pl/${page}`).catch((error: unknown) => {
        if (error instanceof Refused && error.status === 404) return ''
        throw error
      })
      for (const [, data] of html.matchAll(/data-grid-data="([^"]*)"/g)) {
        const offer = lidlOffer(JSON.parse(plain(data!)) as LidlProduct)
        if (offer) found.set(offer.key, offer)
      }
    }
    return [...found.values()]
  },
  async list(get) {
    const links = (await get('https://www.lidl.pl/c/nasze-gazetki/s10008614')).matchAll(/\/l\/pl\/gazetki\/(gazetka-[a-z0-9-]+)\/ar\/0/g)
    const leaflets: Leaflet[] = []
    for (const slug of unique([...links].map((link) => link[1]!))) {
      // The catalogue of the week has clothes, tools and toys.
      if (slug.includes('-katalog-')) continue
      const { flyer } = JSON.parse(await get(`https://endpoints.leaflets.schwarz/v4/flyer?flyer_identifier=${slug}&region_id=0`)) as LidlLeaflet
      leaflets.push({
        key: flyer.id,
        title: `${flyer.name} ${flyer.title}`,
        url: `https://www.lidl.pl/l/pl/gazetki/${slug}/ar/0`,
        validFrom: flyer.offerStartDate,
        validTo: flyer.offerEndDate,
        pages: flyer.pages.filter(({ altText }) => !LIDL_WITHOUT_GROCERIES.test(altText ?? '')).map(({ image }) => image)
      })
    }
    return leaflets
  }
}

const SOURCES: Record<LeafletChain, Source> = { Biedronka: biedronka, Dino: dino, Netto: netto, Stokrotka: stokrotka, Aldi: aldi, POLOmarket: polomarket, Lidl: lidl }

/** Worth reading: one that ends today is not. Without a last day, a leaflet is taken to last a week at most. */
const isCurrent = ({ validFrom, validTo }: Pick<Leaflet, 'validFrom' | 'validTo'>, today: LocalDate) => (validTo ?? (validFrom && addDays(validFrom, 6)) ?? today) > today

/** The leaflets of a chain that still hold tomorrow. Throws when there are none to be seen at all: then the site has changed. */
export async function leafletsOf(chain: LeafletChain, today: LocalDate): Promise<Leaflet[]> {
  const { hosts, list } = SOURCES[chain]
  const all = (await list(asked(hosts), today)).filter(({ pages }) => pages.length > 0)
  if (all.length === 0) throw new Error(`no leaflets found at ${chain}`)
  const day = (date: LocalDate | null) => (isLocalDate(date) ? date : null)
  return all.map((leaflet) => ({ ...leaflet, title: leaflet.title.slice(0, 120), validFrom: day(leaflet.validFrom), validTo: day(leaflet.validTo) })).filter((leaflet) => !NOT_GROCERIES.test(leaflet.title) && isCurrent(leaflet, today))
}

const asked = (hosts: string[]): Get => async (url) => (await ask(url, hosts, LARGEST_PAGE)).toString('utf8')

/** What the site of a chain has on offer today and later. null for a chain whose site is not read. Throws when nothing is found: then it has changed. */
export async function siteOffersOf(chain: LeafletChain, today: LocalDate): Promise<SiteOffer[] | null> {
  const { hosts, offers } = SOURCES[chain]
  if (!offers) return null
  const all = await offers(asked(hosts))
  if (all.length === 0) throw new Error(`no offers found on the site of ${chain}`)
  return all.filter(({ draft }) => draft.validTo >= today)
}

export const hasCatalog = (chain: LeafletChain): boolean => SOURCES[chain].catalog !== undefined

export async function catalogOf(chain: LeafletChain): Promise<CatalogProduct[]> {
  const { hosts, catalog } = SOURCES[chain]
  const all = (await catalog?.(asked(hosts))) ?? []
  if (all.length === 0) throw new Error(`no products found in the shop of ${chain}`)
  return all
}
