/** The sites of two shops of E.Leclerc, in the shapes they had on 2026-12-25. What they say is made up. */
import { afterEach, describe, expect, it } from 'vitest'
import { asked, askedInPieces, replaceSites } from '../../src/http/asking'
import { leclerc } from '../../src/products/chains/leclerc'
import type { ProductFacts } from '../../src/products/facts'
import { type Tile, takenFrom } from '../../src/products/tiles'

const BIELANY = 'https://leclerc.com.pl'
const URSYNOW = 'https://leclerc.warszawa.pl'

// ---- Bielany ------------------------------------------------------------------------------------

/** A shelf in the menu of every page, by how many there are above it. */
function inMenu(above: 0 | 1 | 2, id: number, name: string): string {
  const page = `${BIELANY}/polka-${id}`
  return above === 0
    ? `<li class="main-menu__item main-menu__item--with-submenu" data-id="${id}">\n<a class="main-menu__link " href="${page}"> <span class="main-menu__title" style="color:#355723;">${name}</span> </a><h2 class="submenu-header__title"><a href="${page}">${name}</a></h2>`
    : `<li class="submenu-main__item${above === 1 ? ' submenu-main__item--title' : ''}" data-id="${id}"><a href="${page}">${name}</a></li>`
}
const MENU = [
  inMenu(0, 1, 'Drogeria'),
  inMenu(1, 2, 'Mydła'),
  inMenu(0, 3, 'Strefa Świadomego Odżywiania'),
  inMenu(1, 4, 'Bez glutenu'),
  inMenu(0, 5, 'Spożywcze'),
  inMenu(1, 6, 'Kasze'),
  inMenu(1, 7, 'Przetwory'),
  inMenu(2, 8, 'Dżemy, miody'),
  inMenu(2, 9, 'Ogórki'),
  inMenu(1, 10, 'Żywność dla dzieci'),
  inMenu(0, 11, 'Mięso'),
  inMenu(1, 12, 'Wieprzowina')
].join('\n')
const FRONT = `${BIELANY}/`
const [HEALTHY, GROATS, JAMS, PICKLES, FOR_CHILDREN, PORK] = [3, 6, 8, 9, 10, 12]
const shelf = (id: number, page = 1) => `${BIELANY}/k/${id}/polka-${id}/name_asc/${page}`

/** Things on a shelf have the number of that shelf behind their address, and in a comment an old price, whether there is one or not. */
const tile = (id: number, name: string, { price = '6,99', unit = 'szt.' } = {}) => `<div class="product-listing product-listing--listing js-show-hover-actions">
  <a href="${BIELANY}/rzecz-${id}/8" title="Przejdź do produktu"><img class="product-listing-figure__image lazy" src="${BIELANY}/loader.svg" data-src="${BIELANY}/public/thumb_${id}a.jpg" data-srcset="${BIELANY}/public/thumb_${id}a.jpg"/></a>
  <div class="product-listing-name"><a href="${BIELANY}/rzecz-${id}/8" title="Przejdź do produktu">${name}</a></div>
  <span class="product-listing-prices__price  main-price"> <span class="price-value seperate-price" data-default="${price}">${price}</span> zł </span>
  <!-- <span class="product-listing-prices__price product-listing-prices__price--old old-price" style="display: none;"> <span class="price-value seperate-price" >${price}</span> zł </span> -->
  <span class="product-listing-quantity__unit">
    ${unit}  </span>
  <input type="hidden" value="${id}" class="product_id"> <input type="hidden" value="" class="variant_id">
</div>`
const page = (tiles: readonly string[], at = 1, pages = 1) => `<!DOCTYPE html><html><body><ul class="main-menu__list">${MENU}</ul>${tiles.join('\n')}<div class="catalog-pagination">${Array.from({ length: pages }, (_, index) => index + 1).map((number) => (number === at ? `<span class="catalog-pagination__page-number catalog-pagination__page-number--active">${number}</span>` : `<a class="catalog-pagination__page-number" href="${shelf(JAMS, number)}"  title="Strona ${number}">${number}</a>`)).join('')}</div></body></html>`

// ---- Ursynów ------------------------------------------------------------------------------------

