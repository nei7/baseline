/** What the shops of Biedronka, Lidl and Dino sell: read from stand-ins for their sites, kept in a folder, and given to the app. */
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { type Food, type FoodScore, type Offer, type Price, type ShopProductList, newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/db/client'
import { foods, leafletSettings } from '../src/db/schema'
import { loadSites } from '../src/leaflets/service'
import { replaceLeafletSites } from '../src/leaflets/sources'
import { type ProductRow, replaceProductCatalog } from '../src/nutrition/product-catalog'
import { SHOP_SOURCE, seedShopFoods, shopFoodId } from '../src/nutrition/shop-foods'
import { type ShopProduct, keyOf, shopProducts, useShopProductsIn, writePicture, writeShopProducts } from '../src/products/file'
import { knownOf } from '../src/products/known'
import { refreshShopProducts } from '../src/products/refresh'
import { apart, spoken, valuesOf } from '../src/products/sites'
import { replaceShopCatalog } from '../src/shops/catalog'
import { as, createPerson } from './helpers'
import { BIEDRONKA_FOOD, BIEDRONKA_MAP, BIEDRONKA_NOT_FOOD, DINO, LIDL_LISTS, LIDL_MAP, biedronkaLargePhoto, biedronkaMap, biedronkaPage, biedronkaPageOf, biedronkaPart, biedronkaPhoto, biedronkaProductPage, biedronkaTable, biedronkaTiles, dinoList, dinoPageOf, dinoPhoto, dinoProductPage, leafletSites, lidlCard, lidlCardPhoto, lidlKind, lidlLinks, lidlMap, lidlPageOf, lidlPhoto, lidlProduct, lidlProductPage } from './setup/leaflets'
import { PRODUCTS } from './setup/products'
import { shopProduct } from './setup/shop-products'
import { SHOPS } from './setup/shops'

const TODAY = '2026-12-21'
const ROLLS: [string, string][] = [['Wartość energetyczna kcal', '441 kcal'], ['Zawartość tłuszczów (ogólnie)', '15 g'], ['Kwasy tłuszczowe nasycone', '1.6 g'], ['Zawartość węglowodanów', '63 g'], ['Cukry', '5,3 g'], ['Zawartość błonnika', '3.8 g'], ['Zawartość białek', '12 g'], ['Zawartość soli', '1.5 g']]
const ROLLS_PER_100 = { kcal: 441, fatG: 15, satFatG: 1.6, carbsG: 63, sugarsG: 5.3, fiberG: 3.8, proteinG: 12, saltG: 1.5 }

let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'shop-products-'))
  useShopProductsIn(folder)
  replaceProductCatalog(PRODUCTS)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(async () => {
  useShopProductsIn(null)
  replaceProductCatalog(null)
  replaceLeafletSites(null)
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
  // One database for all the tests, and others count the catalogue.
  await db.delete(foods).where(eq(foods.source, SHOP_SOURCE))
})

describe('the values on the page of a product of Biedronka', () => {
  it('are read in all the ways the shop writes them', () => {
    expect(valuesOf(`<table class="product-description__table"><tr><td>Inne</td></tr></table>${biedronkaTable(ROLLS)}`)).toEqual(ROLLS_PER_100)
    expect(valuesOf(biedronkaTable([['Wartość energetyczna', '253 kJ / 60 kcal'], ['Tłuszcz', '0.9 g'], ['w tym kwasy tłuszczowe nasycone', '0.6 g'], ['Węglowodany', '10 g'], ['w tym cukry', '10 g'], ['Białko', '2.9 g'], ['Sól', '0.11 g']], 'W 100 ml'))).toEqual({ kcal: 60, fatG: 0.9, satFatG: 0.6, carbsG: 10, sugarsG: 10, fiberG: null, proteinG: 2.9, saltG: 0.11 })
    const older: [string, string][] = [['Wartość odżywcza (w 100 g produktu)', '1731 kJ'], ['Wartość odżywcza (w 100 g produktu)', '414 kcal'], ['Tłuszcz', '21.4 g'], ['w tym kwasy tłuszczowe nasycone', '11.5 g'], ['węglowodany', '45.4 g'], ['w tym cukry', '16.8 g'], ['błonnik', '2.8 g'], ['Białko', '8.5 g'], ['Sól', '0.89 g']]
    expect(valuesOf(biedronkaTable(older, null))).toMatchObject({ kcal: 414, fatG: 21.4, carbsG: 45.4, proteinG: 8.5 })
  })

  it('are left out when they are missing, of a portion, or impossible', () => {
    expect(valuesOf('<html>')).toBeNull()
    expect(valuesOf(biedronkaTable(ROLLS.slice(0, 6)))).toBeNull()
    expect(valuesOf(biedronkaTable(ROLLS, 'W porcji'))).toBeNull()
    expect(valuesOf(biedronkaTable(ROLLS, null))).toBeNull()
    expect(valuesOf(biedronkaTable([['Wartość energetyczna', '44 kcal'], ...ROLLS.slice(1)]))).toBeNull()
  })
})

describe('the brand of a product', () => {
  it('is taken out of the name, however the shop wrote it there', () => {
    expect(apart('7 Days Bake Rolls Pizza 150 g', '7 days')).toEqual({ name: 'Bake Rolls Pizza 150 g', brand: '7 days' })
    expect(apart('Gusto Bello Sos pomidorowy 350 g', 'GustoBello')).toEqual({ name: 'Sos pomidorowy 350 g', brand: 'GustoBello' })
    expect(apart('BakaD\'Or Selection Mieszanka 200 g', 'BakaD\'Or Sélection')).toEqual({ name: 'Mieszanka 200 g', brand: 'BakaD\'Or Sélection' })
    expect(apart('masło ekstra', 'Pilos')).toEqual({ name: 'Masło ekstra', brand: 'Pilos' })
    expect(apart('banan', null)).toEqual({ name: 'Banan', brand: null })
  })

  it('stays in the name when nothing but a size would be left', () => {
    expect(apart('Kinder Crispy 34 g', 'Kinder Crispy')).toEqual({ name: 'Kinder Crispy 34 g', brand: null })
    expect(apart('Merci', 'merci')).toEqual({ name: 'Merci', brand: null })
  })

  it('is not shouted', () => {
    expect(['RYNECZEK LIDLA', 'PIEKARNIA W SERCU LIDLA', 'RZEŹNIK', 'OSM ŁOWICZ', 'W5', 'Mleczna Dolina', null].map(spoken)).toEqual(['Ryneczek Lidla', 'Piekarnia w Sercu Lidla', 'Rzeźnik', 'OSM Łowicz', 'W5', 'Mleczna Dolina', null])
  })
})

