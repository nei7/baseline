/** Products of the own brands of the chains that only Open Food Facts knows of: whose they are, which are fit to be shown, and how they come and go next to what the shops list. */
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Food, type ShopProductList, barcodeOf } from '@baseline/shared'
import { inArray } from 'drizzle-orm'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/db/client'
import { foods } from '../src/db/schema'
import { replaceLeafletSites } from '../src/leaflets/sources'
import { replaceOpenFoodFacts } from '../src/nutrition/open-food-facts'
import { type ProductRow, pictureAddress, productOf, replaceProductCatalog } from '../src/nutrition/product-catalog'
import { SHOP_SOURCES, seedShopFoods, shopFoodId } from '../src/nutrition/shop-foods'
import { type ShopProduct, shopProducts, useShopProductsIn, writeShopProducts } from '../src/products/file'
import { makerProducts, writeMakerProducts } from '../src/products/maker-file'
import { refreshMakerProducts } from '../src/products/maker-refresh'
import { replaceMakers } from '../src/products/makers'
import { ownBrandBarcodes, ownBrandProducts, replaceOwnBrands } from '../src/products/own-brand-products'
import { type ExportedProduct, ownBrandRows, placeFinder, polishNames } from '../src/products/own-brand-sieve'
import { type FoundWhere, chainOf } from '../src/products/own-brands'
import { refreshShopProducts } from '../src/products/refresh'
import { as, createPerson } from './helpers'
import { LIDL_MAP, leafletSites, lidlMap, lidlPageOf, lidlProduct, lidlProductPage } from './setup/leaflets'
import { openFoodFacts } from './setup/open-food-facts'
import { BABY_FOOD, CHICKEN, KEFIR, NEWER_KEFIR, OWN_BRANDS, PICKLES, SKYR, WITH_OWN_BRANDS } from './setup/own-brands'
import { shopProduct } from './setup/shop-products'

const TODAY = '2026-12-21'
const NEXT_WEEK = '2026-12-28'

describe('the chain that has a product', () => {
  const of = (found: Partial<FoundWhere>) => {
    const { chain, brand } = chainOf({ barcode: '5900000000701', name: 'Produkt', brands: '', stores: '', ...found }) ?? { chain: null, brand: null }
    return `${chain} ${brand}`
  }

  it('is told by a brand that only this chain has, however people write it', () => {
    expect(['PILOS', 'Pilos Lidl', 'Pikok od Krajana', 'Gusto Bello', "Vita D'or", 'Mleczna dolina, Biedronka', 'Kraina Wędlin Select', 'Krasula'].map((brands) => of({ brands }))).toEqual([
      'Lidl Pilos', 'Lidl Pilos', 'Lidl Pikok', 'Biedronka GustoBello', "Lidl Vita D'or", 'Biedronka Mleczna Dolina', 'Biedronka Kraina Wędlin Select', 'Dino Krasula'
    ])
    // Where nobody noted a brand, the name may begin with it.
    expect(of({ name: 'Pastani Makaron świderki' })).toBe('Biedronka Pastani')
  })

  it('is told by a number of its own, or by the only shop anybody noted', () => {
    expect(of({ barcode: '4056489000001', brands: 'Czekolateria' })).toBe('Lidl null')
    expect(of({ brands: 'Cedrob', stores: 'Dino' })).toBe('Dino null')
    expect(of({ brands: 'Biedronka' })).toBe('Biedronka null')
  })

  it('is nobody where nothing tells, or two things tell differently', () => {
    const none = 'null null'
    expect(of({ brands: 'Zott' })).toBe(none)
    // The beginning of another brand, and brands that others have as well.
    expect([of({ brands: 'Top Fruit' }), of({ brands: 'Castello' }), of({ brands: 'Dolina Dobra' })]).toEqual([none, none, none])
    expect(of({ brands: 'Zott', stores: 'Biedronka, Lidl' })).toBe(none)
    expect(of({ brands: 'Zott', stores: 'Lidl, Żabka' })).toBe(none)
    expect(of({ brands: 'Pilos', stores: 'Biedronka' })).toBe(none)
    expect(of({ brands: 'Aldi', barcode: '4056489000001' })).toBe(none)
    expect(of({ name: 'Lidl Dżem truskawkowy Rapsodia' })).toBe(none)
  })
})

