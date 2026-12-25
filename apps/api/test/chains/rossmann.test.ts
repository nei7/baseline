/** The lists and pages of Rossmann, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { rossmann } from '../../src/products/chains/rossmann'
import { type ProductFacts } from '../../src/products/facts'
import { factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://www.rossmann.pl'
const [FOOD, CHILDREN] = [`${SITE}/kategoria/zywnosc,14075`, `${SITE}/kategoria/dziecko/jedzenie-dla-dzieci,14023`]

// ---- the pages ----------------------------------------------------------------------------------

const carrying = (pageProps: object) => `<!DOCTYPE html><html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script></body></html>`
const listOf = (items: object[], { page = 1, pages = 1 } = {}) =>
  carrying({ pageProps: { dehydratedFilters: { queries: [{ queryKey: ['syneriseProducts', `${SITE}/productscatalog`, {}, { page }], state: { data: { items, totalPages: pages } } }] } } })
const item = (id: number, caption: string, more: object = {}) => ({
  id, brand: 'Dobre Pole', name: '', caption, unit: '100 g', eanNumber: ['5900000000015'], navigateUrl: `/Produkt/Batony/baton,${id},14091`,
  category: 'Żywność-Słodycze-Batony i wafelki', price: 3.49, pictures: [{ large: `https://pro-fra-s3-productsassets.rossmann.pl/${id}.webp` }], ...more
})
const porridge = item(9, 'kaszka ryżowa, po 6. m-cu życia', { category: 'Dziecko-Jedzenie dla dzieci-Kaszki i kleiki' })

const listed = (sites: object) => listedBy(rossmann, { [`${CHILDREN}?Page=1`]: listOf([porridge]), ...sites })

// ---- the lists ----------------------------------------------------------------------------------

describe('the lists of Rossmann', () => {
  it('have a brand, what the maker calls a thing, and what it is', async () => {
    const { tiles } = await listed({ [`${FOOD}?Page=1`]: listOf([item(1, 'baton owsiany, Malina', { name: 'Słoneczny ', unit: '2x25 g' })], { pages: 2 }), [`${FOOD}?Page=2`]: listOf([item(2, 'kawa ziarnista', { unit: '1\u00a0000 g' })], { page: 2, pages: 2 }) })
    expect(tiles[0]).toEqual({
      id: '1', name: 'Słoneczny baton owsiany, Malina', brand: 'Dobre Pole', url: `${SITE}/Produkt/Batony/baton,1,14091`, photo: 'https://pro-fra-s3-productsassets.rossmann.pl/1.webp',
      path: ['Żywność', 'Słodycze', 'Batony i wafelki'], size: '2x25 g', priceGr: 349, barcode: '5900000000015'
    })
    expect(factsOf(tiles[1])).toMatchObject({ name: 'Kawa ziarnista', amount: 1000, unit: 'g' })
    expect(tiles[2]).toMatchObject({ id: '9', forChildren: true })
  })

  it('have the days of an offer, and of all the barcodes one that shops share', async () => {
    const offer = { price: 2.49, oldPrice: 3.49, promotionFrom: '2026-12-10T00:00:00', promotionTo: '2026-12-30T00:00:00', eanNumber: ['2100000000005', '5900000000022'] }
    const { tiles } = await listed({ [`${FOOD}?Page=1`]: listOf([item(1, 'baton owsiany', offer)]) })
    expect(tiles[0]).toMatchObject({ priceGr: 249, regularPriceGr: 349, offerFrom: '2026-12-10', offerTo: '2026-12-30', barcode: '5900000000022' })
  })

  it('leave out what is no food, or a supplement that is not a tea', async () => {
    const { tiles } = await listed({
      [`${FOOD}?Page=1`]: listOf([item(1, 'baton owsiany'), item(2, 'łyżeczki', { category: 'Dom i ogród-Kuchnia i jadalnia-Naczynia i sztućce' }), item(3, 'napój typu shot, Magnez, suplement diety'), item(4, 'herbata ziołowa, suplement diety')])
    })
    expect(tiles.map(({ id }) => id)).toEqual(['1', '4', '9'])
  })

  it('are none when a page does not come, or is another one than asked for', async () => {
    const first = { [`${FOOD}?Page=1`]: listOf([item(1, 'baton owsiany')], { pages: 2 }) }
    await expect(listed(first)).rejects.toThrow('404')
    await expect(listed({ ...first, [`${FOOD}?Page=2`]: listOf([item(1, 'baton owsiany')], { pages: 2 }) })).rejects.toThrow('has nothing on it')
    await expect(listed({ [`${FOOD}?Page=1`]: '<h1>Przerwa techniczna</h1>' })).rejects.toThrow('has nothing on it')
    await expect(listed({})).rejects.toThrow('has no food in zywnosc')
  })
})

// ---- the pages of products ----------------------------------------------------------------------

describe('a page of Rossmann', () => {
  const read = (html: string) => rossmann.page!.read(html, {} as ProductFacts)
  const pageOf = (...blocks: object[]) => carrying({ initialState: { product: { product: { id: 1 }, productDetails: { data: blocks } } } })

  it('says what is in a product, and what 100 g of it has', () => {
    const says = read(pageOf(
      { type: 'Text', html: '<p>Baton na każdy dzień.</p>' },
      { type: 'CharacterComponents', html: '<p><span>płatki OWSIANE 60%, miód, maliny 5%</span></p>' },
      { type: 'NutritionalValues', table: [['Wartość odżywcza', 'na 100 g:', '% RWS*'], ['Wartość energetyczna:', '1670 kJ/400 kcal', '20%'], ['Tłuszcz:', '10 g', '14%'], ['Węglowodany:', '65 g', '25%'], ['w tym cukry:', '20 g', '22%'], ['Białko:', '9 g', '18%'], ['* RWS - 8400 kJ/2000 kcal']] }
    ))
    expect(says).toMatchObject({ ingredients: 'płatki OWSIANE 60%, miód, maliny 5%', per100: { kcal: 400, fatG: 10, carbsG: 65, sugarsG: 20, proteinG: 9 } })
  })

  it('may say nothing of that, or be of no product any more', () => {
    expect(read(pageOf())).toEqual({ ingredients: null, per100: null })
    expect(read(carrying({ initialState: { product: { product: null, productDetails: null } } }))).toBeNull()
    expect(read('<h1>404</h1>')).toBeNull()
  })
})
