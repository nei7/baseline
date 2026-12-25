/**
 * E.Leclerc. Each shop of this chain is run by somebody else, with a range, prices and a site of its own. Of the thirteen that
 * sell online, ten met a program with a check of who is there on 25 December 2026, and one showed only the first fifty products
 * of a shelf. These two, both in Warsaw, answered a program like anybody else:
 *
 * Bielany (leclerc.com.pl) had 15,000 things to eat and drink, on lists of 24. The barcode of a thing, its ingredients and its
 * values are only on a page of its own.
 *
 * Ursynów (leclerc.warszawa.pl) had 9,400. Its pages ask the shop's server in GraphQL, and that tells anybody, 250 products at a
 * time. The number of a product is its barcode, and most have a brand, but there is not a word of what is in them.
 *
 * What both sell is not put together here: the app does that itself, by the barcode or by the same words and size.
 */
import { type Question, Refused, unlessGone } from '../../http/asking'
import { squeezed } from '../../nutrition/product-catalog'
import type { ProductFacts } from '../facts'
import { type Element, attributeOf, linesOf, textIn, treeOf, within } from '../html'
import { textOf, valuesIn } from '../labels'
import type { Ask, ListedShop, PageSays, Tile } from '../tiles'

const BIELANY = 'https://leclerc.com.pl'
const URSYNOW = 'https://leclerc.warszawa.pl'

/** What does not come is asked for once more, as half an hour of questions would be lost with it. What is refused is not. */
const again = (ask: Ask, url: string, question?: Question): Promise<string> =>
  ask(url, question).catch((error: unknown) => {
    if (error instanceof Refused && error.status < 500) throw error
    return ask(url, question)
  })

// ---- shelves ------------------------------------------------------------------------------------

/** What the two widest shelves above a food are called. Further down there are racks to dry it on, and boxes to keep it in. */
const FOOD = /spożywcze|nabiał|mrożonki|mięso|wędliny|ryby|owoce|pieczywo|słodycze|słodkie|napoje|dania gotowe|kuchnie świata|roślinne|zdrowa żywność|jedzenie dla dzieci|odżywiania|susze|świąteczny stół/i
const NO_FOOD = /zwierz|suplement/i
function isFood(path: readonly string[]): boolean {
  const widest = path.slice(0, 2).join(' > ')
  return FOOD.test(widest) && !NO_FOOD.test(widest)
}

/** By a shelf or by the name, as "Deserek po 6. miesiącu" may stand among yoghurts. */
const FOR_CHILDREN = /(?:żywność|jedzenie) dla dzieci|po \d+\.? miesi/i

/** Shelves that say where a thing is from, when it is eaten or whom it is good for: less and less of what it is. */
const VAGUE = [/^(?:kuchni|bez )/i, /^(?:boże|wielkanoc|oferty)/i, /^(?:strefa|zdrowa żywność|produkty roślinne)/i]
/** 0 for a shelf of things of one kind. Most of what stands on the others stands on one of those as well, and that one counts. */
const vagueness = (path: readonly string[]): number => 1 + VAGUE.findLastIndex((words) => path.some((shelf) => words.test(shelf)))

// ---- names --------------------------------------------------------------------------------------

/** A supplement has to be called that by law. */
const SUPPLEMENT = /suplement diety|odżywka białkowa|(?<!\p{L})whey(?!\p{L})/iu
/** What stands among food all the same: bottles to be brought back, a basket for presents, what sushi is made and eaten with. */
const NOT_EATEN = /^(?:pet butelka|szklo butelka|aluminium puszka|kosz \+)|mata bambusowa|pałeczki (?:bambusowe|do sushi)|odświeżacz powietrza/i
/** Among the drinks without alcohol. */
const CIDER = /(?<!\p{L})cydr(?!\p{L})(?!.*(?:bezalkohol|0 ?%))/iu
const isEaten = (name: string): boolean => !SUPPLEMENT.test(name) && !NOT_EATEN.test(name) && !CIDER.test(name)

const MEASURE = /(?:\d+\s*x\s*)?\d+(?:[.,]\d+)?\s*(?:kg|g|ml|cl|l|szt)(?![\p{L}\d])/giu
/** The size a name has last, but for what is in brackets, as the pieces of a pack are: "40 g (20 x 2 g)". */
const sizeIn = (name: string): string | null => (name.replace(/\([^)]*\)/g, ' ').match(MEASURE) ?? name.match(MEASURE))?.at(-1) ?? null

