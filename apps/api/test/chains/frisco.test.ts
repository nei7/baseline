/** The feed of Frisco, in the shape it had on 2026-12-25. What it says is made up. */
import { describe, expect, it } from 'vitest'
import { frisco } from '../../src/products/chains/frisco'
import { factsOf, listedBy } from '../setup/online-shops'

const FEED = 'https://commerce.frisco.pl/api/v1/integration/feeds/public?language=pl'

/** Shelves have numbers, and the narrowest stands first. */
function shelves(...path: string[]) {
  const of = path.map((name, at) => ({ categoryId: String(20_000 + at), name: { pl: name, en: 'Shelf' }, depth: at }))
  return { primaryCategory: { categoryId: of.at(-1)!.categoryId, parentPath: of.map(({ categoryId }) => categoryId).reverse().join() }, categories: [...of, { categoryId: '777', name: { pl: 'Na Święta', en: 'Christmas' }, depth: 0 }] }
}
const CHEESE = ['Nabiał, jaja, sery', 'Sery żółte']
const product = (productId: string, name: string, path = CHEESE, more: Record<string, unknown> = {}) => ({
  id: productId,
  productId,
  ean: '5900000000015',
  brand: 'MLECZARNIA TESTOWA',
  name: { pl: name, en: 'Cheese' },
  grammage: 0.15,
  unitOfMeasure: 'Kilogram',
  ...shelves(...path),
  price: { price: 6.99 },
  isAvailable: true,
  alcoholByVolume: 0,
  productUrl: `https://www.frisco.pl/pid,${productId}/n,ser/stn,product`,
  imageUrl: `https://res.cloudinary.com/zdjecia/${productId}.png`,
  ...more
})
const feed = (...products: unknown[]) => JSON.stringify({ generatedAt: '2026-12-25T11:49:20+01:00', categories: [{ categoryId: '20000', name: { pl: 'Nabiał, jaja, sery' } }], products })
const listed = (...products: unknown[]) => listedBy(frisco, { [FEED]: feed(...products) })
const names = async (...products: unknown[]) => (await listed(...products)).tiles.map(({ name }) => name)

