/** The lists of a shop at Wolt, and a page with what is printed on a pack, in the shape they had on 2026-12-25. What they say is made up. */
import { normaliseText } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { chataPolska, groszek } from '../../src/products/chains/wolt'
import type { ListedShop } from '../../src/products/tiles'
import { factsOf, listedBy } from '../setup/online-shops'

const LISTS = 'https://consumer-api.wolt.com/consumer-api/consumer-assortment/v1/venues/slug'
const PHOTO = 'https://imageproxy.wolt.com/assets/1'

const shelf = (name: string, ...subcategories: unknown[]) => ({ id: '1', name, slug: slugOf(name), subcategories, item_ids: [] })
const slugOf = (name: string) => normaliseText(name).replaceAll(' ', '-')
const item = (id: string, name: string, more: Record<string, unknown> = {}) => ({
  id,
  name,
  price: 749,
  original_price: null,
  barcode_gtin: null,
  images: [{ url: PHOTO, blurhash: null }],
  unit_info: null,
  sell_by_weight_config: null,
  alcohol_permille: 0,
  has_extra_info: false,
  disabled_info: null,
  ...more
})
type Item = ReturnType<typeof item>

const page = (items: Item[], next: string | null = null) => JSON.stringify({ items, metadata: { next_page_token: next, page: 1 } })
/** What one shop answers: its shelves, and by the name of a shelf what stands there. */
function shopWith(slug: string, shelves: unknown[], things: Record<string, Item[]>) {
  const list = `${LISTS}/${slug}/assortment`
  return { [`${list}?language=pl`]: JSON.stringify({ categories: shelves, items: [] }), ...Object.fromEntries(Object.entries(things).map(([name, items]) => [`${list}/categories/slug/${slugOf(name)}?language=pl`, page(items)])) }
}
const CHATA = `${LISTS}/chata-polska/assortment`
const cheese = item('66aa01', 'Testowy Ser gouda w plastrach, 150 g', { barcode_gtin: '5900000000015', has_extra_info: true })
const inChata = async (shelves: unknown[], things: Record<string, Item[]>) => (await listedBy(chataPolska, shopWith('chata-polska', shelves, things))).tiles

describe('a shop at Wolt', () => {
  it('says what stands on a shelf page after page, and after a full one that nothing is left', async () => {
    const { tiles, asked } = await listedBy(chataPolska, {
      ...shopWith('chata-polska', [shelf('Nabiał', shelf('Sery'))], {}),
      [`${CHATA}/categories/slug/sery?language=pl`]: page([cheese], 'a+b'),
      [`${CHATA}/categories/slug/sery?language=pl&page_token=a%2Bb`]: page([item('66aa02', 'Testowy Ser topiony, 100 g', { barcode_gtin: '5900000000022', unit_info: '100 g' })], 'c'),
      [`${CHATA}/categories/slug/sery?language=pl&page_token=c`]: page([])
    })
    expect(asked).toHaveLength(4)
    expect(tiles.map(({ id }) => id)).toEqual(['5900000000015', '5900000000022'])
    expect(tiles[0]).toMatchObject({
      name: 'Testowy Ser gouda w plastrach, 150 g',
      url: 'https://wolt.com/pl/pol/wroclaw/venue/chata-polska/itemid-66aa01',
      photo: PHOTO,
      path: ['Nabiał', 'Sery'],
      priceGr: 749,
      barcode: '5900000000015',
      shop: 'Wrocław, Chorwacka',
      listedBy: 'wolt'
    })
    expect(factsOf(tiles[0])).toMatchObject({ amount: 150, unit: 'g', category: 'dairy_eggs', listedBy: 'wolt', shop: 'Wrocław, Chorwacka' })
  })

  it('has offers without a last day, things by weight, and things nobody has put a price on yet', async () => {
    const tiles = await inChata([shelf('Owoce i warzywa')], { 'Owoce i warzywa': [
      item('1', 'Jabłka testowe', { price: 399, sell_by_weight_config: { price_per_kg: 399, grams_per_step: 200 }, barcode_gtin: '2000001000003' }),
      item('2', 'Sałata testowa', { price: 299, original_price: 449, unit_info: '1 pcs' }),
      item('3', 'Dynia testowa 1 kg', { price: 99_900 })
    ] })
    expect(tiles.map(factsOf)).toMatchObject([
      { priceGr: 399, amount: 1000, unit: 'g', loose: true, barcode: null },
      { priceGr: 449, amount: 1, unit: 'piece', loose: false },
      { priceGr: null, amount: 1000, unit: 'g' }
    ])
    // Its own numbers are other ones in every shop.
    expect(tiles.map(({ id }) => id)).toEqual([expect.stringMatching(/^9\d{15}$/), expect.stringMatching(/^9\d{15}$/), expect.stringMatching(/^9\d{15}$/)])
  })

  it('is not asked for shelves without food, and says how strong a drink is', async () => {
    const { tiles, asked } = await listedBy(chataPolska, shopWith('chata-polska',
      [shelf('Napoje', shelf('Piwa bezalkoholowe'), shelf('Słomki')), shelf('Alkohol', shelf('Wina')), shelf('Drogeria'), shelf('Dla dzieci', shelf('Kaszki'), shelf('Zabawki i książki'))],
      {
        'Piwa bezalkoholowe': [item('1', 'Napój testowy, 500 ml', { alcohol_permille: 45 }), item('2', 'Napój testowy 0%, 500 ml', { alcohol_permille: 5 }), item('3', 'Ocet testowy, 500 ml', { alcohol_permille: 100 })],
        Kaszki: [item('4', 'Kaszka testowa, 200 g'), item('5', 'Pampers testowe, 40 szt.')]
      }))
    expect(asked).toEqual([`${CHATA}?language=pl`, `${CHATA}/categories/slug/piwa-bezalkoholowe?language=pl`, `${CHATA}/categories/slug/kaszki?language=pl`])
    expect(tiles.map(({ name, forChildren }) => [name, forChildren])).toEqual([['Napój testowy 0%, 500 ml', undefined], ['Ocet testowy, 500 ml', undefined], ['Kaszka testowa, 200 g', true]])
  })

  it('counts a thing of several shops once, with the price of the first', async () => {
    const at = (slug: string, price: number, ...more: Item[]) => shopWith(slug, [shelf('Nabiał')], { Nabiał: [{ ...cheese, id: `${slug}1`, price }, ...more] })
    const { tiles } = await listedBy(groszek, { ...at('groszek-na-mlodzieczej', 749), ...at('groszek-wolska', 799, item('7', 'Kefir testowy, 400 g')), ...at('groszek-na-jagielloskiej', 699) })
    expect(tiles.map(({ name, priceGr, shop }) => [name, priceGr, shop])).toEqual([['Testowy Ser gouda w plastrach, 150 g', 749, 'Warszawa, Młodzieńcza'], ['Kefir testowy, 400 g', 749, 'Warszawa, Wolska']])
  })

  it('is asked again another day when a list does not come, or has nothing', async () => {
    const shelves = shopWith('chata-polska', [shelf('Nabiał')], {})
    await expect(listedBy(chataPolska, { ...shelves, [`${CHATA}/categories/slug/nabial?language=pl`]: () => new Response('', { status: 503 }) })).rejects.toThrow('answered 503')
    await expect(inChata([shelf('Nabiał')], { Nabiał: [] })).rejects.toThrow('0 of 1 shops')
  })
})

