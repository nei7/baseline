/** The site of Aldi, in the shape it had on 2026-12-25. What it says is made up. */
import { describe, expect, it } from 'vitest'
import { aldi } from '../../src/products/chains/aldi'
import { factsOf, readFrom, refusal } from '../setup/discount-shops'

const SITE = 'https://www.aldi.pl'
const PAGES = `${SITE}/sitemaps/.aldi-nord-sitemap-pages.xml`
const PRODUCTS = `${SITE}/sitemaps/.aldi-nord-sitemap-products.xml`
const OFFERS = `${SITE}/oferty.html`
const map = (...addresses: string[]) => `<?xml version="1.0" encoding="UTF-8"?><urlset>${addresses.map((address) => `<url><loc>${address}</loc></url>`).join('')}</urlset>`
const addressOf = (slug: string) => `${SITE}/produkt-szczegoly/${slug}.html`

type Product = ReturnType<typeof product>
const product = (objectID: string, name: string, more: Record<string, unknown> = {}) => ({
  objectID,
  productSlug: `rzecz-${objectID}`,
  name,
  brandName: 'SEROWAR',
  salesUnit: 'opak. 400 g - 400 g',
  shortDescription: null as string | null,
  longDescription: null,
  hierarchicalCategories: { lvl1: ['Nabiał i jaja > Sery'] } as { lvl1: string[] } | null,
  mainCategoryID: 'sery',
  assets: [{ type: 'primary', url: `https://s7g10.scene7.com/is/image/aldinord/${objectID}_1\n` }],
  currentPrice: null as Record<string, unknown> | null,
  ...more
})
/** Of one that stands on no shelf. */
const alone = (objectID: string, name: string, more: Record<string, unknown> = {}) => product(objectID, name, { hierarchicalCategories: null, mainCategoryID: null, ...more })

/** Each page carries what it shows as JSON, and in that what the site has asked itself for as JSON once more. */
const page = (pageProps: unknown) => `<!DOCTYPE html><html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script></body></html>`
const answer = (question: string, res: unknown) => page({ page: { '@name': 'strona', title: 'Strona', '@ancestors': [] }, apiData: JSON.stringify([['OTHER_GET', { res: null }], [question, { res }]]) })
const offersPage = (...products: Product[]) => answer('OFFER_GET', { algoliaDataMap: Object.fromEntries(products.map((one) => [one.objectID, one])) })
const productPage = (one: Product) => answer('PRODUCT_DETAIL_GET', { products: [one, product('9999999', 'Coś podobnego')] })
function shelf([wide, name]: [string, string], products: Product[], all = products.length): string {
  const labels = ['Aldi', 'Produkty', wide].map((label) => ({ label }))
  return page({ page: { '@name': name.toLowerCase(), title: name, '@ancestors': labels }, algoliaState: { initialResults: { products: { results: [{ hits: products, nbHits: all }] } } } })
}

const CHEESE = `${SITE}/produkty/nabial/sery.html`
/** A site with one shelf, and what else is named. */
const site = (products: Product[], more: Record<string, Parameters<typeof readFrom>[1][string]> = {}) => ({ [PAGES]: map(`${SITE}/o-nas.html`, CHEESE), [CHEESE]: shelf(['Nabiał i jaja', 'Sery'], products), [OFFERS]: offersPage(), [PRODUCTS]: map(), ...more })
const read = async (...products: Product[]) => (await readFrom(aldi, site(products))).tiles