/**
 * The brand in front of a name, in capitals: "PIĄTNICA Twaróg", "HiPP BIO Kaszka". A letter alone, or a word that says how
 * large or how good a thing is, already belongs to the thing.
 */
const IN_CAPITALS = /^(?:[^\p{Ll}\s]+ )*(?!(?:[AIOUWZ]|XX?L|WW|BIO|NRT) )[^\p{Ll}\s]*\p{Lu}[^\p{Ll}\s]*(?= .*\p{Ll}{3})|^\p{Lu}+\p{Ll}+\p{Lu}\S*(?= )/u
/** What the shop bakes or weighs itself has no brand, and there the thing is in capitals: "KARP dzwonko". */
const FRESH = /świeże|na wagę|wagowe|wyroby cukiernicze|^mięso$|^owoce i warzywa$/i

const LONGEST_BRAND = 6
/** The longest front of a name that is a brand, as long as something is left of the name. */
function brandOf(name: string, brands: ReadonlyMap<string, string>): string | null {
  const words = name.split(' ')
  for (let count = Math.min(LONGEST_BRAND, words.length - 1); count > 0; count--) {
    const brand = brands.get(squeezed(words.slice(0, count).join(' ')))
    if (brand) return brand
  }
  return null
}

/** "KARCZEK WIEPRZOWY bez kości" */
const unshouted = (name: string): string => name.replace(/^\P{Ll}+(?= |$)/u, (front) => front.charAt(0) + front.slice(1).toLowerCase())

// ---- Ursynów ------------------------------------------------------------------------------------

interface Category { id: number, name: string, children?: Category[] | null }

interface Item {
  sku: string
  name: string
  brand_name: string | null
  url_key: string
  /** "000.400" */
  value_per_unit: string | null
  content_unit: string | null
  special_from_date: string | null
  special_to_date: string | null
  small_image: { url: string } | null
  price_range: { minimum_price: { final_price: { value: number }, regular_price: { value: number } } }
  categories: { id: number }[]
}
const FIELDS = 'sku name brand_name url_key value_per_unit content_unit special_from_date special_to_date small_image { url } price_range { minimum_price { final_price { value } regular_price { value } } } categories { id }'

/** A question has to say how far down it looks. There were four shelves one in another. */
const TREE = `{ categoryList { ${'id name children { '.repeat(6)}id name${' }'.repeat(6)} } }`
/** That takes the shop three seconds, and twice as many take twice as long. */
const AT_A_TIME = 250

async function ursynowSays<Answer>(ask: Ask, question: string): Promise<Answer> {
  const { data, errors } = JSON.parse(await again(ask, `${URSYNOW}/graphql?query=${encodeURIComponent(question)}`)) as { data?: Answer | null, errors?: { message: string }[] }
  // What goes wrong there is told in an answer like any other.
  if (!data || errors) throw new Error(`E.Leclerc Ursynów: ${errors?.[0]?.message ?? 'no data'}`)
  return data
}

/** Every shelf by its number, with the names of those above it. */
function pathsOf(categories: readonly Category[], above: readonly string[] = []): [number, string[]][] {
  return categories.flatMap(({ id, name, children }) => {
    const path = [...above, name.trim()]
    return [[id, path], ...pathsOf(children ?? [], path)]
  })
}

/** All that stands on the shelves of food, in one question, so that nothing comes twice. */
async function itemsOfUrsynow(ask: Ask): Promise<{ items: Item[], paths: Map<number, string[]> }> {
  const { categoryList } = await ursynowSays<{ categoryList: Category[] }>(ask, TREE)
  const paths = new Map(pathsOf(categoryList.flatMap(({ children }) => children ?? [])))
  const widest = [...paths].flatMap(([id, path]) => (isFood(path) && !isFood(path.slice(0, -1)) ? [`"${id}"`] : []))
  const items: Item[] = []
  for (let page = 1, pages = 1; page <= pages; page++) {
    const question = `{ products(filter: { category_id: { in: [${widest.join()}] } }, pageSize: ${AT_A_TIME}, currentPage: ${page}, sort: { name: ASC }) { page_info { total_pages } items { ${FIELDS} } } }`
    const { products } = await ursynowSays<{ products: { page_info: { total_pages: number }, items: Item[] } }>(ask, question)
    if (products.items.length === 0) throw new Error(`E.Leclerc Ursynów has nothing on page ${page}`)
    items.push(...products.items)
    pages = products.page_info.total_pages
  }
  return { items, paths }
}

