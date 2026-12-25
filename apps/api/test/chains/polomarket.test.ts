/** The offers of POLOmarket, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { polomarket } from '../../src/products/chains/polomarket'
import { takenFrom } from '../../src/products/tiles'
import { factsOf, listedBy, TODAY } from '../setup/online-shops'

const SITE = 'https://polomarket.pl'
const SERVICE = 'https://api.polo.appchance.shop/api/v1/products'
const [LIST, MAP] = [`${SERVICE}/?categories=0`, `${SITE}/sitemap.xml`]
const DAYS = '28.12-31.12.2026 r. lub do wyczerpania zapasów.'

const offer = (number: string, name: string, { category = 'Nabiał, sery', ...more }: { category?: string, [field: string]: unknown } = {}) => ({
  id: Number(number) + 8_000_000,
  slug: `rzecz-${number}`,
  number,
  name,
  weight: '',
  price: null as string | null,
  price_promotional: '4.99' as string | null,
  price_loyalty: null as string | null,
  price_logic: '',
  price_logic_unit: 'szt.',
  promotional_text: '',
  alcohol: null as string | null,
  categories: [{ id: 0, name: 'Wszystkie produkty' }, ...(category ? [{ id: 1, name: category }] : [])],
  availability_description: DAYS,
  photos: [`https://static.polo.appchance.shop/${number}.jpg`],
  ...more
})
type Offer = ReturnType<typeof offer>
const addressOf = ({ slug }: Offer) => `${SERVICE}/slug/${slug}/`

/** The list does not have the days, nor the beer, which is only in the map. */
const site = (offers: Offer[], more: Parameters<typeof listedBy>[1] = {}) => ({
  [LIST]: JSON.stringify(offers.filter(({ alcohol }) => !alcohol).map(({ availability_description: _days, photos: _photos, alcohol: _alcohol, ...one }) => one)),
  [MAP]: `<urlset><url><loc>${SITE}/kategorie/nabial</loc></url>${offers.map(({ slug }) => `<url><loc>${SITE}/produkty/${slug}</loc></url>`).join('')}</urlset>`,
  ...Object.fromEntries(offers.map((one) => [addressOf(one), JSON.stringify(one)])),
  ...more
})
const read = async (...offers: Offer[]) => (await listedBy(polomarket, site(offers))).tiles

