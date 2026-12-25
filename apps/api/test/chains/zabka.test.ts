/** What Żabka shows of its own, in the shape it had on 2026-12-25. What it says is made up. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { asked, askedInPieces, replaceSites } from '../../src/http/asking'
import { zabka, zabkaOwn } from '../../src/products/chains/zabka'
import type { ListedShop, Tile } from '../../src/products/tiles'
import { factsOf } from '../setup/online-shops'

const SITE = 'https://www.zabka.pl'
const UPLOADS = 'https://cdn.zabka.pl/wp-content/uploads/2026/11/25101010'
const MENU = `${SITE}/zabka-menu/`
const TABS = `${SITE}/wp//wp-admin/admin-ajax.php`

// ---- cards --------------------------------------------------------------------------------------

const widthsOf = (file: string): string => [250, 1920, 540].map((width) => `${UPLOADS}/${file.replace('.', `-${width}x${width}.`)} ${width}w`).join(', ')
/** A drawing of nothing, until somebody scrolls that far. */
const later = (file: string): string => `<img width="250" src="data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'%3E%3C/svg%3E" alt="" data-lazy-srcset="${widthsOf(file)}" /><noscript><img src="${UPLOADS}/${file}" srcset="${widthsOf(file)}" /></noscript>`
const label = (text: string): string => `<div class="product-label" style="color:#FFFFFF;"> <span class="product-label__text">${text}</span> </div>`
const content = (name: string, beside: string, labels: string[]): string => `<div class="product-item-content"> <div class="product-item-content__top"> <h3 class="product-item-content__title">${name}</h3> </div> ${beside && `<p class="product-item-content__text product-item-content__informations">${beside}</p>`} <div class="product-item-content__labels"> ${labels.map(label).join('')} </div> </div>`

const ofBrand = (name: string, beside = '', { kind = 'salatki', file = 'rzecz.png' } = {}): string => `<div class="splide__slide brand-product hidden" data-terms=${kind}> <div class="brand-product__top"> ${later(file)} </div> ${content(name, beside, ['Tylko w Żabce'])}</div>`
const cake = (name: string, beside: string): string => `<div class="pastry-item"> <div class="pastry-item__top"> ${later('ciasto.png')} </div> <h3 class="pastry-item__title">${name}</h3> <p class="pastry-item__grammage">${beside}</p> </div>`

const DRAWING = '<div class="product-price__icon"> <svg width="21" height="6"><use xlink:href="#product-price-icon"></use></svg> </div>'
const inParts = (price: string): string[] => price.split(',')
function tag(price: string, always?: string): string {
  const [[main, decimal], [baseMain, baseDecimal]] = [inParts(price), inParts(always ?? '')]
  const base = always ? `<div class="product-price__base"> <span class="product-price__base-main">${baseMain}</span> <span class="product-price__base-decimal"> ${baseDecimal}${DRAWING} </span> </div>` : ''
  return `<div class="product-price"> <div class="product-price__main"> <div class="product-price__row"> <span class="product-price__text product-price__text--main">${main}</span> <span class="product-price__text product-price__text--decimal"> ${decimal}${DRAWING} </span> </div> ${base} </div> </div>`
}
interface Dish { beside?: string, always?: string, labels?: string[], file?: string }
/** Below its price stands the one of another day, which nobody sees. */
const onMenu = (name: string, price: string, { beside = '', always, labels = [], file = 'danie.png' }: Dish = {}): string => `<div class="splide__slide  is-hidden"> <div class="product-item"> <div class="product-item__top"> <img width="250" src="${UPLOADS}/${file}" srcset="${widthsOf(file)}" />${tag(price, always)}<template data-price-for="tag" data-variant="default">${tag('1,11')}</template> </div> ${content(name, beside, labels)}</div> </div>`

// ---- pages --------------------------------------------------------------------------------------

const button = (kind: string, title: string): string => `<button type="button" class="filter-slider__btn " data-filter=${kind}>\n ${title} </button>`
const page = (title: string, ...parts: string[]): string => `<!DOCTYPE html><html lang="pl-PL"><head><title>${title}</title></head><body><button class="filter-slider__btn active">Wszystko</button>${parts.join('\n')}</body></html>`
const menuPart = (heading: string, infobox: boolean, tabs: Record<string, string>): string => `<section class="cafe-products block_1" data-per-page=8> <h2 class="wp-block-heading">${heading}</h2> ${Object.entries(tabs).map(([kind, title]) => button(kind, title)).join('')} <div class="splide" data-taxonomy="cafe_category" data-enable-product-infobox="${infobox}"></div> </section>`