const FOR_HOME = /^(?:drogeria|dla domu|dla zwierząt)/i
/** Mostly by its two letters: "WM Kasza gryczana", "BIO WM Olej kokosowy". */
const OWN_BRAND = /^(bio )?(?:wmi?|wiodąca marka) /i

function tileOfUrsynow({ sku, name: written, categories, price_range: { minimum_price: price }, ...item }: Item, paths: ReadonlyMap<number, string[]>, brands: ReadonlyMap<string, string>): Tile | null {
  const name = written.replace(/\s+/g, ' ').trim()
  const shelves = categories.flatMap(({ id }) => (paths.has(id) ? [paths.get(id)!] : []))
  const [path] = shelves.filter(isFood).toSorted((a, b) => vagueness(a) - vagueness(b) || b.length - a.length)
  // Soap stands on the shelf of what is organic, too. A set of several things has a name in place of a number, and the price of one of them.
  if (!path || (vagueness(path) > 0 && shelves.some(([widest]) => FOR_HOME.test(widest!))) || !isEaten(name) || !/^\d+$/.test(sku)) return null
  const [now, always] = [Math.round(price.final_price.value * 100), Math.round(price.regular_price.value * 100)]
  const photo = item.small_image?.url.split('?')[0]
  return {
    id: `u${sku}`,
    name: name.replace(OWN_BRAND, '$1'),
    brand: OWN_BRAND.test(name) ? 'Wiodąca Marka' : (brandOf(name, brands) ?? (item.brand_name?.trim() || null)),
    url: `${URSYNOW}/${item.url_key}`,
    photo: photo && !photo.includes('placeholder') ? photo : null,
    path,
    size: sizeIn(name) ?? `${Number(item.value_per_unit)} ${item.content_unit}`,
    // What is weighed has a number that begins with 2, and the price of a kilogram, also where the name says 400 g.
    byWeight: /^2\d{12}$/.test(sku) && item.content_unit === 'kg' && Number(item.value_per_unit) === 1,
    priceGr: now,
    ...(always > now && { regularPriceGr: always, offerFrom: item.special_from_date?.slice(0, 10) ?? null, offerTo: item.special_to_date?.slice(0, 10) ?? null }),
    // The short codes, of eight digits, have zeros in front of them.
    barcode: sku.replace(/^0{5}(?=\d{8}$)/, ''),
    ...(FOR_CHILDREN.test([name, ...shelves.flat()].join()) && { forChildren: true }),
    shop: 'Warszawa, Ursynów'
  }
}

// ---- Bielany ------------------------------------------------------------------------------------

/** A page of a megabyte or two comes in a thirtieth of that. */
const PACKED: Question = { headers: { 'Accept-Encoding': 'gzip' } }

