/** The online shop of Stokrotka, in the shape it had on 2026-12-25. What it says is made up. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { asked, askedInPieces, replaceSites } from '../../src/http/asking'
import { stokrotka } from '../../src/products/chains/stokrotka'
import type { ProductFacts } from '../../src/products/facts'
import { type Tile, takenFrom } from '../../src/products/tiles'

const SITE = 'https://sklep.stokrotka.pl'
const FILE = `${SITE}/xml/google_products.xml`

// ---- the site -----------------------------------------------------------------------------------

const inMenu = (level: number, slug: string, name: string) => `<li class="level${level} expand" ><a href="${slug}/"  title="${name}" ><span>${name}</span></a></li>`
const MENU = `<div class="mobile_menu hide module_on_layers"><ul class="level1">${[
  inMenu(1, 'marka-wlasna', 'KUPISZ TYLKO U NAS!'),
  inMenu(2, 'napoje-wlasne', 'Napoje bezalkoholowe'),
  inMenu(1, 'oferta-swiateczna', 'OFERTA ŚWIĄTECZNA'),
  inMenu(2, 'slodycze-na-swieta', 'Słodycze'),
  inMenu(1, 'art-dla-dzieci', 'ART. DLA DZIECI'),
  inMenu(2, 'kaszki', 'Kaszki'),
  inMenu(2, 'pieluszki', 'Pieluszki'),
  inMenu(1, 'art-spozywcze', 'ART. SPOŻYWCZE'),
  inMenu(2, 'slodycze', 'Słodycze'),
  inMenu(1, 'chemia', 'CHEMIA I KOSMETYKI'),
  '<li class="level1 "><a href="kontakt.html" class="flex"><span class="text">Kontakt</span></a></li>'
].join('\n')}</ul></div>`
/** The shelves below the one that is open, as if there were none above. */
const BESIDE = `<div id="left"><ul class="level1">${inMenu(1, 'slodycze', 'Słodycze')}</ul></div>`
const NOTHING = '<div class="message" >Nie znaleziono produktów w tej kategorii.<br />Proszę wybrać inną kategorię.</div>'

interface Shelved { price?: string, always?: string, unit?: string, kind?: string, photo?: string }
const onShelf = (id: number, name: string, { price = '6,19', always, unit = 'szt.', kind, photo = `files/fotom/product-${id}.jpg?ts=1758105011` }: Shelved = {}) => `<div class="product js__fbProduct"  data-id="${id}">
  <div class="photo"><a href="art-spozywcze/rzecz-${id}.html?pp=100" class="center_foto"><img alt="${name}" src="${SITE}/${photo}" width="460" height="460"  /></a></div>
  <div class="name flex"><a href="art-spozywcze/rzecz-${id}.html?pp=100"><span class="js__fbProductName">${name}</span></a></div>
  <div class="price" >${always ? `<s>${always} zł</s>` : ''}<b><span class="js__fbProductPrice"  data-currency="PLN">${price}</span>&nbsp;zł</b></div>
  <input type="text" name="add_product[${id}]" value="1 ${unit}"  data-jm="${unit}" data-min-quantity="1"  />
  <div class="addition flex">${kind ? `<div>${kind} <a href="art-spozywcze/rzecz-${id}.html">Zmień</a></div>` : ''}</div>
</div>`
const shelf = (things: readonly string[], pages = 1) => `<html><body>${MENU}<div class="pager flex" >${pages > 1 ? `<a href="art-spozywcze/strona-2/?pp=100" rel="next" >2</a><a class="gtn el" href="art-spozywcze/strona-${pages}/?pp=100" rel="next" >${pages}</a>` : ''}</div>${BESIDE}<div id="right">${things.join('\n') || NOTHING}</div></body></html>`

const filed = (id: number, title: string, { path = 'ART. SPOŻYWCZE > Słodycze', price = '6.19', sale, brand, barcode, there = true }: { path?: string, price?: string, sale?: string, brand?: string, barcode?: string, there?: boolean } = {}) => `<item>
<g:id>${id}</g:id>
<title>${title}</title>
<link>${SITE}/produkt/rzecz-${id}.html</link>
<g:product_type><![CDATA[${path}]]></g:product_type>
<g:image_link>${SITE}/files/fotob/product-${id}.jpg</g:image_link>
<g:availability>${there ? 'in stock' : 'out of stock'}</g:availability>
<g:price>${price} PLN</g:price>${sale ? `<g:sale_price>${sale} PLN</g:sale_price>` : ''}${brand ? `<g:brand>${brand}</g:brand>` : ''}${barcode ? `<g:gtin>${barcode}</g:gtin>` : ''}
</item>`

