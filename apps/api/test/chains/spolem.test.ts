/** The sites of Społem in three towns, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { spolem } from '../../src/products/chains/spolem'
import type { Tile } from '../../src/products/tiles'
import { factsOf, listedBy } from '../setup/online-shops'

const [WARSAW, KIELCE, BIALYSTOK] = ['https://www.espolem.pl/halebanacha', 'https://sklep.spolemkielce.pl', 'https://esklep.spolembialystok.pl']

// ---- the pages ----------------------------------------------------------------------------------

/** One thing in the Hale Banacha. How that program works is tested with SPAR. */
const warsaw = {
  [`${WARSAW}/products/getDataProvidersData?sort=name.asc&page=1&page-size=200`]: JSON.stringify({
    products: [{ product_id: 7, name: 'Masło ekstra 200 g', brand: 'Dobre Pole', url: '/towar/maslo/7', category_id: 1, current_price: 799, old_price: 799, flags: [], unit: 'SZT', pack_count: '0,200', pack_unit: 'KG', photos: [] }],
    records: 1,
    facets: [{ label: 'Nabiał', category_id: 1, items_expanded: null }]
  })
}

const kielceShelf = (shelf: string, page = 1) => `${KIELCE}/kategoria-produktu/${shelf}/${page > 1 ? `page/${page}/` : ''}?products-per-page=24`
const NAMES = { nabial: 'Nabiał', piwo: 'Piwo', nowosci: 'Nowości', chemia: 'Chemia gospodarcza', 'dla-dzieci': 'Dla dzieci' }
const link = (shelf: keyof typeof NAMES) => `<a href="${KIELCE}/kategoria-produktu/${shelf}/">${NAMES[shelf]}</a>`
const kielceThing = (id: number, name: string, { on = ['nabial'], price = '<bdi>7,99<span>zł</span></bdi>', each = '' } = {}) => `<li class="entry has-media product post-${id} instock ${on.map((shelf) => `product_cat-${shelf}`).join(' ')}">
  <img width="265" src="${KIELCE}/${id}-265.jpg" srcset="${KIELCE}/${id}-265.jpg 265w, ${KIELCE}/${id}-800.jpg 800w, ${KIELCE}/${id}-150.jpg 150w">
  <ul><li class="title"><h2><a href="${KIELCE}/produkt/${id}/">${name}</a></h2></li><li class="price-wrap"><div class="whole_unit_price_archive"><span>${each}</span></div><span class="price">${price}</span></li></ul></li>`
const kielceList = (things: string[], next = '') => `<ul class="product-categories"><li>${link('nabial')}</li><li>${link('piwo')}</li><li>${link('nowosci')}</li><li>${link('chemia')}</li></ul>
  <ul class="products oceanwp-row">${things.join('')}</ul>${next && `<a class="next" href="${next}">Dalej</a>`}`
const kielce = {
  [`${KIELCE}/`]: `<div>${link('nabial')}${link('nabial').replace('Nabiał', 'Zobacz więcej')}${link('chemia')}</div>`,
  [kielceShelf('nabial')]: kielceList([kielceThing(1, 'Masło &#8222;Ekstra&#8221; 200 g Dobre Pole', { on: ['nowosci', 'nabial'] })]),
  [kielceShelf('piwo')]: kielceList([]),
  [kielceShelf('nowosci')]: kielceList([])
}

const MENU = `<ul class="tree dhtml"><li><a href="${BIALYSTOK}/2-nabial"> Nabiał </a><ul><li><a href="${BIALYSTOK}/3-maslo">Masło</a></li></ul></li>
  <li><a href="${BIALYSTOK}/4-chemia">Chemia gospodarcza</a></li><li><a href="${BIALYSTOK}/5-zdrowa">ZDROWA ŻYWNOŚĆ</a></li></ul>`
const bialystokThing = (id: number, name: string, { code = '5900000000015', brand = 'HURTOWNIA', price = '<span class="price">7,99 zł</span>' } = {}) => `<article class="product-miniature js-product-miniature" data-id-product="${id}">
  <img src="${BIALYSTOK}/${id}-home.jpg" data-full-size-image-url = "${BIALYSTOK}/${id}-large.jpg"><p class="pl_reference">
  Indeks: <span><strong>${code}</strong></span></p><p class="pl_manufacturer">
  Marka: <a href="#"><strong>${brand}</strong></a></p><h3 class="h3 product-title"><a href="${BIALYSTOK}/maslo/${id}.html">${name}</a></h3>${price}</article>`