describe('the products of the export', () => {
  const exported = (name: string, { values = [60, 3.4, 2, 4.7, null, 4.7, 1.2, 0.1], picture = 'front_pl.5', ...rest }: Partial<ExportedProduct> & { values?: (number | null)[], picture?: string | null } = {}, at = 0): ExportedProduct => ({
    row: [`590000000${String(at).padStart(4, '0')}`, name, rest.brands || null, '400 g', ...values, picture] as ProductRow,
    brands: 'Pilos',
    stores: '',
    tags: '',
    photographedOn: '2025-03-10',
    ...rest
  })

  it('have a name in Polish, also where it has no Polish letter', () => {
    const isPolish = polishNames(['Mleko świeże', 'Mleko łaciate', 'Mleko', 'Ser żółty', 'Ser gouda', 'Milk', 'Whole milk', 'Milk chocolate', 'Dark chocolate', 'Chocolate cookies'])
    expect(['Mleko', 'Ser gouda', 'Ogórki kiszone', 'Purée ziemniaczane z masłem'].map(isPolish)).toEqual([true, true, true, true])
    expect(['Milk', 'Dark chocolate', 'Turrón', 'Müsli z żurawiną', 'Mlékové ser gouda', '100%'].map(isPolish)).toEqual([false, false, false, false, false, false])
  })

  it('stand on the shelf their tags name, or on that of others whose names begin alike', () => {
    const known = [...Array.from({ length: 6 }, () => exported('Jogurt', { tags: 'en:dairies,en:yogurts' })), ...['en:chicken-breasts,en:poultries', 'en:fishes'].flatMap((tags) => [exported('Filet', { tags }), exported('Filet', { tags }), exported('Filet', { tags })])]
    const placeOf = placeFinder(known)
    expect(placeOf('Pizza', 'en:meals,en:frozen-foods,en:frozen-pizzas,en:pizzas')).toEqual({ category: 'meals', aisle: 'frozen' })
    expect(placeOf('Jogurt z wiśnią', '')).toEqual({ category: 'dairy_eggs', aisle: 'dairy' })
    // Fish and chicken are both called that, and of the other one nobody knows anything.
    expect([placeOf('Filet', ''), placeOf('Skyr', '')]).toEqual([null, null])
  })

  it('are fit to be shown when they have values, a photograph that is not old, and are food', () => {
    const fit = exported('Śmietana łagodna', { tags: 'en:dairies' })
    const rows = (...products: ExportedProduct[]) => ownBrandRows([fit, ...products]).slice(1)
    expect(ownBrandRows([fit])).toEqual([['5900000000000', 'Lidl', '2025-03-10', 'Pilos', 'dairy_eggs', 'dairy']])
    expect(rows(
      exported('Śmietana łagodna', { photographedOn: '2023-12-31' }),
      exported('Śmietana łagodna', { photographedOn: null }),
      exported('Śmietana łagodna', { picture: null }),
      exported('Śmietana łagodna', { brands: 'Zott' }),
      exported('Sour cream'),
      exported('Karma dla kota z łososiem', { tags: 'en:pet-food' }),
      exported('Piwo jasne pełne'),
      exported('Odżywka białkowa, suplement diety'),
      // Nobody has 100 g of cream with nothing in it, nor 90 g of fat and as much sugar in 100 g.
      exported('Śmietana łagodna', { values: [0, 0, 0, 0, null, null, null, null] }),
      exported('Śmietana łagodna', { values: [700, 3, 90, 90, null, null, null, null] })
    )).toEqual([])
    expect(rows(exported('Piwo bezalkoholowe jasne pełne', { brands: 'Lidl' }, 1))).toEqual([['5900000000001', 'Lidl', '2025-03-10', null, null, 'other']])
  })

  it('carry it with them when they are food for small children, or of a brand that sells only frozen things, also on a pack for two countries', () => {
    const [baby, ice] = [exported('Mus jabłkowy', { brands: 'Lidl', tags: 'en:baby-foods,en:fruits' }), exported('Pierożki z mięsem / Pirožky s mäsom', { brands: 'Mroźna Kraina' }, 1)]
    expect(ownBrandRows([baby, ice]).map((row) => row.slice(3))).toEqual([[null, null, 'children'], ['Mroźna Kraina', null, 'frozen']])
  })
})