const drawn = () => sharp({ create: { width: 600, height: 800, channels: 3, background: 'red' } }).png().toBuffer()

/** What Dino has on offer in a week. */
const dinoWeek = (from: string, to: string, ...products: { id: number, name: string }[]) => dinoList({ id: 51, name: 'Gazetka', from, to, pages: ['food', 'alcohol'], spots: { food: products, alcohol: [{ id: 99, name: 'Wino' }] } })
const CURD = { id: 21, name: 'Twaróg półtłusty 250g mix' }
const SAUSAGE = { id: 22, name: 'Kiełbasa biała parzona kg BN26' }

/** The parts the map of Biedronka names: those with food, smaller parts of some, and a smaller part of one without food. */
const BIEDRONKA_PARTS = [...BIEDRONKA_FOOD, 'artykuly-spozywcze/slone-przekaski', 'artykuly-spozywcze/slone-przekaski/krakersy', 'artykuly-spozywcze/slodycze', 'mrozone/lody', 'dla-domu/chemia']

/** The three shops: rolls, milk and bananas in one, butter and carrots in another, curd and sausage on offer in the third, and what is not wanted. */
async function shops(more: Parameters<typeof leafletSites>[0] = {}) {
  const picture = await drawn()
  const rolls = { id: '1', name: '7 Days Bake Rolls Pizza 150 g', pack: '0.15kg' }
  const milk = { id: '2', name: 'Mleczna Dolina Mleko 3,2% (6 x 1 l) 6 l', pack: '6l' }
  const site = leafletSites({
    [BIEDRONKA_MAP]: biedronkaMap(BIEDRONKA_PARTS),
    ...Object.fromEntries([...BIEDRONKA_FOOD, ...BIEDRONKA_NOT_FOOD].map((part) => [biedronkaPart(part), '<html>'])),
    [biedronkaPart('artykuly-spozywcze')]: biedronkaTiles(rolls),
    [biedronkaPart('artykuly-spozywcze/slone-przekaski')]: biedronkaTiles(rolls),
    [biedronkaPart('nabial')]: biedronkaTiles(milk),
    [biedronkaPart('owoce')]: biedronkaTiles({ id: '3', name: 'Banan', pack: 'ok. 1,3 kg' }),
    [biedronkaPageOf('1')]: biedronkaPage('7 days', biedronkaTable(ROLLS), 'mąka <strong>pszenna</strong> (72 %), olej słonecznikowy, s&oacute;l, drożdże'),
    [biedronkaPageOf('2')]: biedronkaPage('Mleczna Dolina'),
    [biedronkaPageOf('3')]: biedronkaPage('Biedronka', '', 'brak'),
    ...Object.fromEntries(['1', '2', '3'].map((id) => [biedronkaPhoto(id), picture])),
    [LIDL_MAP]: lidlMap('11000001', '11000002', '11000003', '11000004'),
    [lidlPageOf('11000001')]: lidlProductPage(lidlProduct('11000001', 'Masło ekstra', { brand: 'PILOS', plus: true, highlight: '-60% przy zakupie 3', price: { price: 1.99, oldPrice: 4.99, basePrice: { text: 'cena poza promocją: 4,99/opak.' } } }), ['5900000000015']),
    [lidlPageOf('11000002')]: lidlProductPage(lidlProduct('11000002', 'Polska marchew, luzem', { category: 'Owoce i warzywa/Warzywa', price: { price: 3.99, packaging: { text: '1 kg' }, discount: { discountText: 'Supercena', showDiscount: false } } }), ['2182060000000']),
    [lidlPageOf('11000003')]: lidlProductPage(lidlProduct('11000003', 'Zestaw kluczy', { keyfacts: { title: 'Zestaw kluczy', wonCategoryPrimary: 'Światy potrzeb/Warsztat i auto/Narzędzia' } })),
    ...Object.fromEntries(['11000001', '11000002'].map((id) => [lidlPhoto(id), picture])),
    [DINO]: dinoWeek('2026-12-17', '2026-12-23', CURD, SAUSAGE, { id: 23, name: 'Płyn do szyb 1l' }),
    [dinoPageOf(21)]: dinoProductPage(21, CURD.name, { shelf: ['Nabiał', 'Sery białe'], codes: ['5900000000046'], price: '3.99', oldPrice: '5.49' }),
    [dinoPageOf(22)]: dinoProductPage(22, SAUSAGE.name, { shelf: ['Mięso i wędliny', 'Kiełbasy'], codes: ['270604'], price: '19.99', unit: 'Kilogramy' }),
    ...Object.fromEntries([21, 22].map((id) => [dinoPhoto(id), picture])),
    ...more
  })
  replaceLeafletSites(site)
  return site
}