const category = (id: number, name: string, children: object[] = []) => ({ id, name, children })
const TREE = category(27, 'Kategorie', [
  category(20, 'Drogeria', [category(21, 'Mydła')]),
  category(30, 'Artykuły spożywcze', [category(31, 'Przetwory', [category(32, 'Dżemy')])]),
  category(40, 'Zdrowa żywność', [category(41, 'BIO')]),
  category(50, 'Mama i dziecko', [category(51, 'Jedzenie dla dzieci'), category(52, 'Pieluchy')])
])
const item = (sku: string, name: string, { categories = [30, 31, 32], price = 6.99, always = price, ...more }: { categories?: number[], price?: number, always?: number, [field: string]: unknown } = {}) => ({
  sku,
  name,
  brand_name: '',
  url_key: `rzecz-${sku}`,
  value_per_unit: '000.280',
  content_unit: 'kg',
  special_from_date: null,
  special_to_date: null,
  small_image: { url: `${URSYNOW}/media/catalog/product/${sku}.jpg?store=default&image-type=small_image` },
  price_range: { minimum_price: { final_price: { value: price }, regular_price: { value: always } } },
  categories: categories.map((id) => ({ id })),
  ...more
})

// ---- both ---------------------------------------------------------------------------------------

type Answer = string | (() => Response)
const refused = (status: number) => () => new Response('', { status })
/** One after another, and the last of them from then on. */
const inTurn = (...answers: Answer[]): Answer => () => {
  const next = answers.length > 1 ? answers.shift()! : answers[0]!
  return typeof next === 'string' ? new Response(next) : next()
}

interface Shops {
  /** What stands on the shelves of Bielany; the others are empty. */
  bielany?: Record<string, Answer>
  /** The pages of products of Ursynów. */
  ursynow?: object[][]
  /** Of Ursynów, in place of its shelves. */
  tree?: Answer
}
const questions: string[] = []

/** What the reader makes of both sites. Ursynów is asked in words, and those are told here by what they are after. */
async function listed({ bielany = {}, ursynow = [[item('5900000000015', 'Dżem wiśniowy 280 g')]], tree = JSON.stringify({ data: { categoryList: [TREE] } }) }: Shops): Promise<Tile[]> {
  const shelves: Record<string, Answer> = { [FRONT]: page([]), ...Object.fromEntries([HEALTHY, GROATS, JAMS, PICKLES, FOR_CHILDREN, PORK].map((id) => [shelf(id), page([])])), [shelf(GROATS)]: page([tile(1, 'Kasza gryczana 400 g')]), ...bielany }
  const answerOf = (address: string): Answer | undefined => {
    const question = new URL(address).searchParams.get('query')
    if (question === null) return shelves[address]
    if (question.includes('categoryList')) return tree
    const items = ursynow[Number(/currentPage: (\d+)/.exec(question)![1]) - 1]
    return JSON.stringify({ data: { products: { page_info: { total_pages: ursynow.length }, items } } })
  }
  questions.length = 0
  replaceSites({
    pauseMs: 0,
    fetch: async (address) => {
      questions.push(address)
      const answer = answerOf(address) ?? refused(404)
      return typeof answer === 'string' ? new Response(answer) : answer()
    }
  })
  return [...(await leclerc.list(Object.assign(asked(leclerc.hosts), { inPieces: askedInPieces(leclerc.hosts) }), () => undefined))]
}
afterEach(() => replaceSites(null))

const atBielany = (tiles: Tile[]) => tiles.filter(({ shop }) => shop === 'Warszawa, Bielany')
const atUrsynow = (tiles: Tile[]) => tiles.filter(({ shop }) => shop === 'Warszawa, Ursynów')
const onJams = async (...things: string[]) => atBielany(await listed({ bielany: { [shelf(GROATS)]: page([]), [shelf(JAMS)]: page(things) } }))
const ofUrsynow = async (...items: object[]) => atUrsynow(await listed({ ursynow: [items] }))
const names = (tiles: Tile[]) => tiles.map(({ name }) => name)

