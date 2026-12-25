/**
 * Stand-ins for the sites of the chains, in the shape they had on 2026-12-20, for the API tests
 * and the end-to-end server. The leaflets are made up.
 */
import { gzipSync } from 'node:zlib'

/** The smallest PNG there is. What is "printed" on it, the stand-in for the model knows. */
export const PICTURE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

type Answer = string | Buffer | (() => Response)

/** Answers with what stands at an address, and 404 for the rest. The search of the shop at Glovo finds nothing where a test does not say what. */
export function leafletSites(sites: Record<string, Answer>) {
  const asked: string[] = []
  const stand: typeof fetch = async (input) => {
    const url = String(input)
    asked.push(url)
    const answer = sites[url] ?? (url.startsWith(GLOVO_SEARCH) ? (sites[GLOVO_SEARCH] ?? glovoFound()) : undefined)
    if (answer === undefined) return new Response('not here', { status: 404 })
    return typeof answer === 'function' ? answer() : new Response(typeof answer === 'string' ? answer : new Uint8Array(answer))
  }
  return { fetch: stand, pauseMs: 0, asked }
}

/** Nuxt writes its data as one flat list, with places in that list in place of values. */
function flat(value: unknown): string {
  const list: unknown[] = []
  const put = (item: unknown): number => {
    const at = list.push(null) - 1
    if (Array.isArray(item)) list[at] = item.map(put)
    else if (typeof item === 'object' && item !== null) list[at] = Object.fromEntries(Object.entries(item).map(([key, inner]) => [key, put(inner)]))
    else list[at] = item
    return at
  }
  put(value)
  return JSON.stringify(list)
}

/** A product Dino says is on a page of its leaflet. */
export interface DinoSpot {
  id: number
  name: string
}

export interface DinoLeaflet {
  id: number
  name: string
  from: string
  to: string
  pages: string[]
  type?: string
  /** By the name of the page. */
  spots?: Record<string, DinoSpot[]>
}

export const DINO = 'https://marketdino.pl/gazetki/lista/standard'
export const dinoPage = (name: string) => `https://api.marketdino.pl/media/pdf/promo_news_pages/${name}.webp`

export function dinoList(...leaflets: DinoLeaflet[]): string {
  const data = leaflets.map(({ id, name, from, to, pages, type = 'in_store', spots = {} }) => ({
    id,
    name,
    activeFrom: `${from} 00:00:00`,
    activeTo: `${to} 23:00:00`,
    promoNewsType: type,
    pages: pages.map((page) => ({
      file: { file: dinoPage(page) },
      isAlcohol: page.startsWith('alcohol'),
      hotspots: (spots[page] ?? []).map(({ id: product, name: called }) => ({ product: { id: product, name: called, price: '9.99', slug: `x-${product}` }, xPosition: 10.5, yPosition: 55.9, isAlcohol: page.startsWith('alcohol') }))
    }))
  }))
  return `<html><script type="application/json" id="__NUXT_DATA__">${flat({ data })}</script></html>`
}

export const dinoPageOf = (id: number) => `https://marketdino.pl/produkt/x-${id}`
/** The map of its site: the pages of these products, and one that is of none. */
export const DINO_MAP = 'https://marketdino.pl/sitemap.xml'
export const dinoMap = (...ids: number[]) => `<urlset>${['https://marketdino.pl/o-nas', ...ids.map(dinoPageOf)].map((url) => `<url><loc>${url}</loc></url>`).join('')}</urlset>`
export const dinoPhoto = (id: number) => `https://api.marketdino.pl/media/products/${id}.webp`
/** The page of a product: its price today, the shelf it stands on, and its barcodes, those of the scales of the shop among them. One that only shows it has neither a price nor a shelf (null). */
export function dinoProductPage(id: number, name: string, { shelf = ['Nabiał', 'Masło'], codes = [], alcohol = false, ...price }: { shelf?: [string, string] | null, codes?: string[], alcohol?: boolean, price?: string | null, oldPrice?: string, specialPriceConditions?: string, xyPromo?: string, unit?: string } = {}): string {
  const product = {
    id,
    details: { name, isAlcohol: alcohol },
    photos: [{ main: false, file: { url: 'https://api.marketdino.pl/media/products/back.webp' } }, { main: true, file: { url: dinoPhoto(id) } }],
    price: price.price === null ? null : { price: '4.99', oldPrice: null, specialPriceConditions: null, xyPromo: null, unit: 'szt.', ...price },
    slug: `x-${id}`,
    barcodes: codes.map((value) => ({ value, type: 'EAN' })),
    category: shelf && { name: shelf[1].toUpperCase(), parentName: shelf[0] },
    categoryPath: []
  }
  return `<html><script type="application/json" id="__NUXT_DATA__">${flat({ data: { product } })}</script></html>`
}