describe('a look at the shops', () => {
  it('finds the food, with what each of them says of it', async () => {
    const site = await shops()
    expect(await refreshShopProducts(TODAY)).toEqual({ products: 7, read: 9, pictures: 7, missed: [] })
    expect(shopProducts()).toMatchObject({ asOf: TODAY, busyUntil: null })
    const found = Object.fromEntries(shopProducts().products.map(({ chain, id, url: _, photo: __, picture: ___, readOn: ____, ...rest }) => [`${chain} ${id}`, rest]))
    const nothing = { barcode: null, priceGr: null, per100: null, ingredients: null }
    expect(found).toEqual({
      // The brand stands apart, and the smaller part of the shop says more than the larger one.
      'Biedronka 1': { ...nothing, name: 'Bake Rolls Pizza 150 g', brand: '7 days', category: 'snacks', aisle: 'sweets', amount: 150, unit: 'g', loose: false, per100: ROLLS_PER_100, ingredients: 'mąka pszenna (72 %), olej słonecznikowy, sól, drożdże' },
      'Biedronka 2': { ...nothing, name: 'Mleko 3,2% (6 x 1 l) 6 l', brand: 'Mleczna Dolina', category: 'dairy_eggs', aisle: 'dairy', amount: 6000, unit: 'ml', loose: false },
      'Biedronka 3': { ...nothing, name: 'Banan', brand: null, category: 'fruits', aisle: 'produce', amount: 1300, unit: 'g', loose: true },
      // What it costs without the offer.
      'Lidl 11000001': { ...nothing, name: 'Masło ekstra', brand: 'Pilos', category: 'dairy_eggs', aisle: 'dairy', amount: 200, unit: 'g', loose: false, barcode: '5900000000015', priceGr: 499 },
      // The barcode was one of the shop's own scales.
      'Lidl 11000002': { ...nothing, name: 'Polska marchew, luzem', brand: null, category: 'vegetables', aisle: 'produce', amount: 1000, unit: 'g', loose: true, priceGr: 399 },
      // On offer now, and what it costs otherwise is known. The brand stands somewhere in the name.
      'Dino 21': { ...nothing, name: 'Twaróg półtłusty 250g', brand: null, category: 'dairy_eggs', aisle: 'dairy', amount: 250, unit: 'g', loose: false, barcode: '5900000000046', priceGr: 549 },
      'Dino 22': { ...nothing, name: 'Kiełbasa biała parzona', brand: null, category: 'sausages', aisle: 'meat', amount: 1000, unit: 'g', loose: true, priceGr: 1999 }
    })
    // Only the parts that say more than the one above them, those without food only for what they list, no drills, no food for cats, no wine and nothing for windows.
    const asked = (chain: string) => site.asked.filter((url) => url.startsWith(chain) && !url.includes('/dw/') && !url.includes('/assets/'))
    expect(asked('https://zakupy.biedronka.pl')).toEqual([BIEDRONKA_MAP, ...[...BIEDRONKA_FOOD, 'artykuly-spozywcze/slone-przekaski', 'artykuly-spozywcze/slodycze', 'mrozone/lody', ...BIEDRONKA_NOT_FOOD].map(biedronkaPart), ...['1', '2', '3'].map(biedronkaPageOf)])
    expect(asked('https://www.lidl.pl')).toEqual([LIDL_MAP, ...LIDL_LISTS, ...['11000001', '11000002', '11000003', '11000004'].map(lidlPageOf)])
    expect(asked('https://marketdino.pl')).toEqual([DINO, dinoPageOf(21), dinoPageOf(22)])
  })

  it('takes every kind of a product of Lidl as a product, but the one its page is about only once', async () => {
    const picture = await drawn()
    const pierogi = lidlProduct('11000005', 'Pierogi z łososiem', { brand: 'DELUXE', category: 'Dania gotowe/Pierogi', price: { price: 8.99, packaging: { text: '350 g' } } })
    const cola = lidlProduct('11000006', 'Coca-Cola', { category: 'Napoje/Napoje gazowane', price: { price: 19.96, packaging: { text: 'Czterosztuk, 4 x 1 L' } } })
    const kinds = [
      lidlKind(pierogi, '001', 'Łosoś i twaróg', { ean: '5900000000305' }),
      lidlKind(pierogi, '002', 'Łosoś i boczek', { ean: '5900000000312', own: true, price: { price: 9.49 } }),
      lidlKind(pierogi, '003', 'Łosoś i szpinak', { ean: '5900000000336' })
    ]
    const pages = (shown: typeof kinds) => ({
      [LIDL_MAP]: lidlMap('11000001', '11000005', '11000006'),
      [lidlPageOf('11000005')]: lidlProductPage(pierogi, ['5900000000305', '5900000000312', '5900000000336'], { kinds: shown }),
      // The page shows its only kind first.
      [lidlPageOf('11000006')]: lidlProductPage(cola, ['5900000000329'], { kinds: [lidlKind(cola, '001', 'regularny', { ean: '5900000000329', own: true })], selected: '11000006001' }),
      ...Object.fromEntries(['11000005', '11000005002-front', '11000006'].map((photo) => [lidlPhoto(photo), picture]))
    })
    await shops(pages(kinds))
    expect(await refreshShopProducts(TODAY)).toMatchObject({ missed: [] })
    const lidl = () => Object.fromEntries(shopProducts().products.flatMap(({ chain, id, name, brand, url, photo, amount, unit, priceGr, barcode, kindOf }) => (chain === 'Lidl' ? [[id, { name, brand, url, photo, amount, unit, priceGr, barcode, kindOf }]] : [])))
    const salmon = { brand: 'Deluxe', amount: 350, unit: 'g', priceGr: 899, kindOf: '11000005' }
    expect(lidl()).toEqual({
      '11000001': expect.objectContaining({ name: 'Masło ekstra' }) as object,
      // It stands for all its kinds, so their barcodes are not its own.
      '11000005': { ...salmon, name: 'Pierogi z łososiem', url: lidlPageOf('11000005'), photo: lidlPhoto('11000005'), barcode: null, kindOf: undefined },
      // The photograph of the page shows one kind only, so a kind without its own has none.
      '11000005001': { ...salmon, name: 'Pierogi z łososiem, łosoś i twaróg', url: lidlPageOf('11000005001'), photo: null, barcode: '5900000000305' },
      '11000005002': { ...salmon, name: 'Pierogi z łososiem, łosoś i boczek', url: lidlPageOf('11000005002'), photo: lidlPhoto('11000005002-front'), barcode: '5900000000312', priceGr: 949 },
      '11000005003': { ...salmon, name: 'Pierogi z łososiem, łosoś i szpinak', url: lidlPageOf('11000005003'), photo: null, barcode: '5900000000336' },
      '11000006': { name: 'Coca-Cola', brand: null, url: lidlPageOf('11000006'), photo: lidlPhoto('11000006'), amount: 4000, unit: 'ml', priceGr: 1996, barcode: '5900000000329', kindOf: undefined }
    })
    const pictured = join(folder, 'shop-pictures', 'lidl-11000005002.webp')
    expect(existsSync(pictured)).toBe(true)

    // The kinds stay with a page that did not come, and go with a kind the page does not show any more.
    await shops({ ...pages(kinds), [lidlPageOf('11000005')]: () => new Response('', { status: 500 }) })
    expect(await refreshShopProducts('2026-12-28')).toMatchObject({ missed: [] })
    expect(Object.keys(lidl()).sort()).toEqual(['11000001', '11000005', '11000005001', '11000005002', '11000005003', '11000006'])
    await shops(pages([kinds[0]!, kinds[2]!]))
    expect(await refreshShopProducts('2027-01-04')).toMatchObject({ missed: [] })
    expect(Object.keys(lidl()).sort()).toEqual(['11000001', '11000005', '11000005001', '11000005003', '11000006'])
    expect(existsSync(pictured)).toBe(false)
  })

  it('finds more food of Lidl on the pages of its food and of its brands, and a product with a page of its own only there', async () => {
    const picture = await drawn()
    const [bread, pilos, pikok] = ['https://www.lidl.pl/h/piekarnia/h10096086', 'https://www.lidl.pl/c/pilos/s10015077', 'https://www.lidl.pl/c/pikok/s10012365']
    const lists = {
      // To one the map names, twice to one it does not, to food for cats, and to one that is only sent home.
      [bread]: lidlLinks('x/p11000001', 'x/p11000007', 'chleb-zytni/p11000007', 'mila-s-world-karma/p11000098', 'x/p110000079'),
      [lidlPageOf('11000007')]: lidlProductPage(lidlProduct('11000007', 'Chleb żytni', { category: 'Piekarnia/Chleb', price: { price: 5.99, packaging: { text: '500 g' } } })),
      [pilos]: [
        lidlCard(10090639, 'Ser gouda XXL ', 'W plastrach, 500 g'),
        lidlCard(10090640, 'Twaróg półtłusty 250 g'),
        lidlCard(10090641, 'Twaróg półtłusty 250 g'),
        // What the brand promises, what its products have, and a recipe.
        lidlCard(10037204, 'PYSZNE, BO Z POLSKI!', 'Wybieraj produkty z oznaczeniem "Produkt Polski", by wspierać mleczarnie.'),
        lidlCard(10037205, 'Bez laktozy', 'Mleko, kefir i jogurt'),
        lidlCard(10037206, 'Sernik', 'Z twarogiem', { link: 'https://przepisy.lidl.pl/przepis/sernik' }),
        // It has a page of its own.
        lidlCard(10090642, 'Masło ekstra', '200 g'),
        // Without a number of the card, and with a photograph from elsewhere.
        lidlCard(null, 'Mleko świeże 3,2%', '1 l', { asset: 1094716 }),
        lidlCard(10090643, 'Kefir naturalny', '400 g', { picture: 'https://cdn.example.com/kefir.png' })
      ].join(''),
      [pikok]: lidlCard(10090640, 'Twaróg półtłusty 250 g') + lidlCard(10090650, 'Parówki z szynki', '200 g'),
      ...Object.fromEntries([10090639, 10090640, 1094716, 10090650].map((asset) => [lidlCardPhoto(asset), picture])),
      [lidlPhoto('11000007')]: picture
    }
    const site = await shops(lists)
    expect(await refreshShopProducts(TODAY)).toMatchObject({ missed: [] })
    const lidl = () => Object.fromEntries(shopProducts().products.flatMap(({ chain, readOn: _, picture: __, ...rest }) => (chain === 'Lidl' ? [[rest.id, rest]] : [])))
    expect(Object.keys(lidl()).sort()).toEqual(['001094716', '010090639', '010090640', '010090643', '010090650', '11000001', '11000002', '11000007'])
    // No price, and what most of its brand is, unless its name says what it is.
    const card = { brand: 'Pilos', url: pilos, category: 'dairy_eggs', aisle: 'dairy', loose: false, barcode: null, priceGr: null, per100: null, ingredients: null }
    expect(lidl()).toMatchObject({
      '010090639': { ...card, name: 'Ser gouda XXL w plastrach', photo: lidlCardPhoto(10090639), amount: 500, unit: 'g' },
      '010090640': { ...card, name: 'Twaróg półtłusty', photo: lidlCardPhoto(10090640), amount: 250, unit: 'g' },
      '001094716': { ...card, name: 'Mleko świeże 3,2%', photo: lidlCardPhoto(1094716), amount: 1000, unit: 'ml' },
      '010090643': { ...card, name: 'Kefir naturalny', photo: null, amount: 400, unit: 'g' },
      '010090650': { ...card, brand: 'Pikok', url: pikok, name: 'Parówki z szynki', category: 'sausages', aisle: 'meat', amount: 200, unit: 'g' },
      '11000007': { name: 'Chleb żytni', url: lidlPageOf('11000007'), category: 'baked', priceGr: 599 }
    })
    expect(existsSync(join(folder, 'shop-pictures', 'lidl-010090639.webp'))).toBe(true)
    const asked = site.asked.filter((url) => url.startsWith('https://www.lidl.pl') && !url.includes('/assets/'))
    expect(asked).toEqual([LIDL_MAP, ...LIDL_LISTS, ...['11000001', '11000002', '11000003', '11000004', '11000007'].map(lidlPageOf)])

    // Once it has a page of its own, it is the page that tells about it.
    const curd = lidlProduct('11000008', 'Twaróg półtłusty', { brand: 'PILOS', price: { price: 3.49, packaging: { text: '250 g' } } })
    await shops({ ...lists, [LIDL_MAP]: lidlMap('11000001', '11000002', '11000008'), [lidlPageOf('11000008')]: lidlProductPage(curd), [lidlPhoto('11000008')]: picture })
    expect(await refreshShopProducts('2026-12-28')).toMatchObject({ missed: [] })
    expect(lidl()['010090640']).toBeUndefined()
    expect(lidl()['11000008']).toMatchObject({ name: 'Twaróg półtłusty', brand: 'Pilos', priceGr: 349 })
    expect(lidl()['010090639']).toMatchObject({ name: 'Ser gouda XXL w plastrach' })
  })

  it('asks later only for what is new or has a price, and forgets what is gone', async () => {
    await shops()
    await refreshShopProducts(TODAY)
    const pictures = join(folder, 'shop-pictures')
    expect(existsSync(join(pictures, 'biedronka-3.webp'))).toBe(true)
    const site = await shops({
      [biedronkaPart('owoce')]: biedronkaTiles({ id: '4', name: 'Kiwi', pack: '1szt.' }),
      [biedronkaPageOf('4')]: biedronkaPage('Biedronka'),
      [biedronkaPhoto('4')]: await drawn(),
      [biedronkaPart('nabial')]: biedronkaTiles({ id: '2', name: 'Mleczna Dolina Mleko 3,2% 1 l', pack: '1l' }),
      [LIDL_MAP]: lidlMap('11000001', '11000002'),
      [DINO]: dinoWeek('2026-12-24', '2026-12-30', SAUSAGE)
    })
    expect(await refreshShopProducts('2026-12-28')).toEqual({ products: 7, read: 4, pictures: 1, missed: [] })
    expect(site.asked.filter((url) => url.endsWith('.html'))).toEqual([biedronkaPageOf('4')])
    expect(shopProducts().byKey.get('biedronka-2')).toMatchObject({ name: 'Mleko 3,2% 1 l', brand: 'Mleczna Dolina', amount: 1000, readOn: TODAY })
    expect(shopProducts().byKey.get('lidl-11000001')).toMatchObject({ readOn: '2026-12-28' })
    expect(shopProducts().byKey.has('biedronka-3')).toBe(false)
    expect(existsSync(join(pictures, 'biedronka-3.webp'))).toBe(false)
    expect(existsSync(join(pictures, 'biedronka-4.webp'))).toBe(true)
    // Dino names only what is on offer: what it named last week is still sold, until it has not been seen for long.
    expect(shopProducts().byKey.get('dino-21')).toMatchObject({ priceGr: 549, readOn: TODAY })
    expect(shopProducts().byKey.get('dino-22')).toMatchObject({ readOn: '2026-12-28' })
    await shops({ [DINO]: dinoWeek('2027-03-25', '2027-03-31', SAUSAGE) })
    await refreshShopProducts('2027-03-29')
    expect([...shopProducts().byKey.keys()].filter((key) => key.startsWith('dino'))).toEqual(['dino-22'])
  })

  it('reads once more what it read before it cared for the ingredients', async () => {
    await shops()
    await refreshShopProducts(TODAY)
    const { asOf, busyUntil, products } = shopProducts()
    writeShopProducts({ asOf, busyUntil, products: products.map(({ ingredients, ...rest }) => (rest.id === '1' ? (rest as typeof products[number]) : { ...rest, ingredients })) })
    const site = await shops()
    await refreshShopProducts('2026-12-22')
    expect(site.asked.filter((url) => url.endsWith('.html'))).toEqual([biedronkaPageOf('1')])
    expect(shopProducts().byKey.get('biedronka-1')).toMatchObject({ ingredients: expect.stringContaining('olej') as string, readOn: '2026-12-22' })
  })

  it('goes on from where it was stopped, and leaves a shop that does not answer as it was', async () => {
    const down = Object.fromEntries(['1', '2', '3'].map((id) => [biedronkaPageOf(id), () => new Response('', { status: 500 })]))
    await shops(down)
    // Two of the five do not come, but not five in a row.
    expect(await refreshShopProducts(TODAY)).toMatchObject({ products: 4, missed: [] })
    writeShopProducts({ ...shopProducts(), asOf: '2026-12-14' })
    const site = await shops({ [BIEDRONKA_MAP]: () => new Response('', { status: 500 }) })
    expect(await refreshShopProducts(TODAY)).toMatchObject({ products: 4, read: 2, missed: ['Biedronka'] })
    expect(shopProducts().asOf).toBe('2026-12-14')
    // Read today already.
    expect(site.asked).not.toContain(lidlPageOf('11000001'))
  })

  it('takes the food for small children as such, whatever its name says', async () => {
    await shops({ [biedronkaPart('dla-dzieci/jedzenie-dla-dzieci')]: biedronkaTiles({ id: '8', name: 'Sadek Mus jabłko banan 100 g', pack: '0.1kg' }), [biedronkaPageOf('8')]: biedronkaPage('Sadek') })
    await refreshShopProducts(TODAY)
    expect(shopProducts().byKey.get('biedronka-8')).toMatchObject({ name: 'Mus jabłko banan 100 g', brand: 'Sadek', category: null, aisle: 'other', amount: 100, forChildren: true })
    expect(shopProducts().byKey.get('biedronka-1')).not.toHaveProperty('forChildren')
  })

  it('does not believe a list that has far less than before', async () => {
    await shops()
    await refreshShopProducts(TODAY)
    await shops({ [biedronkaPart('nabial')]: '<html>', [biedronkaPart('owoce')]: '<html>' })
    expect(await refreshShopProducts('2026-12-28')).toMatchObject({ products: 7, missed: ['Biedronka'] })
  })
})