describe('the offers of POLOmarket', () => {
  it('are asked for one by one, as only that says for which days they are', async () => {
    const { tiles, asked } = await listedBy(polomarket, site([offer('1001', 'Ser testowy 150g'), offer('1002', 'Karma testowa 400g', { category: 'Dla zwierząt' })]))
    expect(asked).toEqual([LIST, MAP, `${SERVICE}/slug/rzecz-1001/`])
    expect(tiles).toEqual([{ id: '1001', name: 'Ser testowy 150g', url: `${SITE}/produkty/rzecz-1001`, photo: 'https://static.polo.appchance.shop/1001.jpg', path: ['Nabiał, sery'], size: '150g', byWeight: false, priceGr: 499, regularPriceGr: null, offerFrom: '2026-12-28', offerTo: '2026-12-31' }])
    expect(factsOf(tiles[0])).toMatchObject({ amount: 150, unit: 'g', priceGr: 499, priceFrom: '2026-12-28', priceTo: '2026-12-31' })
  })

  it('have the price of one, and not that of two or three together, or with a card', async () => {
    const tiles = await read(
      offer('1001', 'Ser testowy 150g', { price: '6.49', promotional_text: '23% TANIEJ' }),
      offer('1002', 'Ser testowy 200g', { price: '6.49', price_logic: 'przy zakupie 2 szt.' }),
      offer('1003', 'Ser testowy 250g', { price: '9.99', price_promotional: null, price_loyalty: '4.99', promotional_text: '50% TANIEJ' }),
      offer('1004', 'Ser testowy 300g', { promotional_text: '2+1 GRATIS' }),
      offer('1005', 'Ser testowy 350g', { promotional_text: 'DRUGI PRODUKT 50% TANIEJ' })
    )
    const taken = tiles.map((tile) => takenFrom(tile, TODAY)!)
    expect(taken.map(({ facts, offer: onOffer }) => [facts.priceGr, facts.priceTo, onOffer?.priceGr])).toEqual([[649, undefined, 499], [649, undefined, undefined], [999, undefined, undefined], [null, undefined, undefined], [null, undefined, undefined]])
    expect(taken[0]!.offer).toMatchObject({ from: '2026-12-28', to: '2026-12-31' })
  })

  it.each([
    ['28.12-03.01.2027 r.', { offerFrom: '2026-12-28', offerTo: '2027-01-03' }],
    ['28.12.2026 - 3.01.2027', { offerFrom: '2026-12-28', offerTo: '2027-01-03' }],
    ['2.01 – 10.01.2027 r.', { offerFrom: '2027-01-02', offerTo: '2027-01-10' }]
  ])('are for the days they name: %s', async (availability_description, days) => {
    expect((await read(offer('1001', 'Ser testowy 150g', { availability_description })))[0]).toMatchObject(days)
  })

  it('have no price when nobody knows for which days it is', async () => {
    const tiles = await read(offer('1001', 'Ser testowy 150g', { availability_description: 'do wyczerpania zapasów' }))
    expect(tiles.map(factsOf)).toMatchObject([{ priceGr: null }])
  })

  it('are of a kilogram, of a piece of fruit, or of a pack when its size is known', async () => {
    const tiles = await read(
      offer('1001', 'Szynka testowa, max3kg', { category: 'Wędliny', price_logic_unit: 'szt.' }),
      offer('1002', 'Jabłko Test +65 mm', { category: 'Owoce i warzywa', price_logic_unit: 'kg' }),
      offer('1003', 'Flaki testowe w rosole 800g', { category: 'Dania gotowe', price_logic_unit: 'kg' }),
      offer('1004', 'Limonka', { category: 'Owoce i warzywa' }),
      offer('1005', 'Kiełbasa testowa', { category: 'Wędliny' }),
      offer('1006', 'Cukierki testowe 8kg luz', { category: 'Słodycze' })
    )
    expect(tiles.map((tile) => factsOf(tile)!).map(({ name, amount, unit, loose, priceGr }) => [name, amount, unit, loose, priceGr])).toEqual([
      ['Szynka testowa', 1000, 'g', true, 499],
      ['Jabłko Test', 1000, 'g', true, 499],
      ['Flaki testowe w rosole 800g', 800, 'g', false, 499],
      ['Limonka', 1, 'piece', false, 499],
      ['Kiełbasa testowa', null, null, false, null],
      ['Cukierki testowe', null, null, false, null]
    ])
  })

  it('say when they are of several kinds or sizes', async () => {
    const tiles = await read(
      offer('1001', 'Sos testowy sort 220ml'),
      offer('1002', 'Napój testowy jabłko/wanilia 400g'),
      offer('1003', 'Chipsy testowe', { weight: '110-130 g' }),
      offer('1004', 'Ogórki testowe 670/360g'),
      offer('1005', 'Bułka testowa 75/70g', { category: 'Pieczywo' }),
      offer('1006', 'Babeczki testowe sort 300/335g'),
      offer('1007', 'Sajgonki testowe 250g + sos 28g mix'),
      offer('1008', 'Łosoś testowy z/s 100g')
    )
    expect(tiles.map((tile) => factsOf(tile)!).map(({ name, amount }) => [name, amount])).toEqual([
      ['Sos testowy 220ml (różne rodzaje)', 220],
      ['Napój testowy jabłko/wanilia 400g (różne rodzaje)', 400],
      ['Chipsy testowe (różne opakowania, 110-130 g)', null],
      ['Ogórki testowe 670 g / 360 g', 670],
      ['Bułka testowa 75/70g', 70],
      ['Babeczki testowe 300/335g (różne rodzaje)', null],
      ['Sajgonki testowe 250g + sos 28g mix', 250],
      ['Łosoś testowy z/s 100g', 100]
    ])
  })

  it('have the beer without alcohol, which only the map names, and no other', async () => {
    const { tiles, asked } = await listedBy(polomarket, site([offer('1001', 'Ser testowy 150g'), offer('1002', 'Piwo testowe 0% but b.b/z 0,33l', { category: 'Piwa', alcohol: 'beer' }), offer('1003', 'Piwo testowe 5,0% 0,5l', { category: 'Piwa', alcohol: 'beer' })]))
    expect(asked).toHaveLength(5)
    expect(tiles.map(({ name }) => name)).toEqual(['Ser testowy 150g', 'Piwo testowe 0% 0,33l'])
  })

  it('go on without one that is gone by now, but not without an answer', async () => {
    const [cheese, gone] = [offer('1001', 'Ser testowy 150g'), offer('1002', 'Ser znikający 150g')]
    const without = (answer: () => Response) => listedBy(polomarket, site([cheese, gone], { [addressOf(gone)]: answer }))
    expect((await without(() => new Response('', { status: 404 }))).tiles).toHaveLength(1)
    await expect(without(() => new Response('', { status: 403 }))).rejects.toThrow('403')
    await expect(listedBy(polomarket, site([], {}))).rejects.toThrow('nothing on offer')
  })
})