// ---- the sites with products ------------------------------------------------------------------

const quoted = (text: string) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;')

export const LIDL_FOOD = 'https://www.lidl.pl/c/zywnosc-i-napoje/s10068374'
export const lidlPhoto = (id: string) => `https://www.lidl.pl/assets/${id}.png`

/** A product as the pages of Lidl carry it, in the parts that are read. */
export const lidlProduct = (id: string, title: string, { brand = '', category = 'Ser, nabiał i jaja/Masło', plus = false, highlight = '', price = {}, ...more }: Record<string, unknown> & { brand?: string, category?: string, plus?: boolean, highlight?: string, price?: object } = {}) => {
  const full = { price: 4.99, endDate: '2026-12-23T22:59:59Z', packaging: { text: '200 g' }, ...price }
  return {
    erpNumber: id,
    fullTitle: `${brand} ${title}`.trim(),
    canonicalPath: `/p/x/p${id}`,
    image: lidlPhoto(id),
    ...(brand && { brand: { name: brand } }),
    ageRestriction: false,
    keyfacts: { title, wonCategoryPrimary: `Światy potrzeb/Żywność i żywność w pobliżu/${category}` },
    regionsPrices: { 1: plus ? { currentLidlPlusPrice: { price: full, highlightText: highlight } } : { currentPrice: full } },
    // Midnight of 21 December in Poland.
    storeStartDate: 1797807600,
    ...more
  }
}
export const lidlPage = (...products: object[]) => products.map((product) => `<div data-grid-data="${quoted(JSON.stringify(product))}"></div>`).join('')

/** One part of a longer list, which says how many products there are in all, as Nuxt writes a number that may change. */
export const lidlPart = (all: number, ...products: object[]) => `${lidlPage(...products)}<script type="application/json" id="__NUXT_DATA__">${JSON.stringify([{ numFound: 1, products: 3 }, ['Ref', 2], all, []])}</script>`