const bialystokList = (things: string[], pages = 1) => `<div>${MENU}</div>${things.join('')}${Array.from({ length: pages }, (_, at) => `<a href="${BIALYSTOK}/list?page=${at + 1}">${at + 1}</a>`).join('')}`
const bialystok = {
  [`${BIALYSTOK}/`]: `<div>${MENU}</div>`,
  [`${BIALYSTOK}/3-maslo`]: bialystokList([bialystokThing(1, 'MASŁO EKSTRA 200G/10')]),
  [`${BIALYSTOK}/2-nabial`]: bialystokList([]),
  [`${BIALYSTOK}/5-zdrowa`]: bialystokList([])
}

const SITES = { ...warsaw, ...kielce, ...bialystok }
const listed = (sites: object = {}) => listedBy(spolem, { ...SITES, ...sites })
const inTown = async (town: string, sites: object): Promise<Tile[]> => (await listed(sites)).tiles.filter(({ shop }) => shop === town)

// ---- the lists ----------------------------------------------------------------------------------

describe('the lists of Społem', () => {
  it('has no sign of its own in front of vegetables in Warsaw', async () => {
    const [address, page] = Object.entries(warsaw)[0]!
    const tiles = await inTown('Warszawa, Hale Banacha', { [address]: page.replace('Masło ekstra 200 g', 'w BURAKI KG. ').replace('SZT', 'KG') })
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Buraki', loose: true })
  })

  it('come from three towns, each with numbers of its own', async () => {
    const { tiles } = await listed()
    expect(tiles).toEqual([
      expect.objectContaining({ id: 'banacha-7', name: 'Masło ekstra 200 g', url: `${WARSAW}/towar/maslo/7`, path: ['Nabiał'], shop: 'Warszawa, Hale Banacha' }),
      { id: 'kielce-1', name: 'Masło „Ekstra” 200 g Dobre Pole', url: `${KIELCE}/produkt/1/`, photo: `${KIELCE}/1-800.jpg`, path: ['Nabiał'], size: '200 g', byWeight: false, priceGr: 799, shop: 'Kielce' },
      { id: 'bialystok-1', name: 'MASŁO EKSTRA 200G', brand: null, url: `${BIALYSTOK}/maslo/1.html`, photo: `${BIALYSTOK}/1-large.jpg`, path: ['Nabiał', 'Masło'], size: '200G', byWeight: false, priceGr: 799, barcode: '5900000000015', shop: 'Białystok' }
    ])
  })

  it('are none when one of the towns does not come to its end', async () => {
    const twoPages = { [kielceShelf('nabial')]: kielceList([kielceThing(1, 'Masło 200 g')], `${KIELCE}/kategoria-produktu/nabial/page/2/`) }
    await expect(listed(twoPages)).rejects.toThrow('404')
    await expect(listed({ ...twoPages, [kielceShelf('nabial', 2)]: kielceList([]) })).rejects.toThrow('has nothing on it')
    await expect(listed({ [`${BIALYSTOK}/3-maslo`]: '<h1>Przerwa techniczna</h1>' })).rejects.toThrow('has nothing on it')
    await expect(listed({ [kielceShelf('nabial')]: kielceList([]) })).rejects.toThrow('Kielce has no food')
    await expect(listed({ [`${BIALYSTOK}/3-maslo`]: bialystokList([]) })).rejects.toThrow('Białystok has no food')
  })
})