describe('the lists of E.Leclerc', () => {
  it('are read to their end, those of food alone, and what stands on two shelves is one thing', async () => {
    const tiles = await listed({
      bielany: { [shelf(JAMS)]: page([tile(2, 'Dżem wiśniowy 280 g'), tile(3, 'Miód lipowy 400 g')], 1, 2), [shelf(JAMS, 2)]: page([tile(4, 'Powidła śliwkowe 290 g')], 2, 2), [shelf(HEALTHY)]: page([tile(3, 'Miód lipowy 400 g'), tile(5, 'Chleb bez glutenu 250 g')]) },
      ursynow: [[item('5900000000015', 'Dżem wiśniowy 280 g')], [item('5900000000022', 'Miód lipowy 400 g')]]
    })
    expect(tiles.map(({ id, path }) => [id, path.join(' > ')])).toEqual([
      ['b1', 'Spożywcze > Kasze'],
      ['b2', 'Spożywcze > Przetwory > Dżemy, miody'],
      ['b3', 'Spożywcze > Przetwory > Dżemy, miody'],
      ['b4', 'Spożywcze > Przetwory > Dżemy, miody'],
      ['b5', 'Strefa Świadomego Odżywiania'],
      ['u5900000000015', 'Artykuły spożywcze > Przetwory > Dżemy'],
      ['u5900000000022', 'Artykuły spożywcze > Przetwory > Dżemy']
    ])
    // Neither the soap, nor a shelf whose things stand on those below it.
    expect(questions.slice(3)).toEqual([FRONT, shelf(GROATS), shelf(JAMS), shelf(JAMS, 2), shelf(PICKLES), shelf(FOR_CHILDREN), shelf(PORK), shelf(HEALTHY)])
    const [shelves, ...products] = questions.slice(0, 3).map((address) => new URL(address).searchParams.get('query'))
    expect(shelves).toContain('categoryList')
    expect(products).toEqual([expect.stringContaining('in: ["30","40","51"]'), expect.stringContaining('currentPage: 2')])
  })

  it('have at Bielany a name, a size, a price and a photograph', async () => {
    expect(await onJams(tile(2, 'OGRÓD Dżem &quot;Babuni&quot; wiśniowy 280 g', { price: '12,5' }))).toEqual([
      { id: 'b2', name: 'OGRÓD Dżem "Babuni" wiśniowy 280 g', brand: 'OGRÓD', url: `${BIELANY}/rzecz-2`, photo: `${BIELANY}/public/thumb_page_2a.jpg`, path: ['Spożywcze', 'Przetwory', 'Dżemy, miody'], size: '280 g', byWeight: false, priceGr: 1250, shop: 'Warszawa, Bielany' }
    ])
  })

  it('have at Ursynów the barcode, the brand and the days of an offer as well', async () => {
    const onOffer = { price: 4.99, always: 6.99, special_from_date: '2026-12-20 00:00:00', special_to_date: '2026-12-31 00:00:00' }
    const tiles = await ofUrsynow(
      item('5900000000015', 'Ogród Dżem wiśniowy', { brand_name: 'Ogród', ...onOffer }),
      // Its offer is over, and the days of it are still there.
      item('0000059000004', 'Dżem 6 x 25 g', { ...onOffer, always: 4.99, small_image: { url: `${URSYNOW}/static/placeholder/small_image.jpg` } })
    )
    expect(tiles).toEqual([
      {
        id: 'u5900000000015',
        name: 'Ogród Dżem wiśniowy',
        brand: 'Ogród',
        url: `${URSYNOW}/rzecz-5900000000015`,
        photo: `${URSYNOW}/media/catalog/product/5900000000015.jpg`,
        path: ['Artykuły spożywcze', 'Przetwory', 'Dżemy'],
        size: '0.28 kg',
        byWeight: false,
        priceGr: 499,
        regularPriceGr: 699,
        offerFrom: '2026-12-20',
        offerTo: '2026-12-31',
        barcode: '5900000000015',
        shop: 'Warszawa, Ursynów'
      },
      expect.objectContaining({ id: 'u0000059000004', barcode: '59000004', brand: null, photo: null, size: '6 x 25 g', priceGr: 499 })
    ])
    expect(tiles[1]).not.toHaveProperty('regularPriceGr')
  })

  it('have the price of a kilogram of what is weighed', async () => {
    const weighed = { value_per_unit: '001.000' }
    const tiles = [
      ...atBielany(await listed({ bielany: { [shelf(GROATS)]: page([tile(1, 'Cukier 1 kg')]), [shelf(PORK)]: page([tile(2, 'KARCZEK WIEPRZOWY bez kości 1 kg', { unit: 'kg' })]) } })),
      ...(await ofUrsynow(item('2900000000018', 'Karczek 400g', weighed), item('5900000000015', 'Cukier 1 kg', weighed)))
    ]
    expect(tiles.map(({ name, byWeight }) => [name, byWeight])).toEqual([['Cukier 1 kg', false], ['Karczek wieprzowy bez kości', true], ['Karczek 400g', true], ['Cukier 1 kg', false]])
    expect(takenFrom(tiles[2]!, '2026-12-25')?.facts).toMatchObject({ amount: 1000, unit: 'g', loose: true, barcode: null })
  })

  it('know a brand by its capitals at Bielany and by its field at Ursynów, and each those of the other', async () => {
    const tiles = await listed({
      bielany: {
        [shelf(GROATS)]: page([tile(1, 'DOBRE POLE Kasza gryczana 400 g'), tile(2, 'Stary Młyn Kasza jaglana 400 g'), tile(3, 'BIO Kasza manna 400 g'), tile(4, 'SuperZiarno Kasza bulgur 400 g')]),
        [shelf(PORK)]: page([tile(5, 'KARCZEK bez kości 500 g')])
      },
      ursynow: [[item('5900000000015', 'Dobre Pole Kasza jaglana 1 kg'), item('5900000000022', 'Kasza pęczak 1 kg', { brand_name: 'Stary Młyn' }), item('3500000000018', 'WM Kasza manna 1 kg'), item('3500000000025', 'BIO WM Kasza jaglana 1 kg')]]
    })
    expect(tiles.map(({ name, brand }) => [name, brand])).toEqual([
      ['DOBRE POLE Kasza gryczana 400 g', 'DOBRE POLE'],
      ['Stary Młyn Kasza jaglana 400 g', 'Stary Młyn'],
      ['Bio Kasza manna 400 g', undefined],
      ['SuperZiarno Kasza bulgur 400 g', 'SuperZiarno'],
      // Meat has none, and is itself in capitals.
      ['Karczek bez kości 500 g', undefined],
      ['Dobre Pole Kasza jaglana 1 kg', 'DOBRE POLE'],
      ['Kasza pęczak 1 kg', 'Stary Młyn'],
      ['Kasza manna 1 kg', 'Wiodąca Marka'],
      ['BIO Kasza jaglana 1 kg', 'Wiodąca Marka']
    ])
  })

  it('leave out what nobody eats or drinks, supplements and cider', async () => {
    expect(names(await onJams(tile(2, 'Magnez suplement diety 60 kaps.'), tile(3, 'Mata bambusowa do sushi'), tile(4, 'Cydr jabłkowy 330 ml'), tile(5, 'Cydr jabłkowy bezalkoholowy 330 ml')))).toEqual(['Cydr jabłkowy bezalkoholowy 330 ml'])
    expect(names(await ofUrsynow(
      item('5900000000015', 'Mydło oliwkowe', { categories: [40, 41, 20, 21] }),
      item('5900000000022', 'Oliwa BIO 500 ml', { categories: [40, 41] }),
      item('5900000000039', 'Pieluchy', { categories: [50, 52] }),
      item('Zestaw dżemów', 'Zestaw dżemów'),
      item('5900000000046', 'PET butelka 1 l kaucja')
    ))).toEqual(['Oliwa BIO 500 ml'])
  })

  it('know food for small children by its shelf or by its name', async () => {
    const tiles = await listed({
      bielany: { [shelf(JAMS)]: page([tile(2, 'Deserek jabłkowy 100 g'), tile(3, 'Deserek po 6. miesiącu 100 g'), tile(4, 'Dżem 100 g')]), [shelf(FOR_CHILDREN)]: page([tile(2, 'Deserek jabłkowy 100 g')]) },
      ursynow: [[item('5900000000015', 'Mus jabłkowy', { categories: [30, 31, 50, 51] }), item('5900000000022', 'Mus gruszkowy')]]
    })
    expect(tiles.map(({ id, forChildren }) => [id, forChildren])).toEqual([['b1', undefined], ['b2', true], ['b3', true], ['b4', undefined], ['u5900000000015', true], ['u5900000000022', undefined]])
  })

  it('have the shelf that says what a thing is, if it stands on another as well', async () => {
    const [jam, oil] = await ofUrsynow(item('5900000000015', 'Dżem BIO', { categories: [40, 41, 30, 31, 32] }), item('5900000000022', 'Oliwa BIO', { categories: [40, 41] }))
    expect([jam?.path, oil?.path]).toEqual([['Artykuły spożywcze', 'Przetwory', 'Dżemy'], ['Zdrowa żywność', 'BIO']])
  })
})