const ADDRESS = `${SITE}/art-spozywcze/?pp=100`
/** By address, what every shop has there, or what one of them has. */
type Shelves = Record<string, string | ((shop: string) => string)>
let questions: { url: string, shop: string | undefined }[] = []
const ask = Object.assign(asked(stokrotka.hosts), { inPieces: askedInPieces(stokrotka.hosts) })

async function listed({ shelves = { [ADDRESS]: shelf([onShelf(1, 'Baton 40 g')]) }, file = [filed(1, 'Baton 40 g')] }: { shelves?: Shelves, file?: string[] } = {}): Promise<Tile[]> {
  questions = []
  replaceSites({
    pauseMs: 0,
    fetch: async (url, { headers }) => {
      const shop = /^shop_id=(\d+); shop_erp_id=\d+$/.exec(headers.Cookie ?? '')?.[1]
      questions.push({ url, shop })
      if (url === FILE) return new Response(`<rss><channel>${file.join('\n')}</channel></rss>`)
      const answer = shelves[url] ?? shelf([])
      return new Response(typeof answer === 'string' ? answer : answer(shop!))
    }
  })
  return [...(await stokrotka.list(ask, () => undefined))]
}
afterEach(() => {
  replaceSites(null)
  vi.restoreAllMocks()
})

const factsOf = (tile: Tile | undefined) => takenFrom(tile!, '2026-12-25')!.facts
const shelfOf = (...things: string[]): Shelves => ({ [ADDRESS]: shelf(things) })

