/** The page with the offers of Kaufland, and its shops at Glovo, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { kaufland as both, kauflandOwn } from '../../src/products/chains/kaufland'
import { factsOf, readFrom, refusal } from '../setup/discount-shops'
import { carriedPage } from '../setup/online-shops'

/** Its own site alone. */
const kaufland = { ...both, list: kauflandOwn }
const OFFERS = 'https://sklep.kaufland.pl/oferta/przeglad.html'
const CHEESE = 'Nabiał'

const offer = (klNr: string, title: string, detailTitle: string, detailDescription: string, more: Record<string, unknown> = {}) => ({
  offerId: `20261228000000.${klNr}.PL.1060.0000067883`,
  klNr,
  title,
  subtitle: '',
  detailTitle,
  detailDescription,
  unit: '200 g opakowanie',
  price: 4.99,
  perishability: 'A',
  dateFrom: '2026-12-28',
  dateTo: '2026-12-31',
  listImage: `https://kaufland.media.schwarz/is/image/schwarz/${klNr}_P`,
  ...more
})
const category = (displayName: string, offers: unknown[], more: Record<string, unknown> = {}) => ({ offerCategoryId: 'PL1060_20261228000000_03', name: '03', displayName, main: true, offers, ...more })
/** What the page carries for its scripts: a piece for each part of it, the offers among them. */
function page(...categories: unknown[]): string {
  const carried = [{ component: 'Header', props: { links: ['{', ']'] } }, { component: 'OfferTemplate', props: { offerData: { cycles: [{ categories }] } } }]
  return `<!DOCTYPE html><html><body>${carried.map((part, at) => `<script>window.SSR = window.SSR || {}; window.SSR['part-${at}'] = ${JSON.stringify(part)};</script>`).join('')}</body></html>`
}
const read = async (...categories: unknown[]) => (await readFrom(kaufland, { [OFFERS]: page(...categories) })).tiles
const namesOf = async (...offers: unknown[]) => (await read(category(CHEESE, offers))).map(({ brand, name }) => [brand, name])