describe('Kielce', () => {
  it('reads every page of its shelves of food, also of those that only the lists name', async () => {
    const { tiles, asked } = await listed({
      [kielceShelf('nabial')]: kielceList([kielceThing(1, 'Masło 200 g')], `${KIELCE}/kategoria-produktu/nabial/page/2/`),
      [kielceShelf('nabial', 2)]: kielceList([kielceThing(2, 'Kefir 400 g')])
    })
    expect(asked.filter((url) => url.startsWith(KIELCE))).toEqual([`${KIELCE}/`, kielceShelf('nabial'), kielceShelf('nabial', 2), kielceShelf('piwo'), kielceShelf('nowosci')])
    expect(tiles.filter(({ shop }) => shop === 'Kielce').map(({ id }) => id)).toEqual(['kielce-1', 'kielce-2'])
  })

  it('has beer only without alcohol', async () => {
    const beers = ['Piwo jasne 5% 0,5 l', 'Piwo Lager 0% 0,5 l', 'Piwo bezalkoholowe 0,5 l', 'Piwo ciemne 0,5 l'].map((name, at) => kielceThing(at + 11, name, { on: ['piwo'] }))
    const tiles = await inTown('Kielce', { [kielceShelf('piwo')]: kielceList(beers) })
    expect(tiles.map(({ id }) => id)).toEqual(['kielce-1', 'kielce-12', 'kielce-13'])
  })

  it('has the price of a kilogram where the name says so, or where the shop counts the same for one', async () => {
    const tiles = await inTown('Kielce', {
      [kielceShelf('nabial')]: kielceList([
        kielceThing(1, 'Twaróg wiejski kg Dobre Pole', { price: '<bdi>39,27<span>zł</span></bdi>' }),
        kielceThing(2, 'Ser żółty', { price: '<bdi>39,27<span>zł</span></bdi>', each: '39,27 zł / kg' }),
        kielceThing(3, 'Ser żółty 1 kg', { price: '<bdi>39,27<span>zł</span></bdi>', each: '39,27 zł / kg' }),
        kielceThing(4, 'Chałwa waniliowa luz', { price: '<bdi>63,99<span>zł</span></bdi>' }),
        kielceThing(5, 'Cukierki luz 200 g', { price: '<bdi>9,99<span>zł</span></bdi>' })
      ])
    })
    expect(tiles.map(({ name, byWeight }) => [name, byWeight])).toEqual([
      ['Twaróg wiejski kg Dobre Pole', true], ['Ser żółty', true], ['Ser żółty 1 kg', false], ['Chałwa waniliowa luz', true], ['Cukierki luz 200 g', false]
    ])
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Twaróg wiejski Dobre Pole', amount: 1000, unit: 'g', priceGr: 3927 })
  })

  it('has the price without the offer, and says what is for small children', async () => {
    const tiles = await inTown('Kielce', {
      [`${KIELCE}/`]: `${link('nabial')}${link('dla-dzieci')}`,
      [kielceShelf('dla-dzieci')]: kielceList([kielceThing(9, 'Kaszka ryżowa 200 g', { on: ['dla-dzieci'], price: '<del><bdi>1 012,49<span>zł</span></bdi></del> <ins><bdi>9,99<span>zł</span></bdi></ins>' })])
    })
    expect(tiles.find(({ id }) => id === 'kielce-9')).toMatchObject({ priceGr: 999, regularPriceGr: 101_249, forChildren: true })
  })
})

describe('Białystok', () => {
  it('reads its narrow shelves first, the healthy one last, and none that is not of food', async () => {
    const { tiles, asked } = await listed({
      [`${BIALYSTOK}/3-maslo`]: bialystokList([bialystokThing(1, 'MASŁO 200G')], 2),
      [`${BIALYSTOK}/3-maslo?page=2`]: bialystokList([bialystokThing(2, 'MASŁO 300G')], 2),
      [`${BIALYSTOK}/2-nabial`]: bialystokList([bialystokThing(1, 'MASŁO 200G'), bialystokThing(3, 'KEFIR 400G')]),
      [`${BIALYSTOK}/5-zdrowa`]: bialystokList([bialystokThing(3, 'KEFIR 400G')])
    })
    expect(asked.filter((url) => url.startsWith(BIALYSTOK)).map((url) => url.slice(BIALYSTOK.length))).toEqual(['/', '/3-maslo', '/3-maslo?page=2', '/2-nabial', '/5-zdrowa'])
    expect(tiles.filter(({ shop }) => shop === 'Białystok').map(({ id, path }) => [id, path])).toEqual([['bialystok-1', ['Nabiał', 'Masło']], ['bialystok-2', ['Nabiał', 'Masło']], ['bialystok-3', ['Nabiał']]])
  })

  it('has the price of 100 g of what it weighs, whatever the name says', async () => {
    const [ham, neck, cake] = await inTown('Białystok', {
      [`${BIALYSTOK}/3-maslo`]: bialystokList([
        bialystokThing(1, 'SZYNKA WIEJSKA (KG)', { code: '1234', price: '<span class="regular-price">4,99 zł</span><span class="price">3,99 zł</span>' }),
        bialystokThing(2, 'KARKÓWKA (100g) 230', { code: '230', price: '<span class="price">2,49 zł</span>' }),
        bialystokThing(3, 'TORT ŚMIETANOWY (NA WAGĘ)', { code: '231', price: '<span class="price">10,00 zł</span>' })
      ])
    })
    expect(ham).toMatchObject({ name: 'SZYNKA WIEJSKA', byWeight: true, priceGr: 3990, regularPriceGr: 4990, barcode: null })
    expect(neck).toMatchObject({ name: 'KARKÓWKA 230', byWeight: true, priceGr: 2490 })
    expect(factsOf(neck)).toMatchObject({ amount: 1000, unit: 'g', loose: true, priceGr: 2490 })
    // Of a cake nobody says that.
    expect(cake).toMatchObject({ byWeight: false, priceGr: null })
  })

  it('takes a brand only where the name has it too', async () => {
    const tiles = await inTown('Białystok', { [`${BIALYSTOK}/3-maslo`]: bialystokList([bialystokThing(1, 'MASŁO DOBRE POLE 200G', { brand: 'DOBRE POLE /' }), bialystokThing(2, 'MASŁO 200G', { brand: 'HURTOWNIA' })]) })
    expect(tiles.map(({ brand }) => brand)).toEqual(['DOBRE POLE', null])
  })
})

