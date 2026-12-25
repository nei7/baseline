/** The lists and descriptions of Polski Koszyk, in the shape they had on 2026-12-25. What they say is made up. */
import { describe, expect, it } from 'vitest'
import { polskiKoszyk } from '../../src/products/chains/polski-koszyk'
import type { Tile } from '../../src/products/tiles'
import { factsOf, listedBy } from '../setup/online-shops'

const SITE = 'https://polskikoszyk.pl'
const API = `${SITE}/webapi/front/pl_PL`

// ---- what it answers ----------------------------------------------------------------------------

const MENU = {
  '/od-mleczarza': 'Od mleczarza', '/od-mleczarza/jogurty': 'Jogurty',
  '/produkty-bio': 'Produkty BIO', '/produkty-bio/nabial': 'Nabiał', '/produkty-bio/nabial/jogurty': 'Jogurty',
  '/mama-i-dziecko': 'Mama i dziecko', '/mama-i-dziecko/kaszki': 'Kaszki', '/mama-i-dziecko/pieluchy': 'Pieluchy'
}
const page = (says: string) => `<script type="application/json">{${says}}</script>
  ${Object.entries(MENU).map(([address, name]) => `<a href="${address}" class="link" title="${name}">\n  <p>${name}</p></a>`).join('')}`

const [MILK, ORGANIC, CHILDREN] = [166, 141, 129]
const [YOGHURTS, ORGANIC_YOGHURTS, PORRIDGES, NAPPIES, NEWS, BEERS] = [
  { id: 170, name: 'Jogurty' }, { id: 171, name: 'Jogurty' }, { id: 130, name: 'Kaszki' }, { id: 131, name: 'Pieluchy' }, { id: 2211, name: 'Nowości' }, { id: 392, name: 'Piwa' }
]
const thing = (id: number, name: string, { category = YOGHURTS, prices = [3.49, 3.49], maker = 'Dobre Pole' } = {}) => ({
  id, name, url: `${SITE}/${id}`, category, producer: { name: maker }, ean: '5900000000015', price: { gross: { base_float: prices[0], final_float: prices[1] } }, main_image_filename: `${id + 1000}.png`
})
const onShelf = (part: number, ...pages: object[][]) =>
  Object.fromEntries(pages.map((list, at) => [`${API}/categories/${part}/products/PLN/?page=${at + 1}&limit=50`, JSON.stringify({ pages: pages.length, list })]))
const described = (descriptions: Record<number, string | null>) => ({
  [`${API}/products/PLN/list/${Object.keys(descriptions).join(',')}?limit=50`]: JSON.stringify({ list: Object.entries(descriptions).map(([id, description]) => ({ id: Number(id), description })) })
})

const listed = (...sites: object[]) => listedBy(polskiKoszyk, Object.assign({ [`${SITE}/od-mleczarza`]: page('"categories_to_block":"392,393"') }, ...sites))
/** The one thing it has, with that description. */
const oneSaid = async (description: string, name = 'Jogurt naturalny 150 g'): Promise<Tile> => (await listed(onShelf(MILK, [thing(1, name)]), described({ 1: description }))).tiles[0]!

// ---- the lists ----------------------------------------------------------------------------------

describe('the lists of Polski Koszyk', () => {
  it('are read page by page, and each thing stands where the menu has its part', async () => {
    const { tiles } = await listed(
      onShelf(ORGANIC, [thing(1, 'Jogurt BIO 150 g', { category: ORGANIC_YOGHURTS })]),
      onShelf(MILK, [thing(2, 'Jogurt naturalny 150 g')], [thing(3, 'Jogurt pitny 250 g'), thing(4, 'Kefir 400 g', { category: NEWS })]),
      described({ 1: null, 2: null, 3: null, 4: null })
    )
    expect(tiles[1]).toEqual({
      id: '2', name: 'Jogurt naturalny 150 g', brand: 'Dobre Pole', url: `${SITE}/2`, photo: `${SITE}/environment/cache/images/productGfx_1002_500_500.webp`,
      path: ['Od mleczarza', 'Jogurty'], size: '150 g', priceGr: 349, barcode: '5900000000015', ingredients: null, per100: null
    })
    expect(tiles.map(({ id, path }) => [id, path])).toEqual([
      ['1', ['Produkty BIO', 'Nabiał', 'Jogurty']], ['2', ['Od mleczarza', 'Jogurty']], ['3', ['Od mleczarza', 'Jogurty']], ['4', ['Od mleczarza', 'Nowości']]
    ])
  })

  it('have nothing of the parts it shows only to those who sign in, and nothing but food', async () => {
    const { tiles, asked } = await listed(
      { [`${SITE}/od-mleczarza`]: page(`"categories_to_block":"392,393,${ORGANIC}"`) },
      onShelf(MILK, [thing(1, 'Jogurt 150 g'), thing(2, 'Napój piwny 0,5 l', { category: BEERS }), thing(3, 'Magnez 60 kapsułek'), thing(4, 'Proszek białkowy 300 g')]),
      onShelf(CHILDREN, [thing(5, 'Pieluchy 40 szt.', { category: NAPPIES })]),
      described({ 1: null, 4: '<p>Suplement diety z białkiem serwatki</p>' })
    )
    expect(tiles.map(({ id }) => id)).toEqual(['1'])
    expect(asked.filter((url) => url.includes(`/categories/${ORGANIC}/`))).toEqual([])
  })

  it('say what is for small children, and what a thing costs without the offer', async () => {
    const { tiles: [porridge] } = await listed(onShelf(CHILDREN, [thing(1, 'Kaszka ryżowa 200 g', { category: PORRIDGES, prices: [9.49, 7.99] })]), described({ 1: null }))
    expect(porridge).toMatchObject({ forChildren: true, priceGr: 799, regularPriceGr: 949 })
    expect(factsOf(porridge)).toMatchObject({ priceGr: 949, forChildren: true })
  })

  it('are none when a page of them does not come, or says nothing it always says', async () => {
    const one = onShelf(MILK, [thing(1, 'Jogurt 150 g')], [thing(2, 'Kefir 400 g')])
    await expect(listed({ [`${SITE}/od-mleczarza`]: page('') }, one)).rejects.toThrow('which of its parts are closed')
    await expect(listed()).rejects.toThrow('has no food')
    await expect(listed(one)).rejects.toThrow('404')
    await expect(listed(one, { [Object.keys(one)[1]!]: JSON.stringify({ pages: 2, list: [] }) }, described({ 1: null }))).rejects.toThrow('has nothing on it')
  })
})