describe('the offers of Kaufland', () => {
  it('stand on one page, with their days and what a thing costs without them', async () => {
    const { tiles, asked } = await readFrom(kaufland, { [OFFERS]: page(
      category('Świeże ryby', [offer('20964311', 'Łosoś testowy', 'Łosoś testowy', 'filet wędzony na zimno')]),
      category(CHEESE, [offer('00065316', 'Serowar', 'Ser testowy', 'Serowar\nw plastrach', { formattedOldPrice: '6,49', perishability: 'B', listImage: 'https://kaufland.media.schwarz/is/image/schwarz/5900000000015_PL_P' })])
    ) })
    expect(asked).toEqual([OFFERS])
    expect(tiles).toEqual([
      expect.objectContaining({ id: '20964311', name: 'Łosoś testowy filet wędzony na zimno', brand: null, path: ['Świeże ryby'], barcode: null }),
      {
        id: '00065316',
        name: 'Ser testowy w plastrach',
        brand: 'Serowar',
        url: OFFERS,
        photo: 'https://kaufland.media.schwarz/is/image/schwarz/5900000000015_PL_P',
        path: [CHEESE],
        size: '200 g opakowanie',
        byWeight: false,
        priceGr: 499,
        regularPriceGr: 649,
        offerFrom: '2026-12-28',
        offerTo: '2026-12-31',
        shop: 'Wrocław, Legnicka',
        barcode: '5900000000015'
      }
    ])
    expect(factsOf(tiles[1])).toMatchObject({ name: 'Ser testowy w plastrach', brand: 'Serowar', amount: 200, unit: 'g', priceGr: 649, barcode: '5900000000015' })
  })

  it('have a price for their days only, where the one crossed out is but the lowest of 30 days', async () => {
    const [tile] = await read(category(CHEESE, [offer('1', 'Serowar', 'Ser testowy', 'Serowar', { formattedOldPrice: '6,49' })]))
    expect(tile).not.toHaveProperty('regularPriceGr')
    expect(tile).not.toHaveProperty('shop')
    expect(factsOf(tile)).toMatchObject({ priceGr: 499, priceFrom: '2026-12-28', priceTo: '2026-12-31' })
  })

  it('are for a kilogram of what is weighed, also where they say 100 g', async () => {
    const tiles = await read(category(CHEESE, [offer('1', 'Ser testowy', 'Ser testowy', '', { unit: '100 g', price: 3.49, formattedOldPrice: '4,99', perishability: 'B' }), offer('2', 'Mandarynki', 'Mandarynki', 'luzem', { unit: '1 kg', price: 7.99 }), offer('3', 'Mąka', 'Mąka', '', { unit: '1 kg opakowanie' })]))
    expect(tiles.map((tile) => factsOf(tile))).toMatchObject([{ loose: true, amount: 1000, unit: 'g', priceGr: 4990 }, { loose: true, amount: 1000, priceGr: 799 }, { loose: false, amount: 1000, priceGr: 499 }])
    expect(tiles[0]!.priceGr).toBe(3490)
  })

  it('name the brand above the name, or the beginning of the same name', async () => {
    expect(await namesOf(
      offer('1', 'Serowar', 'Ser testowy', 'SEROWAR\nwolno dojrzewający'),
      offer('2', 'Cukiernia T. Testowy', 'Babeczki', 'Cukiernia\nT. Testowy\nz porzeczką'),
      offer('3', 'Ser testowy', 'Ser testowy\nz Testowa', 'pleśniowy'),
      offer('4', 'Bąbel, Bąbel Zero', 'Napój gazowany', 'Bąbel, Bąbel Zero, Bąbel Lemon')
    )).toEqual([
      ['Serowar', 'Ser testowy wolno dojrzewający'],
      ['Cukiernia T. Testowy', 'Babeczki z porzeczką'],
      [null, 'Ser testowy z Testowa pleśniowy'],
      ['Bąbel, Bąbel Zero', 'Napój gazowany Bąbel, Bąbel Zero, Bąbel Lemon']
    ])
  })

  it('say what a thing is, but not what it is good for', async () => {
    expect(await namesOf(offer('1', 'Żeberka', 'Żeberka', 'krojone w paski, najlepsze do gotowania\nz kapustą lub do pieczenia'), offer('2', 'Udziec', 'Udziec', 'na rolady lub gulasz,\ndoskonały do pieczenia'))).toEqual([[null, 'Żeberka krojone w paski'], [null, 'Udziec']])
  })

  it('are now and then of several things, of which a photograph shows one', async () => {
    const barcode = { listImage: 'https://kaufland.media.schwarz/is/image/schwarz/5900000000015_PL_P' }
    const tiles = await read(category(CHEESE, [offer('1', 'Serowar', 'Serek', 'Serowar\nróżne rodzaje', { ...barcode, unit: '150-120 g opakowanie' }), offer('2', 'Serowar', 'Pasta', 'Serowar\nz oliwkami, z suszonymi pomidorami, naturalna', barcode)]))
    expect(tiles.map(({ name, size, barcode }) => [name, size, barcode])).toEqual([['Serek (różne rodzaje, 150-120 g)', null, null], ['Pasta z oliwkami, z suszonymi pomidorami, naturalna', '200 g opakowanie', null]])
  })

  it('may have all of their words in the lines, or no words at all', async () => {
    const wordless = (klNr: string, detailDescription: string) => ({ ...offer(klNr, '', '', detailDescription), title: undefined, detailTitle: undefined, unit: undefined })
    const tiles = await read(category('Napoje', [wordless('1', 'Kawosz\nCappuccino\nClassico\n500g'), wordless('2', 'Bąbel Twist\n4x2L\nbutelka'), wordless('3', ''), { ...offer('4', 'Bąbel', 'Napój gazowany\n2 x 2 l opakowanie', 'Bąbel'), unit: undefined }]))
    expect(tiles.map((tile) => factsOf(tile))).toMatchObject([
      { id: '1', brand: 'Kawosz', name: 'Cappuccino Classico', amount: 500, unit: 'g' },
      { id: '2', brand: null, name: 'Bąbel Twist', amount: 8000, unit: 'ml' },
      { id: '4', brand: 'Bąbel', name: 'Napój gazowany', amount: 4000, unit: 'ml' }
    ])
  })

  it('are read without alcohol, but with beer that has none', async () => {
    const beer = (klNr: string, called: string) => offer(klNr, 'Chmielnik', called, 'Chmielnik', { unit: '0,5 l butelka' })
    const tiles = await read(category('Napoje', [beer('1', 'Piwo 5% alk.'), beer('2', 'Piwo 4,5%, 0% alk.'), beer('3', 'Piwo jasne'), beer('4', 'Piwo 0% alk.'), beer('5', 'Piwo bezalkoholowe'), beer('6', 'Napój gazowany\nbezalkoholowy'), beer('7', 'Sok 100%\njabłkowy')]))
    expect(tiles.map(({ id }) => id)).toEqual(['4', '5', '6', '7'])
  })

  it('are read without what is no food, and without what others of its shelves show again', async () => {
    const tiles = await read(
      category('Owoce, Warzywa, Rośliny', [offer('1', 'Mango', 'Mango', '', { unit: 'sztuka' }), offer('2', 'Storczyk', 'Storczyk', 'śr. don. 12 cm,\nwys. ok. 60 cm', { unit: 'sztuka' })]),
      category('Artykuły dla dzieci', [offer('3', 'Maluszek', 'Pieluchomajtki\ndla dzieci', 'Maluszek'), offer('4', 'Maluszek', 'Chusteczki nawilżane', 'Maluszek'), offer('5', 'Maluszek', 'Mus', 'Maluszek\nróżne rodzaje')]),
      category('Kosmetyki, Chemia', [offer('6', 'Reks', 'Karma dla psów', 'Reks')]),
      category('Tanio z kartą 28.12.2026 - 31.12.2026', [offer('7', 'Serowar', 'Ser testowy', 'Serowar', { price: undefined, loyaltyFormattedPrice: '2,99' })], { main: false })
    )
    expect(tiles.map(({ id, forChildren }) => [id, forChildren])).toEqual([['1', undefined], ['5', true]])
    expect(factsOf(tiles[0])).toMatchObject({ amount: 1, unit: 'piece', loose: false })
  })

  it('have no price where only the card of the shop gives one, and no shop where it is not known which one is shown', async () => {
    const [withCard, elsewhere] = await read(category(CHEESE, [offer('1', 'Serowar', 'Ser testowy', 'Serowar', { price: undefined, loyaltyFormattedPrice: '2,99' })]), category(CHEESE, [offer('2', 'Serowar', 'Ser testowy', 'Serowar', { formattedOldPrice: '6,49', perishability: 'B' })], { offerCategoryId: 'PL9999_20261228000000_03' }))
    expect(factsOf(withCard)).toMatchObject({ priceGr: null })
    expect(elsewhere).toMatchObject({ regularPriceGr: 649, shop: null })
  })

  it('have been read in vain when the page is refused, breaks off, or has none of them', async () => {
    const whole = page(category(CHEESE, [offer('1', 'Serowar', 'Ser testowy', 'Serowar')]))
    await expect(readFrom(kaufland, { [OFFERS]: refusal })).rejects.toThrow('403')
    await expect(readFrom(kaufland, { [OFFERS]: whole.slice(0, whole.indexOf('Serowar')) })).rejects.toThrow('cut off')
    await expect(readFrom(kaufland, { [OFFERS]: '<html><body>Zapraszamy</body></html>' })).rejects.toThrow('no offers')
    await expect(read(category('Kosmetyki, Chemia', [offer('6', 'Reks', 'Karma dla psów', 'Reks')]))).rejects.toThrow('no food')
  })
})