describe('a list of E.Leclerc that does not come', () => {
  const jam = tile(2, 'Dżem wiśniowy 280 g')

  it.each<[string, Shops, string]>([
    ['is refused', { bielany: { [shelf(JAMS)]: refused(403) } }, '403'],
    ['fails twice', { bielany: { [shelf(JAMS)]: refused(502) } }, '502'],
    ['breaks off', { bielany: { [shelf(JAMS)]: page([jam], 1, 3), [shelf(JAMS, 2)]: page([], 2, 3) } }, 'nothing at'],
    ['is gone in the middle', { bielany: { [shelf(JAMS)]: page([jam], 1, 3) } }, '404'],
    ['is another page', { bielany: { [shelf(JAMS)]: '<html><body>Zaraz wracamy</body></html>' } }, 'nothing at'],
    ['has no menu', { bielany: { [FRONT]: '<html><body>Zaraz wracamy</body></html>' } }, 'no food'],
    ['has nothing on a page', { ursynow: [[item('5900000000015', 'Dżem')], []] }, 'nothing on page 2'],
    ['is told of in words', { tree: '{"errors":[{"message":"Internal server error"}],"data":{"categoryList":null}}' }, 'Internal server error']
  ])('is no list when it %s', async (_, shops, said) => {
    await expect(listed(shops)).rejects.toThrow(said)
  })

  it('is asked for again when that may help, and passed over when the shelf is not there any more', async () => {
    const late = () => {
      throw new Error('The operation was aborted due to timeout')
    }
    const tiles = await listed({ bielany: { [shelf(JAMS)]: inTurn(refused(502), page([jam])), [shelf(PORK)]: inTurn(late, page([tile(3, 'Schab bez kości 500 g')])), [shelf(PICKLES)]: refused(404) } })
    expect(names(atBielany(tiles))).toEqual(['Kasza gryczana 400 g', 'Dżem wiśniowy 280 g', 'Schab bez kości 500 g'])
  })
})

