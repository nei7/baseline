/** The two files of a shop at Pyszne, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { auchan, carrefour, zabka } from '../../src/products/chains/pyszne'
import { factsOf, listedBy } from '../setup/online-shops'

const FILES = 'https://globalmenucdn.eu-central-1.production.jet-external.com'
const JUSH = 'zabka-jush-ursus-warszawa-sosnkowskiego'
const PHOTO = 'https://just-eat-prod-eu-res.cloudinary.com/image/upload/{transformations}/v1/pl/dishes/cukierki'

interface Said {
  gtin?: string
  net?: [number, string]
  abv?: number
  description?: string
  photo?: string
}
const item = (Id: string, Name: string, BasePrice: number, { gtin, net, abv, description = '', photo }: Said = {}) => ({
  Id,
  Name,
  Description: description,
  ImageSources: photo ? [{ Path: photo, Source: 'Cloudinary' }] : [],
  Variations: [{ Id: `${Id}-1`, Name: '', BasePrice, ...(gtin && { Gtin: gtin }), InitialProductInformation: { ...(net && { NetWeight: { Value: net[0], Unit: net[1], Quantity: 1 } }), ...(abv !== undefined && { ABV: { Value: abv } }) } }]
})
type Item = ReturnType<typeof item>
/** By the name of a shelf, or "Wide > Narrow": the numbers of what stands there. */
function manifest(shelves: Record<string, string[]>) {
  const Categories = Object.entries(shelves).flatMap(([path, ItemIds]) => {
    const [wide = '', narrow] = path.split(' > ')
    return narrow ? [{ Id: wide, Name: wide, ParentIds: [], ItemIds: [] }, { Id: path, Name: narrow, ParentIds: [wide], ItemIds }] : [{ Id: wide, Name: wide, ParentIds: [], ItemIds }]
  })
  return JSON.stringify({ RestaurantInfo: {}, Menus: [{ MenuGroupId: '1', Categories }] })
}
const shopWith = (shop: string, shelves: Record<string, string[]>, ...Items: Item[]) => ({ [`${FILES}/${shop}_pl_manifest.json`]: manifest(shelves), [`${FILES}/${shop}_pl_items.json`]: JSON.stringify({ Items }) })

describe('a shop at Pyszne', () => {
  it('has its shelves in one file, and in the other what stands on them', async () => {
    const { tiles, asked } = await listedBy(zabka, shopWith(JUSH, { 'NABIAŁ > Sery': ['a', 'b'], 'DLA DZIECKA > Deserki': ['c'] },
      item('a', 'Ser gouda  w plastrach', 7.49, { gtin: '5900000000015', net: [150, 'g'], photo: PHOTO }),
      item('b', 'Ser wędzony 40 g (2 x 20 g)', 5),
      item('c', 'Deserek jabłko', 4.99, { gtin: '5900000000022' })))
    expect(asked).toEqual([`${FILES}/${JUSH}_pl_manifest.json`, `${FILES}/${JUSH}_pl_items.json`])
    expect(tiles[0]).toEqual({
      id: '5900000000015',
      name: 'Ser gouda w plastrach',
      brand: null,
      size: '150 g',
      priceGr: 749,
      barcode: '5900000000015',
      url: `https://www.pyszne.pl/menu/${JUSH}`,
      photo: 'https://just-eat-prod-eu-res.cloudinary.com/image/upload/v1/pl/dishes/cukierki',
      path: ['NABIAŁ', 'Sery'],
      shop: 'Warszawa, Ursus',
      listedBy: 'pyszne'
    })
    expect(factsOf(tiles[0])).toMatchObject({ amount: 150, unit: 'g', priceGr: 749, category: 'dairy_eggs', listedBy: 'pyszne' })
    expect(factsOf(tiles[1])).toMatchObject({ amount: 40, unit: 'g' })
    expect(tiles[2]).toMatchObject({ forChildren: true })
  })

  it('gives a thing without a barcode a number that is the same every week', async () => {
    const named = async (price: number, ...others: Item[]) => {
      const { tiles } = await listedBy(zabka, shopWith(JUSH, { NABIAŁ: ['a', 'b'] }, item('a', 'Ser od rolnika 200 g', price), ...others))
      return tiles[0]!.id
    }
    const id = await named(9.99)
    expect(id).toMatch(/^9\d{15}$/)
    expect(await named(11.99, item('b', 'Ser od rolnika 300 g', 13))).toBe(id)
  })

  it('leaves out what is no food, has alcohol or is only the name of a shelf', async () => {
    const { tiles } = await listedBy(zabka, shopWith(JUSH, { 'NAPOJE > Piwa': ['beer', 'free'], 'NAPOJE > Napoje gazowane': ['cola', 'machine', 'title'], DROGERIA: ['soap'], 'WINA > Białe': ['wine'] },
      item('beer', 'Napój piwny testowy', 6, { gtin: '5900000000015', abv: 4.5 }),
      item('free', 'Napój chmielowy bez alkoholu', 5, { gtin: '5900000000022', abv: 0.5 }),
      item('cola', 'Cola testowa', 4, { gtin: '5900000000039' }),
      item('machine', 'Saturator do wody testowy', 299, { gtin: '5900000000046' }),
      item('title', 'Napoje gazowane', 0.01),
      item('soap', 'Mydło testowe', 3, { gtin: '5900000000053' }),
      item('wine', 'Riesling', 30, { gtin: '5900000000060' })))
    expect(tiles.map(({ name }) => name)).toEqual(['Napój chmielowy bez alkoholu', 'Cola testowa'])
  })

  it('takes the shelf that says what a thing is, and not the one it stands on for Christmas', async () => {
    const { tiles } = await listedBy(zabka, shopWith(JUSH, { 'Świąteczny stół > Dodatki': ['a'], 'SPIŻARNIA > Miody': ['a'] }, item('a', 'Miód testowy 400 g', 25, { gtin: '5900000000015' })))
    expect(tiles.map(({ path }) => path)).toEqual([['SPIŻARNIA', 'Miody']])
  })
})