describe('Kaufland', () => {
  it('is read at Glovo, and its own site adds the offers of the week', async () => {
    const shown = (part: string | null, ...groups: unknown[]) => carriedPage(JSON.stringify({ store: { id: 1 }, initialStoreContent: { data: { ...(part && { activeElementSlug: part }), body: groups.map((data) => ({ type: 'GRID', data })) } } }))
    const thing = (externalId: string, name: string, price: number) => ({ type: 'PRODUCT_TILE', data: { externalId, name, price, promotions: [] } })
    const front = shown(null, { title: CHEESE, elements: [{ type: 'COLLECTION_TILE', data: { title: 'Sery', slug: 'sery-c.11' }, actions: [{ data: { path: '/v4/stores/1/content/main?nodeType=DEEP_LINK&link=nabial-sc.10/sery-c.11' } }] }] })
    const shelf = shown('sery-c.11', { title: 'Sery żółte', elements: [thing('00065316', 'Serowar Ser testowy w plastrach 200 g', 7.49), thing('00065317', 'Serowar Ser gouda 200 g', 6.49)] })
    const own = page(category(CHEESE, [
      offer('00065316', 'Serowar', 'Ser testowy', 'Serowar\nw plastrach'),
      offer('00065318', 'Serowar', 'Ser dojrzewający', 'Serowar', { formattedOldPrice: '9,99', perishability: 'B' })
    ]))
    const { tiles, asked } = await readFrom(both, new Proxy({}, {
      get: (_, url) => {
        if (url === OFFERS) return own
        const { searchParams } = new URL(String(url))
        return searchParams.has('content') ? shelf : searchParams.has('search') ? shown(null) : front
      }
    }))
    expect(asked[0]).toBe(OFFERS)
    expect(tiles.map((tile) => [tile.id, tile.listedBy, tile.priceGr, tile.regularPriceGr, tile.offerTo])).toEqual([
      ['00065316', 'glovo', 499, 749, '2026-12-31'],
      ['00065317', 'glovo', 649, undefined, undefined],
      ['00065318', undefined, 499, 999, '2026-12-31']
    ])
  })
})
