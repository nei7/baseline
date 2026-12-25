/** The pages of Delio, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { delio } from '../../src/products/chains/delio'
import { type Tile, takenFrom } from '../../src/products/tiles'
import { TODAY, carriedPage, factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://delio.com.pl'

const part = (key: string, name: string, ...children: unknown[]) => ({ id: `id-${key}`, key, name, productCount: 1, isPromotional: false, children })
const home = (...parts: unknown[]) => carriedPage(`3c:["$",{"value":{"categories":{"categories":${JSON.stringify({ total: parts.length, results: parts })}}}}]`)
const DAIRY = part('nabial', 'Nabiał', part('sery', 'Sery '))
const CHEESE = `${SITE}/categories/nabial/sery`

const product = (sku: string, name: string, more: Record<string, unknown> = {}, attributes: Record<string, unknown> = {}) => ({
  sku,
  name,
  slug: `${sku.toLowerCase()}-ser`,
  productType: 'simple',
  price: { value: { centAmount: 899 }, discounted: null },
  attributes: { net_contain: 150, contain_unit: 'g', contains_alcohol: false, weight_surcharge_percent: null, ...attributes },
  imagesUrls: [`https://images.prod.lait.app/${sku}.png`],
  ...more
})
const listPage = (total: number, ...products: unknown[]) => carriedPage(`6e:["$","$L70",null,{"value":{"data":{"categoryProducts":${JSON.stringify({ total, categoryResults: products })}}}}]`)
const shelf = (...products: unknown[]) => listPage(products.length, ...products)
const listed = (...products: unknown[]) => listedBy(delio, { [`${SITE}/`]: home(DAIRY), [CHEESE]: shelf(...products) })
const names = async (...products: unknown[]) => (await listed(...products)).tiles.map(({ name }) => name)
const cheaper = (validFrom: string | null, validUntil: string, isActive = true) => ({ price: { value: { centAmount: 899 }, discounted: { value: { centAmount: 599 }, discount: { validFrom, validUntil, isActive } } } })

describe('the shelves of Delio', () => {
  it('are those of its menu that have food, and first the ones that say what a thing is', async () => {
    const menu = home(
      part('promocje', 'Promocje', part('sery-taniej', 'Sery taniej')),
      part('od-rolnika', 'Prosto od rolnika'),
      DAIRY,
      part('dom', 'Dom i prezenty', part('swiece', 'Świece'), part('akcesoria', 'Akcesoria domowe'))
    )
    const jug = product('A9', 'Dzbanek')
    const { tiles, asked } = await listedBy(delio, {
      [`${SITE}/`]: menu,
      [CHEESE]: shelf(product('A1', 'Ser gouda'), jug),
      [`${SITE}/categories/od-rolnika`]: shelf(product('A1', 'Ser gouda'), product('A2', 'Ser od rolnika')),
      [`${SITE}/categories/dom/akcesoria`]: shelf(jug)
    })
    expect(asked).toEqual([`${SITE}/`, `${SITE}/categories/dom/akcesoria`, CHEESE, `${SITE}/categories/od-rolnika`])
    expect(tiles.map(({ id, path }) => [id, path])).toEqual([['A1', ['Nabiał', 'Sery']], ['A2', ['Prosto od rolnika']]])
  })

  it('come a page at a time', async () => {
    const { tiles, asked } = await listedBy(delio, { [`${SITE}/`]: home(DAIRY), [CHEESE]: listPage(3, product('A1', 'Ser gouda'), product('A2', 'Ser edamski')), [`${CHEESE}?p=2`]: listPage(3, product('A3', 'Twaróg')) })
    expect(asked).toEqual([`${SITE}/`, CHEESE, `${CHEESE}?p=2`])
    expect(tiles.map(({ id }) => id)).toEqual(['A1', 'A2', 'A3'])
  })

  it('are not taken by halves', async () => {
    const read = (sites: Record<string, string>) => listedBy(delio, { [`${SITE}/`]: home(DAIRY, part('kawa', 'Kawa i herbata')), [CHEESE]: shelf(product('A1', 'Ser gouda')), [`${SITE}/categories/kawa`]: shelf(), ...sites })
    await expect(read({ [`${SITE}/`]: '<html>Zaraz wracamy</html>' })).rejects.toThrow('Delio has no menu')
    await expect(read({ [CHEESE]: carriedPage('6e:[]') })).rejects.toThrow('has no products on page 1')
    await expect(read({ [CHEESE]: listPage(3, product('A1', 'Ser gouda')), [`${CHEESE}?p=2`]: listPage(3) })).rejects.toThrow('has no products on page 2')
    await expect(read({ [CHEESE]: listPage(3, product('A1', 'Ser gouda')) })).rejects.toThrow('404')
    await expect(read({ [CHEESE]: shelf() })).rejects.toThrow('Delio lists no food')
    // A shelf that is gone while the others are there, and one with nothing on it.
    const { tiles } = await listedBy(delio, { [`${SITE}/`]: home(DAIRY, part('kawa', 'Kawa i herbata')), [CHEESE]: shelf(product('A1', 'Ser gouda')) })
    expect(tiles).toHaveLength(1)
  })
})

describe('what stands on them', () => {
  it('has a size, a price and a photograph', async () => {
    const { tiles: [tile] } = await listed(product('A0001', '[LUZ] Ser gouda [Polska]'))
    expect(tile).toEqual({ id: 'A0001', name: expect.stringMatching(/^\s*Ser gouda\s*$/), url: `${SITE}/products/a0001-ser`, photo: 'https://images.prod.lait.app/A0001-medium.png', path: ['Nabiał', 'Sery'], size: '150 g', priceGr: 899, barcode: null })
    expect(factsOf(tile)).toMatchObject({ name: 'Ser gouda', amount: 150, unit: 'g', priceGr: 899, loose: false })
  })

  it('has an offer with its days, but what is cheaper for years costs that much', async () => {
    const { tiles } = await listed(
      // Until ten in the morning, and until midnight.
      product('A1', 'Ser gouda', cheaper('2026-12-21T09:00:00.000Z', '2026-12-29T09:00:00.000Z')),
      product('A2', 'Ser gouda', cheaper(null, '2026-12-30T23:00:00.000Z')),
      product('A3', 'Ser gouda', cheaper('2026-12-01T09:00:00.000Z', '2039-12-31T09:00:00.000Z')),
      product('A4', 'Ser gouda', cheaper('2026-12-01T09:00:00.000Z', '2026-12-24T09:00:00.000Z', false))
    )
    expect(tiles.map(({ priceGr, regularPriceGr, offerFrom, offerTo }) => [priceGr, regularPriceGr, offerFrom, offerTo])).toEqual([
      [599, 899, '2026-12-21', '2026-12-28'],
      [599, 899, null, '2026-12-30'],
      [599, undefined, undefined, undefined],
      [899, undefined, undefined, undefined]
    ])
  })

  it('costs so much for a kilogram, where it is weighed', async () => {
    const { tiles } = await listed(
      product('A1', 'Ser gouda', {}, { net_contain: 1, contain_unit: 'kg', weight_surcharge_percent: 10 }),
      product('A2', 'Ser gouda', {}, { net_contain: 1, contain_unit: 'kg' }),
      product('A3', 'Ser gouda', {}, { weight_surcharge_percent: 10 })
    )
    expect(tiles.map((tile) => factsOf(tile)?.loose)).toEqual([true, false, false])
  })

  it('has the barcode its photographs are called by', async () => {
    const called = (sku: string, ...files: string[]) => product(sku, 'Ser gouda', { imagesUrls: files.map((file) => `https://images.prod.lait.app/${file}`) })
    const { tiles } = await listed(
      called('A1', 'a_1_b_2_a1b20123456789012345678901234567890123ab_5900000000015.png', 'przod.png'),
      called('A2', '05900000000015_Gouda_150_g.png'),
      called('A3', '5900000000015.png', '5900000000022.png'),
      // Not one that is right, and one that is a piece of a longer number.
      called('A4', '5900000000016.png'),
      called('A5', 'bb_15a5900000000015e5a548f418c7af5f.png')
    )
    expect(tiles.map(({ barcode }) => barcode)).toEqual(['5900000000015', '5900000000015', null, null, null])
  })

  it('is for children only where it stands on their shelf before any other', async () => {
    const { tiles } = await listedBy(delio, {
      [`${SITE}/`]: home(part('woda', 'Woda i napoje'), part('dziecko', 'Dla dziecka', part('jedzenie', 'Żywność dla dzieci'), part('pieluchy', 'Pieluchy'))),
      [`${SITE}/categories/woda`]: shelf(product('A1', 'Sok jabłkowy')),
      [`${SITE}/categories/dziecko/jedzenie`]: shelf(product('A1', 'Sok jabłkowy'), product('A2', 'Obiadek z królikiem'))
    })
    expect(tiles.map(({ id, forChildren }) => [id, forChildren])).toEqual([['A1', undefined], ['A2', true]])
  })

  it('is left out when it is not to be eaten, or is a thing once more', async () => {
    expect(
      await names(
        product('A1', 'Piwo jasne', {}, { contains_alcohol: true }),
        product('A2', 'Filtry papierowe do kawy'),
        product('A3', 'Butelka filtrująca'),
        product('A4', 'Elektrolity w tabletkach'),
        product('A5', '3x Ser gouda', { productType: 'complex-bundle' }),
        product('A6', '[RATUJ] Ser gouda'),
        product('A7', 'Woda (zgrzewka)', { productType: 'simple-bundle' }),
        product('A8', 'Kawa w kapsułkach'),
        product('A9', 'Piwo bezalkoholowe', {}, { contains_alcohol: null })
      )
    ).toEqual(['Woda (zgrzewka)', 'Kawa w kapsułkach', 'Piwo bezalkoholowe'])
  })
})

describe('the page of a product of Delio', () => {
  const record = (sku: string, attributes: Record<string, unknown> = {}, more: Record<string, unknown> = {}) =>
    product(sku, 'Ser gouda', more, { product_brand: 'Testowa', bi_ingredients: '<p>Składniki: <b>MLEKO</b>, sól, kultury bakterii</p>', energy_value_kcal: 350, energy_value_kj: 1464, bi_fat_content_total: '27', bi_fat_content_saturated_fatty_acids: '18', bi_carbohydrate_content: '<0,5', bi_carbohydrate_content_sugars: '<0,5', bi_protein_content: '26', bi_salt_content: '1,5', ...attributes })
  const own = (sku: string, attributes?: Record<string, unknown>, more?: Record<string, unknown>) => ({ __typename: 'Product', ...record(sku, attributes, more) })
  const page = (records: unknown[], ...texts: string[]) => carriedPage(['6e:{"variables":{"sku":"A1"}}\n70:', JSON.stringify(records), '\n', ...texts].join(''))
  const facts = (id: string) => takenFrom({ id, name: 'Ser gouda', url: `${SITE}/products/${id}`, path: ['Nabiał'] } satisfies Tile, TODAY)!.facts
  const read = (html: string, id = 'A1') => delio.page!.read(html, facts(id))
  const VALUES = { kcal: 350, proteinG: 26, fatG: 27, satFatG: 18, carbsG: 0.5, sugarsG: 0.5, saltG: 1.5 }

  it('says what is in it, and in all that is shown with it', () => {
    const html = page([own('A1'), record('A2', { product_brand: null, bi_ingredients: null, energy_value_kcal: null, energy_value_kj: null }), product('A3', 'Bez reszty')])
    expect(delio.page!.of(facts('A1'))).toBe(`${SITE}/products/A1`)
    expect(read(html)).toMatchObject({ brand: 'Testowa', ingredients: 'MLEKO , sól, kultury bakterii', per100: VALUES })
    expect([...delio.page!.others!(html)].map(([id, { brand, ingredients, per100 }]) => [id, brand, ingredients !== '', per100 !== null])).toEqual([['A1', 'Testowa', true, true], ['A2', null, false, false]])
    expect(read(html, 'A3')).toBeNull()
  })

  it('has a long list apart from the rest', () => {
    const list = 'MLEKO pasteryzowane, sól, kultury bakterii mlekowych'
    expect(read(page([own('A1', { bi_ingredients: '$4b' })], `4b:T${Buffer.byteLength(list).toString(16)},${list}4c:["$"]`))?.ingredients).toBe(list)
  })

  it('says the energy in the place of the other now and then', () => {
    expect(read(page([own('A1', { energy_value_kcal: 1464, energy_value_kj: 350 })]))?.per100).toMatchObject({ kcal: 350 })
    expect(read(page([own('A1', { energy_value_kcal: null, energy_value_kj: 1464 })]))?.per100).toMatchObject({ kcal: 350 })
  })

  it('has no values that cannot be, nor those of the dish that is made of it', () => {
    expect(read(page([own('A1', { bi_fat_content_saturated_fatty_acids: '28' })]))?.per100).toBeNull()
    expect(read(page([own('A1', { energy_value_kcal: 90, energy_value_kj: 377 })]))?.per100).toBeNull()
    const soup = own('A1', { net_contain: 45, bi_ingredients: 'skrobia, sól, warzywa suszone', energy_value_kcal: 30, energy_value_kj: 126, bi_fat_content_total: '0.5', bi_fat_content_saturated_fatty_acids: '0.1', bi_carbohydrate_content: '5.6', bi_carbohydrate_content_sugars: '1', bi_protein_content: '0.8', bi_salt_content: '0.9' }, { name: 'Zupa jarzynowa' })
    expect(read(page([soup]))).toMatchObject({ ingredients: 'skrobia, sól, warzywa suszone', per100: null })
  })
})