describe('a page with what is on a pack', () => {
  const heading = (text: string) => `<h3 class="Heading-module__a Product-module__b">${text}</h3>`
  const said = (name: string, text: string) => `<div class="InfoItem-module__c">${heading(name)}<p class="InfoItem-module__d">${text}</p></div>`
  const label = (...parts: string[]) => `<html><body><div><h2 class="Heading-module__a">Testowy Ser gouda w plastrach, 150 g</h2><p>-</p>${parts.join('')}</div></body></html>`
  const VALUES = 'Wartość odżywcza 100 g\nEnergia 1500 kJ\nEnergia 360 kcal\nTłuszcz 28 g\n- w tym: kwasy nasycone 18 g\nWęglowodany 0 g\n- w tym: cukry 0 g\nBiałko 26 g\nSól 1,6 g'
  const read = (html: string, { page: pages }: ListedShop = chataPolska) => pages!.read(html, {} as never)

  it('is asked for only where Wolt says there is one', async () => {
    const tiles = await inChata([shelf('Nabiał')], { Nabiał: [cheese, item('66aa02', 'Kefir testowy, 400 g')] })
    expect(tiles.map((tile) => chataPolska.page!.of(factsOf(tile)!))).toEqual(['https://prodinfo.wolt.com/pl/68a4443eada05295461981c2/66aa01', null])
  })

  it('has the ingredients and the values in 100 g', () => {
    expect(read(label(said('GTIN', '05900000000015'), said('Składniki', 'mleko, sól, kultury bakterii fermentacji mlekowej, podpuszczka mikrobiologiczna'), said('Alergeny', 'Zawiera: Mleko'), said('Wartości odżywcze', VALUES)))).toMatchObject({
      barcode: '5900000000015',
      ingredients: 'mleko, sól, kultury bakterii fermentacji mlekowej, podpuszczka mikrobiologiczna',
      per100: { kcal: 360, fatG: 28, satFatG: 18, carbsG: 0, sugarsG: 0, proteinG: 26, saltG: 1.6 }
    })
  })

  it('does not say what a thing is made of when it only names the allergens, nor what is in tea when the values are of a cup', () => {
    expect(read(label(said('GTIN', '05900000000015'), said('Alergeny', 'Zawiera: Mleko')))).toMatchObject({ ingredients: null, per100: null })
    expect(read(label(said('Składniki', 'herbata czarna'), said('Wartości odżywcze', VALUES.replace('100 g', '100 ml naparu'))))).toMatchObject({ ingredients: 'herbata czarna', per100: null })
    expect(read('<html><body><p>Nie ma takiej strony</p></body></html>')).toBeNull()
  })
})