// ---- the page of a product ----------------------------------------------------------------------

const heading = (title: string, below: string) => `<div class="c-product-section-header"> <h3 class="c-product-section-header__title">${title}</h3> </div>\n${below}`
const lines = (...all: string[]) => `<div class="c-procuct-section-content"> ${all.map((line) => `${line}<br/>`).join('\n')} </div>`
const rows = (...all: string[][]) => `<div class="l-table l-table--equal l-table--nutritional-values">${all.map((cells) => `<div class="l-table__row">${cells.map((cell) => `<div class="l-table__cell"> <span class="l-table__text"> ${cell}</span> </div>`).join('')}</div>`).join('')}</div>`
const productPage = (sections: string, brand = 'Ogród') => `<!DOCTYPE html><html><body><ul class="main-menu__list">${MENU}</ul><section class="product" itemscope itemtype="http://schema.org/Product">
  <h1 itemprop="name" class="product-header__headline">OGRÓD Dżem wiśniowy 280 g <span class="headline-hidden">5900000000015</span></h1> <span class="product-header-wrapper__catalog-number">EAN: <span itemprop="gtin13">5900000000015</span></span>
  <div style="display: none;" itemprop="brand" itemtype="https://schema.org/Brand" itemscope> <meta itemprop="name" content="${brand}" /> </div>
  <section class="product-description">${sections}</section></section></body></html>`