describe('the lists of Stokrotka', () => {
  it('are its file, and the widest shelves of food in eight of its shops', async () => {
    const [tile, ...others] = await listed()
    expect(others).toEqual([])
    const [file, menu, ...shelves] = questions
    expect([file, menu]).toEqual([{ url: FILE, shop: undefined }, { url: `${SITE}/`, shop: '4' }])
    expect([...new Set(shelves.map(({ url }) => url))]).toEqual([ADDRESS, `${SITE}/slodycze-na-swieta/?pp=100`, `${SITE}/kaszki/?pp=100`])
    expect(shelves).toHaveLength(8 * 3)
    expect(tile).toEqual({ id: '1', name: 'Baton 40 g', brand: null, url: `${SITE}/produkt/rzecz-1.html`, photo: `${SITE}/files/fotob/product-1.jpg`, path: ['ART. SPOŻYWCZE', 'Słodycze'], size: '40 g', byWeight: false, priceGr: 619, regularPriceGr: null, barcode: null })
  })

  it('have been read in all of its shops after eight weeks, and in three of them every time', async () => {
    const weeks: string[][] = []
    for (let week = 0; week < 8; week++) {
      vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 25) + week * 7 * 86_400_000)
      await listed()
      weeks.push([...new Set(questions.slice(2).map(({ shop }) => shop!))])
    }
    expect(new Set(weeks.flat()).size).toBe(42)
    expect(weeks[0]!.filter((shop) => weeks.every((shops) => shops.includes(shop)))).toEqual(['114', '79', '52'])
  })

  it('go on to the last page, and what several shops have is one thing', async () => {
    const tiles = await listed({ shelves: { [ADDRESS]: (shop) => shelf([onShelf(1, 'Baton 40 g'), ...(shop === '79' ? [onShelf(2, 'Wafel 30 g')] : [])], 2), [`${SITE}/art-spozywcze/strona-2/?pp=100`]: shelf([onShelf(3, 'Żelki 80 g')], 2) } })
    expect(tiles.map(({ id }) => id)).toEqual(['1', '3', '2'])
  })

  it('have the price of an offer next to the usual one, and no day on which it ends', async () => {
    const [tile] = await listed({ shelves: shelfOf(onShelf(1, 'Baton 40 g', { price: '4,57', always: '5,99' })) })
    expect(tile).toMatchObject({ priceGr: 457, regularPriceGr: 599 })
    expect(factsOf(tile)).toMatchObject({ priceGr: 599 })
  })

  it('take the brand, the barcode and the shelf from the file', async () => {
    const file = [
      filed(1, 'Mio&amp;Rio Baton orzechowy 40 g', { brand: 'MW MIO&amp;RIO', barcode: '5900000000015' }),
      // A company, and a shelf.
      filed(2, 'Makaronek Świderki 400 g', { brand: 'WIELKA SPÓŁKA', path: 'ART. SPOŻYWCZE > Art. sypkie > Makarony' }),
      filed(3, 'Owoce suszone 100 g', { brand: 'OWOCE', path: 'WARZYWA I OWOCE > Owoce' })
    ]
    const tiles = await listed({ file, shelves: shelfOf(onShelf(1, 'Mio&amp;Rio Baton orzechowy 40 g'), onShelf(2, 'Makaronek Świderki 400 g'), onShelf(3, 'Owoce suszone 100 g'), onShelf(4, 'Mio&amp;Rio Wafel 30 g')) })
    expect(tiles.map(({ brand, path, barcode }) => [brand, path.at(-1), barcode])).toEqual([
      ['Mio&Rio', 'Słodycze', '5900000000015'],
      [null, 'Makarony', null],
      [null, 'Owoce', null],
      ['Mio&Rio', 'ART. SPOŻYWCZE', null]
    ])
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Baton orzechowy 40 g', brand: 'Mio&Rio', amount: 40, unit: 'g', barcode: '5900000000015' })
  })

  it('have what is weighed by the kilogram, without what one of them weighs', async () => {
    const tiles = await listed({ shelves: shelfOf(onShelf(1, 'Banan (średnia waga ok. 0,3 kg) – słodki owoc na każdą porę dnia', { unit: 'kg' }), onShelf(2, 'Filet z kurczaka ok. 0,6 kg', { unit: 'kg', price: '13,99' }), onShelf(3, 'Ziemniaki luz', { unit: 'kg' })) })
    expect(tiles.map(factsOf)).toMatchObject([{ name: 'Banan', amount: 1000, unit: 'g', loose: true }, { name: 'Filet z kurczaka', amount: 1000, priceGr: 1399, loose: true }, { name: 'Ziemniaki', loose: true }])
  })

  it('have lettuce by the head, and do not say how many heads of garlic are in a net', async () => {
    const path = 'WARZYWA I OWOCE > Warzywa'
    const names = ['Sałata lodowa', 'Czosnek szt.', 'Czosnek siatka']
    const tiles = await listed({ file: names.map((name, at) => filed(at + 1, name, { path })), shelves: shelfOf(...names.map((name, at) => onShelf(at + 1, name)), onShelf(4, 'Jaja 10 szt. L'), onShelf(5, 'Herbata czarna')) })
    expect(tiles.map(factsOf)).toMatchObject([
      { name: 'Sałata lodowa', amount: 1, unit: 'piece' },
      { name: 'Czosnek', amount: 1, unit: 'piece' },
      { name: 'Czosnek siatka', amount: null },
      { name: 'Jaja 10 szt. L', amount: 10, unit: 'piece' },
      { name: 'Herbata czarna', amount: null }
    ])
  })

  it('do not say which of several kinds a barcode is of', async () => {
    const [tile] = await listed({ shelves: shelfOf(onShelf(1, 'Mus owocowy 100 g', { kind: 'Smak: jabłko' })), file: [filed(1, 'Mus owocowy 100 g', { barcode: '5900000000015' })] })
    expect(tile).toMatchObject({ name: 'Mus owocowy 100 g (różne smaki)', size: '100 g', barcode: null })
    expect(stokrotka.page!.of(factsOf(tile))).toBeNull()
  })

  it('name what is only in the file, if it is clear what the price is for', async () => {
    const tiles = await listed({
      file: [
        filed(1, 'Baton 40 g'),
        filed(2, 'Wafel 30 g', { there: false, price: '2.50', sale: '1.99', barcode: '5900000000022' }),
        filed(3, 'Boczek wędzony', { path: 'WĘDLINY > Wędliny na wagę', there: false }),
        filed(4, 'Ser kozi', { path: 'NABIAŁ I SERY > Sery', there: false }),
        filed(5, 'Mydło 100 g', { path: 'CHEMIA I KOSMETYKI > Kosmetyki' }),
        filed(6, 'Coś 100 g', { path: 'Sklep' })
      ]
    })
    expect(tiles.map(({ id, byWeight, priceGr, regularPriceGr, barcode }) => [id, byWeight, priceGr, regularPriceGr, barcode])).toEqual([['1', false, 619, null, null], ['2', false, 199, 250, null], ['3', true, 619, null, null]])
  })

  it('leave out what is not eaten, and pictures that say there is none', async () => {
    const tiles = await listed({ shelves: { ...shelfOf(onShelf(1, 'Pałeczki 4 pary'), onShelf(2, 'Magnez suplement diety 60 g'), onShelf(5, 'Woreczki na owoce 2 szt.'), onShelf(3, 'Rzodkiewka folia 125 g', { photo: 'template/rwd/images/no_photo.png' })), [`${SITE}/kaszki/?pp=100`]: shelf([onShelf(4, 'Kaszka ryżowa 230 g')]) } })
    expect(tiles.map(({ name, photo, forChildren }) => [name, photo, forChildren])).toEqual([['Rzodkiewka 125 g', null, undefined], ['Kaszka ryżowa 230 g', `${SITE}/files/fotob/product-4.jpg`, true]])
  })

  it('go on without a shop that is closed, but not without all of them', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    expect(await listed({ shelves: { [ADDRESS]: (shop) => (shop === '79' ? shelf([]) : shelf([onShelf(1, 'Baton 40 g')])) } })).toHaveLength(1)
    expect(warned).toHaveBeenCalledExactlyOnceWith('[products] Stokrotka: shop 79 has nothing on its shelves')
    await expect(listed({ shelves: {} })).rejects.toThrow('nothing on its shelves')
  })

  it.each([
    ['a page before the last is empty', { [ADDRESS]: shelf([onShelf(1, 'Baton 40 g')], 3), [`${SITE}/art-spozywcze/strona-2/?pp=100`]: shelf([], 3) }],
    ['a shelf looks like nothing known', { [ADDRESS]: '<html><body>Przerwa techniczna</body></html>' }]
  ])('are not half of what there is: %s', async (_, shelves) => {
    await expect(listed({ shelves })).rejects.toThrow('nothing on page')
  })

  it('are nothing without the file or the menu', async () => {
    await expect(listed({ file: [] })).rejects.toThrow('nothing in its file')
  })
})