/** The menu on every page: the widest shelves, the names over groups of others, and those. */
const IN_MENU = /<li class="(main-menu__item|submenu-main__item(?: submenu-main__item--title)?)[^"]*" data-id="(\d+)">\s*<a [^>]*href="https:\/\/leclerc\.com\.pl\/([^"/]+)"[^>]*>([\s\S]*?)<\/a>/g
/** Healthy food. All but 300 things there stand on shelves of their kind as well, so it is read as one list: 69 pages, and not 107. */
const AS_ONE = /^strefa/i

interface Shelf { path: string[], address: string }

/** The shelves of food that have no others below them. */
function shelvesOf(html: string): Shelf[] {
  let path: string[] = []
  const all = [...html.matchAll(IN_MENU)].map(([, kind = '', id, slug, title = '']) => {
    const above = kind.startsWith('main') ? 0 : kind.endsWith('--title') ? 1 : 2
    path = [...path.slice(0, above), textOf(title)]
    return { path, address: `${BIELANY}/k/${id}/${slug}/name_asc` }
  })
  return all.filter(({ path }, at) => isFood(path) && (AS_ONE.test(path[0]!) ? path.length === 1 : (all[at + 1]?.path.length ?? 0) <= path.length))
}

function tileOfBielany(html: string, path: string[]): Tile | null {
  const [, url, title] = /product-listing-name"><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(html) ?? []
  const id = /value="(\d+)" class="product_id"/.exec(html)?.[1]
  if (!url || !title || !id) return null
  const name = textOf(title)
  const byWeight = /product-listing-quantity__unit">\s*kg\s*</.test(html)
  const price = /main-price">[\s\S]*?data-default="(\d+(?:,\d+)?)"/.exec(html)?.[1]
  return {
    id: `b${id}`,
    // What is weighed ends with the unit of its price.
    name: byWeight ? name.replace(/ 1 (?:kg|szt\.?)$/, '') : name,
    // A number behind the last slash is that of the shelf somebody came from.
    url: url.replace(/\/\d+$/, ''),
    // The one on a list is 201 pixels wide, the one on its page 448.
    photo: /data-src="([^"]+)"/.exec(html)?.[1]?.replace(/\/thumb_(?!page_)/, '/thumb_page_') ?? null,
    path,
    size: sizeIn(name),
    byWeight,
    priceGr: price ? Math.round(Number(price.replace(',', '.')) * 100) : null,
    shop: 'Warszawa, Bielany'
  }
}

/** All that stands on a shelf, sorted by name. */
async function tilesOn(ask: Ask, { path, address }: Shelf): Promise<Tile[]> {
  const tiles: Tile[] = []
  for (let page = 1, pages = 1; page <= pages; page++) {
    const html = await again(ask, `${address}/${page}`, PACKED).catch(page === 1 ? unlessGone : undefined)
    if (html === '') break
    const found = html.split('class="product-listing product-listing--listing').slice(1).flatMap((tile) => tileOfBielany(tile, path) ?? [])
    // An empty shelf, as that of water from abroad was, still has the menu above it.
    if (found.length === 0 && (page > 1 || html.search(IN_MENU) < 0)) throw new Error(`E.Leclerc Bielany has nothing at ${address}/${page}`)
    // Words cut out of a page keep all of that page in memory, and 800 pages are more than fit there. Copies of them do not.
    tiles.push(...structuredClone(found))
    pages = Math.max(page, ...[...html.matchAll(/pagination__page-number[^"]*" href="[^"?]*\/(\d+)/g)].map(([, number]) => Number(number)))
  }
  return tiles
}

/**
 * Shelf by shelf, which takes a hundred pages more than the widest ones alone would: only the narrow ones say that a neck is
 * pork and not a sausage, or that cherries are a jam.
 */
async function tilesOfBielany(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const shelves = shelvesOf(await again(ask, `${BIELANY}/`, PACKED)).toSorted((a, b) => vagueness(a.path) - vagueness(b.path))
  const byId = new Map<string, Tile>()
  for (const [at, shelf] of shelves.entries()) {
    for (const tile of await tilesOn(ask, shelf)) byId.set(tile.id, { ...(byId.get(tile.id) ?? tile), ...(FOR_CHILDREN.test([tile.name, ...shelf.path].join()) && { forChildren: true }) })
    if ((at + 1) % 20 === 0) tell(`Bielany: ${at + 1} of ${shelves.length} shelves read, ${byId.size} products`)
  }
  if (byId.size === 0) throw new Error('E.Leclerc Bielany has no food on its shelves')
  return [...byId.values()].filter(({ name }) => isEaten(name))
}

/** Brands by their letters alone: those that Bielany has in capitals, and those of Ursynów, which has a field for them and so writes them as people do. */
function brandsOf(items: readonly Item[], tiles: readonly Tile[]): Map<string, string> {
  const shouted = tiles.flatMap(({ name, path }) => (path.some((shelf) => FRESH.test(shelf)) ? [] : (IN_CAPITALS.exec(name)?.[0] ?? [])))
  return new Map([...shouted, ...items.flatMap(({ brand_name: brand }) => brand?.trim() || [])].map((brand) => [squeezed(brand), brand]))
}