const DELIVERED = 'https://globalmenucdn.eu-central-1.production.jet-external.com/zabka-jush-ursus-warszawa-sosnkowskiego_pl'
/** What Pyszne.pl has in two files, all of it for the same price. */
const filesWith = (...names: string[]): Record<string, string> => ({
  [`${DELIVERED}_manifest.json`]: JSON.stringify({ Menus: [{ Categories: [{ Id: '1', Name: 'DANIA GOTOWE', ItemIds: names }] }] }),
  [`${DELIVERED}_items.json`]: JSON.stringify({ Items: names.map((Name) => ({ Id: Name, Name, Variations: [{ BasePrice: 12.49 }] })) })
})

interface Site { brands?: Record<string, string>, bread?: string, cakes?: string, menu?: string, tabs?: Record<string, string[]>, files?: Record<string, string> }
let questions: string[] = []
async function shown({ brands = { 'zielona-miska': page('Zielona Miska | Żabka', ofBrand('Sałatka z serem', '200 g')) }, bread = page('Pieczywo', ofBrand('Bułka z ziarnem', '80g')), cakes = page('Ciasta', cake('Sernik', '120g')), menu, tabs = { zapiekanki: [onMenu('Zapiekanka z serem', '11,50')] }, files }: Site = {}, { list, hosts }: Pick<ListedShop, 'list' | 'hosts'> = { list: zabkaOwn, hosts: ['www.zabka.pl'] }): Promise<Tile[]> {
  const pages: Record<string, string | undefined> = {
    ...files,
    [`${SITE}/brand-sitemap.xml`]: `<urlset>${Object.keys(brands).map((slug) => `<url> <loc>${SITE}/marki-wlasne/${slug}/</loc> <image:image> <image:loc>${UPLOADS}/logo.png</image:loc> </image:image> </url>`).join('')}</urlset>`,
    ...Object.fromEntries(Object.entries(brands).map(([slug, html]) => [`${SITE}/marki-wlasne/${slug}/`, html || undefined])),
    [`${SITE}/wypiekane-pieczywo/`]: bread,
    [`${SITE}/slodka-pracownia/`]: cakes,
    [MENU]: menu ?? page('Żabka Menu - Żabka', menuPart('Poznaj ofertę', true, Object.fromEntries(Object.keys(tabs).map((kind) => [kind, kind.toUpperCase()]))))
  }
  questions = []
  replaceSites({
    pauseMs: 0,
    fetch: async (url, { body, headers }) => {
      const tab = url === TABS && headers['Content-Type'] === 'application/x-www-form-urlencoded' ? new URLSearchParams(body) : null
      questions.push(tab ? `${tab.get('current_filter')} ${tab.get('enable_product_infobox')}` : url)
      const answer = tab ? JSON.stringify({ has_button: true, items: tabs[tab.get('current_filter')!]?.join(' ') ?? '', response: '' }) : pages[url]
      return new Response(answer, { status: answer === undefined ? 404 : 200 })
    }
  })
  return [...(await list(Object.assign(asked(hosts), { inPieces: askedInPieces(hosts) }), () => undefined))]
}
afterEach(() => {
  replaceSites(null)
  vi.restoreAllMocks()
})

const underBrand = async (slug: string, title: string, ...cards: string[]): Promise<Tile[]> => (await shown({ brands: { [slug]: page(`${title} | Żabka`, button('salatki', 'Sałatki'), ...cards) } })).filter(({ url }) => url.includes(slug))
const onTab = async (...cards: string[]): Promise<Tile[]> => (await shown({ tabs: { dania: cards } })).filter(({ url }) => url === MENU)

