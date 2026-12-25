/** What the makers of food, the shop Lisek and Open Food Facts say of products of the shops: asked for once, kept in a folder, and told only of the very product. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Food, type ShopProductList, addDays } from '@baseline/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { replaceSites } from '../src/http/asking'
import { replaceOpenFoodFacts } from '../src/nutrition/open-food-facts'
import { replaceProductCatalog } from '../src/nutrition/product-catalog'
import { shopFoodId } from '../src/nutrition/shop-foods'
import { knownByName } from '../src/offers/products'
import type { ShopProduct, ShopValues } from '../src/products/facts'
import { useDataFolder } from '../src/products/folder'
import { workedOut } from '../src/products/known'
import { lisekPage } from '../src/products/lisek'
import { type BarcodeAnswer, type MakerPage, makerProducts, writeMakerProducts } from '../src/products/maker-file'
import { isMakersDue, refreshMakerProducts } from '../src/products/maker-refresh'
import { makers, replaceMakers } from '../src/products/makers'
import { workOut } from '../src/products/worked'
import { as, createPerson } from './helpers'
import { leafletSites } from './setup/leaflets'
import { BABY, DAIRY, type MakerSays, lisekPageWith, makerPage, mapOf } from './setup/makers'
import { openFoodFacts } from './setup/open-food-facts'
import { PRODUCTS } from './setup/products'
import { emptyShelf, shopProduct, stock } from './setup/shop-products'

const TODAY = '2026-12-21'
const LIST = 'mleko, śmietanka, cukier, żelatyna wieprzowa, kultury bakterii'
const OTHER = 'mleko, truskawki, cukier, skrobia'
const [CODE, OTHER_CODE] = ['5900000000206', '5900000000213']
const NOTHING: Omit<BarcodeAnswer, 'readOn'> = { name: null, ingredients: null, per100: null }

let folder: string
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'maker-products-'))
  useDataFolder(folder)
  await emptyShelf()
  replaceProductCatalog(PRODUCTS)
  replaceMakers([DAIRY, BABY])
  replaceOpenFoodFacts({ contact: null, fetch: () => Promise.reject(new Error('there is no Open Food Facts here')) })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(async () => {
  useDataFolder(null)
  replaceProductCatalog(null)
  replaceMakers(null)
  replaceSites(null)
  replaceOpenFoodFacts(null)
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
  await emptyShelf()
})

const sell = (...products: ShopProduct[]) => stock(products, TODAY)
const pageAt = (path: string) => `https://${DAIRY.host}/produkty/${path}`

describe('the list of makers', () => {
  it('names each site and each brand once, and a page to begin with on that site', () => {
    const all = (replaceMakers(null), makers())
    expect(all.length).toBeGreaterThan(40)
    expect(new Set(all.map(({ host }) => host)).size).toBe(all.length)
    const brands = all.flatMap(({ brands }) => brands)
    expect(new Set(brands).size).toBe(brands.length)
    for (const { host, lists } of all) for (const list of lists) expect(new URL(list).host).toBe(host)
  })
})

describe('a look at the makers', () => {
  const sites = (more: Record<string, string | (() => Response)> = {}) => ({
    'https://mleczarnia.test/sitemap.xml': mapOf('https://mleczarnia.test/', 'https://mleczarnia.test/mapa-1.xml', 'https://obcy.test/produkty/ser'),
    'https://mleczarnia.test/mapa-1.xml': mapOf(pageAt('deser').replace('//', '//www.'), pageAt('kefir'), 'https://mleczarnia.test/przepisy/tort'),
    [pageAt('deser')]: makerPage({ name: 'Deser śmietankowy 150 g', list: LIST, barcode: CODE, values: [150, 8, 15, 4] }),
    [pageAt('kefir')]: makerPage({ name: 'Kefir 400 g' }),
    'https://bobas.test/produkty': '<article class="[&>svg]:maly" data-href="/produkty/jablko" role="link">Jabłko</article><a href="/o-nas">O nas</a>',
    'https://bobas.test/produkty/jablko': makerPage({ name: 'Bobas Jabłko 125 g', list: 'jabłka 99,9 %, witamina C' }),
    ...more
  })
  const look = async (day: string, more?: Record<string, string | (() => Response)>) => {
    const stand = leafletSites(sites(more))
    replaceSites(stand)
    return { ...(await refreshMakerProducts(day)), of: stand.asked }
  }

  it('reads the pages of products, wherever a site names them, and only on that site', async () => {
    const { read, missed, of } = await look(TODAY)
    expect({ read, missed }).toEqual({ read: 3, missed: [] })
    expect(of.toSorted()).toEqual(['https://bobas.test/produkty', 'https://bobas.test/produkty/jablko', 'https://mleczarnia.test/mapa-1.xml', pageAt('deser'), pageAt('kefir'), 'https://mleczarnia.test/sitemap.xml'])
    const pages = new Map(makerProducts().pages.map((page) => [page.url, page]))
    expect(pages.get(pageAt('deser'))).toEqual({
      host: 'mleczarnia.test',
      url: pageAt('deser'),
      readOn: TODAY,
      products: [{ name: 'Deser śmietankowy 150 g', brand: null, amount: 150, unit: 'g', barcodes: [CODE], ingredients: LIST, per100: { kcal: 150, proteinG: 4, fatG: 8, carbsG: 15, fiberG: null, sugarsG: null, satFatG: null, saltG: null } }]
    })
    // One that says nothing of its product is known as such.
    expect(pages.get(pageAt('kefir'))!.products).toEqual([])
    expect(makerProducts().busyUntil).toBeNull()
  })

  it('asks for a page again only after 90 days, with something on it or not, and for the lists once a week', async () => {
    await look(TODAY)
    expect(isMakersDue(addDays(TODAY, 6))).toBe(false)
    expect((await look(addDays(TODAY, 6))).of).toEqual([])
    const next = addDays(TODAY, 7)
    expect(isMakersDue(next)).toBe(true)
    const lists = ['https://mleczarnia.test/sitemap.xml', 'https://mleczarnia.test/mapa-1.xml', 'https://bobas.test/produkty']
    expect((await look(next)).of.toSorted()).toEqual(lists.toSorted())
    expect((await look(addDays(TODAY, 89))).read).toBe(0)
    expect((await look(addDays(TODAY, 96))).read).toBe(3)
  })

  it('does not say which app asks, neither to a maker nor to Lisek', async () => {
    await sell(shopProduct({ id: '1', name: 'Chleb', barcode: CODE, chain: 'Dino' }))
    const stand = leafletSites(sites({ [pageAt('deser')]: makerPage({ name: 'Deser' }) }))
    const told = new Map<string, unknown>()
    replaceSites({ ...stand, fetch: (url, init) => (told.set(new URL(url).host, init.headers), stand.fetch(url)) })
    await refreshMakerProducts(TODAY)
    expect([...told.keys()].toSorted()).toEqual(['bobas.test', 'lisek.app', 'mleczarnia.test'])
    for (const headers of told.values()) expect(headers).toEqual({ 'User-Agent': 'grocery-list/1.0', 'Accept-Encoding': 'gzip' })
  })

  it('asks nobody where nobody ran the script', () => {
    expect(isMakersDue(TODAY)).toBe(false)
  })

  it('goes on with the others where one does not answer, and asks that one again next time', async () => {
    const { read, missed } = await look(TODAY, { 'https://mleczarnia.test/sitemap.xml': () => new Response('', { status: 503 }) })
    expect({ read, missed }).toEqual({ read: 1, missed: ['Mleczarnia Testowa'] })
    expect(makerProducts().looked).toEqual({ 'bobas.test': TODAY })
    expect(isMakersDue(addDays(TODAY, 1))).toBe(true)
    expect(await look(addDays(TODAY, 1))).toMatchObject({ read: 2, missed: [] })
  })

  it('forgets a page nobody names any more after 90 days, one that is gone at its next reading, and a maker that is not asked any more at once', async () => {
    await look(TODAY)
    const without = { 'https://mleczarnia.test/mapa-1.xml': mapOf(pageAt('kefir')) }
    await look(addDays(TODAY, 7), without)
    expect(makerProducts().pages.map(({ url }) => url)).toContain(pageAt('deser'))
    await look(addDays(TODAY, 91), { ...without, 'https://bobas.test/produkty/jablko': () => new Response('', { status: 404 }) })
    expect(makerProducts().pages.map(({ url }) => url)).not.toContain(pageAt('deser'))
    expect(makerProducts().pages.find(({ host }) => host === BABY.host)!.products).toEqual([])
    replaceMakers([BABY])
    await look(addDays(TODAY, 91))
    expect(makerProducts().pages.map(({ host }) => host)).toEqual([BABY.host])
  })

  it('does not believe a list that has far less than before', async () => {
    const urls = Array.from({ length: 5 }, (_, at) => pageAt(`ser-${at}`))
    const cheese = Object.fromEntries(urls.map((url, at) => [url, makerPage({ name: `Ser ${at}`, list: LIST })]))
    await look(TODAY, { ...cheese, 'https://mleczarnia.test/mapa-1.xml': mapOf(...urls) })
    expect((await look(addDays(TODAY, 7), { 'https://mleczarnia.test/mapa-1.xml': mapOf(urls[0]!) })).missed).toEqual(['Mleczarnia Testowa'])
  })

  it('then asks Lisek and Open Food Facts for the barcodes of what is still open, each once in 90 days', async () => {
    const [own, both, unknown, shops, copied] = ['5900000000237', '5900000000244', '5900000000251', '20000004', '5900000000046']
    await sell(
      // The maker has the list and the values.
      shopProduct({ id: '1', name: 'Deser śmietankowy Mleczarnia Testowa', barcode: CODE, chain: 'Dino' }),
      shopProduct({ id: '2', name: 'Mleko smakowe', barcode: own, chain: 'Dino' }),
      shopProduct({ id: '3', name: 'Jogurt truskawkowy', barcode: both, chain: 'Dino' }),
      shopProduct({ id: '4', name: 'Chleb', barcode: unknown, chain: 'Dino' }),
      // Its own number, which means something else at another shop. That of Lidl is the same in every country.
      shopProduct({ id: '5', name: 'Ser biały', barcode: shops }),
      shopProduct({ id: '9', name: 'Marchew', barcode: '29000005', chain: 'Dino' }),
      // The copy of Open Food Facts has both.
      shopProduct({ id: '6', name: 'Twaróg półtłusty', barcode: copied, chain: 'Dino' }),
      shopProduct({ id: '7', name: 'Jogurt różne rodzaje', barcode: '5900000000268', chain: 'Dino' }),
      shopProduct({ id: '8', name: 'Bez kodu' })
    )
    const nutriments = { 'energy-kcal_100g': 80, 'proteins_100g': 3, 'fat_100g': 2, 'carbohydrates_100g': 12 }
    const off = openFoodFacts({
      [own]: { product_name: 'Mleko smakowe', ingredients_text: 'milk, sugar, cocoa', nutriments },
      [both]: { product_name_pl: 'Jogurt truskawkowy', ingredients_text_pl: 'Kod 12 Składniki: _mleko_, cukier', nutriments }
    })
    replaceOpenFoodFacts({ contact: 'a', fetch: off.fetch })
    const lisek = { [lisekPage(both)]: lisekPageWith(both, { name: 'Jogurt truskawkowy 150g', list: OTHER }) }
    const { asked, missed, of } = await look(TODAY, lisek)
    expect(missed).toEqual([])
    expect(of.filter((url) => url.includes('lisek')).toSorted()).toEqual([own, both, unknown, copied].map(lisekPage).toSorted())
    expect(off.requests.map(({ url }) => new URL(url).pathname.split('/').at(-1)).toSorted()).toEqual([shops, own, unknown].toSorted())
    expect(asked).toBe(7)
    const { lisek: said, openFoodFacts: there } = makerProducts()
    expect(said[both]).toEqual({ readOn: TODAY, name: 'Jogurt truskawkowy 150g', ingredients: OTHER, per100: { kcal: 60, proteinG: 3.2, fatG: 3, carbsG: 5, fiberG: null, sugarsG: null, satFatG: null, saltG: null } })
    expect(said[own]).toEqual({ readOn: TODAY, ...NOTHING })
    // A list in nobody knows what language is none, but the numbers are numbers.
    expect(there[own]).toMatchObject({ name: 'Mleko smakowe', ingredients: null, per100: { kcal: 80 } })
    expect(there[unknown]).toEqual({ readOn: TODAY, ...NOTHING })

    expect((await look(addDays(TODAY, 89), lisek)).asked).toBe(0)
    expect((await look(addDays(TODAY, 180), lisek)).asked).toBe(7)
  })

  it('takes no answer of Open Food Facts for one', async () => {
    await sell(shopProduct({ id: '2', name: 'Mleko smakowe', barcode: CODE, chain: 'Dino' }))
    replaceOpenFoodFacts({ contact: 'a', fetch: () => Promise.reject(new Error('no network')) })
    await look(TODAY, { [pageAt('deser')]: makerPage({ name: 'Deser' }) })
    expect(makerProducts().openFoodFacts).toEqual({})
  })
})

describe('what a maker, Lisek or Open Food Facts says of a product', () => {
  type Page = MakerSays & { host?: string, amount?: number, unit?: 'g' | 'ml', url?: string, per100?: ShopValues | null }
  const per100 = { kcal: 150, proteinG: 4, fatG: 8, carbsG: 15, fiberG: null, sugarsG: null, satFatG: null, saltG: null }
  const pageOf = ({ name, list, barcode, host = DAIRY.host, amount, unit = 'g', url, per100: values = null }: Page): MakerPage => ({
    host,
    url: url ?? `https://${host}/${name}`,
    readOn: TODAY,
    products: [{ name, brand: null, amount: amount ?? null, unit: amount ? unit : null, barcodes: barcode ? [barcode] : [], ingredients: list ?? null, per100: values }]
  })
  const tell = (pages: Page[], { lisek = {}, openFoodFacts = {} }: { lisek?: Record<string, Partial<BarcodeAnswer>>, openFoodFacts?: Record<string, Partial<BarcodeAnswer>> } = {}) => {
    const whole = (said: Record<string, Partial<BarcodeAnswer>>) => Object.fromEntries(Object.entries(said).map(([barcode, answer]) => [barcode, { readOn: TODAY, ...NOTHING, ...answer }]))
    writeMakerProducts({ busyUntil: null, looked: {}, pages: pages.map(pageOf), lisek: whole(lisek), openFoodFacts: whole(openFoodFacts) })
  }
  const known = (name: string, changes: Partial<ShopProduct> = {}) => {
    const product = shopProduct({ id: name, name, ...changes })
    const { ingredients, ingredientsFrom, ingredientsPage } = workedOut(product)
    return ingredients === null ? null : [ingredientsFrom, ingredients, ingredientsPage?.name ?? null]
  }
  const [ITS, NAME] = [['maker', LIST, 'Mleczarnia Testowa'], 'Deser śmietankowy Mleczarnia Testowa']

  it('is known by the barcode, unless the names have nothing in common', () => {
    tell([{ name: 'Deser o smaku śmietankowym', list: LIST, barcode: CODE }])
    expect(known('Deser śmietankowy', { barcode: CODE })).toEqual(ITS)
    // A shop has put the barcode of the dessert at its sausage.
    expect(known('Kiełbasa śląska Mleczarnia Testowa', { barcode: CODE })).toBeNull()
    expect(known('Deser śmietankowy', { barcode: OTHER_CODE })).toBeNull()
  })

  it('is known by the name with the brand of the maker in it, in any order, whatever the size', () => {
    tell([{ name: 'Deser śmietankowy 150 g', amount: 150, list: LIST }])
    expect(known('Mleczarnia Testowa Śmietankowy deser 4x100g')).toEqual(ITS)
    expect(known('Deser śmietankowy', { brand: 'Mleczarnia Testowa', amount: 500, unit: 'g' })).toEqual(ITS)
    expect(known('Deser śmietankowy Mleczarnia Testowa 860/600g')).toEqual(ITS)
    expect(known('Deser śmietankowy')).toBeNull()
    expect(known('Deser śmietankowy', { brand: 'Inna' })).toBeNull()
    // By the litre it is another thing.
    expect(known(NAME, { amount: 150, unit: 'ml' })).toBeNull()
  })

  it('is of no other flavour, kind or share of fat, and of nothing with a word more or less', () => {
    tell([{ name: 'Deser śmietankowy', list: LIST }, { name: 'Mleko zagęszczone 7,5%', list: LIST }, { name: 'Masło solone', list: LIST }, { name: 'Czekolada mleczna WW', list: LIST }, { name: 'Ser (z ziołami)', list: LIST }])
    expect(known('Mleko zagęszczone 7,5% Mleczarnia Testowa')).toEqual(ITS)
    for (const name of ['Deser śmietankowy light', 'Deser śmietankowy zero', 'Deser śmietankowy bez cukru', 'Deser śmietankowy bez laktozy', 'Deser', 'Deser śmietankowy z truskawkami', 'Deser waniliowy', 'Mleko zagęszczone 4%', 'Mleko zagęszczone', 'Masło niesolone', 'Masło', 'Czekolada mleczna', 'Ser']) expect(known(`${name} Mleczarnia Testowa`), name).toBeNull()
  })

  it('is of none where a card or a page is of several kinds, even by the barcode', () => {
    tell([{ name: 'Deser śmietankowy', list: LIST, barcode: CODE }, { name: 'Jogurt różne smaki', list: OTHER }], { lisek: { [CODE]: { name: 'Deser śmietankowy', ingredients: LIST } }, openFoodFacts: { [CODE]: { name: 'Deser śmietankowy', ingredients: LIST } } })
    for (const name of ['Deser różne rodzaje', 'Deser 2 rodzaje', 'Deser śmietankowy lub waniliowy', 'Deser waniliowy, śmietankowy']) expect(known(`${name} Mleczarnia Testowa`, { barcode: CODE }), name).toBeNull()
    // The barcode is one of those of the copy.
    expect(known('Twaróg różne rodzaje', { barcode: '5900000000046' })).toBeNull()
    expect(known('Jogurt różne smaki Mleczarnia Testowa')).toBeNull()
    // What comes after this comma is no other kind.
    expect(known('Deser śmietankowy, XXL Mleczarnia Testowa', { barcode: CODE })).toEqual(ITS)
  })

  it('of a maker of several brands is of the one its page names, and of none where it names none', () => {
    const brands = ['mleczarnia testowa', 'kra ina|kraina']
    replaceMakers([{ ...DAIRY, brands }])
    tell([{ name: 'Deser śmietankowy Kra-Ina', list: LIST }])
    expect(known(NAME)).toBeNull()
    expect(known('KRAINA deser śmietankowy')).toEqual(ITS)
    expect(known('Mleczarnia Testowa Kraina deser śmietankowy')).toEqual(ITS)
    // It is of the brand the maker is called by, where there is such a brand.
    tell([{ name: 'Deser śmietankowy', list: LIST }])
    expect(known(NAME)).toEqual(ITS)
    expect(known('Kraina deser śmietankowy')).toBeNull()
    replaceMakers([{ ...DAIRY, name: 'Spółdzielnia', brands }])
    tell([{ name: 'Deser śmietankowy', list: LIST }])
    expect(known(NAME)).toBeNull()
  })

  it('is of none where two pages of that name say different things, unless the size tells them apart', () => {
    tell([{ name: 'Deser śmietankowy', amount: 150, list: LIST, url: 'https://mleczarnia.test/a' }, { name: 'Deser śmietankowy', amount: 400, list: OTHER, url: 'https://mleczarnia.test/b' }])
    expect(known(NAME)).toBeNull()
    expect(known(NAME, { amount: 400, unit: 'g' })).toEqual(['maker', OTHER, 'Mleczarnia Testowa'])
  })

  it('is not of the same size under another barcode, as that is a new recipe or another thing', () => {
    tell([{ name: 'Deser śmietankowy', amount: 150, list: LIST, barcode: OTHER_CODE }])
    expect(known(NAME, { amount: 150, unit: 'g', barcode: CODE })).toBeNull()
    expect(known(NAME, { amount: 150, unit: 'g' })).toEqual(ITS)
  })

  it('comes after the page of the shop, and the maker before Lisek, Lisek before Open Food Facts', () => {
    const twarog = { barcode: '5900000000046', chain: 'Dino' as const }
    const name = 'Twaróg półtłusty Mleczarnia Testowa'
    const lisek = { [twarog.barcode]: { name: 'Twaróg półtłusty 250g', ingredients: 'mleko, sól' } }
    tell([{ name: 'Twaróg półtłusty', list: LIST }], { lisek })
    expect(known(name, { ...twarog, ingredients: 'mleko' })).toEqual(['label', 'mleko', null])
    expect(known(name, twarog)).toEqual(ITS)
    tell([], { lisek })
    expect(known(name, twarog)).toEqual(['elsewhere', 'mleko, sól', 'Lisek'])
    tell([])
    expect(known(name, twarog)).toEqual(['barcode', 'mleko pasteryzowane, kultury bakterii mlekowych', null])
    tell([], { openFoodFacts: { [CODE]: { name: 'Deser', ingredients: LIST } } })
    expect(known('Deser śmietankowy', { barcode: CODE })).toEqual(['barcode', LIST, null])
    expect(known('Kiełbasa', { barcode: CODE })).toBeNull()
  })

  it('may be the values alone, and one can be of the shop and the other of the maker', () => {
    tell([{ name: 'Deser śmietankowy', list: LIST }], { openFoodFacts: { [CODE]: { name: 'Deser', per100 } } })
    const product = shopProduct({ id: '1', name: NAME, barcode: CODE })
    expect(workedOut(product)).toMatchObject({ per100, per100From: 'barcode', per100Page: null, ingredients: LIST, ingredientsFrom: 'maker', ingredientsPage: { name: 'Mleczarnia Testowa', url: 'https://mleczarnia.test/Deser śmietankowy' }, score: { basis: 'counted' } })
  })

  it('of food for small children is told, but the food is not scored, though its name does not say whose it is', () => {
    tell([{ name: 'Bobas Jabłko z gruszką 125 g', amount: 125, list: 'jabłka, gruszki', host: BABY.host }])
    const product = shopProduct({ id: '1', name: 'Bobas Jabłko z gruszką 125g', amount: 125, unit: 'g', category: 'fruits' })
    expect(workedOut(product)).toMatchObject({ ingredients: 'jabłka, gruszki', ingredientsFrom: 'maker', per100: null, score: null })
  })

  it('is told of an offer nobody has found the product of as well', () => {
    const offer = { name: 'Deser śmietankowy Mleczarnia Testowa 150 g', product: 'deser', category: 'sweets', amount: 150, unit: 'g' } as const
    tell([])
    expect(knownByName(offer)).toMatchObject({ ingredients: null })
    tell([{ name: 'Deser śmietankowy', list: LIST }])
    expect(knownByName(offer)).toMatchObject({ ingredients: LIST, ingredientsFrom: 'maker', ingredientsPage: { name: 'Mleczarnia Testowa' } })
  })

  it('gets to the app with the name and the address of the page', async () => {
    tell([{ name: 'Deser śmietankowy', list: LIST, url: pageAt('deser') }])
    await sell(shopProduct({ id: '1', name: NAME }))
    await workOut()
    const { items } = (await (await as(await createPerson()).get(`/api/v1/shop-products?date=${TODAY}`)).json()) as ShopProductList
    expect(items).toMatchObject([{ ingredients: LIST, ingredientsFrom: 'maker', ingredientsPage: { name: 'Mleczarnia Testowa', url: pageAt('deser') }, per100Page: null }])
  })

  it('puts the product among the foods once the values are known, though the shop says nothing new, but not one for small children', async () => {
    const [pudding, purée] = [shopProduct({ id: '1', name: NAME }), shopProduct({ id: '2', name: 'Bobas Jabłko z gruszką 125g', amount: 125, unit: 'g', category: 'fruits' })]
    await sell(pudding, purée)
    const person = as(await createPerson())
    const foodIds = async () => {
      await workOut()
      const { items } = (await (await person.get(`/api/v1/shop-products?date=${TODAY}`)).json()) as ShopProductList
      return items.toSorted((a, b) => (a.id < b.id ? -1 : 1)).map(({ foodId }) => foodId)
    }
    const found = async () => ((await (await person.get(`/api/v1/foods?q=${encodeURIComponent('deser śmietankowy')}`)).json()) as { items: Food[] }).items.map(({ id, kcal }) => [id, kcal])
    tell([])
    expect(await foodIds()).toEqual([null, null])
    expect(await found()).not.toContainEqual([shopFoodId(pudding), expect.anything()])
    tell([{ name: 'Deser śmietankowy', list: LIST, per100 }, { name: 'Bobas Jabłko z gruszką 125 g', amount: 125, list: 'jabłka, gruszki', host: BABY.host, per100: { ...per100, kcal: 50, fatG: 0, proteinG: 0.3, carbsG: 11.5 } }])
    expect(await foodIds()).toEqual([shopFoodId(pudding), null])
    expect(await found()).toContainEqual([shopFoodId(pudding), 150])
  })
})
