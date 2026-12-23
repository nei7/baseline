/**
 * Where the chains put their leaflets, and how to find the pages in them. Every chain has a page
 * for people with a list of leaflets, and shows each leaflet as one picture per page: this reads
 * the same two things a browser would. Nothing here is an official API, so any of it can stop
 * working when a chain changes its site. Then that chain is reported, and the others go on.
 *
 * Left out on purpose: Kaufland, which refuses programs, and Carrefour. That one was left out on
 * 2026-12-20 for its robots.txt, which no longer decides (see below), but nobody has asked for it since: one
 * more chain is the owner's decision. Lidl is here by the decision of the owner of this app, although the
 * terms of its site ask for consent before anything is copied from it.
 *
 * The sites of Lidl and Dino also show the food on offer with its price, days and photograph, so no
 * model is needed for it. By the owner's decision of 2026-12-23 their robots.txt does not decide what
 * is read of them, as the data are for their own use: the further parts of the lists of Lidl are read
 * as well. What keeps programs out does decide. The pages of Dino carry a key its own site asks its
 * server with: it is not ours to use. What else the shops have is in products/sites.ts.
 */
import { request } from 'node:https'
import { Readable } from 'node:stream'
import { gunzipSync } from 'node:zlib'
import { type Aisle, type FoodCategory, type LeafletChain, type LocalDate, type OfferDraft, type OfferUnit, addDays, aisleOf, barcodeOf, isLocalDate, localDateAt } from '@baseline/shared'
import type { PageImage } from '../offers/leaflet'
import { fitted, small } from './picture'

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
}

/** An offer as the site of a chain has it, with nothing left to read by the model. */
export interface SiteOffer {
  /** The same for as long as it is the same offer. */
  key: string
  /** The page of the product, for a person to look at. */
  url: string
  draft: OfferDraft & { validFrom: LocalDate, validTo: LocalDate }
  photo: string | null
  /** Checked, where the site gives it. */
  barcode: string | null
}

export type Get = (url: string) => Promise<string>

interface Source {
  /** Its leaflets may have nothing left to read: the rest of them is among its offers. */
  readBySite?: true
  /** The only hosts asked, also when a page or a redirect points elsewhere. */
  hosts: string[]
  list(get: Get, today: LocalDate): Promise<Leaflet[]>
  /** Of the site itself, next to the leaflets, one after another as they are found. Throws when there is nothing to be seen: then the site has changed. */
  offers?(get: Get, today: LocalDate, isKnown: IsKnown): AsyncGenerator<SiteOffer>
}

/** Whether an offer with this key, from the page at this address, was found before: the page need not be asked for again. */
type IsKnown = (key: string, url: string) => boolean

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

/** What the shops, the makers of food and Lisek are told of who asks. The name of this app is nobody else's business. */
const WHO_ASKS = 'grocery-list/1.0'

const PATIENCE_MS = 20_000
const MOST_REDIRECTS = 3
const LARGEST_PAGE = 8_000_000
/** Unpacked. */
const LARGEST_MAP = 32_000_000
/** Made lighter before it goes to the model, when it has to be. */
const LARGEST_PICTURE = 16_000_000

export class Refused extends Error {
  constructor(host: string, readonly status: number) {
    super(`${host} answered ${status}`)
  }
}

/** A page that is not there any more is an empty one. */
export function unlessGone(error: unknown): string {
  if (error instanceof Refused && (error.status === 404 || error.status === 410)) return ''
  throw error
}

async function ask(address: string, hosts: string[], largest: number, pace = 1): Promise<Buffer> {
  let url = new URL(address)
  for (let redirects = 0; redirects <= MOST_REDIRECTS; redirects++) {
    if (url.protocol !== 'https:' || !hosts.includes(url.hostname)) throw new Error(`${url.hostname} is not a host of this chain`)
    if (connection.pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, connection.pauseMs * pace))
    const response = await connection.fetch(url.href, { headers: { 'User-Agent': WHO_ASKS }, signal: AbortSignal.timeout(PATIENCE_MS) })
    const next = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null
    if (next) {
      await response.body?.cancel()
      url = new URL(next, url)
      // Some pages of Dino send to http:// for a slash at the end, and that sends back: it is asked under https:// at once.
      if (url.protocol === 'http:') url.protocol = 'https:'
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

/** The photograph of one product, as the small WebP that is kept. null when it is not there, or is no photograph: that is an answer as well, and says nothing of the next one. */
export async function fetchPhoto(chain: LeafletChain, url: string): Promise<Buffer | null> {
  const picture = await ask(url, SOURCES[chain].hosts, LARGEST_PICTURE).catch((error: unknown) => Buffer.from(unlessGone(error)))
  return typeOf(picture) === null ? null : small(picture)
}

// ---- reading what they answer -----------------------------------------------------------------

/** Leaflets without groceries, by what the chains call them. Reading them would only cost. */
const NOT_GROCERIES = /alkohol|wina|mocne|fajerwerk|wystrza[łl]|zabawk|non-?food|dekorac|prezent/i

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', oacute: 'ó', Oacute: 'Ó', ndash: '–', mdash: '—', bdquo: '„', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', hellip: '…', deg: '°', shy: '', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', aacute: 'á', acirc: 'â', auml: 'ä', ouml: 'ö', uuml: 'ü', ntilde: 'ñ', ccedil: 'ç', reg: '®', trade: '™', times: '×', bull: '•', middot: '·', frac12: '½', plusmn: '±' }
/** Text out of an attribute or an element. */
export const plain = (html: string) => html.replace(/&(?:#(\d{1,6}|x[\da-fA-F]{1,5});|([a-zA-Z]+\d*);)/g, (all, code?: string, name?: string) => (code ? String.fromCodePoint(Number(code.replace(/^x/, '0x'))) : (ENTITIES[name!] ?? all)))
const unescaped = (html: string) => html.replaceAll('\\u002F', '/').replaceAll('&amp;', '&')
const unique = <T>(items: Iterable<T>): T[] => [...new Set(items)]

/** "20-12" without a year: the one that is closest to today. */
export function nearest(today: LocalDate, day: string, month: string): LocalDate | null {
  const year = Number(today.slice(0, 4))
  const distance = (date: LocalDate) => Math.abs(Date.parse(date) - Date.parse(today))
  const dates = [year - 1, year, year + 1].map((y) => `${y}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`).filter(isLocalDate)
  return dates.sort((a, b) => distance(a) - distance(b))[0] ?? null
}

/** Nuxt writes the data of a page as one flat list, with places in that list in place of values. */
export function nuxtData(html: string): unknown[] | null {
  const payload = /<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1]
  return payload ? (JSON.parse(payload) as unknown[]) : null
}

/** The value at a place of that list, with all that is in it. */
export function whole(flat: unknown[], at: unknown, depth = 0): unknown {
  const value = flat[at as number]
  if (typeof value !== 'object' || value === null || depth > 8) return value
  // ["Reactive", 7] only says how the page holds what is at 7.
  if (Array.isArray(value)) return typeof value[0] === 'string' ? whole(flat, value[1], depth) : value.map((inner) => whole(flat, inner, depth + 1))
  return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, whole(flat, inner, depth + 1)]))
}