describe('the shops of one chain', () => {
  const shops = ['auchan-warszawa-ursynow', 'auchan-walbrzych', 'auchan-szczecin-galaxy'] as const

  it('are put together, and each thing counts once', async () => {
    const juice = item('a', 'Testowa - Sok jabłkowy - 1l', 6.49, { gtin: '5900000000015' })
    const { tiles } = await listedBy(auchan, {
      ...shopWith(shops[0], { Napoje: ['a'] }, juice),
      ...shopWith(shops[1], { Napoje: ['x', 'y'] }, item('x', 'Testowa - Sok jabłkowy - 1l', 6.99, { gtin: '5900000000015', photo: PHOTO }), item('y', 'Woda testowa szt - 1.5l', 2)),
      ...shopWith(shops[2], { Napoje: ['a'] }, juice)
    })
    expect(tiles.map(({ name, brand, size, priceGr, photo, shop }) => [name, brand, size, priceGr, photo === null, shop])).toEqual([
      ['Sok jabłkowy', 'Testowa', '1l', 649, false, undefined],
      ['Woda testowa szt', null, '1.5l', 200, true, undefined]
    ])
  })

  it('sell some things by weight, at the price of so much of them', async () => {
    const { tiles } = await listedBy(auchan, Object.assign({}, ...shops.map((shop) => shopWith(shop, { Wędliny: ['a', 'b'] },
      item('a', 'Pewni Testowego - Szynka z pieca porcja - na wagę ok. 500g', 16, { gtin: '2200001000001', net: [500, 'g'] }),
      item('b', 'Warzywa Auchan - Ziemniaki wczesne - na wagę ok. 1kg', 1.98, { gtin: '2200002000000' })))))
    expect(tiles.map(({ id, name, brand, priceGr, byWeight }) => [id, name, brand, priceGr, byWeight])).toEqual([
      ['2200001000001', 'Szynka z pieca porcja', 'Pewni Testowego', 3200, true],
      ['2200002000000', 'Ziemniaki wczesne', 'Auchan', 198, true]
    ])
    expect(factsOf(tiles[0])).toMatchObject({ amount: 1000, unit: 'g', loose: true, barcode: null })
  })

  it('are not read at all when most of them show nothing, but one that has closed is passed over', async () => {
    const open = (shop: string) => shopWith(shop, { Napoje: ['a'] }, item('a', 'Testowa - Sok - 1l', 6.49, { gtin: '5900000000015' }))
    await expect(listedBy(auchan, { ...open(shops[0]), ...open(shops[2]) })).resolves.toMatchObject({ tiles: [{ name: 'Sok' }] })
    await expect(listedBy(auchan, open(shops[0]))).rejects.toThrow('1 of 3 shops')
    await expect(listedBy(auchan, { ...open(shops[0]), ...open(shops[2]), [`${FILES}/${shops[1]}_pl_manifest.json`]: () => new Response('', { status: 500 }) })).rejects.toThrow('answered 500')
  })
})

describe('Carrefour at Pyszne', () => {
  /** Every one of its shops answers alike. */
  const everywhere = (...items: Item[]) => {
    const shop = shopWith('shop', { 'KUCHNIE ŚWIATA > AZJA': items.map(({ Id }) => Id) }, ...items)
    return new Proxy({}, { get: (_, url) => shop[String(url).replace(/carrefour-[\w-]+?(?=_pl)/, 'shop')] })
  }

  it('says the brand at the beginning of a description, and leaves the zeros out that a barcode begins with', async () => {
    const { tiles, asked } = await listedBy(carrefour, everywhere(
      item('a', 'Testowa Herbata Earl Grey 40 g (20 x 2 g)', 9.99, { gtin: '11000000013', description: 'Testowa               Herbata czarna' }),
      item('b', 'Imbir ważony, waga od 0,25 kg', 5, { gtin: '2200003000000', description: 'Świeży imbir' })))
    expect(asked).toHaveLength(80)
    expect(tiles.map(({ name, brand, barcode, byWeight, priceGr }) => [name, brand, barcode, byWeight, priceGr])).toEqual([
      ['Testowa Herbata Earl Grey 40 g (20 x 2 g)', 'Testowa', '0011000000013', undefined, 999],
      ['Imbir ważony', null, '2200003000000', true, 2000]
    ])
  })
})