describe('the site of Aldi', () => {
  it('has its products on shelves, on the page of offers, and on pages of their own', async () => {
    const [onShelf, onOffer, onNone] = [product('8000001', 'Ser testowy'), alone('8000002', 'Ser na święta'), alone('8000003', 'Pasztet na święta', { mainCategoryID: 'gourmet', salesUnit: 'Opak. 90 g' })]
    const { tiles, asked } = await readFrom(aldi, site([onShelf], { [OFFERS]: offersPage(onOffer), [PRODUCTS]: map(addressOf(onShelf.productSlug), addressOf(onNone.productSlug)), [addressOf(onNone.productSlug)]: productPage(onNone) }))
    expect(asked).toEqual([PAGES, CHEESE, OFFERS, PRODUCTS, addressOf(onNone.productSlug)])
    expect(tiles.map(({ id, path }) => [id, path])).toEqual([['8000001', ['Nabiał i jaja', 'Sery']], ['8000002', []], ['8000003', ['gourmet']]])
    expect(tiles[0]).toEqual({
      id: '8000001',
      name: 'Ser testowy',
      brand: 'SEROWAR',
      url: addressOf('rzecz-8000001'),
      photo: 'https://s7g10.scene7.com/is/image/aldinord/8000001_1?wid=480',
      path: ['Nabiał i jaja', 'Sery'],
      size: 'opak. 400 g - 400 g',
      byWeight: false
    })
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Ser testowy', brand: 'Serowar', amount: 400, unit: 'g', priceGr: null, loose: false })
  })

  it('names the days of an offer, and none for a price that is there to stay', async () => {
    const [from, until] = ['2026-12-24T23:00:00Z', '2027-01-02T22:59:59Z'].map((moment) => Date.parse(moment) / 1000)
    const tiles = await read(product('1001', 'Ser testowy', { currentPrice: { priceValue: 8.99, validFrom: from, validUntil: until } }), product('1002', 'Ser stały', { currentPrice: { priceValue: 6.49, validFrom: from, validUntil: 0 } }))
    expect(tiles.map((tile) => factsOf(tile))).toMatchObject([{ priceGr: 899, priceFrom: '2026-12-25', priceTo: '2027-01-02' }, { priceGr: 649 }])
    expect(tiles[1]).not.toHaveProperty('offerTo')
  })

  it('has the price of a kilogram of what is weighed, also next to the words "100 g"', async () => {
    const priced = (priceValue: number, basePrice: unknown = null) => ({ currentPrice: { priceValue, basePrice, validFrom: 0, validUntil: 0 } })
    const tiles = await read(
      product('1001', 'Jabłka', { salesUnit: 'Cena za kg', ...priced(3.99) }),
      product('1002', 'Ser na wagę', { salesUnit: 'cena za 100 g', ...priced(2.99) }),
      product('1003', 'Szynka na wagę', { salesUnit: 'cena za 100 g', ...priced(39.9, [{ basePriceValue: 39.9, basePriceScale: '1 kg' }]) })
    )
    expect(tiles.map((tile) => factsOf(tile))).toMatchObject([399, 2990, 3990].map((priceGr) => ({ priceGr, loose: true, amount: 1000, unit: 'g' })))
  })

  it('is read without what is no food, on a shelf or on none', async () => {
    const shelves = { [`${SITE}/produkty/dom/chemia.html`]: shelf(['Chemia i dom', 'Chemia gospodarcza'], [product('2001', 'Płyn do naczyń', { hierarchicalCategories: { lvl1: ['Chemia i dom > Chemia gospodarcza'] } })]) }
    const newer = (folder: string) => ({ assets: [{ type: 'primary', url: `https://prd.an-pcm.com/dam/products/${folder}/8000009_1.png` }], salesUnit: 'sztuka' })
    const { tiles } = await readFrom(aldi, site([product('1001', 'Ser testowy'), product('1002', 'Tabletki musujące', { shortDescription: 'Suplement diety' })], {
      [PAGES]: map(CHEESE, ...Object.keys(shelves)),
      ...shelves,
      [OFFERS]: offersPage(alone('3001', 'Tort', newer('02_bakery')), alone('3002', 'Kurtka', newer('54_textiles')), alone('3003', 'Czekolada', { salesUnit: 'Opak. 100 g' }), alone('3004', 'Lampki', { salesUnit: '20 szt.' }))
    }))
    expect(tiles.map(({ name }) => name).sort()).toEqual(['Czekolada', 'Ser testowy', 'Tort'])
    expect(tiles.find(({ name }) => name === 'Tort')).toMatchObject({ size: '1 szt.', photo: 'https://prd.an-pcm.com/dam/products/02_bakery/8000009_1.png' })
  })

  it('has some things under an old number and a new one, which say more together', async () => {
    const tiles = await read(product('398', 'Ser testowy', { shortDescription: 'w plastrach' }), product('3980003', 'Ser testowy', { shortDescription: '', currentPrice: { priceValue: 6.49, validFrom: 0, validUntil: 0 } }), product('98910000', 'Ser inny'), product('8000005', 'Ser trzeci'))
    expect(tiles.map(({ id, name, priceGr }) => [id, name, priceGr])).toEqual([['9891', 'Ser inny', undefined], ['398', 'Ser testowy w plastrach', 649], ['8000005', 'Ser trzeci', undefined]])
  })

  it('writes beside a name what the thing is, and which there are', async () => {
    const tiles = await read(
      product('1', 'Olej lniany/z ostropestu'),
      product('2', 'Sorbet', { shortDescription: 'do wyboru: kokos lub marakuja' }),
      product('3', 'Chrupki', { shortDescription: 'różne rodzaje', salesUnit: 'Opak. 100/125 g' }),
      product('4', 'Baton orzechowy', { shortDescription: 'z migdałami, w miodzie' }),
      product('5', 'Baton orzechowy', { shortDescription: 'z orzechami nerkowca, w czekoladzie' })
    )
    expect(tiles.map(({ name }) => name)).toEqual(['Olej lniany lub z ostropestu', 'Sorbet (do wyboru: kokos lub marakuja)', 'Chrupki (różne rodzaje, 100/125 g)', 'Baton orzechowy z migdałami, w miodzie', 'Baton orzechowy z orzechami nerkowca, w czekoladzie'])
  })

  it('knows food for small children by its shelf or its words, and not by a pasta called one for children', async () => {
    const tiles = await read(product('1', 'Mus owocowy', { hierarchicalCategories: { lvl1: ['Dziecko > Karmienie'] } }), product('2', 'Kaszka', { shortDescription: 'od 6. miesiąca' }), product('3', 'Makaron dla dzieci'))
    expect(tiles.map(({ forChildren }) => forChildren)).toEqual([true, true, undefined])
  })

  it('may have lost a shelf or a product since its map was made', async () => {
    const { tiles } = await readFrom(aldi, site([product('1', 'Ser testowy')], { [PAGES]: map(`${SITE}/produkty/nabial/jaja.html`, CHEESE), [PRODUCTS]: map(addressOf('nie-ma-go')) }))
    expect(tiles.map(({ id }) => id)).toEqual(['1'])
  })

  it('has been read in vain when a page is refused, a shelf shows a part, or no shelf has anything', async () => {
    const cheese = product('1', 'Ser testowy')
    await expect(readFrom(aldi, site([cheese], { [PAGES]: refusal }))).rejects.toThrow('403')
    await expect(readFrom(aldi, site([cheese], { [CHEESE]: refusal }))).rejects.toThrow('403')
    await expect(readFrom(aldi, site([cheese], { [CHEESE]: shelf(['Nabiał i jaja', 'Sery'], [cheese], 2) }))).rejects.toThrow('only a part')
    await expect(readFrom(aldi, site([cheese], { [CHEESE]: '<html><body>Przerwa techniczna</body></html>' }))).rejects.toThrow('no data')
    await expect(readFrom(aldi, site([]))).rejects.toThrow('No shelf')
  })
})