describe('what Żabka shows of its own', () => {
  it('is its brands, its bread, its cakes and its menu, tab by tab', async () => {
    const tiles = await shown({
      menu: page('Żabka Menu', menuPart('Poznaj ofertę', true, { zapiekanki: 'Zapiekanki', tosty: 'Tosty' }), menuPart('Gorące napoje', false, { kawy: 'Kawy' })),
      tabs: { zapiekanki: [onMenu('Zapiekanka z serem', '11,50', { beside: '205 g; 56,10 zł/kg' })], tosty: [onMenu('Tost z serem', '9,50')], kawy: [onMenu('Kawa biała', '8,50', { beside: '200 ml' })] }
    })
    expect(questions).toEqual([`${SITE}/brand-sitemap.xml`, `${SITE}/marki-wlasne/zielona-miska/`, `${SITE}/wypiekane-pieczywo/`, `${SITE}/slodka-pracownia/`, MENU, 'zapiekanki true', 'tosty true', 'kawy false'])
    expect(tiles.map(({ id, brand, path }) => [id, brand, path.join(' > ')])).toEqual([
      ['own-zielona-miska-salatka-z-serem-200-g', 'Zielona Miska', 'Marki własne'],
      ['own-wypiekane-pieczywo-bulka-z-ziarnem-80-g', null, 'Wypiekane pieczywo'],
      ['own-slodka-pracownia-sernik-120-g', 'Słodka Pracownia', 'Ciasta'],
      ['own-menu-zapiekanka-z-serem-205-g', null, 'Żabka Menu > Dania gotowe > Zapiekanki'],
      ['own-menu-tost-z-serem', null, 'Żabka Menu > Dania gotowe > Tosty'],
      ['own-menu-kawa-biala-200-ml', null, 'Żabka Menu > Gorące napoje > Kawy']
    ])
    expect(tiles[3]).toEqual({ id: 'own-menu-zapiekanka-z-serem-205-g', name: 'Zapiekanka z serem', brand: null, url: MENU, photo: `${UPLOADS}/danie-540x540.png`, path: ['Żabka Menu', 'Dania gotowe', 'Zapiekanki'], size: '205 g', priceGr: 1150, regularPriceGr: null })
    expect(factsOf(tiles[3])).toMatchObject({ category: 'meals', amount: 205, unit: 'g', priceGr: 1150 })
    expect(factsOf(tiles[5])).toMatchObject({ category: 'beverages' })
  })

  it('stands under the button for its kind, unless its brand makes only one', async () => {
    const [salad, other] = await underBrand('dobra-karma', 'Dobra Karma', ofBrand('Sałatka z kaszą', '200 g'), ofBrand('Oliwki', '90 g', { kind: 'nowe' }))
    expect([salad?.path, other?.path]).toEqual([['Marki własne', 'Sałatki'], ['Marki własne']])
    expect(factsOf(salad)).toMatchObject({ name: 'Sałatka z kaszą', brand: 'Dobra Karma', category: 'meals', priceGr: null })
    const [dinner] = await underBrand('szamamm', 'Szamamm', ofBrand('Penne z kurczakiem', '400 g'))
    expect(dinner?.path).toEqual(['Marki własne', 'Dania gotowe'])
    const [smoothie] = await underBrand('foodini', 'Foodini', ofBrand('Foodini Radość', '250 ml'))
    expect(factsOf(smoothie)).toMatchObject({ name: 'Radość smoothie', brand: 'Foodini', category: 'beverages' })
  })

  it('has its size beside the name, with more words that tell what it is', async () => {
    const things: [beside: string, name: string, size: string | null][] = [
      ['30 g<br /> słodzona', 'Rzecz słodzona', '30 g'],
      ['30 g<br /> w karmelu<br /> 1 kg &#8211; 66,67 zł', 'Rzecz w karmelu', '30 g'],
      ['500 ml<br /> średnionasycona CO2<br /> 1 l &#8211; 3,80 zł', 'Rzecz średnionasycona', '500 ml'],
      ['460 g *dostępny w wybranych sklepach', 'Rzecz', '460 g'],
      ['1,5l', 'Rzecz', '1,5 l'],
      ['', 'Rzecz', null]
    ]
    for (const [beside, name, size] of things) expect(await underBrand('zielona-miska', 'Zielona Miska', ofBrand('Rzecz', beside)), beside).toMatchObject([{ name, size }])
  })

  it('has the size its photograph is called by, where it says none', async () => {
    const tiles = await underBrand('szamamm', 'Szamamm', ofBrand('Pierogi z kaszą', '', { file: '12000001_PIEROGI_KASZA_320G_MW_FRONT_v1.png' }), ofBrand('Zupa z dyni', '380g', { file: '12000002-SALATKA-230G-FRONT.png' }))
    expect(tiles.map(({ size }) => size)).toEqual(['320 g', '380 g'])
  })

  it('costs what it does without a coupon, for one', async () => {
    const [plain, star, coupon, card, two, nowhere, offer] = await onTab(
      onMenu('Pizza', '21,99', { labels: ['Prosto z pieca'] }),
      onMenu('Frytki', '5,99*', { always: '7,99' }),
      onMenu('Burger', '8,99', { always: '9,99', labels: ['Aktywuj kupon w aplikacji'] }),
      onMenu('Rollo', '13,99', { always: '15,99', labels: ['Cena z Żappką'] }),
      onMenu('Panini', '9,99', { always: '12,99', labels: ['Przy zakupie 2 szt.'] }),
      onMenu('Tost', '7,99', { labels: ['Aktywuj kupon w aplikacji', 'Nowość'] }),
      onMenu('Kawa z cynamonem', '8,99', { always: '9,99', labels: ['Nowość'] })
    )
    expect(plain).toMatchObject({ priceGr: 2199, regularPriceGr: null })
    expect([star, coupon, card, two, nowhere].map((tile) => [tile?.priceGr, tile?.regularPriceGr])).toEqual([[799, undefined], [999, undefined], [1599, undefined], [1299, undefined], [null, undefined]])
    expect(offer).toMatchObject({ priceGr: 899, regularPriceGr: 999 })
    // Nobody knows for how long.
    expect(factsOf(offer)).toMatchObject({ priceGr: 999 })
  })

  it('is several things where the menu says so', async () => {
    const [tile] = await onTab(onMenu('Hot Dog', '7,50', { beside: 'różne rodzaje:<br /> z parówką<br /> z kabanosem' }))
    expect(tile).toMatchObject({ name: 'Hot Dog (różne rodzaje)', size: null })
  })

  it('is there once, and a coffee in two cups twice', async () => {
    const salad = ofBrand('Sałatka z dynią', '290 g.')
    expect(await underBrand('zielona-miska', 'Zielona Miska', salad, ofBrand('Sok z buraka', '250 ml'), salad, ofBrand('Sok z buraka', '250ml'))).toHaveLength(2)
    const cups = await onTab(onMenu('Kawa różana', '13,99', { beside: '200 ml', file: 'kawa-rozana-400ml-v1.jpg' }), onMenu('Kawa różana', '9,99', { beside: '200 ml', file: 'kawa-rozana-200ml-v2.jpg' }))
    expect(cups.map(({ id, size, priceGr }) => [id, size, priceGr])).toEqual([['own-menu-kawa-rozana-400-ml', '400 ml', 1399], ['own-menu-kawa-rozana-200-ml', '200 ml', 999]])
  })

  it('stands next to what Pyszne.pl has of the chain, and what both have is one thing', async () => {
    const tiles = await shown({ files: filesWith('Baton testowy 40 g', 'Zielona Miska Sałatka z serem 200 g') }, zabka)
    expect(tiles.map(({ name, listedBy }) => [name, listedBy])).toEqual([['Baton testowy 40 g', 'pyszne'], ['Zielona Miska Sałatka z serem 200 g', 'pyszne'], ['Bułka z ziarnem', undefined], ['Sernik', undefined], ['Zapiekanka z serem', undefined]])
    expect(tiles[1]).toMatchObject({ brand: 'Zielona Miska', priceGr: 1249, photo: `${UPLOADS}/rzecz-540x540.png` })
    // Its pages have changed.
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await shown({ files: filesWith('Baton testowy 40 g'), brands: {} }, zabka)).toHaveLength(1)
    expect(warned).toHaveBeenCalledExactlyOnceWith('[products] Żabka: its own site is skipped: Żabka names no brands of its own')
  })

  it('does without a brand that is gone, but not without a page that has changed', async () => {
    const salads = page('Zielona Miska | Żabka', ofBrand('Sałatka z serem', '200 g'))
    expect(await shown({ brands: { 'zielona-miska': salads, dawna: '' } })).toHaveLength(4)
    await expect(shown({ brands: {} })).rejects.toThrow('names no brands')
    await expect(shown({ brands: { 'zielona-miska': salads, nowa: page('Nowa | Żabka', '<p>Już wkrótce</p>') } })).rejects.toThrow(`shows nothing at ${SITE}/marki-wlasne/nowa/`)
    await expect(shown({ cakes: page('Ciasta') })).rejects.toThrow(`shows nothing at ${SITE}/slodka-pracownia/`)
    await expect(shown({ menu: page('Żabka Menu') })).rejects.toThrow('has no menu')
    await expect(shown({ tabs: { tosty: [] } })).rejects.toThrow(`shows nothing at ${MENU}, TOSTY`)
  })
})
