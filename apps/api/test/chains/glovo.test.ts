/** The pages of a shop at Glovo, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { circleK, kauflandAtGlovo } from '../../src/products/chains/glovo'
import { carriedPage, factsOf, listedBy } from '../setup/online-shops'

const SHOP = 'https://glovoapp.com/pl/pl/warszawa/stores/circle-k-waw'
const partAt = (link: string) => `${SHOP}?content=${link}`
const searchFor = (word: string) => `${SHOP}?search=${encodeURIComponent(word)}`

interface Group {
  title?: string
  elements?: unknown[]
}
const shown = (groups: Group[], part?: string) => carriedPage(JSON.stringify({ store: { id: 1 }, initialStoreContent: { data: { ...(part && { activeElementSlug: part.split('/').at(-1) }), body: groups.map((data) => ({ type: 'GRID', data })) } } }))

const link = (path: string) => ({ actions: [{ data: { path: `/v4/stores/1/content/main?nodeType=DEEP_LINK&link=${path}` } }] })
const part = (title: string, path: string) => ({ type: 'COLLECTION_TILE', data: { title, slug: path.split('/').at(-1) }, ...link(path) })
const thing = (type: string, externalId: string, name: string, price: number, more: Record<string, unknown> = {}, eans?: string) => ({
  type,
  data: { id: `46${externalId}`, externalId, name, price, imageId: `dh:zdjecia/${externalId}.jpg`, promotions: [], ...more },
  ...(eans && { actions: [{ data: { events: [{ data: { eans } }] } }] })
})
const tile = (...of: [externalId: string, name: string, price: number, more?: Record<string, unknown>, eans?: string]) => thing('PRODUCT_TILE', ...of)
const row = (...of: [externalId: string, name: string, price: number, more?: Record<string, unknown>]) => thing('PRODUCT_ROW', ...of)

const CHEESES = 'nabial-sc.10/sery-c.11'
const front = shown([
  { title: 'Nabiał', elements: [part('Sery', CHEESES)] },
  { title: 'Drogeria', elements: [part('Mydła', 'drogeria-sc.20/mydla-c.21')] },
  { title: 'Napoje', elements: [{ ...part('Piwa 0%', 'napoje-sc.30/piwa-0-c.31'), data: { title: 'Piwa 0%', action: { type: 'POPUP' } } }] }
])
/** The search finds nothing for the names of the groups. */
const NOTHING = { [searchFor('Nabiał')]: shown([]), [searchFor('Sery')]: shown([]), [searchFor('Sery żółte')]: shown([]), [searchFor('Sery białe')]: shown([]) }
const withCheeses = (...elements: unknown[]) => ({ [SHOP]: front, [partAt(CHEESES)]: shown([{ title: 'Sery żółte', elements }, { title: 'Sery białe' }], CHEESES), ...NOTHING })