describe('the products of Biedronka that no part of its shop lists', () => {
  const [CHOCOLATE, SPONGE, CLOTHS, MOUSSE, ELSEWHERE, PORRIDGE, GONE, ODD] = ['0000000005', '0000000006', '0000000007', '0000000008', '0000000009', '0000000011', '0000000012', '0000000013']
  const tilePhoto = (id: string) => `${biedronkaLargePhoto(id)}?sw=370&sh=370&sm=fit`

  /**
   * The map names more than the parts do: chocolate; a sponge; cloths a part without food lists; a
   * mousse on the shelf for small children, which a part lists as well; an address that leads to
   * another product now; porridge for small children; a page that is gone; and one that is no page
   * of a product at all.
   */
  async function withMap(more: Parameters<typeof leafletSites>[0] = {}, products = [CHOCOLATE, SPONGE, CLOTHS, MOUSSE, ELSEWHERE, PORRIDGE, GONE, ODD]) {
    const picture = await drawn()
    return shops({
      [BIEDRONKA_MAP]: biedronkaMap(BIEDRONKA_PARTS, products),
      [biedronkaPart('dla-domu')]: biedronkaTiles({ id: CLOTHS, name: 'Ściereczki uniwersalne 3 szt.' }),
      [biedronkaPart('dla-dzieci/jedzenie-dla-dzieci')]: biedronkaTiles({ id: MOUSSE, name: 'Sadek Mus jabłko banan 100 g', pack: '0.1kg' }),
      [biedronkaPageOf(CHOCOLATE)]: biedronkaProductPage(CHOCOLATE, 'Magnetic Czekolada mleczna z orzechami', { brand: 'Magnetic', trail: ['artykuly-spozywcze', 'artykuly-spozywcze/slodycze'], table: biedronkaTable(ROLLS), ingredients: 'cukier, <strong>mleko</strong> w proszku, orzechy laskowe 15 %' }),
      [biedronkaPageOf(SPONGE)]: biedronkaProductPage(SPONGE, 'Gąbki kuchenne 5 szt.', { trail: ['drogeria', 'drogeria/srodki-czystosci'], size: '5szt.' }),
      [biedronkaPageOf(MOUSSE)]: biedronkaPage('Sadek'),
      [biedronkaPageOf(ELSEWHERE)]: biedronkaProductPage(ELSEWHERE, 'Ser żółty w plastrach 150 g', { sku: '0000000010', trail: ['nabial', 'nabial/sery'] }),
      [biedronkaPageOf(PORRIDGE)]: biedronkaProductPage(PORRIDGE, 'Kaszka ryżowa jabłkowa', { trail: ['dla-dzieci', 'dla-dzieci/jedzenie-dla-dzieci', 'dla-dzieci/jedzenie-dla-dzieci/kaszki'], size: '0.18kg' }),
      [biedronkaPageOf(ODD)]: '<html>',
      [biedronkaPhoto(MOUSSE)]: picture,
      ...Object.fromEntries([CHOCOLATE, PORRIDGE].map((id) => [tilePhoto(id), picture])),
      ...more
    })
  }
  const notFood = () => shopProducts().notFood?.map(({ id, readOn }) => `${id} ${readOn}`)

  it('are read from their own pages, where these say they are food', async () => {
    const site = await withMap()
    expect(await refreshShopProducts(TODAY)).toEqual({ products: 10, read: 15, pictures: 10, missed: [] })
    const nothing = { barcode: null, priceGr: null, per100: null, ingredients: null, loose: false }
    const of = (id: string) => {
      const { chain: _, id: __, readOn: ___, picture: ____, ...rest } = shopProducts().byKey.get(`biedronka-${id}`)!
      return rest
    }
    // Its size is the one under its name, not that of a product it recommends.
    expect(of(CHOCOLATE)).toEqual({ ...nothing, name: 'Czekolada mleczna z orzechami', brand: 'Magnetic', url: biedronkaPageOf(CHOCOLATE), photo: tilePhoto(CHOCOLATE), category: 'sweets', aisle: 'sweets', amount: 100, unit: 'g', per100: ROLLS_PER_100, ingredients: 'cukier, mleko w proszku, orzechy laskowe 15 %' })
    expect(of(MOUSSE)).toMatchObject({ name: 'Mus jabłko banan 100 g', brand: 'Sadek', photo: biedronkaPhoto(MOUSSE), category: null, aisle: 'other', amount: 100, forChildren: true })
    expect(of(PORRIDGE)).toEqual({ ...nothing, name: 'Kaszka ryżowa jabłkowa', brand: null, url: biedronkaPageOf(PORRIDGE), photo: tilePhoto(PORRIDGE), category: null, aisle: 'other', amount: 180, unit: 'g', forChildren: true })
    // What a part without food lists is not asked for, nor what a part of food has already.
    const pages = site.asked.filter((url) => url.endsWith('.html') && url.includes('-00000'))
    expect(pages).toEqual([MOUSSE, CHOCOLATE, SPONGE, ELSEWHERE, PORRIDGE, GONE, ODD].map(biedronkaPageOf))
    // Not the one that is no page of a product: that may be the site changing, and is asked again.
    expect(notFood()).toEqual([`${SPONGE} ${TODAY}`, `${ELSEWHERE} ${TODAY}`, `${GONE} ${TODAY}`])
  })

  it('without food are asked for again only after long, or when a part of food lists them', async () => {
    await withMap()
    await refreshShopProducts(TODAY)
    const later = { [biedronkaPart('piekarnia')]: biedronkaTiles({ id: ELSEWHERE, name: 'Chleb żytni 500 g', pack: '0.5kg' }), [biedronkaPageOf(ELSEWHERE)]: biedronkaPage('Biedronka'), [biedronkaPhoto(ELSEWHERE)]: await drawn() }
    // The page that was gone is not on the map any more.
    let site = await withMap(later, [CHOCOLATE, SPONGE, CLOTHS, MOUSSE, ELSEWHERE, PORRIDGE, ODD])
    await refreshShopProducts('2026-12-28')
    expect(site.asked.filter((url) => url.endsWith('.html'))).toEqual([ELSEWHERE, ODD].map(biedronkaPageOf))
    expect(shopProducts().byKey.get(`biedronka-${ELSEWHERE}`)).toMatchObject({ name: 'Chleb żytni 500 g', category: 'baked' })
    expect(notFood()).toEqual([`${SPONGE} ${TODAY}`])
    site = await withMap(later, [CHOCOLATE, SPONGE, CLOTHS, MOUSSE, ELSEWHERE, PORRIDGE, ODD])
    await refreshShopProducts('2027-03-29')
    expect(site.asked).toContain(biedronkaPageOf(SPONGE))
    expect(notFood()).toEqual([`${SPONGE} 2027-03-29`])
  })

})