/** The map of its site: what the shops sell, and one thing that is only sent home. */
export const LIDL_MAP = 'https://www.lidl.pl/p/export/PL/pl/product_sitemap.xml.gz'
export const lidlMap = (...ids: string[]) => gzipSync(`<urlset>${[...ids.map((id) => `x/p${id}`), 'wiertarka/p100014881', 'mila-s-world-karma/p11000099'].map((path) => `<url>\n<loc>https://www.lidl.pl/p/${path}</loc>\n</url>`).join('')}</urlset>`)
export const lidlPageOf = (id: string) => `https://www.lidl.pl/p/x/p${id}`

/** One of the kinds a product is sold in: a number of 11 digits, a barcode, and the photographs of the page unless it has its own. */
export const lidlKind = (product: ReturnType<typeof lidlProduct>, number: string, which: string, { ean, own = false, price }: { ean?: string, own?: boolean, price?: object } = {}) => {
  const id = `${product.erpNumber}${number}`
  const photos = own ? [`${id}-front`, `${id}-back`] : [product.erpNumber]
  return {
    erpNumber: id,
    fullTitle: `${product.fullTitle} (${which})`,
    canonicalPath: `/p/x/p${id}`,
    ...(product.brand && { brand: product.brand }),
    ...(ean && { ean }),
    media: { gallery: { havingOwnImages: own, images: photos.map((_, at) => -1 - at) }, imageMap: Object.fromEntries(photos.map((photo, at) => [-1 - at, { largeUrl: lidlPhoto(photo) }])) },
    regionsPrices: price ? { 1: { currentPrice: price } } : product.regionsPrices
  }
}

/** The page of one product, with the kinds it is sold in and its photographs, each with what it shows in words: the brand and the first photograph are only in the part for search engines. */
export const lidlProductPage = (product: ReturnType<typeof lidlProduct>, eans: string[] = [], { kinds = [], selected = product.erpNumber, photos = {} }: { kinds?: ReturnType<typeof lidlKind>[], selected?: string, photos?: Record<string, string> } = {}) => {
  const { image, brand, ...rest } = { brand: undefined, ...product }
  const linked = { '@type': 'Product', name: product.keyfacts.title, brand: brand ?? { '@type': 'Brand', name: "'" }, gtin13: eans.filter((code) => code.length === 13), image }
  // The page keeps its products by their numbers, and says which kind it shows first.
  const variants = Object.fromEntries(kinds.map((kind) => [kind.erpNumber, kind]))
  const shown = Object.entries(photos)
  const media = { gallery: { havingOwnImages: true, images: shown.map((_, at) => at + 1) }, imageMap: Object.fromEntries(shown.map(([photo, accessibility], at) => [at + 1, { largeUrl: lidlPhoto(photo), accessibility }])) }
  const products = { productId: product.erpNumber, selected, byId: { [product.erpNumber]: { ...rest, eans, media, variants } } }
  return `<script type="application/ld+json">${JSON.stringify(linked)}</script><script type="application/json" data-ssr="true" id="__NUXT_DATA__">${flat({ pinia: { products } })}</script>`
}

/** The pages of its food and of its own brands, which name more than the map of its site. */
export const LIDL_LISTS = [
  'c/zywnosc-i-napoje/s10068374',
  ...['owoce-i-warzywa/h10071012', 'mieso-i-drob/h10095752', 'sery-nabial-i-jaja/h10095761', 'ryby-i-owoce-morza/h10071050', 'mrozonki-mrozona-zywnosc/h10071049', 'napoje/h10071022', 'piekarnia/h10096086', 'spizarnia/h10096095', 'slodycze-i-przekaski/h10096205', 'dania-gotowe/h10071020', 'kawa-herbata-i-kakao/h10071683'].map((page) => `h/${page}`),
  ...['pilos/s10015077', 'pikok/s10012365', 'piratki/s10014600', 'produkty-roslinne/s10033872', 'baresa/s10021178', 'freshona-konserwy/s10021912', 'alesto/s10098747', 'crownfield/s10008991', 'piekarnia-lidla/s10008570'].map((page) => `c/${page}`)
].map((path) => `https://www.lidl.pl/${path}`)
/** Links to the pages of products, by the end of their address. */
export const lidlLinks = (...paths: string[]) => paths.map((path) => `<a href="/p/${path}" class="product-grid-box__link">x</a>`).join('')
export const lidlCardPhoto = (asset: number) => `https://www.lidl.pl/static/assets/card-${asset}.png`
/** A card of a page of a brand: a name, what kind or how much under it, and a photograph. One with a link is about something else. */
export const lidlCard = (number: number | null, claim: string, under = '', { asset = number ?? 1, picture = `/static/assets/card-${asset}.png`, caption = '', link }: { asset?: number, picture?: string, caption?: string, link?: string } = {}) => {
  const seen = number === null ? '' : ` data-unified-impression="${encodeURIComponent(JSON.stringify({ promotionId: number, promotionName: 'Card_Section', creativeName: claim }))}"`
  const card = `<div class="ATheContentPageCard"><div class="ATheContentPageCard__ImageWrapper"><img alt="${quoted(caption)}" src="${quoted(picture)}" class="ATheContentPageCard__Image"></div><header class="ATheContentPageCard__Header"><div class="ATheContentPageCard__Content"><div class="ATheContentPageCard__Claim">${quoted(claim)}</div><p class="ATheContentPageCard__Subclaim">${quoted(under)}</p></div></header></div>`
  return `<li${seen} class="ATheContentPageCardList__Item">${link ? `<a href="${link}">${card}</a>` : card}</li>`
}

export const BIEDRONKA_MAP = 'https://zakupy.biedronka.pl/sitemap.xml'
/** The map of the shop: its parts, the pages of the products with these numbers, and a page whose number is too short for a product. */
export const biedronkaMap = (parts: string[], products: string[] = []) =>
  `<urlset>${[...parts.map((part) => `${part}/`), ...products.map((id) => `x-${id}.html`), 'x-1.html'].map((path) => `<url><loc>https://zakupy.biedronka.pl/${path}</loc></url>`).join('')}</urlset>`
export const BIEDRONKA_FOOD = ['artykuly-spozywcze', 'dania-gotowe', 'mieso', 'mrozone', 'nabial', 'napoje-2', 'owoce', 'piekarnia', 'warzywa', 'dla-dzieci/jedzenie-dla-dzieci']
export const BIEDRONKA_NOT_FOOD = ['dla-domu', 'dla-dzieci', 'dla-zwierzat', 'drogeria']
export const biedronkaPart = (part: string) => `https://zakupy.biedronka.pl/${part}/`
/** What the shop shows in place of a photograph it has not. */
export const BIEDRONKA_NO_PHOTO = 'https://zakupy.biedronka.pl/assets/brak-zdjecia.svg'
export const biedronkaTiles = (...products: { id: string, name: string, pack?: string, photo?: string }[]) =>
  products
    .map(
      ({ id, name, pack = '', photo = `/dw/${id}.jpg?sw=370&sm=fit` }) =>
        `<div class="product-tile" data-itemid="${id}"><a href="/x-${id}.html"></a><img class="tile-image__img" src="${quoted(photo)}"><div class="product-tile__name" itemprop="name">\n${quoted(name)}\n</div><div class="packaging-details">${pack}</div></div>`
    )
    .join('')
export const biedronkaPhoto = (id: string) => `https://zakupy.biedronka.pl/dw/${id}.jpg?sw=370&sm=fit`
export const biedronkaPageOf = (id: string) => `https://zakupy.biedronka.pl/x-${id}.html`
/** The table of values as the shop prints it: what for in the head, and a row for each. */
export const biedronkaTable = (rows: [string, string][], per: string | null = 'W 100 g') =>
  `<table class="product-description__table">${per ? `<thead><tr><th></th><th>${per}</th></tr></thead>` : ''}<tbody>${rows.map(([name, value]) => `<tr> <td>${name}</td> <td>${value}</td> </tr>`).join('')}</tbody></table>`
const biedronkaIngredients = (list: string) => list && `<li><span class="product-description__attribute-label">Składniki: </span>\n<span class="product-description__attribute-value">\n<p>${list}</p>\n</span></li>`
export const biedronkaPage = (brand: string, table = '', ingredients = '') =>
  `<script type="application/ld+json">{"@type":"BreadcrumbList"}</script><script type="application/ld+json">${JSON.stringify({ '@type': 'Product', brand: { name: brand } })}</script>${biedronkaIngredients(ingredients)}${table}`

/** The photograph of a product as its page shows it to search engines: large, without a size. */
export const biedronkaLargePhoto = (id: string) => `https://zakupy.biedronka.pl/dw/image/v2/hi-res/${id}.jpg`

/**
 * The page of a product as the shop has it for those no part lists: what it tells search engines,
 * the parts above it, the tiles of other products, and its size under the name, now in a box of
 * its own and now not. `sku` is the number of the product the address leads to.
 */
export function biedronkaProductPage(id: string, name: string, { trail, brand = 'Biedronka', sku = id, size = '<div class="packaging-details">0.1kg</div>', table = '', ingredients = '' }: { trail: string[], brand?: string, sku?: string, size?: string, table?: string, ingredients?: string }): string {
  const linked = { '@context': 'https://schema.org', '@type': 'Product', name, brand: { '@type': 'Brand', name: brand }, image: [biedronkaLargePhoto(sku)], sku, url: biedronkaPageOf(sku) }
  const crumb = (href: string, called: string) => `<div class="breadcrumb__element" itemprop="itemListElement" itemscope="" itemtype="https://schema.org/ListItem"><a class="breadcrumb__link" itemprop="item" title="Idź do ${quoted(called)}" href="${href}"><span itemprop="name">${called}</span></a></div>`
  const crumbs = [crumb('/', 'Biedronka'), ...trail.map((part) => crumb(`/${part}/`, part)), crumb('javascript:void(0)', name)].join('')
  return [
    `<script type="application/ld+json">${JSON.stringify(linked)}</script>`,
    `<div class="breadcrumb" itemscope="" itemtype="https://schema.org/BreadcrumbList">${crumbs}</div>`,
    biedronkaTiles({ id: '0000000099', name: 'Polecany produkt 5 kg', pack: '5kg' }),
    `<h1 class="js-product-name product-description__name">\n${name}\n</h1><div class="product-description__info">${size}</div>`,
    biedronkaIngredients(ingredients),
    table
  ].join('\n')
}

// ---- the shop of Biedronka at Glovo ---------------------------------------------------------------

export const GLOVO = 'https://glovoapp.com/pl/pl/warszawa/stores/biedronka-waw'
export const glovoPageOf = (part: string) => `${GLOVO}?content=${encodeURIComponent(part)}`
/** What it answers here is the answer to every word a test does not name. */
export const GLOVO_SEARCH = `${GLOVO}?search=`
export const glovoSearchFor = (words: string) => `${GLOVO_SEARCH}${encodeURIComponent(words)}`
export const glovoPhoto = (id: string) => `https://glovo.dhmedia.io/image/${id}.jpg`

export interface GlovoTile {
  id: string
  name: string
  /** In złoty. */
  price?: number
  /** The price after a reduction; the one above is then the price before it. */
  reduced?: number
  eans?: string
  photo?: string
}

/** What the page builds itself from is carried in scripts, a text cut in pieces anywhere. */
const carried = (text: string) => `<html><body>${(text.match(/[^]{1,300}/g) ?? []).map((piece) => `<script>self.__next_f.push([1,${JSON.stringify(piece)}])</script>`).join('')}</body></html>`
const contentOf = (data: object) => carried(`7:["$","$L1f",null,${JSON.stringify({ initialCategoryUnavailable: false, initialStoreContent: { data } })}]`)

/** Its front page, which leads to its parts: "sery-c.12" of "nabial-sc.1". */
export const glovoFront = (...parts: string[]) =>
  contentOf({ activeElementSlug: 'top', body: parts.map((part) => ({ type: 'CAROUSEL', data: { slug: part.split('/').at(-1), action: { data: { path: `/v4/stores/1/addresses/2/content/main?nodeType=DEEP_LINK&link=${part}` } }, elements: [] } })) })

/** The page of a part: the products of its first group, and a place for another one, which comes only as somebody scrolls. The barcodes stand in what is told about a tile being looked at. */
export const glovoPage = (part: string, group: string, ...tiles: GlovoTile[]) =>
  contentOf({
    activeElementSlug: part.split('/').at(-1),
    body: [
      {
        type: 'GRID',
        data: {
          slug: group,
          elements: tiles.map(({ id, name, price, reduced, eans, photo = glovoPhoto(id) }) => ({
            type: 'PRODUCT_TILE',
            data: { id, name, price, imageUrl: photo, promotions: reduced === undefined ? [] : [{ type: 'PERCENTAGE_DISCOUNT', price: reduced }] },
            actions: [{ trigger: 'onImpression', data: { events: [{ name: 'product_impressions.loaded', data: { productSKU: id, ...(eans !== undefined && { eans }) } }] } }]
          }))
        }
      },
      { type: 'CONTENT_PLACEHOLDER', data: { slug: 'inne-s.99', contentUri: 'https://api.glovoapp.com/v4/stores/1/addresses/2/content/partial?id=99' } }
    ]
  })

const NOTHING_FOUND = { type: 'NO_RESULTS', data: { searchQuery: 'kefir' } }
/** What its search shows: rows with less than a tile has, no barcode and only the end of the address of the photograph. */
export const glovoFound = (...rows: Omit<GlovoTile, 'eans'>[]) =>
  contentOf({
    body: [
      {
        type: 'LIST',
        data: {
          slug: 'search-results',
          elements: rows.length === 0 ? [NOTHING_FOUND] : rows.map(({ id, name, price, reduced, photo = `${id}.jpg` }) => ({
            type: 'PRODUCT_ROW',
            data: { id, name, price, imageId: `dh:${photo}`, promotions: reduced === undefined ? [] : [{ type: 'PERCENTAGE_DISCOUNT', price: reduced }], actions: [] }
          }))
        }
      }
    ]
  })
/** Asked more than twenty times a minute it answers with this. */
export const glovoTurnedAway = () => contentOf({ body: [{ type: 'LIST', data: { slug: 'search-results', elements: [{ type: 'ERROR', data: { title: 'Coś poszło nie tak' } }] } }] })