const COUNTED = [['', 'na 100g'], ['Wartość energetyczna (kJ)', '640'], ['Wartość energetyczna (kcal)', '151'], ['Tłuszcz (g)', '0.5', '&lt;', '0.50000'], ['Kwasy tłuszczowe nasycone (g)', '0.1'], ['Węglowodany (g)', '36'], ['Cukry (g)', '35'], ['Białko (g)', '0.4'], ['Sól (g)', '0.02']]
const VALUES = { kcal: 151, proteinG: 0.4, fatG: 0.5, carbsG: 36, sugarsG: 35, satFatG: 0.1, saltG: 0.02 }
const label = (head: string) => rows(['', head], ['Wartość energetyczna', '640 kJ / 151 kcal'], ['Tłuszcz', '0,5 g'], ['w tym kwasy tłuszczowe nasycone', '0,1 g'], ['Węglowodany', '36 g'], ['w tym cukry', '35 g'], ['Białko', '0,4 g'], ['Sól', '0,02 g'])

const PRODUCT: ProductFacts = { id: 'b2', name: 'Dżem wiśniowy 280 g', brand: 'Ogród', url: `${BIELANY}/rzecz-2`, photo: null, category: null, aisle: 'other', amount: 280, unit: 'g', loose: false, barcode: null, priceGr: 699, per100: null, ingredients: null }
const read = (sections: string, brand?: string, product: Partial<ProductFacts> = {}) => leclerc.page!.read(productPage(sections, brand), { ...PRODUCT, ...product })

describe('the page of a product of E.Leclerc', () => {
  it('is there only at Bielany', () => {
    expect(leclerc.page!.of(PRODUCT)).toBe(`${BIELANY}/rzecz-2`)
    expect(leclerc.page!.of({ ...PRODUCT, id: 'u5900000000015', url: `${URSYNOW}/rzecz` })).toBeNull()
  })

  it('has its barcode, its brand, and what is in it, a thing on each line', () => {
    const bold = (text: string) => `<span style='font-weight: bold;text-decoration: underline;'>${text}</span>`
    expect(read(heading('Opis produktu', lines('Składniki najwyższej jakości!')) + heading('Składniki', lines('wiśnie 45%', 'cukier', `śmietanka (z ${bold('mleka')})`, 'regulator kwasowości:', 'kwas cytrynowy', 'Może zawierać:', bold('orzechy'))) + heading('Waga', lines('280 g')))).toEqual({
      brand: 'Ogród',
      barcode: '5900000000015',
      ingredients: 'wiśnie 45%, cukier, śmietanka (z mleka), regulator kwasowości: kwas cytrynowy, Może zawierać: orzechy',
      per100: null
    })
    expect(read('', 'Marka Własna')).toEqual({ brand: null, barcode: '5900000000015', ingredients: null, per100: null })
  })

  it('has the values the shop has counted for 100 g, and else those of the label', () => {
    expect(read(heading('Wartości odżywcze', label('Porcja 20 g')) + heading('Obliczona wartość odżywcza', rows(...COUNTED)))?.per100).toMatchObject(VALUES)
    expect(read(heading('Wartości odżywcze', label('Wartość odżywcza 100 g')))?.per100).toMatchObject(VALUES)
    expect(read(heading('Wartości odżywcze', lines('w 100 g: Wartość energetyczna 640 kJ / 151 kcal, Tłuszcz: 0,5 g, w tym kwasy tłuszczowe nasycone: 0,1 g, Węglowodany: 36 g, w tym cukry: 35 g, Białko: 0,4 g, Sól: 0,02 g')))?.per100).toMatchObject(VALUES)
    // Of how much, nobody says.
    expect(read(heading('Wartości odżywcze', label('Porcja 20 g')))?.per100).toBeNull()
  })

  it('has no values of what is made of a thing with water', () => {
    const with100 = (head: string, product?: Partial<ProductFacts>) => read(heading('Wartości odżywcze', label(head)) + heading('Obliczona wartość odżywcza', rows(...COUNTED)), undefined, product)?.per100
    expect(with100('100 g gotowego produktu')).toBeNull()
    expect(with100('100 ml naparu')).toBeNull()
    expect(with100('Wartość odżywcza 100 ml')).toBeNull()
    expect(with100('Wartość odżywcza 100 ml', { unit: 'ml' })).toMatchObject(VALUES)
  })

  it('is not that of a product any more when it does not say so', () => {
    expect(leclerc.page!.read(page([]), PRODUCT)).toBeNull()
  })
})