describe('what is known of a product', () => {
  /** Biscuits of three makers, made of about the same; a drink without energy; and an entry nobody has filled in. */
  const biscuits = (code: string, name: string, brand: string, kcal: number, list: string): [ProductRow, [string, string]] => [[code, name, brand, '200 g', kcal, 6, 20, 65, 3, 24, 9, 0.8, null], [code, list]]
  const OTHERS = [
    biscuits('5900000000114', 'Herbatniki maślane', 'Zbożowe', 480, 'mąka pszenna, cukier, masło 12 %, tłuszcz palmowy, serwatka, sól, substancja spulchniająca: węglany sodu'),
    biscuits('5900000000121', 'Herbatniki maślane klasyczne', 'Kruche', 470, 'mąka pszenna, cukier, tłuszcz palmowy, masło 10 %, sól'),
    biscuits('5900000000138', 'Ciastka maślane', 'Domowe', 490, 'mąka pszenna, masło 15 %, cukier, jaja, sól')
  ]
  /** Eggs and chocolate ones, and cream of two strengths. */
  const listed = (code: string, name: string, brand: string, kcal: number, list: string): [ProductRow, [string, string]] => [[code, name, brand, null, kcal, 10, 10, 10, 0, 1, 3, 0.3, null], [code, list]]
  const ALIKE_IN_WORDS = [
    listed('5900000000169', 'Jajka L', 'Ferma', 140, 'jaja'),
    listed('5900000000176', 'Jajka M', 'Kurnik', 143, 'jaja'),
    listed('5900000000183', 'Jajka z wolnego wybiegu', 'Zagroda', 139, 'jaja'),
    listed('5900000000190', 'Jajka czekoladowe z niespodzianką', 'Słodko', 550, 'cukier, tłuszcz palmowy, mleko w proszku, kakao, emulgator'),
    listed('5900000000206', 'Jajka czekoladowe', 'Mleczne', 560, 'cukier, mleko w proszku, masło kakaowe, kakao'),
    listed('5900000000213', 'Jajka czekoladowe mleczne', 'Słodko', 545, 'cukier, tłuszcz palmowy, mleko w proszku, kakao'),
    ...([['220', 18, 184], ['237', 18, 186], ['244', 18, 182], ['251', 12, 133], ['268', 12, 135], ['275', 12, 131]] as const).map(([code, percent, kcal]) => listed(`5900000000${code}`, `Śmietana ${percent}%`, `Mleczarnia ${code}`, kcal, 'śmietanka pasteryzowana, kultury bakterii'))
  ]
  const EMPTY: ProductRow[] = [
    ['5900000000145', 'Baton zbożowy', 'Zbożowe', '40 g', 0, 0, 0, 0, null, null, null, null, null],
    ['5900000000152', 'Cola zero', 'Sad', '1 l', 0, 0, 0, 0, null, 0, 0, 0.02, null]
  ]
  beforeEach(() => replaceProductCatalog({ ...PRODUCTS, products: [...PRODUCTS.products, ...[...OTHERS, ...ALIKE_IN_WORDS].map(([row]) => row), ...EMPTY], lists: [...PRODUCTS.lists, ...[...OTHERS, ...ALIKE_IN_WORDS].map(([, list]) => list)] }))
  const known = (changes: Partial<ShopProduct> & Pick<ShopProduct, 'name'>) => {
    const product = shopProduct({ id: '1', ...changes })
    const { per100, per100From, ingredients, ingredientsFrom, score } = knownOf(keyOf(product), product)
    // A list is from the page of the product where that has one, and always says where it is from.
    expect(ingredientsFrom === null).toBe(ingredients === null)
    expect(ingredientsFrom === 'label').toBe(changes.ingredients != null)
    return { kcal: per100?.kcal ?? null, from: per100From, ingredients, basis: score?.basis ?? null }
  }
  const BARCODE = '5900000000046'
  const LIST = 'mleko pasteryzowane, kultury bakterii mlekowych'
  const per100 = { kcal: 120, proteinG: 17, fatG: 5, carbsG: 3.5, fiberG: null, sugarsG: 3.5, satFatG: 3, saltG: 0.1 }

  it('is what its page says, and only then what Open Food Facts has under its barcode', () => {
    const curd = { name: 'Twaróg półtłusty', barcode: BARCODE }
    expect(known({ ...curd, per100, ingredients: 'mleko, kultury bakterii' })).toEqual({ kcal: 120, from: 'label', ingredients: 'mleko, kultury bakterii', basis: 'counted' })
    // The list may be from there when the values are from the page.
    expect(known({ ...curd, per100 })).toEqual({ kcal: 120, from: 'label', ingredients: LIST, basis: 'counted' })
    expect(known(curd)).toEqual({ kcal: 115, from: 'barcode', ingredients: LIST, basis: 'counted' })
  })

  it('may be what the same words have there, of the same size, or the same ingredients', () => {
    const curd = { name: 'Twaróg półtłusty 250 g', brand: 'Mleczarnia Testowa', amount: 250, unit: 'g' } as const
    expect(known(curd)).toEqual({ kcal: 115, from: 'same', ingredients: LIST, basis: 'counted' })
    expect(known({ ...curd, amount: 500 }).from).not.toBe('same')
    expect(known({ ...curd, brand: 'Inna' }).from).not.toBe('same')
    expect(known({ name: 'Herbatniki sklepowe', ingredients: 'Mąka PSZENNA, cukier, tłuszcz palmowy, masło (10%), sól.' })).toMatchObject({ kcal: 470, from: 'same' })
    // Too short to tell one thing from another.
    expect(known({ name: 'Kefir', ingredients: LIST }).from).not.toBe('same')
  })

  it('is taken from the table for what is the same whoever sells it', () => {
    expect(known({ name: 'Banan', category: 'fruits', aisle: 'produce' })).toEqual({ kcal: 89, from: 'table', ingredients: null, basis: 'counted' })
    expect(known({ name: 'Mąka pszenna typ 450', category: 'grains', aisle: 'dry' })).toMatchObject({ from: 'table', basis: 'counted' })
  })

  it('is an estimate from products like it, and says so, or nothing', () => {
    const like = known({ name: 'Ciastka maślane kruche', category: 'sweets', ingredients: 'mąka pszenna, cukier, masło, tłuszcz palmowy, jaja, sól' })
    expect(like).toMatchObject({ from: 'alike', basis: 'estimated' })
    expect(like.kcal).toBeGreaterThanOrEqual(470)
    expect(like.kcal).toBeLessThanOrEqual(490)
    const nothing = { kcal: null, from: null, ingredients: null, basis: null }
    expect(known({ name: 'Sernik' })).toEqual(nothing)
    // By its name alone, but not where the names are those of other things.
    expect(known({ name: 'Herbatniki maślane', category: 'sweets' })).toMatchObject({ from: 'alike', ingredients: null })
    expect(known({ name: 'Herbatniki maślane', category: 'spices' })).toEqual(nothing)
    expect(known({ name: 'Kawa mielona', category: 'beverages' })).toEqual(nothing)
  })

  it('is not that of one plain thing for what is made of more, nor that of another percentage', () => {
    const kcal = (name: string, category: ShopProduct['category']) => known({ name, category, aisle: 'other' }).kcal
    // Among the sweets eggs are of chocolate: no values are better than those of eggs.
    expect(kcal('Jajka niespodzianki', 'sweets')).toBeNull()
    expect(kcal('Jajka czekoladowe', 'sweets')).toBeGreaterThan(500)
    expect(kcal('Śmietana 12% kwaśna', 'dairy_eggs')).toBeLessThan(140)
    expect(kcal('Śmietana 18% kwaśna', 'dairy_eggs')).toBeGreaterThan(180)
  })

  it('is not an entry nobody has filled in, unless a drink really has nothing', () => {
    expect(known({ name: 'Baton zbożowy', category: 'sweets', barcode: '5900000000145' }).kcal).not.toBe(0)
    expect(known({ name: 'Cola zero', category: 'beverages', barcode: '5900000000152' })).toEqual({ kcal: 0, from: 'barcode', ingredients: null, basis: null })
  })

  it('of food for small children is what its label or its barcode says, but neither a guess nor scored', () => {
    expect(known({ name: 'Twaróg półtłusty', barcode: BARCODE, per100, forChildren: true })).toEqual({ kcal: 120, from: 'label', ingredients: LIST, basis: null })
    expect(known({ name: 'Twaróg półtłusty', barcode: BARCODE, forChildren: true })).toEqual({ kcal: 115, from: 'barcode', ingredients: LIST, basis: null })
    // Biscuits like those for grown-ups.
    expect(known({ name: 'Herbatniki maślane', category: 'sweets', forChildren: true })).toEqual({ kcal: null, from: null, ingredients: null, basis: null })
  })

  it('is worked out again when the shop says something else', () => {
    expect(known({ name: 'Twaróg', barcode: BARCODE }).kcal).toBe(115)
    expect(known({ name: 'Twaróg', barcode: BARCODE, per100 }).kcal).toBe(120)
  })
})