let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'own-brands-'))
  useShopProductsIn(folder)
  replaceProductCatalog(WITH_OWN_BRANDS)
  replaceOwnBrands(OWN_BRANDS)
  replaceOpenFoodFacts({ contact: null, fetch: () => Promise.reject(new Error('there is no Open Food Facts here')) })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(async () => {
  useShopProductsIn(null)
  replaceProductCatalog(null)
  replaceOwnBrands(null)
  replaceLeafletSites(null)
  replaceOpenFoodFacts(null)
  replaceMakers(null)
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
  // One database for all the tests, and others count the catalogue.
  await db.delete(foods).where(inArray(foods.source, SHOP_SOURCES))
})

describe('the products of own brands', () => {
  const idsOf = (chain: 'Biedronka' | 'Lidl' | 'Dino', ...there: ShopProduct[]) => ownBrandProducts(chain, there).map(({ id }) => id)

  it('are told as a shop would tell them: without the brand, the chain and a second language in the name', () => {
    expect(ownBrandProducts('Lidl', []).find(({ id }) => id === SKYR)).toEqual({
      id: SKYR,
      listedBy: 'brand',
      photographedOn: '2025-03-10',
      name: 'Skyr naturalny',
      brand: 'Pilos',
      url: `https://pl.openfoodfacts.org/product/${SKYR}`,
      photo: null,
      category: 'dairy_eggs',
      aisle: 'dairy',
      amount: 150,
      unit: 'g',
      loose: false,
      barcode: SKYR,
      priceGr: null,
      per100: null,
      ingredients: null
    })
    expect(ownBrandProducts('Lidl', []).find(({ id }) => id === BABY_FOOD)).toMatchObject({ category: null, aisle: 'other', forChildren: true })
    // The number says what that one fillet weighed.
    expect(ownBrandProducts('Biedronka', []).find(({ id }) => id === CHICKEN)).toMatchObject({ loose: true, amount: 556 })
  })

  it('are there once, as they were photographed last', () => {
    expect(idsOf('Lidl').toSorted()).toEqual([NEWER_KEFIR, SKYR, BABY_FOOD].toSorted())
    expect(idsOf('Dino')).toEqual([])
  })

  it('are left out where the chain has the same thing already', () => {
    const kefir = (changes: Partial<ShopProduct>) => shopProduct({ id: '11000001', name: 'Kefir', brand: 'PILOS', amount: 400, unit: 'g', ...changes })
    const isThere = (...there: ShopProduct[]) => idsOf('Lidl', ...there).some((id) => id === KEFIR || id === NEWER_KEFIR)
    expect(isThere(kefir({}))).toBe(false)
    // The shop says more of it, or not how much there is.
    expect(isThere(kefir({ name: 'Kefir naturalny 1,5% tł.' }))).toBe(false)
    expect(isThere(kefir({ amount: null, unit: null }))).toBe(false)
    expect(isThere(kefir({ amount: 1000 }))).toBe(true)
    expect(isThere(kefir({ name: 'Maślanka' }))).toBe(true)
    // By the barcode of any of its packs, whatever it is called there.
    expect(isThere(kefir({ name: 'Napój mleczny', barcode: NEWER_KEFIR }))).toBe(false)
    expect(isThere(kefir({ name: 'Napój mleczny', barcode: KEFIR }))).toBe(false)
    // One that says more than the shop is the same only in the same size.
    const skyr = (amount: number | null) => idsOf('Lidl', shopProduct({ id: '11000002', name: 'Skyr', brand: 'Pilos', amount, unit: amount === null ? null : 'g' })).includes(SKYR)
    expect([skyr(150), skyr(null), skyr(400)]).toEqual([false, true, true])
  })

  it('all stand in the catalogue of products, with a chain and the day of a photograph', () => {
    replaceProductCatalog(null)
    replaceOwnBrands(null)
    const all = ownBrandBarcodes()
    expect(all.length).toBeGreaterThan(1000)
    expect(all.filter(({ id }) => barcodeOf(id) !== id || !productOf(id)?.[12])).toEqual([])
    const shown = (['Biedronka', 'Lidl', 'Dino'] as const).flatMap((chain) => ownBrandProducts(chain, []))
    expect(shown.length).toBeGreaterThan(1000)
    expect(shown.filter(({ name, photographedOn }) => name.trim() === '' || !/^202[4-9]-\d\d-\d\d$/.test(photographedOn ?? ''))).toEqual([])
  })
})