// ---- the pages of products ----------------------------------------------------------------------

describe('the pages of products at Społem', () => {
  const read = (id: string, html: string) => spolem.page!.read(html, factsOf({ id, name: 'Krem orzechowy 200 g', url: `${WARSAW}/towar/krem`, path: ['Słodycze'] })!)
  const VALUES = ['Wartość energetyczna 2100 kJ / 500 kcal', 'Tłuszcz 30 g', 'w tym kwasy tłuszczowe nasycone 5 g', 'Węglowodany 50 g', 'w tym cukry 45 g', 'Białko 5 g', 'Sól 0,1 g']
  const PER_100 = { kcal: 500, fatG: 30, satFatG: 5, carbsG: 50, sugarsG: 45, proteinG: 5, saltG: 0.1 }
  const attribute = (value: object) => JSON.stringify(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
  const NOTHING = { ingredients: null, per100: null }

  it('come in the order of the label from the numbers in Warsaw', () => {
    const table = `<table><tr><th>Wartości odżywcze</th><td>w 100 g</td></tr>${VALUES.map((row) => row.replace(/^(\D+) (.*)$/, '<tr><th>$1</th><td>$2</td></tr>')).join('')}</table>`
    const html = `<product-view-content :product="${attribute({ barcode: '5900000000015', properties: { Marka: {}, Składniki: { 31: 'ORZECHY &lt;b&gt;LASKOWE&lt;/b&gt; (13%)', 4: 'cukier,', 28: 'olej palmowy' } } })}"></product-view-content>
      <section><div class="product-view-overview"><p>sól</p>${table}</div></section>`
    expect(read('banacha-7', html)).toEqual({ barcode: '5900000000015', ingredients: 'cukier, olej palmowy, ORZECHY LASKOWE (13%)', per100: expect.objectContaining(PER_100) })
  })

  it('are typed by hand in Kielce', () => {
    const row = (label: string, value: string) => `<tr><th class="woocommerce-product-attributes-item__label">${label}</th> <td><p>${value}</p></td></tr>`
    const html = `<h1 class="product_title">Krem</h1><div class="panel" id="tab-description"><h2>Opis</h2><p>Krem do chleba.</p></div><div class="woocommerce-Tabs-panel">
      <table>${row('Skład', 'cukier, olej palmowy, orzechy laskowe (13%)')}${row('Wartości odżywcze w 100 g produktu', VALUES.join('<br>'))}${row('Kod kreskowy', '5900000000015')}</table></div>`
    expect(read('kielce-1', html)).toEqual({ barcode: '5900000000015', ingredients: 'cukier, olej palmowy, orzechy laskowe (13%)', per100: expect.objectContaining(PER_100) })
    expect(read('kielce-1', '<h1 class="product_title">Krem</h1>')).toEqual({ barcode: null, ...NOTHING })
  })

  it('have a description in Białystok', () => {
    const page = (description: string | null) => `<div id="product-details" data-product="${attribute({ id_product: 1, description })}"></div>`
    expect(read('bialystok-1', page(`<p>Składniki: cukier, olej palmowy, orzechy laskowe (13%).</p><p>Wartość odżywcza w 100 g:</p>${VALUES.map((row) => `<p>${row}</p>`).join('')}`))).toEqual({ ingredients: 'cukier, olej palmowy, orzechy laskowe (13%)', per100: expect.objectContaining(PER_100) })
    expect(read('bialystok-1', page(null))).toEqual(NOTHING)
  })

  it('are none when they are something else', () => {
    for (const id of ['banacha-7', 'kielce-1', 'bialystok-1']) expect(read(id, '<h1>Nie ma takiej strony</h1>')).toBeNull()
  })
})
