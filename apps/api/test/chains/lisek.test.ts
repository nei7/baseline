/** The pages of Lisek, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { lisek } from '../../src/products/chains/lisek'
import type { Tile } from '../../src/products/tiles'
import { carriedPage, factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://lisek.app'

/** A page carries what the site has asked its own server to make it. */
const answered = (...answers: [string[], unknown][]) => carriedPage(`4:["$","$L32",null,{"state":{"mutations":[],"queries":${JSON.stringify(answers.map(([queryKey, data]) => ({ dehydratedAt: 1, state: { data, status: 'success' }, queryKey })))}}}]\n`)
const part = (id: number, name: string, ...parts: string[]) => ({ id, name, subCategories: parts.map((one, at) => ({ id: id * 10 + at, name: one, products: [] })), products: [] })
const home = (...shelves: unknown[]) => carriedPage(`1:"$Sreact.fragment"\n4:["$","$L32",null,{"state":{"mutations":[],"queries":[{"queryKey":["inventory-settings"],"state":{"data":{}}}]}}]\n5:["$","$L33",null,{"state":{"queries":${JSON.stringify([{ state: { data: shelves }, queryKey: ['categories', { darkstoreId: '5' }] }])}}}]`)

const product = (ean: string, headline: string, [main, sub]: [string, string], more: Record<string, unknown> = {}) => ({
  ean,
  headline,
  title: 'TESTOWY',
  packInfo: '150g',
  price: 6.99,
  priceBeforePromo: 0,
  imagePath: `${ean}_1.png`,
  mainCategoryName: main,
  subCategoryName: sub,
  subCategoryId: 12,
  isAlcohol: false,
  isBundle: false,
  isTobacco: false,
  quantity: 0,
  ...more
})
const shelf = (id: number, ...products: unknown[]) => answered([['category', String(id), 'x'], { id, products, subCategories: [] }])

const DAIRY = part(334, 'Nabiał i sery ', 'Sery')
const CHEESE: [string, string] = ['Nabiał i sery ', 'Sery żółte']
const listed = (...products: unknown[]) => listedBy(lisek, { [`${SITE}/`]: home(DAIRY), [`${SITE}/sklep/nabial-i-sery/334`]: shelf(334, ...products) })

describe('the shelves of Lisek', () => {
  it('are read whole, one page each, and what a thing is before what it is without', async () => {
    const { tiles, asked } = await listedBy(lisek, {
      [`${SITE}/`]: home(part(437, 'Bez Cukru', 'Bez Cukru'), part(339, 'Dla Sportowców', 'Suplementy', 'Batony i słodycze'), DAIRY, part(46, 'Drogeria dla Ciebie', 'Mydła'), part(43, 'Mama i Dziecko', 'Zupki i obiadki', 'Pieluchy')),
      [`${SITE}/sklep/nabial-i-sery/334`]: shelf(334, product('5900000000015', 'Ser gouda 150g', CHEESE)),
      [`${SITE}/sklep/bez-cukru/437`]: shelf(437, product('5900000000015', 'Ser gouda 150g', ['Bez Cukru', 'Bez Cukru']), product('5900000000022', 'Kreatyna 300g', ['Bez Cukru', 'Bez Cukru']), product('5900000000039', 'Guma miętowa 14g', ['Bez Cukru', 'Bez Cukru'])),
      [`${SITE}/sklep/dla-sportowcow/339`]: shelf(339, product('5900000000022', 'Kreatyna 300g', ['Dla Sportowców', 'Suplementy']), product('5900000000046', 'Baton białkowy 60g', ['Dla Sportowców', 'Batony i słodycze'])),
      [`${SITE}/sklep/mama-i-dziecko/43`]: shelf(43, product('5900000000053', 'Zupka z dyni 190g', ['Mama i Dziecko', 'Zupki i obiadki']), product('5900000000060', 'Pieluchy 40szt', ['Mama i Dziecko', 'Pieluchy']))
    })
    expect(asked).toEqual(['/', '/sklep/nabial-i-sery/334', '/sklep/bez-cukru/437', '/sklep/dla-sportowcow/339', '/sklep/mama-i-dziecko/43'].map((address) => SITE + address))
    expect(tiles.map(({ name, path, forChildren }) => [name, path[0], forChildren])).toEqual([
      ['Ser gouda 150g', 'Nabiał i sery', undefined],
      ['Guma miętowa 14g', 'Bez Cukru', undefined],
      ['Baton białkowy 60g', 'Dla Sportowców', undefined],
      ['Zupka z dyni 190g', 'Mama i Dziecko', true]
    ])
  })

  it('are not taken by halves', async () => {
    const read = (sites: Record<string, string>) => listedBy(lisek, { [`${SITE}/`]: home(DAIRY, part(13, 'Woda', 'Gazowana')), [`${SITE}/sklep/nabial-i-sery/334`]: shelf(334, product('5900000000015', 'Ser gouda 150g', CHEESE)), ...sites })
    // A shelf that is gone while the others are there.
    expect((await read({})).tiles).toHaveLength(1)
    await expect(read({ [`${SITE}/`]: '<html>Zaraz wracamy</html>' })).rejects.toThrow('Lisek has no menu')
    await expect(read({ [`${SITE}/sklep/woda/13`]: answered([['categories'], []]) })).rejects.toThrow('Woda has no products at Lisek')
    await expect(read({ [`${SITE}/sklep/nabial-i-sery/334`]: shelf(334) })).rejects.toThrow('Lisek lists no food')
  })
})