/** Where the first thing with all these fields stands in that list. */
export const placeWith = (flat: unknown[], ...fields: string[]): number => flat.findIndex((entry) => typeof entry === 'object' && entry !== null && fields.every((field) => field in entry))

/** The array or object that starts at `at`, out of a longer text. */
export function jsonAt(text: string, at: number): unknown {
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

/** Pages without groceries, by their addresses. Not MAGNETIC: that is a chocolate of the shop. */
const BIEDRONKA_NOT_GROCERIES = /NONFOOD|GODZINY_OTWARCIA|VOUCHER|KOSMETYK/i

/** "Festiwal wędlin - oferta od 22.12", out of the title of its page: the first day stays, as the last one is not known. Without a title, the words of its address. */
function biedronkaTitle(html: string, slug: string): string {
  const title = plain(/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? '').replace(/\s+-\s+Gazetka\s+-\s+Biedronka\.pl\s*$/i, '').replace(/\s+/g, ' ').trim()
  return title || slug.charAt(0).toUpperCase() + slug.slice(1).replaceAll('-', ' ')
}

const biedronka: Source = {
  // The last two are of Glovo, which delivers from its shops (products/glovo.ts).
  hosts: ['www.biedronka.pl', 'leaflet-api.prod.biedronka.cloud', 'images.biedronka.cloud', 'zakupy.biedronka.pl', 'glovoapp.com', 'glovo.dhmedia.io'],
  async list(get, today) {
    const links = unescaped(await get('https://www.biedronka.pl/pl/gazetki')).matchAll(/https:\/\/www\.biedronka\.pl\/pl\/press,id,([a-z0-9]+),title,([a-z0-9-]*oferta-od-(\d{1,2})-(\d{1,2}))/g)
    const found = new Map([...links].map((link) => [link[1]!, link]))
    const leaflets: Leaflet[] = []
    for (const [key, [url, , slug, day, month]] of found) {
      const html = await get(url)
      const id = /galleryLeaflet\.init\("([0-9a-f-]{36})"\)/.exec(html)?.[1]
      if (!id) continue
      const { images_mobile: images } = JSON.parse(await get(`https://leaflet-api.prod.biedronka.cloud/api/leaflets/${id}?ctx=web`)) as { images_mobile: { image: string }[] }
      const pages = unique(images.map(({ image }) => image)).filter((image) => image && !BIEDRONKA_NOT_GROCERIES.test(image))
      leaflets.push({ key, title: biedronkaTitle(html, slug!), url, validFrom: nearest(today, day!, month!), validTo: null, pages })
    }
    return leaflets
  }
}

/**
 * Goods that are not food, by the first words of the names Dino gives them, where nothing else tells:
 * in its leaflets, and on the pages that name no part of the shop. A name missing here costs the
 * reading of a page, or shows a thing that is no food; food named here would be lost, so the list is
 * of whole kinds, and dishes come with what they are made of. "Figurka", "Zestaw" and "Choinka" alone
 * are not among them: those are chocolates, honeys and gingerbread as well. Tried on 2026-12-23 on
 * the 30 600 names of food in the copy of Open Food Facts: it takes none of them for something else.
 */
const NOT_FOOD = [
  // Toys, school and clothes
  /^(zabawk|superthings|gra (?!nat)|(\d+ )?kolorowan|książ(k|ecz)|naklejki|długopis|ołówek|kredki|marker|flamastry|zakreślacz|korektor|temperówk|pastele|gumka do|nożyczki|taśma)/i,
  /^(czapka|rękawiczki|rajstopy|skarpet|nauszniki|ozdoby do włosów)/i,
  // Holidays and flowers
  /^(choink[ai] (sztuczn|żyw|led)|łańcuch choink|gwiazda papier|haczyki|szopka|susz dekor|bukiet gwiazd|drzewko|jodła|świerk|lampki|girlanda|kurtyna świetln|bombk[ai] choinkow|komplet (bomb|ścier|świąteczn)|czubek na choink|zawieszk[ai] (?!.*czekolad)|dekoracja (ceram|z filcu|led|świąt)|celofan)/i,
  /^(zimne ognie|petarda lont|rzymskie ognie|znicz|wkład|świec|podgrzewacz|latarenk|kwiaty? (?!lipy|bzu|hibisk))/i,
  /^zestaw (akcesori|bombek|kreatywn|do pakowania|kokard)/i,
  // For the kitchen and the house
  /^(kub(ek|ki)|filiżank[ai]|talerze?|tack[ai]|miseczk[ai]|foremk[ai]|słomki|obrus) (papier|porcel|szkl|ceram|alumin|plastik|jednoraz|wieloraz|ze spodk)/i,
  /^(nóż|noże|łyżki|łyżeczki|widelce) (stal|transp|drewn|plastik)/i,
  /wielokrot\S* użytku|^(akcesoria|deska drewn|przyprawnik|salaterka|obrączki|mata (na|do)|torba|papier (?!.*ryżow)|pojemnik|szczypce|szpikulce|szczotk|poszewk|bieżnik|ręcznik|uchwyt|termofor|bateri|pierogownica|rękaw do pieczenia|folia|serwetki|worki|zmywak|gąbk)/i,
  /^(grill piknikow|brykiet|węgiel drzewny|podpałk|odświeżacz|spray do|woda demineraliz)/i,
  // For washing, care and animals
  /^(płyn |proszek do prania|kapsułki do (prania|zmyw)|koncentrat do płukania|żel (do|pod) |emulsja do|kula do kąpieli|mydło|(suchy )?szampon|pasta do zębów)/i,
  /^(patyczki|płatki kosmetyczne|chusteczki|wkładki|podpaski|tampony|pieluch|maszynk|masz\. do golenia|maseczka|dezodorant|antyperspirant|krem do (rąk|twarzy)|balsam )/i,
  /^(karma dla|żwirek|pokarm dla|nasion[ao] .*dla pt|przekąska dla (psa|kota))/i
]

/** What Dino has made under names of its own that are never on food. */
const NOT_FOOD_BRANDS = /(?<!\p{L})(gryzmaki|grill ?& ?chill|neo style|liff|lensil|famea|zoomigo)(?!\p{L})/iu

const isNamedFood = (name: string): boolean => !NOT_FOOD.some((kind) => kind.test(name)) && !NOT_FOOD_BRANDS.test(name)

interface DinoSpot {
  isAlcohol?: boolean
  product?: { id: number, name?: string, slug?: string } | null
}
interface DinoLeaflet {
  id: number
  name: string
  promoNewsType: string
  activeFrom: string
  activeTo: string
  pages: { isAlcohol?: boolean, file: { file: string }, hotspots?: DinoSpot[] }[]
}

const DINO = 'https://marketdino.pl/'
const DINO_LIST = `${DINO}gazetki/lista/standard`
const DINO_MAP = `${DINO}sitemap.xml`

/** Every leaflet of Dino names the products on its pages. That of alcohol is not for this app. */
function dinoLeaflets(html: string): DinoLeaflet[] {
  const flat = nuxtData(html)
  if (!flat) throw new Error('no data on the page')
  return flat
    .flatMap((entry, at) => (typeof entry === 'object' && entry !== null && 'promoNewsType' in entry && 'pages' in entry ? [whole(flat, at) as DinoLeaflet] : []))
    .filter(({ promoNewsType }) => promoNewsType !== 'alcohol_catalog')
}

/** What the page of a product of Dino says of it. */
export interface DinoProduct {
  id: number
  details: { name: string, isAlcohol?: boolean }
  photos?: { main?: boolean, file?: { url?: string } }[]
  barcodes?: { value: string, type: string }[]
  category?: { name?: string | null, parentName?: string | null } | null
  price?: { price?: string | null, oldPrice?: string | null, specialPriceConditions?: string | null, xyPromo?: string | null, unit?: string | null } | null
}

const dinoPage = (slug: string): string => `${DINO}produkt/${slug}`

/** The products of a leaflet, once each, and whether what is said of them there leaves them among food. */
const dinoNamed = ({ pages }: DinoLeaflet): { id: string, slug: string, isFood: boolean }[] => {
  const spots = pages.flatMap(({ isAlcohol: allOfIt, hotspots = [] }) => hotspots.map((spot) => ({ ...spot, isAlcohol: allOfIt || spot.isAlcohol })))
  const named = spots.flatMap(({ isAlcohol, product }) => (product?.slug && /^[\w-]+$/.test(product.slug) ? [{ id: String(product.id), slug: product.slug, isFood: !isAlcohol && isNamedFood(product.name ?? '') }] : []))
  return [...new Map(named.map((product) => [product.id, product])).values()]
}
const dinoFood = (leaflet: DinoLeaflet) => dinoNamed(leaflet).filter(({ isFood }) => isFood)

/**
 * The pages of every product Dino names, once each: those in its leaflets, and then the rest of the
 * map of its site. The map is as passing as the leaflets are: from 21 to 23 December 2026, when one
 * leaflet gave way to the next, 370 of its 1568 pages left it and 396 came. What a leaflet has
 * already told is not food is not asked about.
 */
export async function dinoListed(get: Get): Promise<{ slug: string, url: string }[]> {
  const named = dinoLeaflets(await get(DINO_LIST)).flatMap(dinoNamed)
  const map = [...(await get(DINO_MAP)).matchAll(/<loc>https:\/\/marketdino\.pl\/produkt\/([\w-]+)<\/loc>/g)].map(([, slug]) => slug!)
  if (map.length === 0) throw new Error('no products in the map of the site')
  const other = new Set(named.filter(({ isFood }) => !isFood).map(({ slug }) => slug))
  const food = [...named.filter(({ isFood }) => isFood).map(({ slug }) => slug), ...map].filter((slug) => !other.has(slug))
  return unique(food).map((slug) => ({ slug, url: dinoPage(slug) }))
}

export function dinoProductOn(html: string): DinoProduct | null {
  const flat = nuxtData(html)
  const at = flat ? placeWith(flat, 'barcodes', 'categoryPath', 'price') : -1
  return at < 0 ? null : (whole(flat!, at) as DinoProduct)
}

/** By the part of the shop and the shelf in it; the first that fits. null: food of no category. The aisle is there where it is not the usual one. */
const DINO_SHELVES: [RegExp, FoodCategory | null, Aisle?][] = [
  [/dzieci/, null],
  [/^lody i mrożonki > lody/, 'sweets', 'frozen'],
  [/^lody i mrożonki > .*(ryb|owoce morza)/, 'fish', 'frozen'],
  [/^lody i mrożonki > .*warzyw/, 'vegetables', 'frozen'],
  [/^lody i mrożonki > .*owoc/, 'fruits', 'frozen'],
  [/^lody i mrożonki|> mrożone/, 'meals', 'frozen'],
  [/^artykuły garmażeryjne|> sałatki/, 'meals'],
  [/^ryby/, 'fish'],
  [/^mięso.*> wieprz/, 'pork'],
  [/^mięso.*> (wołow|cielęc)/, 'beef'],
  [/^mięso.*> (kurcz|indyk|drób|drob|kacz|gęś|gęsi)/, 'poultry'],
  [/^mięso/, 'sausages'],
  [/^nabiał > (tłuszcz|kostki|margaryn|miks)/, 'fats_oils', 'dairy'],
  [/^nabiał/, 'dairy_eggs'],
  [/^warzywa i owoce > (owoce|grusz|jabł|malin|mandaryn|pomarań|nektaryn|brzoskw|śliw|grejpf|cytr|banan|winogr|truskaw|borów|kiwi|arbuz|melon|ananas|mango)/, 'fruits'],
  [/^warzywa/, 'vegetables'],
  [/^pieczywo| piec$|piec | wypieki/, 'baked'],
  [/drożdż/, 'spices', 'dairy'],
  [/^przekąski > .*orzech/, 'nuts_seeds'],
  [/^przekąski > .*słodk/, 'sweets'],
  [/^przekąski/, 'snacks'],
  [/^wody|^bezalkoholowe|> (kaw|herbat|napoj|sok|syrop|wod|kakao)/, 'beverages'],
  [/> .*(rybne|ryby)/, 'fish', 'canned'],
  [/> (pasztet|konserwy mięs)/, 'sausages', 'canned'],
  [/> (owoce konserw|przetwory owoc)/, 'fruits', 'canned'],
  [/> (przetwory|konserwy|przeciery|.*strączk)/, 'vegetables', 'canned'],
  [/> (zup|dania|nudle|gorące)/, 'meals', 'dry'],
  [/> (sos|ketchup|majonez|musztard|chrzan|oct|bulion)/, 'soups_sauces'],
  [/> (mąk|makaron|ryż|kasz|płatk|bułka tarta)/, 'grains'],
  [/> (olej|oliw)/, 'fats_oils'],
  [/> (przypraw|sól|dodatki do ciast)/, 'spices'],
  [/> (bakalie)/, 'fruits', 'dry']
]

/**
 * By the first words of the name, where the page names no shelf or one that is not among the above;
 * the first that fits. The pages without a price name none, and those are what Dino has made under
 * its own names, and meat, fruit and vegetables: a thing without a category counts as no food.
 */
const DINO_NAMED: [RegExp, FoodCategory, Aisle?][] = [
  [/^(malin|truskaw|wiśni|jagod|borówk).*(mrożon|mroźny)/i, 'fruits', 'frozen'],
  [/^(frytki|łódeczki|pizza|hot ?dog)/i, 'meals', 'frozen'],
  [/mroźny ogród|^(warzywa na patelnię|mieszanka (włosk|chińsk))/i, 'vegetables', 'frozen'],
  [/^lody/i, 'sweets', 'frozen'],
  [/^(pierogi|uszka|knedle|kopytka|kluski|pyzy|krokiet|łazanki|lazani|flaki|gołąbki|sajgonki|danie|sałatk[ai] (jarzyn|jajecz))/i, 'meals'],
  [/^(orzeszki|orzechy|migdały|rodzynki|śliwk[ai]) (.* )?w (biał\S* |mlecz\S* )?czekolad/i, 'sweets'],
  [/^(filety?|płaty|polędwice) (.*(śledzi|mintaj|płoci|karpi|dorsz|mirun|łosos)|śledzi)|^(śledź|śledzik|łosoś|krewetki|paprykarz|tuńczyk|makrela|szprot|ryba)/i, 'fish'],
  [/^(kiełbas|kabanos|parówk|frankfurt|serdel|salami|salceson|kaszank|metka|mortadel|mielonk|pasztet(?!\p{Ll}*ik)|baleron|wędzonk|szynka(?!.* (z|bez) kości)|polędwica(?!.* wołow)|schab piecz|kości wędz|boczek (parz|sur|wędz)|prosciutto|filet maślany)/iu, 'sausages'],
  [/^(kurczak|kaczka|porcja rosoł|ćwiartka|podudzi|skrzydł|udziec z ind|szyja z ind|wątróbka z k|żołądki|serca drob|filet z (piersi|kurcz|indyk))/i, 'poultry'],
  [/^(ketchup|majonez|musztard|sos |chrzan|ocet|rosół|bulion|mleczko kokos)/i, 'soups_sauces'],
  [/wołow|cielęc/i, 'beef'],
  [/wieprz|^(golonka|karkówka|schab|łopatka|żeberka|boczek|słonina|kości|mięso)/i, 'pork'],
  [/^(margaryn|smalec)/i, 'fats_oils', 'dairy'],
  [/^(olej|oliwa)/i, 'fats_oils'],
  [/^(bułka tarta|panier|kasza|makaron|mąka|płatki|ryż|granola|musli)/i, 'grains'],
  [/^(bułka|bułeczki|bagiet|bajgl|chleb|croissant|rogal|ciasto|babka|makowiec|rolada|drożdżówk|pasztecik|spód do pizzy|tortill)/i, 'baked'],
  [/^(mleko|jogurt|kefir|maślank|śmietan|ser(?!\p{L})|serek|twaróg|masło|jaja|napój mleczn|deser)/iu, 'dairy_eggs'],
  [/^(zupa|barszcz)/i, 'meals', 'dry'],
  [/^(przypraw|majeranek|oregano|cynamon|bazylia|sól|soda|proszek do piecz|drożdże|żelatyna|\S+ (granulowan|mielon)\S* appetita)|appetita/i, 'spices'],
  [/^(herbat|kawa|kakao|napój|napar|nektar(?!yn)|sok |syrop|woda|koncentrat napoju|piwo)/i, 'beverages'],
  [/^(chips|chrupk|krakers|paluszki|popcorn|prażynk|precel|nacho)/i, 'snacks'],
  [/^(orzech|orzeszk|migdał|nerkow|pistacj|fistasz|pestki|słonecznik|nasiona|mak |wiórki|mieszanka (orzech|studen|nerkow))/i, 'nuts_seeds', 'dry'],
  [/^(rodzynk|daktyl|figi|morele|żurawin|skórka|egzotyczna mieszanka|(mieszanka|owoce|\S+( owoc)?) (.* )?(suszon|susz\. ))/i, 'fruits', 'dry'],
  [/^(ananas|brzoskwin|mandaryn|gruszk|wiśni).*(syrop|w soku|\d\/\d)/i, 'fruits', 'canned'],
  [/^(ananas|arbuz|awokado|banan|borówk|brzoskwin|cytryn|granat|grapefr|grejpf|gruszk|jabłk|kaki|kiwi|limonk|malin|mandaryn|mango|marakuj|melon|nektaryn|pomara|pomelo|śliwk|truskawk|winogron)/i, 'fruits'],
  [/^(fasola|groch|ciecierzyc|soczewic).*\d\/\d/i, 'legumes', 'canned'],
  [/^(fasola|groch|ciecierzyc|soczewic)/i, 'legumes'],
  [/warzyw moc|konserwow|\d\/\d|^(korniszon|przecier|koncentrat pomid)/i, 'vegetables', 'canned'],
  [/^(batat|bob|brokuł|burak|buraczki|cebul|cukini|czosnek|imbir|kalafior|kapust|koper|kukurydz|marche|natka|ogór|papryk|pieczark|pietruszk|pomidor|por(?!\p{L})|rukol|rzodkiew|sałat|seler|szczypior|szpinak|włoszczyzn|ziemniak|borowik|podgrzyb)/iu, 'vegetables'],
  [/^(baton|biszkop|bombonier|budyń|ciastk|cukier|czekolad|draż|drops|dżem|figurk|galaretk|guma|herbatnik|jajk[ao]|kajmak|kisiel|krem|lizak|masa|miód|mleczne|pian|piernik|pralin|ptasie|rurki|wafe?l|żelki)/i, 'sweets']
]
/** Nuts and spices lie there next to dried fruit. */
const MIXED_SHELVES = /suszone/
/** The parts of the shop with nothing but food. The page of a product with a price mostly names one, and that is surer than its name. */
const FOOD_PARTS = /^(artykuły (spożywcze|garmażeryjne)|warzywa i owoce|nabiał|mięso|ryby|lody i mrożonki|pieczywo|przekąski|wody, napoje|\P{L}*bezalkoholowe)/u
/** Where only the shelf is named, that tells. A shelf that is not known here is left to the name. */
const NOT_FOOD_SHELVES = /przemysłowe|chemia|kosm|farmac|szkolne|samochod|papiernicz|książk|odzież|worki|czyszcz|rośliny doniczk|choink|fajerwerk|zabawk|zwierz|kwiat|cydr/

const shelfOf = ({ category }: DinoProduct) => `${category?.parentName ?? ''} > ${category?.name ?? ''}`.toLowerCase().replace(/^ > $/, '').trim()

export function isDinoFood(product: DinoProduct): boolean {
  if (product.details.isAlcohol === true) return false
  const shelf = shelfOf(product)
  return FOOD_PARTS.test(shelf) || (isNamedFood(product.details.name) && !NOT_FOOD_SHELVES.test(shelf))
}

/** What stands on the shelves for small children. */
export const isDinoForChildren = (product: DinoProduct): boolean => /dzieci/.test(shelfOf(product))

export function dinoPlace(product: DinoProduct): { category: FoodCategory | null, aisle: Aisle } {
  const { name } = product.details
  const shelf = shelfOf(product)
  const byShelf = DINO_SHELVES.find(([words]) => words.test(shelf))
  const byName = DINO_NAMED.find(([words]) => words.test(name))
  // What is left of the shelves of dry food is sweet.
  const rest = shelf.startsWith('artykuły spożywcze') ? ([null, 'sweets'] as const) : null
  const [, category = null, aisle] = (MIXED_SHELVES.test(shelf) ? (byName ?? byShelf) : (byShelf ?? byName)) ?? rest ?? []
  return { category, aisle: aisle ?? aisleOf({ name, category }) }
}

/** Its name without what is meant for the shop: codes of a season, "mix", "kg" of what is weighed. And how much the price is for. */
export function dinoSize({ details: { name }, price }: DinoProduct): { title: string, amount: number | null, unit: OfferUnit | null, loose: boolean } {
  const title = name.replace(/(?<!\d)\s+(mix|(ZI|B[Nn]|WL|LA|JE)\d{2}|(zł\/)?kg|luz|szt)(?=\s|$)/g, '').replace(/\s+/g, ' ').trim()
  // "40-60szt 778/700g": from how many to how many go to a pound, and not how many there are.
  const size = packed(title.replace(/\d+\s*[-–\/]\s*\d+\s*szt\.?/gi, ''))
  // Without a size in its name it is weighed, and the price is that of a kilogram.
  if (size.amount === null && /^(kg|kilogram)/i.test(price?.unit ?? '')) return { title, amount: 1000, unit: 'g', loose: true }
  return { title, ...size, loose: /(?<!\d)\s(kg|luz)(\s|$)/.test(name) }
}

/** What it costs now, what it did before, and what has to be done for that. null without a price. */
export function dinoPrice({ price }: DinoProduct): Pick<OfferDraft, 'regularPriceGr' | 'condition'> & { priceGr: number } | null {
  const now = grosze(Number(price?.price))
  if (now === null) return null
  const before = grosze(Number(price?.oldPrice))
  const [, paid, free] = /^(\d+)\s*\+\s*(\d+)$/.exec(price?.xyPromo ?? '') ?? []
  const several = /przy zakupie (\d+)/i.exec(price?.specialPriceConditions ?? '')?.[1]
  return { priceGr: now, regularPriceGr: before !== null && before > now ? before : null, condition: paid ? `${paid} + ${free} gratis` : several ? `przy zakupie ${several}` : null }
}

/** Those of a maker. A number of 13 digits that begins with 2 is a shop's own, for its scales, and one of 4 or 5 is no barcode at all. */
export const barcodesOf = (codes: string[]): string[] => codes.map(barcodeOf).filter((code): code is string => code !== null && !(code.length === 13 && code.startsWith('2')))

export const dinoBarcodes = ({ barcodes = [] }: DinoProduct): string[] => barcodesOf(barcodes.map(({ value }) => value))

export const dinoPhoto = ({ photos = [] }: DinoProduct): string | null => (photos.find(({ main }) => main) ?? photos[0])?.file?.url ?? null

const dino: Source = {
  hosts: ['marketdino.pl', 'api.marketdino.pl'],
  readBySite: true,
  async list(get) {
    return dinoLeaflets(await get(DINO_LIST)).map((leaflet) => ({
      key: String(leaflet.id),
      title: leaflet.name,
      url: DINO_LIST,
      validFrom: leaflet.activeFrom.slice(0, 10),
      validTo: leaflet.activeTo.slice(0, 10),
      // What stands on a page that names its products is on the site, with a price nobody has to read.
      pages: leaflet.pages.filter(({ isAlcohol, hotspots = [] }) => !isAlcohol && !hotspots.some(({ product }) => product)).map(({ file }) => file.file)
    }))
  },
  async *offers(get, today, isKnown) {
    const leaflets = dinoLeaflets(await get(DINO_LIST))
    if (!leaflets.some((leaflet) => dinoFood(leaflet).length > 0)) throw new Error('no products in the leaflets')
    // One thing may be in two leaflets.
    const read = new Map<string, DinoProduct | null>()
    for (const leaflet of leaflets) {
      const [validFrom, validTo] = [leaflet.activeFrom.slice(0, 10), leaflet.activeTo.slice(0, 10)]
      // The page of a product has the price of today: a leaflet that has not begun waits.
      if (NOT_GROCERIES.test(leaflet.name) || !isLocalDate(validFrom) || !isLocalDate(validTo) || validFrom > today || validTo < today) continue
      for (const { id, slug } of dinoFood(leaflet)) {
        const key = `${leaflet.id}:${id}`
        const url = dinoPage(slug)
        if (isKnown(key, url)) continue
        const product = read.has(url) ? read.get(url)! : dinoProductOn(await get(url).catch(unlessGone))
        read.set(url, product)
        const price = product && isDinoFood(product) ? dinoPrice(product) : null
        if (!product || !price) continue
        const { title, amount, unit } = dinoSize(product)
        const what = title.replace(/\s*\d+([.,]\d+)?\s*(kg|g|ml|l|szt)\b.*$/i, '')
        yield { key, url, photo: dinoPhoto(product), barcode: dinoBarcodes(product)[0] ?? null, draft: { name: title.slice(0, 160), product: (what || title).toLowerCase().slice(0, 80), category: dinoPlace(product).category, amount, unit, ...price, validFrom, validTo } }
      }
    }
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

/**
 * By what Lidl says of every page of its own: praise, comparisons with other shops and news, and the
 * pages with beer, with things for the house only, or that begin with what is for washing, nappies
 * or animals.
 */
const LIDL_WITHOUT_GROCERIES =
  /^(porównanie (cen|kosztów) |informacj|podziękowani|zaproszenie|oficjaln|prezentacja|grafika (informując|reklamow))|^\S+( promocyjna)?( na)? piw|^\S+( promocyjna)?( na)? (\S+ )?(pieluch|pielusz|kapsułki do prania|środki do prania|ręcznik\S* papierow|artykułów higienicznych|karm[aęy] )|żywych drzewek|roślin ozdobnych|narzędzi|pościel|bielizny|livarno|silvercrest|parkside/i

/** The pages with food. One without a product at the moment answers 404. */
export const LIDL_FOOD = [
  'c/zywnosc-i-napoje/s10068374',
  ...['owoce-i-warzywa/h10071012', 'mieso-i-drob/h10095752', 'sery-nabial-i-jaja/h10095761', 'ryby-i-owoce-morza/h10071050', 'mrozonki-mrozona-zywnosc/h10071049', 'napoje/h10071022', 'piekarnia/h10096086', 'spizarnia/h10096095', 'slodycze-i-przekaski/h10096205', 'dania-gotowe/h10071020', 'kawa-herbata-i-kakao/h10071683'].map((page) => `h/${page}`)
]

/**
 * A page with a list of Lidl, and the further parts of the list, one after another. The first page
 * says how many products there are in all; without that, or where it has them all, nothing more is
 * asked for. In December 2026 only the list of all food had parts: 100 products, 12 in each.
 */
export async function* lidlParts(get: Get, page: string): AsyncGenerator<string> {
  let [seen, all] = [0, 0]
  do {
    const html = await get(`https://www.lidl.pl/${page}${seen === 0 ? '' : `?offset=${seen}`}`).catch(unlessGone)
    const found = html.split('data-grid-data="').length - 1
    const flat = found === 0 ? null : nuxtData(html)
    const at = flat ? placeWith(flat, 'numFound') : -1
    all = at < 0 ? 0 : Number(whole(flat!, (flat![at] as { numFound: number }).numFound))
    seen += found
    yield html
  } while (seen < all)
}

interface LidlPrice {
  price?: number
  oldPrice?: number
  startDate?: string
  endDate?: string
  packaging?: { text?: string }
  basePrice?: { text?: string }
  discount?: { discountText?: string, showDiscount?: boolean }
}
/** A product as the pages of Lidl carry it: the same in a list and on its own page. */
export interface LidlProduct {
  erpNumber: string
  fullTitle: string
  canonicalPath: string
  image?: string
  brand?: { name?: string }
  ageRestriction?: boolean
  keyfacts?: { title?: string, wonCategoryPrimary?: string, description?: string }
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
export function packed(text = ''): { amount: number, unit: OfferUnit } | { amount: null, unit: null } {
  const [, times, size, unit] = /(?:(\d+)\s*x\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|szt)(?![a-ząćęłńóśźż])/i.exec(text) ?? []
  if (!size || !unit) return { amount: null, unit: null }
  const [base, counted] = LIDL_UNITS[unit.toLowerCase()]!
  const amount = Math.round(Number(times ?? 1) * Number(size.replace(',', '.')) * base * 10) / 10
  return amount > 0 ? { amount, unit: counted } : { amount: null, unit: null }
}

const grosze = (zloty: number | undefined) => (typeof zloty === 'number' && zloty > 0 ? Math.round(zloty * 100) : null)

export const lidlCategory = ({ keyfacts }: LidlProduct): FoodCategory | null => LIDL_CATEGORIES.find(([path]) => path.test(keyfacts?.wonCategoryPrimary ?? ''))?.[1] ?? null

/** Not for animals, and without alcohol. */
export function isLidlFood({ keyfacts, ageRestriction }: LidlProduct): boolean {
  const category = keyfacts?.wonCategoryPrimary ?? ''
  return /żywność/i.test(category) && !/zwierz|(?<!bez)alkohol|\/(wino|wina|piwo|piwa|wódk)/i.test(category) && !ageRestriction
}

/** Its name with and without the brand, which Lidl gives now next to the name and now in it. */
export function lidlName({ keyfacts, fullTitle, brand: made }: LidlProduct): { brand: string | null, title: string, bare: string } {
  // "'" stands where there is no brand.
  const brand = made?.name?.trim().replace(/^[^\p{L}\p{N}]+$/u, '') ?? ''
  const title = (keyfacts?.title ?? fullTitle).trim()
  const branded = brand !== '' && title.toLowerCase().startsWith(brand.toLowerCase())
  return { brand: brand || null, title: branded || !brand ? title : `${brand} ${title}`, bare: (branded ? title.slice(brand.length).trim() : title) || title }
}

interface LidlPriced {
  price: LidlPrice
  priceGr: number
  /** Before the offer, or without it. */
  regularPriceGr: number | null
  condition: string | null
}

/** What it costs, and what has to be done for that. null when Lidl gives no price. */
export function lidlPrice(product: LidlProduct): LidlPriced | null {
  const { currentPrice, currentLidlPlusPrice: plus } = Object.values(product.regionsPrices ?? {})[0] ?? {}
  // With the coupon of its app it is the lower one.
  const price = plus?.price ?? currentPrice
  const now = grosze(price?.price)
  if (!price || now === null) return null
  const words = `${plus?.highlightText ?? ''} ${price.discount?.discountText ?? ''}`
  const about = price.basePrice?.text ?? ''
  const free = /(\d+)\s*\+\s*(\d+) gratis/i.exec(words)
  const several = /przy zakupie (\d+)/i.exec(about)?.[1] ?? /przy zakupie (\d+)/i.exec(words)?.[1]
  // The lowest price of 30 days is not the price before, unless Lidl says it is both.
  const before = /najniższa cena/i.test(about) && !/poza promocj/i.test(about) ? null : grosze(price.oldPrice)
  const priceGr = free ? Math.floor((now * Number(free[1])) / (Number(free[1]) + Number(free[2]))) : now
  const regularPriceGr = free ? now : before
  const condition = [free ? `${free[1]} + ${free[2]} gratis` : several && `przy zakupie ${several}`, plus && 'z aplikacją Lidl Plus'].filter(Boolean).join(', ')
  return { price, priceGr, regularPriceGr: regularPriceGr !== null && regularPriceGr > priceGr ? regularPriceGr : null, condition: condition || null }
}

function lidlOffer(product: LidlProduct): SiteOffer | null {
  const found = isLidlFood(product) ? lidlPrice(product) : null
  if (!found) return null
  const { price, priceGr, regularPriceGr, condition } = found
  const day = (moment: number | string | undefined) => (moment === undefined || moment === null ? null : localDateAt(new Date(typeof moment === 'number' ? moment * 1000 : moment), 'Europe/Warsaw'))
  const ends = [day(product.storeEndDate), day(price.endDate)].filter((date) => date !== null).sort()
  const validFrom = day(product.storeStartDate)
  if (!validFrom || !ends[0] || validFrom > ends[0]) return null
  const { title, bare } = lidlName(product)
  const what = bare.replace(/,?\s*(X+L|luzem)\b/gi, '').trim() || bare
  return {
    key: `${product.erpNumber}:${ends[0]}`,
    url: new URL(product.canonicalPath, 'https://www.lidl.pl').href,
    photo: product.image ?? null,
    barcode: null,
    draft: {
      name: title.slice(0, 160),
      product: what.toLowerCase().slice(0, 80),
      category: lidlCategory(product),
      ...packed(price.packaging?.text),
      priceGr,
      regularPriceGr,
      condition,
      validFrom,
      validTo: ends[0]
    }
  }
}

const lidl: Source = {
  hosts: ['www.lidl.pl', 'endpoints.leaflets.schwarz', 'imgproxy.leaflets.schwarz'],
  async *offers(get) {
    const found = new Set<string>()
    for (const page of LIDL_FOOD) {
      for await (const html of lidlParts(get, page)) {
        for (const [, data] of html.matchAll(/data-grid-data="([^"]*)"/g)) {
          const offer = lidlOffer(JSON.parse(plain(data!)) as LidlProduct)
          if (!offer || found.has(offer.key)) continue
          found.add(offer.key)
          yield offer
        }
      }
    }
    if (found.size === 0) throw new Error('no offers found on the site')
  },
  async list(get) {
    const links = (await get('https://www.lidl.pl/c/nasze-gazetki/s10008614')).matchAll(/\/l\/pl\/gazetki\/([a-z0-9-]+)\/ar\/0/g)
    const leaflets: Leaflet[] = []
    for (const slug of unique([...links].map((link) => link[1]!))) {
      // Not only those of the week have food ("rewolucja-cenowa-…"). Its catalogues have clothes, tools, toys or alcohol.
      if (/(^|-)katalog(-|$)/.test(slug)) continue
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
  const { hosts, list, readBySite } = SOURCES[chain]
  const all = (await list(asked(hosts), today)).filter(({ pages }) => pages.length > 0)
  if (all.length === 0 && !readBySite) throw new Error(`no leaflets found at ${chain}`)
  const day = (date: LocalDate | null) => (isLocalDate(date) ? date : null)
  return all.map((leaflet) => ({ ...leaflet, title: leaflet.title.slice(0, 120), validFrom: day(leaflet.validFrom), validTo: day(leaflet.validTo) })).filter((leaflet) => !NOT_GROCERIES.test(leaflet.title) && isCurrent(leaflet, today))
}

/**
 * Pages of these hosts as text, one after another.
 * @param pace how many times longer than usual to wait before each, where a site asks for that.
 */
export const asked = (hosts: string[], pace?: number): Get => async (url) => {
  const answer = await ask(url, hosts, LARGEST_PAGE, pace)
  // The maps of a site come packed, as files.
  const packedFile = answer[0] === 0x1f && answer[1] === 0x8b
  return (packedFile ? gunzipSync(answer, { maxOutputLength: LARGEST_MAP }) : answer).toString('utf8')
}

/** A page of a chain as text, asked for as everything here is: slowly, and only of its own hosts. */
export const pageOf = (chain: LeafletChain, url: string): Promise<string> => asked(SOURCES[chain].hosts)(url)

/** What the site of a chain has on offer today and later, one after another; nothing for a chain whose site is not read. */
export async function* siteOffersOf(chain: LeafletChain, today: LocalDate, isKnown: IsKnown = () => false): AsyncGenerator<SiteOffer> {
  const { hosts, offers } = SOURCES[chain]
  if (offers) for await (const offer of offers(asked(hosts), today, isKnown)) if (offer.draft.validTo >= today) yield offer
}