/** Ursynów first: with some forty questions it soon shows if something is wrong. */
async function list(ask: Ask, tell: (text: string) => void): Promise<Tile[]> {
  const { items, paths } = await itemsOfUrsynow(ask)
  tell(`Ursynów: ${items.length} products`)
  const ofBielany = await tilesOfBielany(ask, tell)
  const brands = brandsOf(items, ofBielany)
  return [
    ...ofBielany.map((tile) => {
      const brand = brandOf(tile.name, brands)
      return brand ? { ...tile, brand } : { ...tile, name: unshouted(tile.name) }
    }),
    ...items.flatMap((item) => tileOfUrsynow(item, paths, brands) ?? [])
  ]
}

// ---- the page of a product at Bielany -----------------------------------------------------------

const isOf = (element: Element, name: string): boolean => attributeOf(element, 'class')?.split(' ').includes(name) ?? false

/** What stands under a heading, each time it does. */
function under(page: Element, heading: string): Element[] {
  return [...within(page)].flatMap((title) => {
    if (!isOf(title, 'c-product-section-header__title') || textIn(title) !== heading) return []
    const beside = title.parent!.parent!.children.filter((child) => typeof child !== 'string')
    return beside[beside.indexOf(title.parent!) + 1] ?? []
  })
}

const rowsOf = (table: Element): string[][] =>
  [...within(table)].filter((row) => isOf(row, 'l-table__row')).map((row) => [...within(row)].filter((cell) => isOf(cell, 'l-table__text')).map(textIn))

/** What is made of a thing with water or milk is not what is in the pack. */
const PREPARED = /przyrządz|przygotowan|gotowego|gotowej|naparu|napoju z|po rozpuszczeniu|po ugotowaniu/i

/**
 * The shop counts the values for 100 g itself, a unit to each row, and next to that has those of the label, in a table or in
 * one line. Only the label says when they are those of the drink or the soup made of a thing.
 */
function valuesOn(page: Element, { unit }: ProductFacts): PageSays['per100'] {
  const label = under(page, 'Wartości odżywcze')
  const rows = label.flatMap(rowsOf).map((cells) => cells.slice(0, 2).join(' '))
  const text = rows.join(' / ') || label.map(textIn).join(' ')
  const above = rows[0] ?? text.slice(0, 80)
  if (PREPARED.test(above) || (unit !== 'ml' && /100 ?m/i.test(above))) return null
  // "<0,5" takes three cells: "3", "<", "0.50000".
  const counted = under(page, 'Obliczona wartość odżywcza').flatMap(rowsOf).map(([name = '', value = '', sign = '', least = '']) => `${name} ${/^[<>]$/.test(sign) ? least : value}${name.includes('(kcal)') ? ' kcal' : ''}`)
  return valuesIn(`Wartość odżywcza ${counted.join(' / ')}`) ?? (/100 ?[gm]/i.test(above) ? valuesIn(`Wartość odżywcza ${text}`) : null)
}

/** Stands in place of a brand on what is the shop's own. */
const NO_BRAND = /^(?:marka własna|produkcja własna|wyrób własny)$/i

function read(html: string, product: ProductFacts): PageSays | null {
  if (!html.includes('schema.org/Product"')) return null
  // What people may be allergic to is in bold by a span, and that would be set apart from a bracket in front of it.
  const page = treeOf(html.replace(/<span style=[^>]*>([\s\S]*?)<\/span>/g, '<b>$1</b>'))
  const brand = textOf(/itemprop="brand"[\s\S]{0,200}?itemprop="name" content="([^"]*)"/.exec(html)?.[1] ?? '')
  // One on each line, a few of them with a comma of their own.
  const ingredients = under(page, 'Składniki').flatMap(linesOf).map((line, at, all) => (at === all.length - 1 || /[.,:;]$/.test(line) ? line : `${line},`))
  return {
    brand: brand === '' || NO_BRAND.test(brand) ? null : brand,
    barcode: /itemprop="gtin13">\s*(\d+)/.exec(html)?.[1] ?? null,
    ingredients: ingredients.join(' ') || null,
    per100: valuesOn(page, product)
  }
}

export const leclerc: ListedShop = {
  chain: 'E.Leclerc',
  hosts: ['leclerc.com.pl', 'leclerc.warszawa.pl'],
  photos: ['leclerc.com.pl', 'leclerc.warszawa.pl'],
  list,
  page: { of: ({ id, url }) => (id.startsWith('b') ? url : null), read }
}