describe('the feed of Frisco', () => {
  it('is one file with all there is to know of a product but what is in it', async () => {
    const { tiles, asked } = await listed(product('139188', 'Ser gouda w plastrach', CHEESE, { subbrand: 'Bieszczadzki' }), product('139189', 'Ser edamski'))
    expect(asked).toEqual([FEED])
    expect(tiles).toHaveLength(2)
    expect(tiles[0]).toEqual({
      id: '139188',
      name: 'Bieszczadzki Ser gouda w plastrach',
      brand: 'MLECZARNIA TESTOWA',
      url: 'https://www.frisco.pl/pid,139188/n,ser/stn,product',
      photo: 'https://res.cloudinary.com/zdjecia/139188.png',
      path: CHEESE,
      size: '0.15 kg',
      priceGr: 699,
      barcode: '5900000000015'
    })
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Bieszczadzki Ser gouda w plastrach', brand: 'Mleczarnia Testowa', amount: 150, unit: 'g', priceGr: 699, loose: false })
  })

  it('has the price without an offer, and the last day of it', async () => {
    const onOffer = (id: string, validTo?: string) => product(id, 'Ser gouda', CHEESE, { price: { price: 4.99, priceBeforeDiscount: 6.99, ...(validTo && { validTo }) } })
    const { tiles } = await listed(onOffer('1', '2026-12-27T23:59:00+01:00'), onOffer('2', '2026-12-31T00:00:00+01:00'), onOffer('3', '2026-12-31T00:05:00+01:00'), onOffer('4'), product('5', 'Ser', CHEESE, { price: undefined }))
    expect(tiles.map(({ priceGr, regularPriceGr, offerTo }) => [priceGr, regularPriceGr, offerTo])).toEqual([
      [499, 699, '2026-12-27'],
      // At midnight it is over, so the day before is the last one.
      [499, 699, '2026-12-30'],
      [499, 699, '2026-12-30'],
      [499, 699, null],
      [null, undefined, undefined]
    ])
  })

  it('has the price without what one gets back for the bottle', async () => {
    const { tiles } = await listed(product('1', 'Piwo bezalkoholowe (cena zawiera 1 zł kaucji za butelkę)', ['Alkohole', 'Piwa', 'Bezalkoholowe'], { grammage: 0.5, unitOfMeasure: 'Litre', price: { price: 6.49, priceBeforeDiscount: 7.49 } }))
    expect(tiles[0]).toMatchObject({ priceGr: 549, regularPriceGr: 649 })
    expect(factsOf(tiles[0])).toMatchObject({ name: 'Piwo bezalkoholowe', priceGr: 649, amount: 500, unit: 'ml' })
  })

  it('has the price of a whole pack, whether it is weighed or a case of several', async () => {
    const { tiles } = await listed(product('1', 'Schab wieprzowy (500g-700g)', ['Mięso i wędliny', 'Wieprzowina'], { grammage: 0.6, isVariableWeight: true, price: { price: 17.99 } }), product('2', 'Woda niegazowana', ['Napoje', 'Woda'], { grammage: 9, unitOfMeasure: 'Litre', packSize: 6 }), product('3', 'Jajka', CHEESE, { grammage: 10, unitOfMeasure: 'Piece' }))
    expect(tiles.map((tile) => factsOf(tile))).toMatchObject([{ amount: 600, unit: 'g', loose: false, priceGr: 1799 }, { amount: 9000, unit: 'ml' }, { amount: 10, unit: 'piece' }])
  })

  it('leaves out what is no food, and alcohol', async () => {
    const beer = ['Alkohole', 'Piwo', 'Jasne']
    expect(await names(
      product('1', 'Karma z łososiem', ['Dla zwierząt', 'Koty']),
      product('2', 'Talerze papierowe', ['Na Święta', 'Świąteczny stół']),
      product('3', 'Piwo jasne', beer, { isAlcohol: true, alcoholByVolume: 5 }),
      product('4', 'Piwo bez etykiety', beer, { alcoholByVolume: 4.5 }),
      product('5', 'Wiaderko', beer),
      product('6', 'Piwo bezalkoholowe', beer, { alcoholByVolume: 0.5 }),
      product('7', 'Wino Riesling 0%', ['Alkohole', 'Wino']),
      product('8', 'Pieluchy', ['Dla malucha i rodziców', 'Pieluchy']),
      product('9', 'Deserek jabłkowy', ['Dla malucha i rodziców', 'Deserki']),
      product('10', 'Bez półki', CHEESE, { primaryCategory: undefined }),
      product('11', 'Kubek firmowy', ['Kawa, herbata, kakao', 'Herbata zielona']),
      product('12', 'Gorący kubek żurek', ['Spiżarnia', 'Zupy'])
    )).toEqual(['Piwo bezalkoholowe', 'Wino Riesling 0%', 'Deserek jabłkowy', 'Gorący kubek żurek'])
  })

  it('leaves out supplements, but not coffee in capsules, nor the syrups and teas that by law are called that too', async () => {
    const sport = ['Zdrowie i suplementy', 'Elektrolity i izotoniki']
    expect(await names(
      product('1', 'Malina Suplement diety', ['Napoje', 'Syropy']),
      product('2', 'Czystek (20 tor.)', ['Kawa, herbata, kakao', 'Herbata'], { description: 'Suplement diety, herbatka ziołowa.' }),
      product('3', 'Ananas', ['Warzywa i owoce', 'Egzotyczne'], { description: 'Żadne suplementy diety nie zastąpią owoców.' }),
      product('4', 'Kawa w kapsułkach (10 kaps.)', ['Kawa, herbata, kakao', 'Kawa w kapsułkach']),
      product('5', 'Tabliczka czekoladowa', ['Słodycze, przekąski, bakalie', 'Czekolady']),
      product('6', 'Elektrolity cytryna 20 tab.', sport),
      product('7', 'Napój izotoniczny cytryna', sport),
      product('8', 'Witamina C', ['Zdrowie i suplementy', 'Suplementy diety i witaminy']),
      product('9', 'Shot magnezowy', ['Zdrowie i suplementy', 'Shoty'], { description: 'Suplement diety w płynie.' })
    )).toEqual(['Malina Suplement diety', 'Czystek (20 tor.)', 'Ananas', 'Kawa w kapsułkach (10 kaps.)', 'Tabliczka czekoladowa', 'Napój izotoniczny cytryna'])
  })

  it('knows food for small children by its shelf', async () => {
    const { tiles } = await listed(product('1', 'Zupka dyniowa', ['Dla malucha i rodziców', 'Zupki i obiadki']), product('2', 'Zupa dyniowa', ['Dania gotowe', 'Zupy']))
    expect(tiles.map(({ forChildren }) => forChildren)).toEqual([true, undefined])
  })

  it('has been read in vain when it is refused, breaks off, or has no food', async () => {
    await expect(listedBy(frisco, { [FEED]: () => new Response('', { status: 403 }) })).rejects.toThrow('403')
    await expect(listedBy(frisco, { [FEED]: feed(product('1', 'Ser gouda')).slice(0, -9) })).rejects.toThrow('breaks off')
    await expect(listed(product('1', 'Pieluchy', ['Dla malucha i rodziców', 'Pieluchy']))).rejects.toThrow('no food')
  })
})