describe('what stands on them', () => {
  it('has a barcode, a size, a price and a photograph, also when it is sold out', async () => {
    const { tiles: [tile] } = await listed(product('5900000000015', 'Testowy Ser żółty – gouda 150g ', CHEESE))
    expect(tile).toEqual({
      id: '5900000000015',
      name: 'Testowy Ser żółty – gouda 150g ',
      url: `${SITE}/sklep/nabial-i-sery/334/sery-zolte/12/testowy-ser-zolty-gouda-150g/5900000000015`,
      photo: 'https://res.cloudinary.com/lisek-app/image/upload/f_auto,q_auto,w_400/Products/5900000000015_1.png',
      path: ['Nabiał i sery', 'Sery żółte'],
      size: '150g',
      priceGr: 699,
      barcode: '5900000000015'
    })
    expect(factsOf(tile)).toMatchObject({ name: 'Testowy Ser żółty – gouda 150g', brand: null, amount: 150, unit: 'g', priceGr: 699, barcode: '5900000000015' })
  })

  it('has the price without an offer, as nobody says when the offer ends', async () => {
    const { tiles: [cheaper, own] } = await listed(product('5900000000015', 'Ser gouda', CHEESE, { price: 4.35, priceBeforePromo: 6.99 }), product('LisSer1', 'Ser edamski', CHEESE, { imagePath: 'https://res.cloudinary.com/lisek-app/zdjecie.png' }))
    expect([cheaper?.priceGr, cheaper?.regularPriceGr, factsOf(cheaper)?.priceGr]).toEqual([435, 699, 699])
    // A number of the shop's own is no barcode.
    expect([factsOf(own)?.id, factsOf(own)?.barcode, own?.photo]).toEqual(['LisSer1', null, 'https://res.cloudinary.com/lisek-app/zdjecie.png'])
  })

  it('is one product also while a copy of it is sold off', async () => {
    const soldOff = { price: 4.89, priceBeforePromo: 6.99 }
    const { tiles } = await listed(
      product('5900000000015_CLONE_SoonToBeWaste', 'Ser gouda dojrzały', CHEESE, soldOff),
      product('5900000000022_CLONE_SoonToBeWaste', 'Ser edamski', CHEESE, soldOff),
      product('5900000000015', 'Ser gouda', CHEESE)
    )
    expect(tiles.map((tile) => [tile.name, factsOf(tile)?.barcode, factsOf(tile)?.priceGr]).toSorted()).toEqual([['Ser edamski', '5900000000022', 699], ['Ser gouda', '5900000000015', 699]])
  })

  it('is left out when it is not to be eaten, or is several things', async () => {
    const { tiles } = await listed(
      product('1', 'Deska serów z winem', CHEESE, { isAlcohol: true }),
      product('2', 'Piwo 0,0% 500ml', CHEESE, { isAlcohol: true }),
      product('3', '3x Ser gouda', CHEESE, { isBundle: true }),
      product('4', 'Mata bambusowa 1 szt.', CHEESE),
      product('5', 'Magnez, suplement diety', CHEESE),
      product('6', 'Pałeczki kukurydziane', CHEESE)
    )
    expect(tiles.map(({ name }) => name)).toEqual(['Piwo 0,0% 500ml', 'Pałeczki kukurydziane'])
  })
})

describe('the page of a product of Lisek', () => {
  const page = (ean: string, ingredients: string, nutrition: string) => carriedPage(`7:{"product":${JSON.stringify({ ean, headline: 'Testowy', ingredients, nutrition, supplier: 'Hurtownia' })}}`)
  const read = (html: string) => lisek.page!.read(html, factsOf({ id: '5900000000015', name: 'Ser gouda 150g', url: `${SITE}/sklep/a/1/b/2/c/5900000000015`, path: [] } satisfies Tile)!)
  const table = (kcal: number, fat: number, carbs: number, protein: number, salt: number) => `<table><tr><td>Wartość energetyczna</td><td>${Math.round(kcal * 4.184)} kJ / ${kcal} kcal</td></tr><tr><td>Tłuszcz</td><td>${fat} g</td></tr><tr><td>Węglowodany</td><td>${carbs} g</td></tr><tr><td>Białko</td><td>${protein} g</td></tr><tr><td>Sól</td><td>${salt} g</td></tr></table>`

  it('says what is in it', () => {
    expect(read(page('5900000000015', '<p>MLEKO, sól, kultury bakterii</p>', table(350, 27, 0, 26, 1.5)))).toMatchObject({ ingredients: 'MLEKO, sól, kultury bakterii', per100: { kcal: 350, fatG: 27, proteinG: 26, saltG: 1.5 } })
    expect(read(page('5900000000022', '<p>MLEKO, sól</p>', ''))).toBeNull()
  })
})
