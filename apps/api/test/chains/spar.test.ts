/** The site of SPAR in Warsaw, in the shape it had on 2026-12-25. What it says is made up. */
import { describe, expect, it } from 'vitest'
import { spar } from '../../src/products/chains/spar'
import { factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://e-spar.com.pl/warszawa'

const shelf = (category_id: number, label: string, ...below: object[]) => ({ label, category_id, items_expanded: below.length ? below : null })
const [BUTTER, WATER, FRUIT, WINE, NAPPIES, PORRIDGE, OF_ASIA] = [2, 4, 5, 7, 9, 10, 11]
const SHELVES = [
  shelf(1, 'Nabiał i jaja', shelf(BUTTER, 'Masło \n i tłuszcze')),
  shelf(3, 'Woda i napoje', shelf(WATER, 'Woda')),
  shelf(FRUIT, 'Owoce'),
  shelf(6, 'Alkohole', shelf(WINE, 'Wina')),
  shelf(8, 'Artykuły dziecięce', shelf(NAPPIES, 'Pieluchy'), shelf(PORRIDGE, 'Kaszki i kleiki')),
  shelf(OF_ASIA, 'Kuchnie świata')
]

const item = (product_id: number, name: string, category_id: number, { price = 799, ...more }: { price?: number, [field: string]: unknown } = {}) => ({
  product_id,
  name,
  brand: 'Dobre Pole',
  url: `/towar/rzecz/${product_id}`,
  category_id,
  current_price: price,
  old_price: price,
  omnibus_price: '6,49 zł',
  flags: [],
  unit: 'SZT',
  pack_count: '0,200',
  pack_unit: 'KG',
  photos: [{ url: `https://img.e-spar.pl/${product_id}-small`, width: 100 }, { url: `https://img.e-spar.pl/${product_id}-large`, width: 600 }, { url: `https://img.e-spar.pl/${product_id}`, width: 240 }],
  ...more
})

const at = (page: number) => `${SITE}/products/getDataProvidersData?sort=name.asc&page=${page}&page-size=200`
const page = (records: number, ...products: object[]) => JSON.stringify({ products, records, facets: SHELVES, brands: {}, meta: {} })
const listed = async (...products: object[]) => (await listedBy(spar, { [at(1)]: page(products.length, ...products) })).tiles

describe('the list of SPAR', () => {
  it('comes page by page, each thing with the way to its shelf', async () => {
    const { tiles, asked } = await listedBy(spar, {
      [at(1)]: page(3, item(1, 'Dobre Pole Masło ekstra 200 g', BUTTER), item(2, 'Gruszka konferencja', FRUIT)),
      [at(2)]: page(3, item(3, 'Woda źródlana 1,5 l', WATER))
    })
    expect(asked).toEqual([at(1), at(2)])
    expect(tiles.map(({ id, path }) => [id, path])).toEqual([['1', ['Nabiał i jaja', 'Masło i tłuszcze']], ['2', ['Owoce']], ['3', ['Woda i napoje', 'Woda']]])
    expect(tiles[0]).toEqual({
      id: '1',
      name: 'Dobre Pole Masło ekstra 200 g',
      brand: 'Dobre Pole',
      url: `${SITE}/towar/rzecz/1`,
      photo: 'https://img.e-spar.pl/1-large',
      path: ['Nabiał i jaja', 'Masło i tłuszcze'],
      size: '0,200 KG',
      byWeight: false,
      priceGr: 799,
      shop: 'Warszawa'
    })
  })

  it('has neither wine, nappies nor what goes with sushi in it, and says what is for small children', async () => {
    const tiles = await listed(
      item(1, 'Wino białe 0,75 l', WINE),
      item(2, 'Pieluszki 40 szt', NAPPIES),
      item(3, 'Kaszka ryżowa 200 g', PORRIDGE),
      item(4, 'Mata bambusowa do sushi', OF_ASIA),
      item(5, 'Herbata w kapsułkach 16 szt', OF_ASIA),
      item(6, 'Rzecz z półki, której nie ma', 99)
    )
    expect(tiles.map(({ id, forChildren }) => [id, forChildren])).toEqual([['3', true], ['5', undefined]])
  })

  it('has a price without an offer only where it says so itself', async () => {
    const tiles = await listed(
      item(1, 'Masło ekstra 200 g', BUTTER, { price: 599, old_price: 799 }),
      // From the leaflet: for how long, and what it costs else, stands nowhere.
      item(2, 'Masło łagodne 200 g', BUTTER, { price: 599, flags: ['price_deal'] })
    )
    expect(tiles.map(({ priceGr, regularPriceGr }) => [priceGr, regularPriceGr])).toEqual([[599, 799], [null, undefined]])
    expect(factsOf(tiles[0])).toMatchObject({ priceGr: 799 })
  })

  it('has the price of a kilogram of what is weighed', async () => {
    const [pear] = await listed(item(1, 'Gruszka konferencja', FRUIT, { unit: 'KG', brand: 'Polska', pack_count: '1,000', photos: [{ url: 'https://img.e-spar.pl/brak.png', width: 600 }] }))
    expect(pear).toMatchObject({ byWeight: true, photo: null })
    expect(factsOf(pear)).toMatchObject({ amount: 1000, unit: 'g', loose: true })
  })

  it('has no brand where a country, a shelf or anybody at all stands in its place', async () => {
    const tiles = await listed(...['Polska', 'HISZPANIA', 'Ow', 'Producent warzyw', '', 'Dobre Pole'].map((brand, at) => item(at + 1, 'Gruszka konferencja', FRUIT, { brand })))
    expect(tiles.map(({ brand }) => brand)).toEqual([null, null, null, null, null, 'Dobre Pole'])
  })

  it.each([
    ['Woda źródlana 1,5l + kaucja 50 gr', 'Woda źródlana 1,5l'],
    ['Lemoniada 1,5l do ceny doliczana jest kaucja 0,50zł.', 'Lemoniada 1,5l'],
    ['Woda gazowana 1,5l +1 zł kaucji za butelkę', 'Woda gazowana 1,5l']
  ])('does not take the deposit of a bottle for its size: %s', async (name, without) => {
    const [bottle] = await listed(item(1, name, WATER))
    expect(factsOf(bottle)).toMatchObject({ name: without, amount: 1500, unit: 'ml' })
  })

  it('may count a few things that it does not show, and is no list when much of it is missing', async () => {
    const butters = Array.from({ length: 19 }, (_, id) => item(id, `Masło ${id}`, BUTTER))
    expect((await listedBy(spar, { [at(1)]: page(20, ...butters), [at(2)]: page(20) })).tiles).toHaveLength(19)
    await expect(listedBy(spar, { [at(1)]: page(40, ...butters), [at(2)]: page(40) })).rejects.toThrow('has shown 19 of its 40 products')
    await expect(listedBy(spar, { [at(1)]: page(0) })).rejects.toThrow('has shown 0 of its 0 products')
    await expect(listedBy(spar, { [at(1)]: page(40, ...butters) })).rejects.toThrow('404')
  })
})

describe('the page of a product at SPAR', () => {
  const facts = factsOf({ id: '1', name: 'Sok marchwiowy 1 l', url: `${SITE}/towar/rzecz/1`, path: ['Woda i napoje'] })!
  const section = (title: string, ...lines: string[]) => `<h3>${title}</h3>${lines.map((line) => `<p>${line}</p>`).join('')}`
  const VALUES = `<h3>Wartości odżywcze</h3><table><tr><th>Wartości odżywcze</th><td class="text-nowrap">w 100 g</td></tr>${[['Wartość energetyczna', '1046 kJ / 250 kcal'], ['Tłuszcz', '10 g'], ['w tym kwasy tłuszczowe nasycone', '1,0 g'], ['Węglowodany', '30 g'], ['w tym cukry', '20 g'], ['Białko', '10 g'], ['Sól', '<0,1 g']].map(([what, much]) => `<tr><th>${what}</th><td class="text-nowrap">${much}</td></tr>`).join('')}</table>`
  const pageOf = (...sections: string[]) => `<html><div class="box clearfix product-wrapper" itemscope><div class="product-info"><p>Cena 1 kg: 39,95zł<br>
    Kod kreskowy: 5900000000015   </p></div><div class="other-desc">
    ${sections.join('')}</div></div><!-- / other-desc --><div class="similar"><h3>Składniki</h3><p>sól</p></div></html>`

  it('is where the list says', () => expect(spar.page!.of(facts)).toBe(`${SITE}/towar/rzecz/1`))

  it('has a barcode, values, and a list that may be broken into lines', () => {
    expect(spar.page!.read(pageOf(section('Składniki', 'marchew (60%),<br />\ncukier,<br />\nolej rzepakowy, sól'), section('Marka', 'Dobre Pole'), VALUES), facts)).toMatchObject({
      barcode: '5900000000015',
      ingredients: 'marchew (60%), cukier, olej rzepakowy, sól',
      per100: { kcal: 250, fatG: 10, satFatG: 1, carbsG: 30, sugarsG: 20, proteinG: 10 }
    })
  })

  it('has no list where each thing in it is a paragraph, as these are in no order', () => {
    expect(spar.page!.read(pageOf(section('Składniki', 'sól', 'olej rzepakowy', 'marchew (60%)'), VALUES), facts)).toMatchObject({ ingredients: null, per100: { kcal: 250 } })
  })

  it('may have a barcode alone, or be no page of a product', () => {
    expect(spar.page!.read(pageOf(section('Marka', 'Dobre Pole')), facts)).toEqual({ barcode: '5900000000015', ingredients: null, per100: null })
    expect(spar.page!.read('<html><h1>Nie ma takiej strony</h1></html>', facts)).toBeNull()
  })
})