// ---- the descriptions ---------------------------------------------------------------------------

const values = (rows: [name: string, value: string][], cell = 'td') => `<table><tbody>${rows.map(([name, value]) => `<tr><${cell}>${name}</${cell}><td>${value}</td></tr>`).join('')}</tbody></table>`

describe('the descriptions of Polski Koszyk', () => {
  it('have the brand, the list and a table as on a label', async () => {
    const tile = await oneSaid(`<p>Marka produktu: <span>Zielona Łąka</span></p><h3>Składniki</h3><p>MLEKO pasteryzowane, cukier,</p><p>żywe kultury bakterii</p><p>20 saszetek</p>
      <div class="nutritions-table"><table><thead><tr><th>Wartość odżywcza</th><th>w 100 g</th></tr></thead><tbody><tr><td>Wartość energetyczna</td><td>270 kJ/ 64 kcal</td></tr>
      <tr><td>Tłuszcz</td><td>3 g</td></tr><tr><td>Węglowodany</td><td>4.7 g</td></tr><tr><td>Białko</td><td>4.5 g</td></tr></tbody></table></div>`)
    expect(tile).toMatchObject({ brand: 'Zielona Łąka', ingredients: 'MLEKO pasteryzowane, cukier, żywe kultury bakterii', per100: { kcal: 64, fatG: 3, carbsG: 4.7, proteinG: 4.5 } })
  })

  it('have rows of their own in most tables, some only for a portion, and some as a share of the day', async () => {
    const { ingredients, per100 } = await oneSaid(values([
      ['Składniki', 'mleko pasteryzowane, żywe kultury bakterii'], ['Jednostka będąca podstawą przeliczeń', 'g/100 g'], ['Wielkość porcji', '150 g'], ['Wartość energetyczna kcal', '64 kcal'],
      ['Zawartość tłuszczów (ogólnie)', '4 %RWS'], ['Zawartość tłuszczów w porcji (ogólnie)', '4,5 g'], ['Zawartość węglowodanów', '4,7 g'], ['Cukry', '4,7 g'],
      ['Zawartość błonnika w porcji (ogólnie)', '0,3 g'], ['Zawartość białek', '45781 g'], ['Zawartość soli', '&lt;0,1']
    ], 'th'))
    expect(ingredients).toBe('mleko pasteryzowane, żywe kultury bakterii')
    // 45781 is how a spreadsheet writes the day it takes "4.5" for: 4 May 2025.
    expect(per100).toMatchObject({ kcal: 64, fatG: 3, carbsG: 4.7, sugarsG: 4.7, fiberG: 0.2, proteinG: 4.5, saltG: 0.1 })
  })

  it('have the starch of rice among its sugars, and in a set the lists of all its flavours', async () => {
    const rice = await oneSaid(values([
      ['Jednostka będąca podstawą przeliczeń', 'g/100 g'], ['Wartość energetyczna kcal', '349 kcal'], ['Zawartość tłuszczów (ogólnie)', '0,7 g'], ['Zawartość węglowodanów', '78 g'], ['Cukry', '68 g'], ['Zawartość białek', '6,7 g']
    ], 'th'), 'Ryż biały 1 kg')
    expect(rice.per100).toMatchObject({ kcal: 349, carbsG: 78, sugarsG: null })
    const teas = await oneSaid('<h3>Składniki</h3><p>malina: hibiskus, jabłko, aromat, malina 2%; cytryna: hibiskus, jabłko, aromat, skórka cytryny</p>', 'Herbata mix smaków 40 g')
    expect(teas.ingredients).toBeNull()
    const pizza = await oneSaid('<h3>Składniki</h3><p>ciasto (60%): mąka pszenna, woda, sól, cukier; sos: pomidory, woda, sól, cukier</p>', 'Pizza 300 g')
    expect(pizza.ingredients).toBe('ciasto (60%): mąka pszenna, woda, sól, cukier; sos: pomidory, woda, sól, cukier')
  })

  it('name companies with their addresses as makers, which are no brands', async () => {
    const { tiles } = await listed(onShelf(MILK, [thing(1, 'Kefir 400 g', { maker: 'Mleczarnia Sp. z o.o., ul. Polna 1, 00-001 Warszawa' }), thing(2, 'Maślanka 400 g', { maker: 'Nie dotyczy' })]), described({ 1: null, 2: null }))
    expect(tiles.map(({ brand }) => brand)).toEqual([null, null])
  })
})