describe('a shop at Glovo', () => {
  it('shows a part by its first things, and the others when it is searched for the names of its groups', async () => {
    const { tiles, asked } = await listedBy(circleK, {
      ...withCheeses(tile('1236444', 'Testowy Ser gouda 150 g', 7.49, { description: 'mleko, sól, kultury bakterii, podpuszczka. Alergeny: mleko' }, '02000000000008,05900000000015')),
      [searchFor('Sery białe')]: shown([{ elements: [row('1236444', 'Testowy Ser gouda 150 g', 7.99), row('1114780e', 'Twaróg testowy 200 g', 5.49)] }])
    })
    expect(asked).toEqual([SHOP, partAt(CHEESES), ...['Nabiał', 'Sery', 'Sery żółte', 'Sery białe'].map(searchFor)])
    expect(tiles).toHaveLength(2)
    expect(tiles[0]).toMatchObject({
      id: '1236444',
      name: 'Testowy Ser gouda 150 g',
      url: `${SHOP}?search=Testowy%20Ser%20gouda%20150%20g`,
      photo: 'https://glovo.dhmedia.io/image/zdjecia/1236444.jpg',
      path: ['Nabiał', 'Sery', 'Sery żółte'],
      priceGr: 749,
      barcode: '05900000000015',
      ingredients: 'mleko, sól, kultury bakterii, podpuszczka',
      shop: 'Warszawa',
      listedBy: 'glovo'
    })
    expect(factsOf(tiles[0])).toMatchObject({ amount: 150, unit: 'g', barcode: '5900000000015', category: 'dairy_eggs' })
    expect(tiles[1]).toMatchObject({ id: '1114780e', path: [], barcode: null })
  })

  it('fills in from a part what the search says of the same thing in another place', async () => {
    const { tiles } = await listedBy(kauflandAtGlovo, new Proxy({}, {
      get: (_, url) => {
        const { pathname, searchParams } = new URL(String(url))
        const isIn = (town: string) => pathname.includes(`/${town}/`)
        if (searchParams.has('content')) return isIn('katowice') ? shown([{ title: 'Sery żółte', elements: [tile('00058786', 'Testowy Ser gouda 150 g', 8.49, {}, '05900000000015')] }], CHEESES) : shown([], CHEESES)
        return searchParams.has('search') ? shown([{ elements: isIn('rzeszow') ? [row('00058786', 'Testowy Ser gouda 150 g', 7.49)] : [] }]) : front
      }
    }))
    expect(tiles).toEqual([expect.objectContaining({ id: '00058786', priceGr: 749, path: ['Nabiał', 'Sery', 'Sery żółte'], barcode: '05900000000015' })])
  })

  it('has offers without a last day, and some of which only the price before them is known', async () => {
    const { tiles } = await listedBy(circleK, withCheeses(
      tile('1', 'Testowy Ser gouda 150 g', 7.49, { promotion: { price: 5.99, title: '-1,50 zł' } }),
      tile('2', 'Testowy Ser edamski 150 g', 5.99, { description: 'Najniższa cena sprzed zastosowania obniżki 7.49 PLN' }),
      tile('3', 'Testowy Ser tylżycki 150 g', 7.49, { description: 'Najniższa cena sprzed zastosowania obniżki 7.49 PLN' }),
      tile('4', 'Jabłko testowe kg', 4.99)
    ))
    expect(tiles.map((one) => [factsOf(one)?.priceGr, one.priceGr, one.regularPriceGr])).toEqual([[749, 599, 749], [null, null, undefined], [749, 749, undefined], [499, 499, undefined]])
    expect(factsOf(tiles[3])).toMatchObject({ name: 'Jabłko testowe', amount: 1000, unit: 'g', loose: true })
  })

  it('has more in a description than what a thing is made of', async () => {
    const lists = ['Składniki: mleko, sól. Przechowywać w suchym miejscu.', 'Nasz ser jest pyszny. Składniki produktu: mleko, sól', 'Nasz ser jest pyszny i zdrowy.', '$6a']
    const { tiles } = await listedBy(circleK, withCheeses(...lists.map((description, at) => tile(String(at + 1), `Ser testowy numer ${at + 1}`, 7.49, { description })), tile('9', '$undefined', 7.49)))
    expect(tiles.map(({ ingredients }) => ingredients)).toEqual(['mleko, sól', 'mleko, sól', null, null])
  })

  it('leaves out one page that does not come, and is asked again another day when it shows nothing', async () => {
    const { tiles } = await listedBy(circleK, { ...withCheeses(tile('1', 'Testowy Ser gouda 150 g', 7.49)), [searchFor('Sery')]: shown([{ elements: [{ type: 'ERROR', data: {} }] }]) })
    expect(tiles).toHaveLength(1)
    await expect(listedBy(circleK, { [SHOP]: '<html><body>Sklep jest zamknięty</body></html>' })).rejects.toThrow('0 of 1 shops')
    // The front page in the place of a part.
    await expect(listedBy(circleK, { ...withCheeses(), [partAt(CHEESES)]: front })).rejects.toThrow('0 of 1 shops')
  })

  it('is left alone when it answers no question any more', async () => {
    const groups = [1, 2, 3, 4].map((number) => ({ title: `Sery ${number}` }))
    await expect(listedBy(circleK, { [SHOP]: front, [partAt(CHEESES)]: shown([...groups, { elements: [tile('1', 'Testowy Ser gouda 150 g', 7.49)] }], CHEESES) })).rejects.toThrow('it stopped answering')
  })
})