describe('the products', () => {
  const milk = shopProduct({ chain: 'Biedronka', id: '0000000001', name: 'Mleko testowe 1 l', brand: 'Mleczna Dolina', category: 'dairy_eggs', aisle: 'dairy', amount: 1000, unit: 'ml', per100: { kcal: 60, proteinG: 3, fatG: 3.2, carbsG: 4.7, fiberG: null, sugarsG: 4.7, satFatG: 2, saltG: 0.1 } })
  const butter = shopProduct({ id: '11000001', name: 'Masło ekstra', brand: 'PILOS', category: 'dairy_eggs', aisle: 'dairy', barcode: '5900000000015', priceGr: 499, picture: null })
  const load = (...products: (typeof milk)[]) => writeShopProducts({ asOf: TODAY, busyUntil: null, products })

  it('are the same for everybody with a session, and are sent again only when they have changed', async () => {
    expect((await as(null).get('/api/v1/shop-products')).status).toBe(401)
    const person = await createPerson()
    expect(await (await as(person).get('/api/v1/shop-products')).json()).toEqual({ items: [], asOf: null })

    // The file of an earlier version does not say whether there are ingredients.
    const { ingredients: _, ...older } = butter
    load(milk, older as typeof butter)
    const answer = await as(person).get('/api/v1/shop-products')
    const { items, asOf } = (await answer.json()) as ShopProductList
    expect(asOf).toBe(TODAY)
    expect(items).toEqual([
      { id: 'biedronka-0000000001', chain: 'Biedronka', name: 'Mleko testowe 1 l', brand: 'Mleczna Dolina', url: milk.url, category: 'dairy_eggs', aisle: 'dairy', amount: 1000, unit: 'ml', loose: false, barcode: null, priceGr: null, readOn: '2026-12-20', hasPicture: true, foodId: shopFoodId(milk.id), liquid: true, per100: milk.per100, per100From: 'label', ingredients: null, ingredientsFrom: null, score: expect.objectContaining({ basis: 'counted' }) as FoodScore },
      // Its values and its size come from the copy of Open Food Facts, by the barcode.
      { id: 'lidl-11000001', chain: 'Lidl', name: 'Masło ekstra', brand: 'PILOS', url: butter.url, category: 'dairy_eggs', aisle: 'dairy', amount: 200, unit: 'g', loose: false, barcode: '5900000000015', priceGr: 499, readOn: '2026-12-20', hasPicture: false, foodId: null, liquid: false, per100: { kcal: 748, proteinG: 0.7, fatG: 82, carbsG: 0.8, fiberG: null, sugarsG: 0.8, satFatG: 54, saltG: 0.02 }, per100From: 'barcode', ingredients: null, ingredientsFrom: null, score: expect.objectContaining({ basis: 'counted' }) as FoodScore }
    ])
    expect(items.map(({ score }) => score!.value > 30)).toEqual([true, false])
    const same = { 'If-None-Match': answer.headers.get('ETag')! }
    expect((await as(person).get('/api/v1/shop-products', same)).status).toBe(304)
    await new Promise((resolve) => setTimeout(resolve, 5))
    load(milk)
    expect((await as(person).get('/api/v1/shop-products', same)).status).toBe(200)
  })

  it('are squeezed on the way, and still sent again only when they have changed', async () => {
    const person = await createPerson()
    load(milk, butter)
    const squeezed = { 'Accept-Encoding': 'gzip' }
    const answer = await as(person).get('/api/v1/shop-products', squeezed)
    expect(answer.headers.get('Content-Encoding')).toBe('gzip')
    expect((JSON.parse(gunzipSync(Buffer.from(await answer.arrayBuffer())).toString()) as ShopProductList).items).toHaveLength(2)
    expect((await as(person).get('/api/v1/shop-products', { ...squeezed, 'If-None-Match': answer.headers.get('ETag')! })).status).toBe(304)
  })

  it('for small children are not food everybody finds, and have no score', async () => {
    const person = await createPerson()
    load(milk, { ...milk, id: '0000000002', name: 'Mus jabłko banan 100 g', category: null, aisle: 'other', amount: 100, unit: 'g', forChildren: true })
    expect(await db.transaction((tx) => seedShopFoods(tx))).toBe(1)
    const { items } = (await (await as(person).get('/api/v1/shop-products')).json()) as ShopProductList
    expect(items.map(({ foodId, per100From, score }) => [foodId, per100From, score === null])).toEqual([[shopFoodId(milk.id), 'label', false], [null, 'label', true]])
  })

  it('show their photographs', async () => {
    const person = await createPerson()
    load(milk, butter)
    writePicture(milk, Buffer.from('webp'))
    const picture = await as(person).get('/api/v1/shop-products/biedronka-0000000001/picture')
    expect([picture.status, picture.headers.get('Content-Type'), await picture.text()]).toEqual([200, 'image/webp', 'webp'])
    expect((await as(null).get('/api/v1/shop-products/biedronka-0000000001/picture')).status).toBe(401)
    for (const id of ['lidl-11000001', 'lidl-99']) expect((await as(person).get(`/api/v1/shop-products/${id}/picture`)).status).toBe(404)
    expect((await as(person).get(`/api/v1/shop-products/${encodeURIComponent('../shop-products')}/picture`)).status).toBe(422)
  })

  it('lend their prices to the shopping list of a person who goes to that chain', async () => {
    replaceShopCatalog(SHOPS)
    try {
      const person = await createPerson()
      load(milk, butter, { ...butter, id: '11000002', readOn: '2026-05-01' })
      const prices = async () => ((await (await as(person).get(`/api/v1/prices?date=${TODAY}`)).json()) as { items: Price[] }).items.filter(({ source }) => source === 'site')
      expect(await prices()).toEqual([])
      await as(person).put(`/api/v1/shops/${newId()}`, { sourceId: 'node/1' })
      expect(await prices()).toEqual([{ id: 'site:lidl-11000001', chain: 'Lidl', name: 'Masło ekstra (PILOS)', foodId: null, priceGr: 499, amount: null, unit: null, loose: false, source: 'site', seenOn: '2026-12-20', shopId: null }])
    } finally {
      replaceShopCatalog(null)
    }
  })

  it('with values are food everybody finds, loaded again without a second row, and are what an offer of that name is about', async () => {
    const seed = (...products: (typeof milk)[]) => {
      load(...products)
      return db.transaction((tx) => seedShopFoods(tx))
    }
    expect(await db.transaction((tx) => seedShopFoods(tx))).toBe(0)
    // Those of Lidl are found by their barcodes instead.
    expect(await seed(milk, butter)).toBe(1)
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(await seed({ ...milk, per100: { ...milk.per100!, kcal: 61 } })).toBe(1)
    const person = await createPerson()
    const found = (await (await as(person).get(`/api/v1/foods?q=${encodeURIComponent('mleko testowe')}`)).json()) as { items: Food[] }
    expect(found.items[0]).toMatchObject({ id: shopFoodId(milk.id), brand: 'Mleczna Dolina', kcal: 61, source: 'custom', custom: false })

    replaceLeafletSites(leafletSites({}))
    const offer = { chain: 'Biedronka', product: 'mleko', category: 'dairy_eggs', amount: 1000, unit: 'ml', priceGr: 299, regularPriceGr: null, condition: null, validFrom: '2026-12-20', validTo: '2026-12-23' }
    const [same, other] = [newId(), newId()]
    await as(person).put('/api/v1/offers', { items: [{ id: same, offer: { ...offer, name: 'Mleko testowe Mleczna Dolina, 1 l' } }, { id: other, offer: { ...offer, name: 'Mleko bez laktozy Mleczna Dolina, 1 l' } }] })
    await db.insert(leafletSettings).values({ userId: person.id, on: true, everyDays: 2, chains: ['Biedronka'] })
    await loadSites(person.id, ['Biedronka'], TODAY, () => new Date('2026-12-21T10:00:00Z'))
    const { items } = (await (await as(person).get(`/api/v1/offers?date=${TODAY}`)).json()) as { items: Offer[] }
    expect(items.find(({ id }) => id === same)?.matched).toMatchObject({ foodId: shopFoodId(milk.id), by: 'chain', per100: { kcal: 61 } })
    expect(items.find(({ id }) => id === other)?.matched).toBeNull()
  })
})