describe('next to the products of the shops', () => {
  const PLACE = 'https://images.openfoodfacts.org/images/products/'
  /** Lidl with these products, while the other shops do not answer. */
  const lidl = (...products: { id: string, name: string, pack?: string, eans?: string[] }[]) => {
    const site = leafletSites({ [LIDL_MAP]: lidlMap(...products.map(({ id }) => id)), ...Object.fromEntries(products.map(({ id, name, pack = '200 g', eans }) => [lidlPageOf(id), lidlProductPage(lidlProduct(id, name, { brand: 'PILOS', price: { packaging: { text: pack } } }), eans)])) })
    replaceLeafletSites(site)
    return site
  }
  const BUTTER = { id: '11000001', name: 'Masło ekstra' }
  /** Open Food Facts with a picture of everything, and what was asked of it. */
  async function pictures() {
    const jpeg = await sharp({ create: { width: 300, height: 400, channels: 3, background: 'green' } }).jpeg().toBuffer()
    const asked: string[] = []
    replaceOpenFoodFacts({ contact: 'ktos@example.test', fetch: async (input) => {
      asked.push(String(input))
      return String(input).startsWith(PLACE) ? new Response(new Uint8Array(jpeg)) : new Response('not here', { status: 404 })
    } })
    return asked
  }
  const begin = (...products: ShopProduct[]) => writeShopProducts({ asOf: null, busyUntil: null, products })
  const keys = () => shopProducts().products.map(({ chain, id }) => `${chain.toLowerCase()}-${id}`).toSorted()
  const ALL = [`biedronka-${CHICKEN}`, `biedronka-${PICKLES}`, `lidl-${NEWER_KEFIR}`, `lidl-${SKYR}`, `lidl-${BABY_FOOD}`]

  it('they come in with every look at the shops, and nobody is asked for more than their photographs', async () => {
    begin()
    lidl(BUTTER)
    const asked = await pictures()
    expect(await refreshShopProducts(TODAY)).toMatchObject({ products: 6, pictures: 5, missed: ['Biedronka', 'Dino', 'Glovo'] })
    expect(keys()).toEqual([...ALL, 'lidl-11000001'].toSorted())
    expect(asked.toSorted()).toEqual([CHICKEN, PICKLES, NEWER_KEFIR, SKYR, BABY_FOOD].map((code) => pictureAddress(code, 'front_pl.5', 400)).toSorted())
    expect(shopProducts().byKey.get(`lidl-${SKYR}`)).toMatchObject({ listedBy: 'brand', photographedOn: '2025-03-10', readOn: TODAY, priceGr: null, picture: pictureAddress(SKYR, 'front_pl.5', 400) })
    expect(shopProducts().byKey.get(`lidl-${SKYR}`)).not.toHaveProperty('prices')
    asked.length = 0
    expect(await refreshShopProducts(NEXT_WEEK)).toMatchObject({ products: 6, pictures: 0 })
    expect(asked).toEqual([])
  })

  it('they do not make a shop look as if it listed far less than before', async () => {
    begin()
    lidl(BUTTER)
    await refreshShopProducts(TODAY)
    // Four of Lidl, of which its site names one.
    expect((await refreshShopProducts(NEXT_WEEK)).missed).not.toContain('Lidl')
  })

  it('they go when the shop lists the same, with their photographs, and when nobody knows of them any more', async () => {
    begin()
    lidl(BUTTER)
    await pictures()
    await refreshShopProducts(TODAY)
    const photo = (id: string) => existsSync(join(folder, 'shop-pictures', `lidl-${id}.webp`))
    expect(photo(NEWER_KEFIR)).toBe(true)
    lidl(BUTTER, { id: '11000002', name: 'Kefir naturalny', pack: '400 g' }, { id: '11000003', name: 'Jogurt islandzki', eans: [SKYR] })
    await refreshShopProducts(NEXT_WEEK)
    expect(keys().filter((key) => key.startsWith('lidl'))).toEqual(['lidl-11000001', 'lidl-11000002', 'lidl-11000003', `lidl-${BABY_FOOD}`])
    expect(photo(NEWER_KEFIR)).toBe(false)
    replaceOwnBrands({ ...OWN_BRANDS, products: [] })
    await refreshShopProducts('2027-01-04')
    expect(keys()).toEqual(['lidl-11000001', 'lidl-11000002', 'lidl-11000003'])
  })

  it('they are shown with who tells of them and when they were photographed, with what their barcodes say of them', async () => {
    begin()
    lidl()
    await pictures()
    await refreshShopProducts(TODAY)
    const { items } = (await (await as(await createPerson()).get('/api/v1/shop-products')).json()) as ShopProductList
    const shown = (id: string) => items.find((item) => item.id === id)
    expect(shown(`lidl-${SKYR}`)).toMatchObject({ chain: 'Lidl', listedBy: 'brand', photographedOn: '2025-03-10', priceGr: null, pricedBy: null, pictureFrom: 'barcode', per100From: 'barcode', per100: { kcal: 60 }, foodId: shopFoodId({ chain: 'Lidl', id: SKYR }), score: { basis: expect.any(String) as string } })
    expect(items.every(({ photographedOn }) => photographedOn !== null)).toBe(true)
    // Neither a score nor food everybody finds.
    expect(shown(`lidl-${BABY_FOOD}`)).toMatchObject({ score: null, foodId: null })
  })

  it('they are found as food once, also after the shop lists them', async () => {
    const person = await createPerson()
    const search = async () => ((await (await as(person).get('/api/v1/foods?q=kefir%20pilos')).json()) as { items: Food[] }).items.map(({ id }) => id).filter((id) => [KEFIR, NEWER_KEFIR, '11000002'].some((its) => shopFoodId({ chain: 'Lidl', id: its }) === id))
    const seed = () => db.transaction((tx) => seedShopFoods(tx))
    begin()
    lidl()
    await refreshShopProducts(TODAY)
    await seed()
    expect(await search()).toEqual([shopFoodId({ chain: 'Lidl', id: NEWER_KEFIR })])
    // By its barcode, and the older pack of the same thing does not come in its place.
    lidl({ id: '11000002', name: 'Kefir naturalny', pack: '400 g', eans: [NEWER_KEFIR] })
    await refreshShopProducts(NEXT_WEEK)
    await seed()
    expect(await search()).toEqual([shopFoodId({ chain: 'Lidl', id: '11000002' })])
    // It comes back when the shop does not have it any more.
    lidl()
    writeShopProducts({ ...shopProducts(), products: [] })
    await refreshShopProducts('2027-01-04')
    await seed()
    expect(await search()).toContain(shopFoodId({ chain: 'Lidl', id: NEWER_KEFIR }))
  })

  it('neither Lisek nor Open Food Facts is asked what they are made of', async () => {
    replaceMakers([])
    writeMakerProducts({ busyUntil: null, looked: {}, pages: [], lisek: {}, openFoodFacts: {} })
    const site = leafletSites({})
    replaceLeafletSites(site)
    const open = openFoodFacts({})
    replaceOpenFoodFacts({ contact: 'ktos@example.test', fetch: open.fetch })
    begin(...ownBrandProducts('Lidl', []).map((facts) => ({ chain: 'Lidl' as const, ...facts, readOn: TODAY, picture: null })), shopProduct({ id: '11000001', name: 'Dżem', barcode: '5900000000602' }))
    expect(await refreshMakerProducts(TODAY)).toMatchObject({ asked: 2 })
    expect(Object.keys(makerProducts().lisek)).toEqual(['5900000000602'])
    expect(open.requests).toHaveLength(1)
  })
})