describe('the page of a product of Stokrotka', () => {
  const PRODUCT = (ingredients: string, values: string, barcode = '5900000000015') => `<html><body>${MENU}<div class="product js__fbProduct" id="product"  data-id="1"><h1 class="product_name"><span class="js__fbProductName">Zupa testowa 40 g</span></h1>
<ul class="product_parms border_bottom"><li class="flex align_start"><span class="name">Marka:</span><span class="value">TESTOWA</span></li><li class="flex align_start"><span class="name">Ean:</span><span class="value"><strong>${barcode}</strong></span></li></ul>
<div class="desc_item"><h2 class="title">Składniki</h2><div class="text">${ingredients}</div></div><div class="desc_item"><h2 class="title">Wartości odżywcze</h2><div class="text">${values}</div></div></div>
<div class="composition_info">Składniki: tego nie czytaj</div></body></html>`
  const VALUES = '<p>Wartość odżywcza w 100 g:</p><p>Wartość energetyczna: 1534 kJ / 364 kcal</p><p>Tłuszcz: 6,6 g</p><p>w tym kwasy tłuszczowe nasycone: 3,2 g</p><p>Węglowodany: 64 g</p><p>w tym cukry: 9,1 g</p><p>Białko: 9,8 g</p><p>Sól: 9,5 g</p>'
  const read = (html: string) => stokrotka.page!.read(html, {} as ProductFacts)

  it('is asked for where there is some of it', async () => {
    const tiles = await listed({ shelves: { [ADDRESS]: (shop) => shelf(shop === '52' ? [onShelf(2, 'Wafel 30 g')] : []) }, file: [filed(1, 'Baton 40 g'), filed(2, 'Wafel 30 g'), filed(3, 'Żelki 80 g', { there: false })] })
    vi.restoreAllMocks()
    const [wafer, bar, jellies] = tiles.map(factsOf) as [ProductFacts, ProductFacts, ProductFacts]
    expect([wafer, bar, jellies].map((product) => stokrotka.page!.of(product))).toEqual([`${SITE}/produkt/rzecz-2.html`, `${SITE}/produkt/rzecz-1.html`, null])
    expect([wafer, bar].map((product) => stokrotka.page!.headers!(product))).toEqual([{ Cookie: 'shop_id=52; shop_erp_id=109' }, { Cookie: 'shop_id=4; shop_erp_id=428' }])
  })

  it('says what is in it, with what some must not eat in braces', () => {
    expect(read(PRODUCT('<p>Makaron 60% (mąka {pszenna}, olej palmowy), sól, suszone warzywa (marchew, {seler}), aromaty.</p>', VALUES))).toEqual({
      barcode: '5900000000015',
      ingredients: 'Makaron 60% (mąka pszenna, olej palmowy), sól, suszone warzywa (marchew, seler), aromaty.',
      per100: { kcal: 364, proteinG: 9.8, fatG: 6.6, carbsG: 64, sugarsG: 9.1, satFatG: 3.2, fiberG: null, saltG: 9.5 }
    })
  })

  it('says nothing of a soup made at home, nor of how much a table is of when it does not say so', () => {
    for (const about of ['Wartość odżywcza na 100 g produktu po przygotowaniu:', 'Wartości odżywcze']) expect(read(PRODUCT('', VALUES.replace('Wartość odżywcza w 100 g:', about)))).toMatchObject({ ingredients: null, per100: null })
  })

  it('is none when there is no product on it', () => {
    expect(read(`<html><body>${MENU}Strona nie istnieje</body></html>`)).toBeNull()
  })
})
