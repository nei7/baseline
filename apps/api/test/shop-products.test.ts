/** What the shops of Biedronka, Lidl and Dino sell: read from stand-ins for their sites, kept in a folder, and given to the app. */
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { type Food, type FoodScore, type Offer, type Price, type ShopProductList, ShopProductQuerySchema, type SimilarProductList, newId, normaliseText } from '@baseline/shared'
import { and, eq, isNull } from 'drizzle-orm'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/db/client'
import { foods, leafletSettings, offers } from '../src/db/schema'
import { replaceSites } from '../src/http/asking'
import { loadSites } from '../src/leaflets/service'
import { replaceOpenFoodFacts } from '../src/nutrition/open-food-facts'
import { type ProductRow, pictureAddress, replaceProductCatalog } from '../src/nutrition/product-catalog'
import { SHOP_SOURCE, shopFoodId } from '../src/nutrition/shop-foods'
import type { ShopProduct } from '../src/products/facts'
import { useDataFolder, writePicture } from '../src/products/folder'
import { listedAtGlovo } from '../src/products/glovo'
import { workedOut } from '../src/products/known'
import { refreshShopProducts as lookAtShops } from '../src/products/refresh'
import { listShopProducts } from '../src/products/service'
import { apart, spoken, valuesOf } from '../src/products/sites'
import { sourcesDue } from '../src/products/weekly'
import { workOut } from '../src/products/worked'
import { replaceShopCatalog } from '../src/shops/catalog'
import { as, createPerson } from './helpers'
import { BIEDRONKA_FOOD, BIEDRONKA_MAP, BIEDRONKA_NOT_FOOD, BIEDRONKA_NO_PHOTO, DINO, DINO_MAP, GLOVO, GLOVO_SEARCH, type GlovoTile, LIDL_FOOD, LIDL_LISTS, LIDL_MAP, biedronkaLargePhoto, biedronkaMap, biedronkaPage, biedronkaPageOf, biedronkaPart, biedronkaPhoto, biedronkaProductPage, biedronkaTable, biedronkaTiles, dinoList, dinoMap, dinoPageOf, dinoPhoto, dinoProductPage, glovoFound, glovoFront, glovoPage, glovoPageOf, glovoPhoto, glovoSearchFor, glovoTurnedAway, leafletSites, lidlCard, lidlCardPhoto, lidlKind, lidlLinks, lidlMap, lidlPageOf, lidlPart, lidlPhoto, lidlProduct, lidlProductPage } from './setup/leaflets'
import { openFoodFacts } from './setup/open-food-facts'
import { PRODUCTS } from './setup/products'
import { type Kept, NOBODY, emptyShelf, putShelf, shelfNow, shopProduct, stock } from './setup/shop-products'
import { SHOPS } from './setup/shops'

const TODAY = '2026-12-21'
const ROLLS: [string, string][] = [['Wartość energetyczna kcal', '441 kcal'], ['Zawartość tłuszczów (ogólnie)', '15 g'], ['Kwasy tłuszczowe nasycone', '1.6 g'], ['Zawartość węglowodanów', '63 g'], ['Cukry', '5,3 g'], ['Zawartość błonnika', '3.8 g'], ['Zawartość białek', '12 g'], ['Zawartość soli', '1.5 g']]
const ROLLS_PER_100 = { kcal: 441, fatG: 15, satFatG: 1.6, carbsG: 63, sugarsG: 5.3, fiberG: 3.8, proteinG: 12, saltG: 1.5 }

let folder: string
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'shop-products-'))
  useDataFolder(folder)
  await emptyShelf()
  replaceProductCatalog(PRODUCTS)
  replaceOpenFoodFacts({ contact: null, fetch: () => Promise.reject(new Error('there is no Open Food Facts here')) })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(async () => {
  useDataFolder(null)
  replaceProductCatalog(null)
  replaceSites(null)
  replaceOpenFoodFacts(null)
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
  await emptyShelf()
})

/** What is kept of the shops, as the last look at them left it. */
let kept: Kept
const shopProducts = () => kept
async function refreshShopProducts(...asked: Parameters<typeof lookAtShops>) {
  const done = await lookAtShops(...asked)
  kept = await shelfNow()
  return done
}
/** As the app is given them. */
async function allShown() {
  await workOut()
  return (await listShopProducts(NOBODY, ShopProductQuerySchema.parse({ date: TODAY, order: 'name', limit: '100' }))).items
}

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

/** What Glovo has of Biedronka: the rolls, with a price and a barcode the shop itself does not give, and more where a test says so. */
const SNACKS = 'przekaski-sc.1/slone-przekaski-c.2'
const ROLLS_AT_GLOVO = { id: '4600000000000000001', name: '7 Days Bake Rolls Pizza 150 g', price: 7.99, eans: '05900000000107' }
/** What its rolls go by here: made of the name and the size, for its own numbers are others in each of its shops. */
const ROLLS_NUMBER = '9008615178191172'
const glovo = (...tiles: GlovoTile[]) => ({ [GLOVO]: glovoFront(SNACKS), [glovoPageOf(SNACKS)]: glovoPage(SNACKS, 'krakersy-s.3', ROLLS_AT_GLOVO, ...tiles) })

/** The three shops: rolls, milk and bananas in one, butter and carrots in another, curd and sausage on offer in the third, whose map names them as well, and what is not wanted. */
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
    [DINO_MAP]: dinoMap(23, 22, 21),
    [dinoPageOf(21)]: dinoProductPage(21, CURD.name, { shelf: ['Nabiał', 'Sery białe'], codes: ['5900000000046'], price: '3.99', oldPrice: '5.49' }),
    [dinoPageOf(22)]: dinoProductPage(22, SAUSAGE.name, { shelf: ['Mięso i wędliny', 'Kiełbasy'], codes: ['270604'], price: '19.99', unit: 'Kilogramy' }),
    ...Object.fromEntries([21, 22].map((id) => [dinoPhoto(id), picture])),
    ...glovo(),
    ...more
  })
  replaceSites(site)
  return site
}

describe('a look at the shops', () => {
  it('finds the food, with what each of them says of it', async () => {
    const site = await shops()
    expect(await refreshShopProducts(TODAY)).toEqual({ products: 7, read: 9, pictures: 7, missed: [] })
    expect(shopProducts()).toMatchObject({ asOf: TODAY, glovoAsOf: TODAY })
    const found = Object.fromEntries(shopProducts().products.map(({ chain, id, url: _, photo: __, picture: ___, readOn: ____, prices: _____, ...rest }) => [`${chain} ${id}`, rest]))
    const nothing = { barcode: null, priceGr: null, per100: null, ingredients: null }
    expect(found).toEqual({
      // The brand stands apart, and the smaller part of the shop says more than the larger one. The price and the barcode are from Glovo.
      'Biedronka 1': { ...nothing, barcode: '5900000000107', priceGr: 799, glovo: { id: ROLLS_NUMBER, pricedOn: TODAY }, name: 'Bake Rolls Pizza 150 g', brand: '7 days', category: 'snacks', aisle: 'sweets', amount: 150, unit: 'g', loose: false, per100: ROLLS_PER_100, ingredients: 'mąka pszenna (72 %), olej słonecznikowy, sól, drożdże' },
      'Biedronka 2': { ...nothing, name: 'Mleko 3,2% (6 x 1 l) 6 l', brand: 'Mleczna Dolina', category: 'dairy_eggs', aisle: 'dairy', amount: 6000, unit: 'ml', loose: false },
      'Biedronka 3': { ...nothing, name: 'Banan', brand: null, category: 'fruits', aisle: 'produce', amount: 1300, unit: 'g', loose: true },
      // What it costs without the offer.
      'Lidl 11000001': { ...nothing, name: 'Masło ekstra', brand: 'Pilos', category: 'dairy_eggs', aisle: 'dairy', amount: 200, unit: 'g', loose: false, barcode: '5900000000015', priceGr: 499 },
      // The barcode was one of the shop's own scales.
      'Lidl 11000002': { ...nothing, name: 'Polska marchew, luzem', brand: null, category: 'vegetables', aisle: 'produce', amount: 1000, unit: 'g', loose: true, priceGr: 399, priceTo: '2026-12-23' },
      // On offer now, and what it costs otherwise is known. The brand stands somewhere in the name.
      'Dino 21': { ...nothing, name: 'Twaróg półtłusty 250g', brand: null, category: 'dairy_eggs', aisle: 'dairy', amount: 250, unit: 'g', loose: false, barcode: '5900000000046', priceGr: 549 },
      'Dino 22': { ...nothing, name: 'Kiełbasa biała parzona', brand: null, category: 'sausages', aisle: 'meat', amount: 1000, unit: 'g', loose: true, priceGr: 1999 }
    })
    // Only the parts that say more than the one above them, those without food only for what they list, no drills, no food for cats, no wine and nothing for windows.
    const asked = (chain: string) => site.asked.filter((url) => url.startsWith(chain) && !url.includes('/dw/') && !url.includes('/assets/'))
    expect(asked('https://zakupy.biedronka.pl')).toEqual([BIEDRONKA_MAP, ...[...BIEDRONKA_FOOD, 'artykuly-spozywcze/slone-przekaski', 'artykuly-spozywcze/slodycze', 'mrozone/lody', ...BIEDRONKA_NOT_FOOD].map(biedronkaPart), ...['1', '2', '3'].map(biedronkaPageOf)])
    expect(asked('https://www.lidl.pl')).toEqual([LIDL_MAP, ...LIDL_LISTS, ...['11000001', '11000002', '11000003', '11000004'].map(lidlPageOf)])
    expect(asked('https://marketdino.pl')).toEqual([DINO, DINO_MAP, dinoPageOf(21), dinoPageOf(22)])
  })

  it('goes on where photographs are not there, and asks for none where the shop has only a drawing', async () => {
    const gone = Array.from({ length: 8 }, (_, at) => String(31 + at))
    // Before the others, and more in a row than a shop may leave without an answer. One sends a page instead.
    const site = await shops({
      [biedronkaPart('artykuly-spozywcze')]: biedronkaTiles(...gone.map((id) => ({ id, name: `Kasza ${id}`, photo: id === '34' ? BIEDRONKA_NO_PHOTO : undefined })), { id: '1', name: '7 Days Bake Rolls Pizza 150 g', pack: '0.15kg' }),
      ...Object.fromEntries(gone.map((id) => [biedronkaPageOf(id), biedronkaPage('Biedronka')])),
      [biedronkaPhoto('33')]: '<html>'
    })
    expect(await refreshShopProducts(TODAY)).toMatchObject({ pictures: 7, missed: [] })
    const pictures = (ids: string[]) => ids.map((id) => shopProducts().byKey.get(`biedronka-${id}`)!.picture)
    expect(pictures(gone)).toEqual(gone.map(() => null))
    expect(pictures(['1', '2', '3'])).toEqual(['1', '2', '3'].map(biedronkaPhoto))
    expect(site.asked).not.toContain(BIEDRONKA_NO_PHOTO)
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
    const photos = {
      // Of the kind with bacon, so of no other, whatever is said of it.
      '11000005002-front': 'Pierogi z łososiem i twarogiem',
      '11000005-close': 'Pierogi z łososiem na ciemnym tle',
      '11000005-green': 'Zielone pierogi z łososiem i szpinakiem, 350 g'
    }
    const pages = (shown: typeof kinds, said: Record<string, string> = photos) => ({
      [LIDL_MAP]: lidlMap('11000001', '11000005', '11000006'),
      [lidlPageOf('11000005')]: lidlProductPage(pierogi, ['5900000000305', '5900000000312', '5900000000336'], { kinds: shown, photos: said }),
      // The page shows its only kind first.
      [lidlPageOf('11000006')]: lidlProductPage(cola, ['5900000000329'], { kinds: [lidlKind(cola, '001', 'regularny', { ean: '5900000000329', own: true })], selected: '11000006001' }),
      ...Object.fromEntries(['11000005', '11000005002-front', '11000005-green', '11000006'].map((photo) => [lidlPhoto(photo), picture]))
    })
    await shops(pages(kinds))
    expect(await refreshShopProducts(TODAY)).toMatchObject({ missed: [] })
    const lidl = () => Object.fromEntries(shopProducts().products.flatMap(({ chain, id, name, brand, url, photo, amount, unit, priceGr, barcode, kindOf }) => (chain === 'Lidl' ? [[id, { name, brand, url, photo, amount, unit, priceGr, barcode, kindOf }]] : [])))
    const salmon = { brand: 'Deluxe', amount: 350, unit: 'g', priceGr: 899, kindOf: '11000005' }
    expect(lidl()).toEqual({
      '11000001': expect.objectContaining({ name: 'Masło ekstra' }) as object,
      // It stands for all its kinds, so their barcodes are not its own.
      '11000005': { ...salmon, name: 'Pierogi z łososiem', url: lidlPageOf('11000005'), photo: lidlPhoto('11000005'), barcode: null, kindOf: undefined },
      // A kind without a photograph of its own has one of the page only when that is said to show just this kind.
      '11000005001': { ...salmon, name: 'Pierogi z łososiem, łosoś i twaróg', url: lidlPageOf('11000005001'), photo: null, barcode: '5900000000305' },
      '11000005002': { ...salmon, name: 'Pierogi z łososiem, łosoś i boczek', url: lidlPageOf('11000005002'), photo: lidlPhoto('11000005002-front'), barcode: '5900000000312', priceGr: 949 },
      '11000005003': { ...salmon, name: 'Pierogi z łososiem, łosoś i szpinak', url: lidlPageOf('11000005003'), photo: lidlPhoto('11000005-green'), barcode: '5900000000336' },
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
    // A photograph that is said to be of another kind after all is not kept for the first one.
    const green = join(folder, 'shop-pictures', 'lidl-11000005003.webp')
    expect(existsSync(green)).toBe(true)
    await shops(pages([kinds[0]!, kinds[2]!], { '11000005-green': 'Pierogi z łososiem i twarogiem' }))
    expect(await refreshShopProducts('2027-01-11')).toMatchObject({ missed: [] })
    expect(['11000005001', '11000005003'].map((id) => shopProducts().byKey.get(`lidl-${id}`)!.picture)).toEqual([lidlPhoto('11000005-green'), null])
    expect(existsSync(green)).toBe(false)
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

  it('does not tell the kinds of bread by what is said of their photographs, as that is only what they look like', async () => {
    const [bread, crisps] = [['11000011', 'Piekarnia/Bułki'], ['11000012', 'Słodycze i przekąski/Chipsy']].map(([id, category]) => lidlProduct(id!, 'Rogalik', { category }))
    const page = (product: typeof bread) => lidlProductPage(product!, [], { kinds: [lidlKind(product!, '001', 'z makiem'), lidlKind(product!, '002', 'z sezamem')], photos: { [`${product!.erpNumber}-seeds`]: 'Rogalik z makiem' } })
    await shops({ [LIDL_MAP]: lidlMap('11000011', '11000012'), [lidlPageOf('11000011')]: page(bread), [lidlPageOf('11000012')]: page(crisps) })
    await refreshShopProducts(TODAY)
    expect(['11000011001', '11000011002', '11000012001', '11000012002'].map((id) => shopProducts().byKey.get(`lidl-${id}`)!.photo)).toEqual([null, null, lidlPhoto('11000012-seeds'), null])
  })

  it('does not take the photograph of one product for that of another, where a page of a brand of Lidl shows it with both', async () => {
    const vegan = 'https://www.lidl.pl/c/produkty-roslinne/s10033872'
    const salads = (...captions: string[]) => ({
      [vegan]: ([[10063022, 'Sałatka z kaszy bulgur', 'z żurawiną'], [10063023, 'Sałatka z soczewicy', 'z kuskusem']] as const).map(([number, claim, under], at) => lidlCard(number, claim, under, { asset: captions.length === 1 ? 10063022 : number, caption: captions[at] ?? captions[0] })).join(''),
      ...Object.fromEntries([10063022, 10063023].map((asset) => [lidlCardPhoto(asset), picture]))
    })
    const picture = await drawn()
    const photos = () => ['010063022', '010063023'].map((id) => shopProducts().byKey.get(`lidl-${id}`)).map((product) => [product?.photo, product?.picture])
    await shops(salads('Sałatka z bulguru', 'Sałatka z soczewicy'))
    await refreshShopProducts(TODAY)
    expect(photos()).toEqual([10063022, 10063023].map((asset) => [lidlCardPhoto(asset), lidlCardPhoto(asset)]))
    // The one that was kept is gone as well.
    await shops(salads('Sałatka z bulguru'))
    await refreshShopProducts('2026-12-28')
    expect(photos()).toEqual([[lidlCardPhoto(10063022), lidlCardPhoto(10063022)], [null, null]])
    expect(['010063022', '010063023'].map((id) => existsSync(join(folder, 'shop-pictures', `lidl-${id}.webp`)))).toEqual([true, false])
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
      [DINO]: dinoWeek('2026-12-24', '2026-12-30', SAUSAGE),
      [DINO_MAP]: dinoMap(22)
    })
    expect(await refreshShopProducts('2026-12-28')).toEqual({ products: 7, read: 4, pictures: 1, missed: [] })
    expect(site.asked.filter((url) => url.endsWith('.html'))).toEqual([biedronkaPageOf('4')])
    expect(shopProducts().byKey.get('biedronka-2')).toMatchObject({ name: 'Mleko 3,2% 1 l', brand: 'Mleczna Dolina', amount: 1000, readOn: TODAY })
    expect(shopProducts().byKey.get('lidl-11000001')).toMatchObject({ readOn: '2026-12-28' })
    expect(shopProducts().byKey.has('biedronka-3')).toBe(false)
    expect(existsSync(join(pictures, 'biedronka-3.webp'))).toBe(false)
    expect(existsSync(join(pictures, 'biedronka-4.webp'))).toBe(true)
    // What Dino named last week is still sold, until it has not been seen for long.
    expect(shopProducts().byKey.get('dino-21')).toMatchObject({ priceGr: 549, readOn: TODAY })
    expect(shopProducts().byKey.get('dino-22')).toMatchObject({ readOn: '2026-12-28' })
    await shops({ [DINO]: dinoWeek('2027-03-25', '2027-03-31', SAUSAGE), [DINO_MAP]: dinoMap(22) })
    await refreshShopProducts('2027-03-29')
    expect([...shopProducts().byKey.keys()].filter((key) => key.startsWith('dino'))).toEqual(['dino-22'])
  })

  describe('at Dino', () => {
    const KEFIR = 'Kefir naturalny 400g'
    /** A leaflet with sausage, and a map with a kefir and scissors that are only shown, bread with a price, and one page that is not there. */
    const dino = async (more: Parameters<typeof leafletSites>[0] = {}) => {
      const site = await shops({
        [DINO]: dinoWeek('2026-12-17', '2026-12-23', SAUSAGE),
        [DINO_MAP]: dinoMap(22, 24, 25, 26, 27),
        [dinoPageOf(24)]: dinoProductPage(24, KEFIR, { price: null, shelf: null }),
        [dinoPageOf(25)]: dinoProductPage(25, 'Nożyczki szkolne', { price: null, shelf: null }),
        [dinoPageOf(26)]: dinoProductPage(26, 'Chleb żytni 500g', { price: '5.49', shelf: ['Pieczywo', 'Chleb zwykły piec'] }),
        ...more
      })
      return () => site.asked.splice(0).filter((url) => url.startsWith('https://marketdino.pl'))
    }
    const known = () => shopProducts().products.flatMap(({ chain, id, readOn }) => (chain === 'Dino' ? [[id, readOn]] : []))

    it('reads what the map names besides the leaflets, by the number on the page, and asks again only where there is a reason to', async () => {
      const asked = await dino()
      expect(await refreshShopProducts(TODAY)).toMatchObject({ missed: [] })
      expect(asked()).toEqual([DINO, DINO_MAP, ...[22, 24, 25, 26, 27].map(dinoPageOf)])
      expect(known()).toEqual([['22', TODAY], ['24', TODAY], ['26', TODAY]])
      // A page that only shows a product has a name and a photograph: the rest is by its name.
      expect(shopProducts().byKey.get('dino-24')).toMatchObject({ name: KEFIR, url: dinoPageOf(24), category: 'dairy_eggs', aisle: 'dairy', amount: 400, unit: 'g', barcode: null, priceGr: null })
      expect(shopProducts().byKey.get('dino-26')).toMatchObject({ category: 'baked', priceGr: 549 })

      // The bread is in the leaflet now, and is one product still. Neither the kefir nor the scissors have a price to look for. The page that was gone may be back.
      const week = '2026-12-28'
      const later = await dino({ [DINO]: dinoWeek('2026-12-24', '2026-12-30', { id: 26, name: 'Chleb żytni 500g' }), [dinoPageOf(27)]: dinoProductPage(27, 'Miód 250g') })
      await refreshShopProducts(week)
      expect(later()).toEqual([DINO, DINO_MAP, ...[26, 22, 27].map(dinoPageOf)])
      expect(known()).toEqual([['22', week], ['24', TODAY], ['26', week], ['27', week]])

      // After three months both are looked at once more.
      const last = await dino({ [DINO_MAP]: dinoMap(24, 25) })
      await refreshShopProducts('2027-03-29')
      expect(last()).toEqual([DINO, DINO_MAP, ...[22, 24, 25].map(dinoPageOf)])
    })

    it('remembers a page without food while the map does not name it, as it comes and goes', async () => {
      await dino()
      await refreshShopProducts(TODAY)
      await dino({ [DINO_MAP]: dinoMap(24) })
      await refreshShopProducts('2026-12-28')
      const asked = await dino({ [DINO_MAP]: dinoMap(24, 25) })
      await refreshShopProducts('2027-01-04')
      expect(asked()).toEqual([DINO, DINO_MAP, dinoPageOf(22)])
    })

    it('keeps what it has when the map is empty, or a page is of another make', async () => {
      await dino()
      await refreshShopProducts(TODAY)
      await dino({ [DINO_MAP]: '<urlset></urlset>' })
      expect(await refreshShopProducts('2026-12-28')).toMatchObject({ missed: ['Dino'] })
      // Not a page without food: that would be left alone for months.
      const asked = await dino({ [dinoPageOf(26)]: '<html>Nowa strona</html>' })
      expect(await refreshShopProducts('2027-01-04')).toMatchObject({ missed: [] })
      expect(known()).toEqual([['22', '2027-01-04'], ['24', TODAY], ['26', TODAY]])
      expect(asked()).toContain(dinoPageOf(26))
      expect(shopProducts().notFood).toEqual([{ chain: 'Dino', id: 'x-25', readOn: TODAY }])
    })

    it('says no price where the page gives only that of two, and tells food for children', async () => {
      await dino({
        [dinoPageOf(24)]: dinoProductPage(24, 'Czekolada 100g', { price: '3.99', oldPrice: '3.99', specialPriceConditions: 'PRZY ZAKUPIE 2 SZTUK', codes: ['5900000000053'], shelf: ['Artykuły spożywcze', 'Czekolady mleczne'] }),
        [dinoPageOf(26)]: dinoProductPage(26, 'Deser z jabłkiem 130g', { shelf: ['Artykuły spożywcze', 'Desery dla dzieci'] })
      })
      await refreshShopProducts(TODAY)
      expect(shopProducts().byKey.get('dino-24')).toMatchObject({ priceGr: null, category: 'sweets' })
      expect(shopProducts().byKey.get('dino-24')).not.toHaveProperty('forChildren')
      expect(shopProducts().byKey.get('dino-26')).toMatchObject({ forChildren: true, category: null })
    })
  })

  it('reads the further parts of a list of Lidl', async () => {
    const [butter, honey] = [lidlProduct('11000001', 'Masło ekstra'), lidlProduct('11000009', 'Miód wielokwiatowy', { category: 'Spiżarnia/Miód' })]
    const link = (id: string) => lidlLinks(`x/p${id}`)
    const site = await shops({
      [LIDL_FOOD]: lidlPart(2, butter) + link('11000001'),
      [`${LIDL_FOOD}?offset=1`]: lidlPart(2, honey) + link('11000009'),
      [lidlPageOf('11000009')]: lidlProductPage(honey)
    })
    await refreshShopProducts(TODAY)
    expect(shopProducts().byKey.get('lidl-11000009')).toMatchObject({ name: 'Miód wielokwiatowy' })
    expect(site.asked.filter((url) => url.includes('?offset'))).toEqual([`${LIDL_FOOD}?offset=1`])
  })

  it('keeps what a product cost before, and since when it costs what it does', async () => {
    const butter = (price: number, more: object = {}) => ({ [lidlPageOf('11000001')]: lidlProductPage(lidlProduct('11000001', 'Masło ekstra', { brand: 'Pilos', price: { price, endDate: undefined, ...more } })) })
    const prices = () => shopProducts().byKey.get('lidl-11000001')!.prices!.map(({ priceGr, amount, from, to }) => [priceGr, amount, from, to])
    await shops(butter(6.99))
    await refreshShopProducts(TODAY)
    expect(prices()).toEqual([[699, 200, TODAY, TODAY]])
    await shops(butter(6.99))
    await refreshShopProducts('2026-12-28')
    expect(prices()).toEqual([[699, 200, TODAY, '2026-12-28']])
    // On offer, and the page does not say what it costs otherwise.
    await shops(butter(4.99, { discount: { discountText: '-28%', showDiscount: true } }))
    await refreshShopProducts('2027-01-04')
    expect(shopProducts().byKey.get('lidl-11000001')).toMatchObject({ priceGr: null })
    expect(prices()).toEqual([[699, 200, TODAY, '2026-12-28']])
    await shops(butter(7.49))
    await refreshShopProducts('2027-01-11')
    await shops(butter(7.49, { packaging: { text: '250 g' } }))
    await refreshShopProducts('2027-01-18')
    expect(prices()).toEqual([[699, 200, TODAY, '2026-12-28'], [749, 200, '2027-01-11', '2027-01-11'], [749, 250, '2027-01-18', '2027-01-18']])
    // Two years later the first of them is forgotten.
    await shops(butter(7.49, { packaging: { text: '250 g' } }))
    await refreshShopProducts('2029-01-05')
    expect(prices()).toEqual([[749, 200, '2027-01-11', '2027-01-11'], [749, 250, '2027-01-18', '2029-01-05']])
    // Not listed for some weeks, it comes back with what it cost before.
    await shops({ [LIDL_MAP]: lidlMap('11000002', '11000003', '11000004') })
    await refreshShopProducts('2029-01-12')
    expect(shopProducts().byKey.has('lidl-11000001')).toBe(false)
    await shops({ [LIDL_MAP]: lidlMap('11000002', '11000003', '11000004') })
    await refreshShopProducts('2029-01-19')
    await shops(butter(8.49, { packaging: { text: '250 g' } }))
    await refreshShopProducts('2029-01-26')
    expect(prices()).toEqual([[749, 250, '2027-01-18', '2029-01-05'], [849, 250, '2029-01-26', '2029-01-26']])
    expect(shopProducts().past).toEqual({})
  })

  it('takes a price for which Lidl names the days as one for those days only', async () => {
    const butter = (startDate?: string, endDate?: string) => ({ [lidlPageOf('11000001')]: lidlProductPage(lidlProduct('11000001', 'Masło ekstra', { brand: 'Pilos', price: { price: 4.99, startDate, endDate } })) })
    const now = () => shopProducts().byKey.get('lidl-11000001')!
    await shops(butter('2026-12-20T23:00:00Z', '2026-12-23T22:59:59Z'))
    await refreshShopProducts(TODAY)
    expect(now()).toMatchObject({ priceGr: 499, priceFrom: '2026-12-21', priceTo: '2026-12-23' })
    // The same again next week is another offer, and without days it is what it costs.
    await shops(butter('2026-12-27T23:00:00Z', '2026-12-30T22:59:59Z'))
    await refreshShopProducts('2026-12-28')
    await shops(butter())
    await refreshShopProducts('2027-01-04')
    expect(now().priceTo).toBeUndefined()
    const price = { priceGr: 499, amount: 200, unit: 'g' }
    expect(now().prices).toEqual([{ ...price, from: '2026-12-21', to: '2026-12-23', onOffer: true }, { ...price, from: '2026-12-28', to: '2026-12-30', onOffer: true }, { ...price, from: '2027-01-04', to: '2027-01-04' }])
  })

  it('goes on from where it was stopped, and leaves a shop that does not answer as it was', async () => {
    const down = Object.fromEntries(['1', '2', '3'].map((id) => [biedronkaPageOf(id), () => new Response('', { status: 500 })]))
    await shops(down)
    // Two of the five do not come, but not five in a row. What Glovo has of Biedronka is there without them.
    expect(await refreshShopProducts(TODAY)).toMatchObject({ products: 5, missed: [] })
    await stock(shopProducts().products, '2026-12-14')
    const site = await shops({ [BIEDRONKA_MAP]: () => new Response('', { status: 500 }) })
    expect(await refreshShopProducts(TODAY)).toMatchObject({ products: 5, read: 2, missed: ['Biedronka'] })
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

describe('the shop of Biedronka at Glovo', () => {
  const CURDS = 'mleka-nabialy-jaja-sc.10/sery-c.11'
  const [GREENS, SWEETS, BABY] = ['warzywa-i-owoce-sc.20/warzywa-c.21', 'slodycze-sc.30/cukierki-na-wage-c.31', 'produkty-dla-dzieci-sc.40/jedzenie-dla-dzieci-c.41']
  const curd = (more: Partial<GlovoTile> = {}): GlovoTile => ({ id: '4600000000000000002', name: 'Mleczna Dolina Twaróg półtłusty 250 g', price: 4.49, eans: '05900000000046', ...more })
  const [CURD, NOODLES, BANANA, BIO_BANANA] = ['9070657260329714', '9263594234297126', '9140161858600730', '9219919539146957']
  const CURD_KEY = `biedronka-${CURD}`
  const of = (key: string) => shopProducts().byKey.get(key)
  const biedronka = () => [...shopProducts().byKey.keys()].filter((key) => key.startsWith('biedronka')).sort()
  const historyOf = (key: string) => of(key)?.prices?.map(({ priceGr, from, to, by }) => [priceGr, from, to, by])

  it('is read part by part, only where there is food', async () => {
    const site = leafletSites({
      [GLOVO]: glovoFront('czas-na-swieta-sc.5/karp-c.6', CURDS, CURDS, GREENS, SWEETS, BABY, 'dla-domu-sc.8/chemia-c.9', 'alkohole-sc.50/piwa-c.51', 'napoje-sc.60/soki-c.61'),
      [glovoPageOf(CURDS)]: glovoPage(
        CURDS,
        'sery-biale-s.12',
        // Of a brand the shop has as well, and of one that only Open Food Facts knows, by the barcode.
        curd(),
        { id: '101', name: 'Łąka Masło ekstra 200 g', price: 8.99, eans: '05900000000015' },
        { id: '102', name: 'ŁĄKA MASŁO ORZECHOWE 350G', price: 12.99, eans: '' },
        // On offer, with a photograph from elsewhere.
        { id: '103', name: 'Serek wiejski 2 x 150 g (300 g)', price: 5.99, reduced: 3.99, photo: 'https://images.example.com/103.jpg' }
      ),
      [glovoPageOf(GREENS)]: glovoPage(
        GREENS,
        'pomidory-s.22',
        // Weighed: the price is for about that much. The barcode is one Biedronka gave it.
        { id: '201', name: 'Pomidory malinowe, opak. ok. 500 g', price: 7.5, eans: '00000020569303' },
        { id: '202', name: 'Papryka czerwona 1 szt.', price: 3.2 },
        // Seen above already.
        curd()
      ),
      [glovoPageOf(SWEETS)]: glovoPage(
        SWEETS,
        'cukierki-na-wage-s.32',
        { id: '301', name: 'Krówki - mleczne kg', price: 3.99 },
        // Twice, under two numbers.
        { id: '303', name: 'Galaretki owocowe ok. 200 g', price: 4.99 },
        { id: '302', name: 'Galaretki owocowe ok. 200 g', price: 4.99 }
      ),
      [glovoPageOf(BABY)]: glovoPage(BABY, 'musy-s.42', { id: '401', name: 'Sadek Mus jabłko 100 g', price: 2.99 }),
      // What is no part any more leads to the front page.
      [glovoPageOf('napoje-sc.60/soki-c.61')]: glovoFront(CURDS)
    })
    replaceSites(site)
    const listed = (await listedAtGlovo(['Mleczna Dolina'])).map(({ id, listedBy, per100, ingredients, ...rest }) => rest)
    const pack = { brand: null, loose: false, forChildren: undefined, barcode: null }
    const curds = { ...pack, url: glovoPageOf(CURDS), category: 'dairy_eggs', aisle: 'dairy' }
    expect(listed).toEqual([
      { ...curds, name: 'Twaróg półtłusty 250 g', brand: 'Mleczna Dolina', photo: glovoPhoto('4600000000000000002'), amount: 250, unit: 'g', barcode: '5900000000046', priceGr: 449 },
      { ...curds, name: 'Masło ekstra 200 g', brand: 'Łąka', photo: glovoPhoto('101'), amount: 200, unit: 'g', barcode: '5900000000015', priceGr: 899 },
      { ...curds, name: 'Masło orzechowe 350g', brand: 'Łąka', photo: glovoPhoto('102'), amount: 350, unit: 'g', priceGr: 1299 },
      { ...curds, name: 'Serek wiejski 2 x 150 g (300 g)', photo: null, amount: 300, unit: 'g', priceGr: null },
      { ...pack, url: glovoPageOf(GREENS), name: 'Pomidory malinowe', category: 'vegetables', aisle: 'produce', photo: glovoPhoto('201'), amount: 500, unit: 'g', loose: true, priceGr: 750 },
      { ...pack, url: glovoPageOf(GREENS), name: 'Papryka czerwona 1 szt.', category: 'vegetables', aisle: 'produce', photo: glovoPhoto('202'), amount: 1, unit: 'piece', priceGr: 320 },
      { ...pack, url: glovoPageOf(SWEETS), name: 'Krówki mleczne', category: 'sweets', aisle: 'sweets', photo: glovoPhoto('301'), amount: null, unit: null, loose: true, priceGr: 399 },
      { ...pack, url: glovoPageOf(SWEETS), name: 'Galaretki owocowe', category: 'sweets', aisle: 'sweets', photo: glovoPhoto('302'), amount: 200, unit: 'g', loose: true, priceGr: 499 },
      { ...pack, url: glovoPageOf(BABY), name: 'Sadek Mus jabłko 100 g', category: null, aisle: 'other', photo: glovoPhoto('401'), amount: 100, unit: 'g', forChildren: true, priceGr: 299 }
    ])
    // Not the parts of a season, of cleaning or with beer, and never the address where the further groups come from.
    expect(site.asked.filter((url) => !url.startsWith(GLOVO_SEARCH))).toEqual([GLOVO, ...[CURDS, GREENS, SWEETS, BABY, 'napoje-sc.60/soki-c.61'].map(glovoPageOf)])
  })

  it('is searched for what the parts do not show, and its place is told by its name', async () => {
    const kefir = { id: '501', name: 'Mleczna Dolina Kefir naturalny 400 g', price: 2.49 }
    const site = leafletSites({
      ...glovo(),
      [glovoSearchFor('Kefiry')]: glovoFound(
        kefir,
        // On offer, for small children, and of the sort that the shop weighs.
        { id: '502', name: 'Mleczna Dolina Kefir truskawkowy 400 g', price: 3.49, reduced: 1.99 },
        { id: '503', name: 'Sadek Mus jabłko po 6. miesiącu 100 g', price: 2.99 },
        { id: '504', name: 'Banan ok. 200 g', price: 1.4 },
        // No food, though two are called like it, and of the last nobody can tell what it is.
        { id: '505', name: 'Testowy Szampon kefirowy 400 ml', price: 9.99 },
        { id: '506', name: 'Gorzki Browar Piwo jasne 500 ml', price: 3.99 },
        { id: '508', name: 'Podgrzewacze zapachowe Czerwone winogrona 18 szt.', price: 4.99 },
        { id: '507', name: 'Kropelka 2 ml', price: 5.99 }
      ),
      // Seen in a part, which has said more of it, and found for another word.
      [glovoSearchFor('Przekąski')]: glovoFound({ ...ROLLS_AT_GLOVO, price: 8.99 }, kefir),
      [glovoSearchFor('Kakao')]: glovoTurnedAway()
    })
    replaceSites(site)
    const missed = vi.fn()
    const listed = await listedAtGlovo(['Mleczna Dolina'], missed)
    expect(listed.map(({ name, brand, amount, category, priceGr, barcode }) => [brand, name, amount, category, priceGr, barcode])).toEqual([
      [null, '7 Days Bake Rolls Pizza 150 g', 150, 'snacks', 799, '5900000000107'],
      ['Mleczna Dolina', 'Kefir naturalny 400 g', 400, 'dairy_eggs', 249, null],
      ['Mleczna Dolina', 'Kefir truskawkowy 400 g', 400, 'dairy_eggs', null, null],
      [null, 'Sadek Mus jabłko po 6. miesiącu 100 g', 100, null, 299, null],
      [null, 'Banan', 200, 'fruits', 140, null]
    ])
    expect(listed[1]).toMatchObject({ listedBy: 'glovo', aisle: 'dairy', url: glovoSearchFor(kefir.name), photo: glovoPhoto('501') })
    expect(listed.map(({ forChildren, loose }) => [forChildren === true, loose])).toEqual([[false, false], [false, false], [false, false], [true, false], [false, true]])
    // One word without an answer is passed over. A week has no more questions than this.
    expect(missed).not.toHaveBeenCalled()
    expect(site.asked.length).toBeGreaterThan(100)
    expect(site.asked.length).toBeLessThan(250)
  })

  it('gives a barcode only where it is clear which one it is', async () => {
    const barcodeOf = async (name: string, eans: string) => {
      replaceSites(leafletSites(glovo({ id: '9', name, price: 1, eans })))
      return (await listedAtGlovo([])).find(({ photo }) => photo === glovoPhoto('9'))!.barcode
    }
    // One of a small pack has 8 digits.
    expect(await barcodeOf('Guma miętowa 14 g', '00000090375408')).toBe('90375408')
    // Of several the one Open Food Facts has under these words, and none where it knows none of them.
    expect(await barcodeOf('Twaróg półtłusty 250 g', '05900000000053,05900000000046')).toBe('5900000000046')
    expect(await barcodeOf('Warzywa na patelnię 450 g', '05900000000114,05900000000121')).toBeNull()
    // It has a wrong digit.
    expect(await barcodeOf('Chrupki 100 g', '05900000000108')).toBeNull()
    // Under this one people have written down apple juice, in whatever language.
    expect(await barcodeOf('Sok 1 l', '05900000000060')).toBe('5900000000060')
    expect(await barcodeOf('Sok jabłkowo-miętowy 1 l', '05900000000060')).toBe('5900000000060')
    expect(await barcodeOf('Sok wiśniowy 1 l', '05900000000060')).toBeNull()
    // With a list of ingredients there, a word besides the brand has to be the same.
    expect(await barcodeOf('Orzeszek Krem orzechowy 350 g', '05900000000039')).toBe('5900000000039')
    expect(await barcodeOf('Orzeszek Baton daktylowy 40 g', '05900000000039')).toBeNull()
  })

  it('adds a price, a barcode and a photograph to a product of the shop, and what the shop does not list', async () => {
    const picture = await drawn()
    const site = await shops({
      ...glovo(curd(), { id: '4600000000000000003', name: 'Banan ok. 200 g', price: 1.4 }),
      // The shop has no photograph of the rolls.
      [biedronkaPhoto('1')]: () => new Response('', { status: 404 }),
      ...Object.fromEntries([ROLLS_AT_GLOVO.id, '4600000000000000002', '4600000000000000003'].map((id) => [glovoPhoto(id), picture]))
    })
    expect(await refreshShopProducts(TODAY)).toMatchObject({ products: 8, missed: [] })
    // What the shop says of it stays, and what is weighed costs as much by the kilogram as at Glovo.
    expect(of('biedronka-1')).toMatchObject({ url: biedronkaPageOf('1'), photo: biedronkaPhoto('1'), picture: glovoPhoto(ROLLS_AT_GLOVO.id), per100: ROLLS_PER_100, barcode: '5900000000107', priceGr: 799 })
    expect(of('biedronka-3')).toMatchObject({ name: 'Banan', amount: 1300, priceGr: 910, picture: biedronkaPhoto('3'), glovo: { id: BANANA, pricedOn: TODAY } })
    expect(of('biedronka-2')).not.toHaveProperty('glovo')
    expect(of(CURD_KEY)).toMatchObject({ listedBy: 'glovo', url: glovoPageOf(SNACKS), brand: 'Mleczna Dolina', name: 'Twaróg półtłusty 250 g', priceGr: 449, readOn: TODAY, picture: glovoPhoto('4600000000000000002'), glovo: { id: CURD, pricedOn: TODAY } })
    expect(existsSync(join(folder, 'shop-pictures', `${CURD_KEY}.webp`))).toBe(true)
    expect(site.asked).not.toContain(glovoPhoto('4600000000000000003'))
    expect((await as(await createPerson()).get(`/api/v1/shop-products/${CURD_KEY}/picture`)).status).toBe(200)
    // The app is told who has the price, and who the product.
    const items = await allShown()
    expect(items.find(({ id }) => id === 'biedronka-1')).toMatchObject({ listedBy: 'site', pricedBy: 'glovo', pricedOn: TODAY })
    // Its barcode says what is in it.
    expect(items.find(({ id }) => id === CURD_KEY)).toMatchObject({ listedBy: 'glovo', per100: { kcal: 115 }, per100From: 'barcode', ingredientsFrom: 'barcode' })
  })

  it('gives nothing to products that go by one name, and is not another one next to them', async () => {
    const twins = ['0000000021', '0000000022']
    const noodles = 'Makaron ryżowy 200 g'
    await shops({
      ...glovo({ id: '4600000000000000004', name: noodles, price: 5.99 }, { id: '4600000000000000005', name: 'Banan Bio ok. 200 g', price: 3 }),
      [biedronkaPart('dania-gotowe')]: biedronkaTiles(...twins.map((id) => ({ id, name: noodles, pack: '0.2kg' }))),
      ...Object.fromEntries(twins.map((id) => [biedronkaPageOf(id), biedronkaPage('Biedronka')]))
    })
    expect(await refreshShopProducts(TODAY)).toMatchObject({ missed: [] })
    expect(twins.map((id) => of(`biedronka-${id}`)?.priceGr)).toEqual([null, null])
    expect(of(`biedronka-${NOODLES}`)).toBeUndefined()
    // One word more is another thing.
    expect(of('biedronka-3')?.priceGr).toBeNull()
    expect(of(`biedronka-${BIO_BANANA}`)).toMatchObject({ name: 'Banan Bio', priceGr: 300 })
  })

  it('has prices that go on or change, but none from an offer', async () => {
    const rolls = { ...ROLLS_AT_GLOVO }
    const week = async (day: string, tile: Partial<GlovoTile>) => {
      await shops({ [GLOVO]: glovoFront(SNACKS), [glovoPageOf(SNACKS)]: glovoPage(SNACKS, 'krakersy-s.3', { ...rolls, ...tile }) })
      expect(await refreshShopProducts(day)).toMatchObject({ missed: [] })
    }
    await week(TODAY, {})
    await week('2026-12-28', {})
    expect(historyOf('biedronka-1')).toEqual([[799, TODAY, '2026-12-28', 'glovo']])
    // The price of the tile is then the one before the offer, but nobody says it comes back.
    await week('2027-01-04', { price: 8.99, reduced: 5.99 })
    expect(of('biedronka-1')).toMatchObject({ priceGr: 799, glovo: { pricedOn: '2026-12-28' } })
    await week('2027-01-11', { price: 8.49, eans: '' })
    expect(historyOf('biedronka-1')).toEqual([[799, TODAY, '2026-12-28', 'glovo'], [849, '2027-01-11', '2027-01-11', 'glovo']])
    expect(of('biedronka-1')).toMatchObject({ priceGr: 849, barcode: '5900000000107' })
  })

  it('may be another shop the next time, with other numbers for all it has', async () => {
    const photo = glovoPhoto('4600000000000000002')
    await shops({ ...glovo(curd()), [photo]: await drawn() })
    await refreshShopProducts(TODAY)
    const there = [...shopProducts().byKey.keys()]
    const [OTHER, front] = [SNACKS.replaceAll(/\d+/g, (number) => `${number}7`), { ...ROLLS_AT_GLOVO, id: '4600000000000000071' }]
    const site = await shops({ [GLOVO]: glovoFront(OTHER), [glovoPageOf(OTHER)]: glovoPage(OTHER, 'krakersy-s.37', front, curd({ id: '4600000000000000072', price: 4.79, photo })) })
    expect(await refreshShopProducts('2026-12-28')).toMatchObject({ missed: [] })
    expect([...shopProducts().byKey.keys()]).toEqual(there)
    expect(historyOf('biedronka-1')).toEqual([[799, TODAY, '2026-12-28', 'glovo']])
    expect(historyOf(CURD_KEY)).toEqual([[449, TODAY, TODAY, 'glovo'], [479, '2026-12-28', '2026-12-28', 'glovo']])
    // The photograph is the same one.
    expect(of(CURD_KEY)?.picture).toBe(photo)
    expect(site.asked).not.toContain(photo)
  })

  it('is taken in as it was read before, without a question to anybody, but not where it has been looked at since', async () => {
    await shops(glovo(curd()))
    await refreshShopProducts(TODAY)
    const photo = glovoPhoto('4600000000000000002')
    const site = await shops({ ...glovo(curd({ price: 4.79 })), [photo]: await drawn() })
    const read = await listedAtGlovo([])
    site.asked.length = 0
    expect(await refreshShopProducts('2026-12-24', undefined, ['Glovo'], read)).toMatchObject({ read: 0, pictures: 0, missed: [] })
    expect(historyOf(CURD_KEY)).toEqual([[449, TODAY, TODAY, 'glovo'], [479, '2026-12-24', '2026-12-24', 'glovo']])
    expect(await refreshShopProducts('2026-12-23', undefined, ['Glovo'], read)).toMatchObject({ missed: ['Glovo'] })
    expect(shopProducts()).toMatchObject({ asOf: TODAY, glovoAsOf: '2026-12-24' })
    expect(site.asked).toEqual([])
    // Whoever looks first gets the photograph from there.
    expect((await as(await createPerson()).get(`/api/v1/shop-products/${CURD_KEY}/picture`)).status).toBe(200)
    expect(site.asked).toEqual([photo])
  })

  it('that has one name for two things at two prices says nothing of either', async () => {
    replaceSites(leafletSites(glovo({ id: '9', name: 'Napój gazowany 330 ml', price: 4.99, eans: '05900000000046' }, { id: '8', name: 'Napój gazowany 330 ml', price: 4.49, eans: '' })))
    const drinks = (await listedAtGlovo([])).filter(({ name }) => name.startsWith('Napój'))
    expect(drinks).toMatchObject([{ priceGr: null, barcode: null, photo: glovoPhoto('8') }])
  })

  it('whose search stops answering gives what its parts show, and is asked again the next day', async () => {
    const site = await shops({ ...glovo(curd()), [GLOVO_SEARCH]: glovoTurnedAway() })
    expect(await refreshShopProducts(TODAY)).toMatchObject({ missed: ['Glovo'] })
    expect(of('biedronka-1')).toMatchObject({ priceGr: 799, glovo: { pricedOn: TODAY } })
    expect(of(CURD_KEY)).toMatchObject({ priceGr: 449 })
    expect(site.asked.filter((url) => url.startsWith(GLOVO_SEARCH))).toHaveLength(5)
    expect(await sourcesDue('2026-12-26')).toEqual(['Glovo'])
  })

  it('that does not answer leaves all as it was, and is asked again the next day, alone', async () => {
    await shops(glovo(curd()))
    await refreshShopProducts(TODAY)
    const known = () => ['biedronka-1', CURD_KEY].map((key) => of(key))
    const before = known()
    const down = { [GLOVO]: () => new Response('', { status: 500 }) }
    // The page of the rolls is read again after so long, and says nothing of what Glovo said.
    await shops(down)
    expect(await refreshShopProducts('2027-03-29')).toMatchObject({ missed: ['Glovo'] })
    expect(shopProducts()).toMatchObject({ asOf: '2027-03-29', glovoAsOf: TODAY })
    expect(known()).toEqual([{ ...before[0], readOn: '2027-03-29' }, before[1]])
    expect(historyOf('biedronka-1')).toEqual([[799, TODAY, TODAY, 'glovo']])
    expect(await sourcesDue('2027-03-29')).toEqual(['Glovo'])

    const site = await shops(glovo(curd({ price: 4.79 })))
    expect(await refreshShopProducts('2027-03-30', undefined, await sourcesDue('2027-03-30'))).toMatchObject({ read: 0, missed: [] })
    expect(site.asked.filter((url) => !url.startsWith('https://glovo'))).toEqual([])
    expect(shopProducts()).toMatchObject({ asOf: '2027-03-29', glovoAsOf: '2027-03-30' })
    expect(historyOf(CURD_KEY)).toEqual([[449, TODAY, TODAY, 'glovo'], [479, '2027-03-30', '2027-03-30', 'glovo']])
    expect([await sourcesDue('2027-03-31'), await sourcesDue('2027-04-05')]).toEqual([[], ['Biedronka', 'Lidl', 'Dino', 'Glovo']])
  })

  it('that has far less than before is not believed', async () => {
    const more = Array.from({ length: 4 }, (_, at) => ({ id: `460000000000000010${at}`, name: `Krakersy ${at + 1} zboża 100 g`, price: 3 }))
    await shops(glovo(...more))
    await refreshShopProducts(TODAY)
    await shops(glovo())
    expect(await refreshShopProducts('2026-12-28')).toMatchObject({ products: 11, missed: ['Glovo'] })
  })

  it('may not show a product for some weeks, but not for ever', async () => {
    await shops(glovo(curd()))
    await refreshShopProducts(TODAY)
    await shops()
    await refreshShopProducts('2026-12-28')
    expect(of(CURD_KEY)).toMatchObject({ priceGr: 449, readOn: TODAY, glovo: { pricedOn: TODAY } })
    await shops()
    await refreshShopProducts('2027-03-22')
    expect(biedronka()).toEqual(['biedronka-1', 'biedronka-2', 'biedronka-3'])
    // It comes back with what it cost before.
    await shops(glovo(curd({ price: 4.79 })))
    await refreshShopProducts('2027-03-29')
    expect(historyOf(CURD_KEY)).toEqual([[449, TODAY, TODAY, 'glovo'], [479, '2027-03-29', '2027-03-29', 'glovo']])
    expect(shopProducts().past).toEqual({})
  })

  it('gives way to the shop when that lists the product, and takes it over again, with what it has cost', async () => {
    const listed = { [biedronkaPart('nabial')]: biedronkaTiles({ id: '7', name: 'Mleczna Dolina Twaróg półtłusty 250 g', pack: '0.25kg' }), [biedronkaPageOf('7')]: biedronkaPage('Mleczna Dolina', biedronkaTable(ROLLS)) }
    await shops(glovo(curd()))
    await refreshShopProducts(TODAY)
    // Glovo has none of it that week, and still the shop's is the only one.
    await shops(listed)
    await refreshShopProducts('2026-12-28')
    expect(biedronka()).toEqual(['biedronka-1', 'biedronka-3', 'biedronka-7'])
    expect(of('biedronka-7')).toMatchObject({ url: biedronkaPageOf('7'), per100: ROLLS_PER_100, priceGr: 449, barcode: '5900000000046', glovo: { id: CURD, pricedOn: TODAY } })
    expect(of('biedronka-7')).not.toHaveProperty('listedBy')
    await shops({ ...listed, ...glovo(curd({ price: 4.79 })) })
    await refreshShopProducts('2027-01-04')
    expect(historyOf('biedronka-7')).toEqual([[449, TODAY, TODAY, 'glovo'], [479, '2027-01-04', '2027-01-04', 'glovo']])

    await shops(glovo(curd({ price: 4.79 })))
    await refreshShopProducts('2027-01-11')
    expect(biedronka()).toEqual(['biedronka-1', 'biedronka-2', 'biedronka-3', CURD_KEY])
    expect(historyOf(CURD_KEY)).toEqual([[449, TODAY, TODAY, 'glovo'], [479, '2027-01-04', '2027-01-11', 'glovo']])
    // Back in the shop, it has each price once.
    await shops({ ...listed, ...glovo(curd({ price: 4.79 })) })
    await refreshShopProducts('2027-01-18')
    expect(historyOf('biedronka-7')).toEqual([[449, TODAY, TODAY, 'glovo'], [479, '2027-01-04', '2027-01-18', 'glovo']])
  })

  it('says nothing of a product that is another one now', async () => {
    await shops()
    await refreshShopProducts(TODAY)
    await shops({ [biedronkaPart('artykuly-spozywcze')]: biedronkaTiles({ id: '1', name: '7 Days Bake Rolls Pizza 70 g', pack: '0.07kg' }), [biedronkaPart('artykuly-spozywcze/slone-przekaski')]: '<html>', [GLOVO]: () => new Response('', { status: 500 }) })
    await refreshShopProducts('2026-12-28')
    expect(of('biedronka-1')).toMatchObject({ amount: 70, priceGr: null, barcode: null })
    expect(of('biedronka-1')).not.toHaveProperty('glovo')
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

describe('a product its shop has no photograph of', () => {
  const PLACE = 'https://images.openfoodfacts.org/images/products/'
  const CHEESE = { id: '0000000021', name: 'Mleczarnia Testowa Twaróg chudy 250 g', pack: '0.25kg' }

  /** Open Food Facts with these products, each picture of theirs, and what was asked. */
  async function facts(products: Record<string, unknown> = {}) {
    const lookUps = openFoodFacts(products)
    const jpeg = await sharp({ create: { width: 300, height: 400, channels: 3, background: 'green' } }).jpeg().toBuffer()
    const pictures: string[] = []
    const send: typeof fetch = async (input, init) => {
      const url = String(input)
      if (!url.startsWith(PLACE)) return lookUps.fetch(input, init)
      pictures.push(url)
      return new Response(new Uint8Array(jpeg))
    }
    replaceOpenFoodFacts({ contact: 'ktos@example.test', fetch: send })
    return { pictures, asked: () => lookUps.requests.map(({ url }) => url) }
  }
  /** A cheese of Biedronka with this photograph, with the page that says who makes it. */
  const cheese = (photo: string, brand = 'Mleczarnia Testowa') => ({ [biedronkaPart('mrozone')]: biedronkaTiles({ ...CHEESE, photo }), [biedronkaPageOf(CHEESE.id)]: biedronkaPage(brand) })
  const pictureOf = (key: string) => shopProducts().byKey.get(key)!.picture
  const fromOf = async (key: string) => (await allShown()).find(({ id }) => id === key)!.pictureFrom

  it('gets that of Open Food Facts, by the barcode, and the app is told whose it is', async () => {
    const jam = lidlProduct('11000009', 'Dżem', { category: 'Spiżarnia/Dżemy' })
    const juice = lidlProduct('11000010', 'Sok', { category: 'Napoje/Soki' })
    const kinds = [lidlKind(jam, '001', 'malinowy', { ean: '5900000000602' }), lidlKind(jam, '002', 'wiśniowy', { ean: '5900000000619' }), lidlKind(jam, '003', 'morelowy', { ean: '5900000000626' }), lidlKind(jam, '004', 'z róży')]
    const juices = [lidlKind(juice, '001', 'jabłkowy', { ean: '5900000000060' }), lidlKind(juice, '002', 'gruszkowy', { ean: '20586133' })]
    const picture = await drawn()
    await shops({
      [LIDL_MAP]: lidlMap('11000001', '11000009', '11000010'),
      [lidlPageOf('11000009')]: lidlProductPage(jam, [], { kinds }),
      [lidlPageOf('11000010')]: lidlProductPage(juice, [], { kinds: juices }),
      ...Object.fromEntries(['11000009', '11000010'].map((id) => [lidlPhoto(id), picture]))
    })
    const place = (code: string, name: string) => pictureAddress(code, name, 400)
    const open = await facts({
      '5900000000602': { image_front_url: place('5900000000602', 'front_pl.12') },
      // Of another product, and at another place: neither is asked for.
      '5900000000619': { image_front_url: place('5900000000602', 'front_pl.12') },
      '5900000000626': { image_front_url: 'https://example.com/front_pl.3.400.jpg' },
      '20586133': { image_front_url: place('20586133', 'front_hr.4') }
    })
    expect(await refreshShopProducts(TODAY)).toMatchObject({ missed: [] })
    expect(['11000009001', '11000009002', '11000009003', '11000009004', '11000010001', '11000010002'].map((id) => pictureOf(`lidl-${id}`))).toEqual([place('5900000000602', 'front_pl.12'), null, null, null, place('5900000000060', 'front_pl.3'), place('20586133', 'front_hr.4')])
    // Only the barcode leaves, and only of what the copy here does not know.
    expect(open.asked()).toEqual(['5900000000602', '5900000000619', '5900000000626', '20586133'].map((code) => `https://world.openfoodfacts.org/api/v3.4/product/${code}?fields=image_front_url`))
    expect(open.pictures).toHaveLength(3)
    expect(await sharp(join(folder, 'shop-pictures', 'lidl-11000009001.webp')).metadata()).toMatchObject({ format: 'webp', width: 300 })
    expect([await fromOf('lidl-11000009001'), await fromOf('lidl-11000009002'), await fromOf('lidl-11000010002'), await fromOf('lidl-11000009')]).toEqual(['barcode', null, 'barcode', 'shop'])
  })

  it('gets that of the product with the same name, brand and size, but only where there is just one and the brand is known', async () => {
    const open = await facts()
    // The drawing the shop has instead is not asked for.
    const site = await shops(cheese(BIEDRONKA_NO_PHOTO))
    expect(await refreshShopProducts(TODAY)).toMatchObject({ missed: [] })
    expect(site.asked).not.toContain(BIEDRONKA_NO_PHOTO)
    expect(pictureOf(`biedronka-${CHEESE.id}`)).toBe(pictureAddress('5900000000053', 'front_pl.9', 400))
    expect(await fromOf(`biedronka-${CHEESE.id}`)).toBe('same')
    expect(open.asked()).toEqual([])

    const again = async (brand?: string) => {
      await emptyShelf()
      await shops(cheese(BIEDRONKA_NO_PHOTO, brand))
      await refreshShopProducts(TODAY)
      return pictureOf(`biedronka-${CHEESE.id}`)
    }
    expect(await again('Biedronka')).toBeNull()
    // Two go by that name, so there is more to tell them apart than it says.
    const other: ProductRow = ['5900000000084', 'Twaróg chudy', 'Mleczarnia Testowa', null, 98, 20, 1, 3.5, null, 3.5, 0.6, 0.1, null]
    replaceProductCatalog({ ...PRODUCTS, products: [...PRODUCTS.products, other] })
    expect(await again()).toBeNull()
    // One of another size is not taken for it.
    replaceProductCatalog({ ...PRODUCTS, products: [...PRODUCTS.products, other.with(3, '500 g') as ProductRow] })
    expect(await again()).toBe(pictureAddress('5900000000053', 'front_pl.9', 400))
  })

  it('has its own again as soon as the shop has one', async () => {
    const own = biedronkaPhoto(CHEESE.id)
    await facts()
    // Its photograph is not there.
    await shops(cheese(own))
    await refreshShopProducts(TODAY)
    expect(await fromOf(`biedronka-${CHEESE.id}`)).toBe('same')
    // Nothing better came, so what there is stays and is not asked for again.
    const again = await facts()
    await shops(cheese(own))
    await refreshShopProducts('2026-12-28')
    expect([await fromOf(`biedronka-${CHEESE.id}`), again.pictures]).toEqual(['same', []])
    await shops({ ...cheese(own), [own]: await drawn() })
    await refreshShopProducts('2027-01-04')
    expect([pictureOf(`biedronka-${CHEESE.id}`), await fromOf(`biedronka-${CHEESE.id}`)]).toEqual([own, 'shop'])
  })

  it('stays with a card of a brand, whether Open Food Facts answers next time or not', async () => {
    const kefir: ProductRow = ['5900000000077', 'Kefir naturalny', 'Pilos', '400 g', 50, 3.4, 2, 4.7, null, 4.7, 1.2, 0.1, 'front_pl.5']
    replaceProductCatalog({ ...PRODUCTS, products: [...PRODUCTS.products, kefir] })
    const card = { 'https://www.lidl.pl/c/pilos/s10015077': lidlCard(10090643, 'Kefir naturalny', '400 g', { picture: 'https://cdn.example.com/kefir.png' }) }
    await facts()
    await shops(card)
    await refreshShopProducts(TODAY)
    expect(await fromOf('lidl-010090643')).toBe('same')
    const down = vi.fn<typeof fetch>(() => Promise.resolve(new Response('', { status: 503 })))
    replaceOpenFoodFacts({ contact: 'ktos@example.test', fetch: down })
    await shops(card)
    await refreshShopProducts('2026-12-28')
    expect([await fromOf('lidl-010090643'), down.mock.calls]).toEqual(['same', []])
    expect(existsSync(join(folder, 'shop-pictures', 'lidl-010090643.webp'))).toBe(true)
  })

  it('is not one whose photograph only did not come this time', async () => {
    const open = await facts()
    await shops({ ...cheese(biedronkaPhoto(CHEESE.id)), [biedronkaPhoto(CHEESE.id)]: () => new Response('', { status: 503 }) })
    await refreshShopProducts(TODAY)
    expect([pictureOf(`biedronka-${CHEESE.id}`), open.pictures]).toEqual([null, []])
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
  const listed = (code: string, name: string, brand: string, kcal: number, list: string): [ProductRow, [string, string]] => [[code, name, brand, null, kcal, ...(kcal > 500 ? [8, 32, 56] as const : [10, 10, 10] as const), 0, 1, 3, 0.3, null], [code, list]]
  const ALIKE_IN_WORDS = [
    listed('5900000000169', 'Jajka L', 'Ferma', 140, 'jaja'),
    listed('5900000000176', 'Jajka M', 'Kurnik', 143, 'jaja'),
    listed('5900000000183', 'Jajka z wolnego wybiegu', 'Zagroda', 139, 'jaja'),
    listed('5900000000190', 'Jajka czekoladowe z niespodzianką', 'Słodko', 550, 'cukier, tłuszcz palmowy, mleko w proszku, kakao, emulgator'),
    listed('5900000000206', 'Jajka czekoladowe', 'Mleczne', 560, 'cukier, mleko w proszku, masło kakaowe, kakao'),
    listed('5900000000213', 'Jajka czekoladowe mleczne', 'Słodko', 545, 'cukier, tłuszcz palmowy, mleko w proszku, kakao'),
    ...([['220', 18, 184], ['237', 18, 186], ['244', 18, 182], ['251', 12, 133], ['268', 12, 135], ['275', 12, 131]] as const).map(([code, percent, kcal]) => listed(`5900000000${code}`, `Śmietana ${percent}%`, `Mleczarnia ${code}`, kcal, 'śmietanka pasteryzowana, kultury bakterii'))
  ]
  /** Desserts whose numbers add up, each in its own way; colas; the oil of coconuts, and pesto. */
  const whole = (code: string, name: string, brand: string, kcal: number, proteinG: number, fatG: number, carbsG: number): [ProductRow, [string, string]] => [[code, name, brand, null, kcal, proteinG, fatG, carbsG, 0, 0, 0, 0.1, null], [code, 'mleko, cukier, skrobia, aromat']]
  const ADDING_UP = [
    whole('5900000000282', 'Budyń waniliowy', 'Rano', 100, 0, 10, 2.5),
    whole('5900000000299', 'Budyń waniliowy', 'Wieczór', 110, 0, 0, 27.5),
    whole('5900000000305', 'Budyń waniliowy', 'Południe', 120, 12, 8, 0),
    ...(['312', '329', '336'] as const).map((code, at) => whole(`5900000000${code}`, 'Cola klasyczna', `Bąbel ${at}`, 42, 0, 0, 10.5)),
    whole('5900000000411', 'Cola klasyczna lub Cola zero', 'Bąbel', 42, 0, 0, 10.5),
    ...(['343', '350', '367'] as const).map((code, at) => whole(`5900000000${code}`, 'Pesto z bazylią', `Zioło ${at}`, 500, 5, 50, 7.5)),
    ...(['374', '381', '398', '404'] as const).map((code, at) => whole(`5900000000${code}`, 'Olej kokosowy', `Tłocznia ${at}`, 900, 0, 100, 0))
  ]
  const EMPTY: ProductRow[] = [
    ['5900000000145', 'Baton zbożowy', 'Zbożowe', '40 g', 0, 0, 0, 0, null, null, null, null, null],
    ['5900000000152', 'Cola zero', 'Sad', '1 l', 0, 0, 0, 0, null, 0, 0, 0.02, null]
  ]
  const LISTED = [...OTHERS, ...ALIKE_IN_WORDS, ...ADDING_UP]
  beforeEach(() => replaceProductCatalog({ ...PRODUCTS, products: [...PRODUCTS.products, ...LISTED.map(([row]) => row), ...EMPTY], lists: [...PRODUCTS.lists, ...LISTED.map(([, list]) => list)] }))
  const known = (changes: Partial<ShopProduct> & Pick<ShopProduct, 'name'>) => {
    const product = shopProduct({ id: '1', ...changes })
    const { per100, per100From, ingredients, ingredientsFrom, score } = workedOut(product)
    // A list is from the page of the product where that has one, and always says where it is from.
    expect(ingredientsFrom === null).toBe(ingredients === null)
    expect(ingredientsFrom === 'label').toBe(changes.ingredients != null)
    return { kcal: per100?.kcal ?? null, from: per100From, ingredients, basis: score?.basis ?? null }
  }
  const valuesFor = (changes: Partial<ShopProduct> & Pick<ShopProduct, 'name'>) => workedOut(shopProduct({ id: '1', ...changes })).per100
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

  it('is an estimate that adds up, though the middle of each number is of another product', () => {
    const { kcal, proteinG, fatG, carbsG } = valuesFor({ name: 'Budyń waniliowy', category: 'dairy_eggs' })!
    expect([kcal, proteinG, fatG, carbsG]).toEqual([110, 4, 6, 10])
  })

  it('is not that of something else with the same addition, nor for a drink that of an oil', () => {
    expect(valuesFor({ name: 'Pesto z bazylią i orzechami', category: 'soups_sauces' })!.kcal).toBe(500)
    expect(valuesFor({ name: 'Pomidory siekane z bazylią', category: 'vegetables' })).toBeNull()
    expect(valuesFor({ name: 'Woda kokosowa', category: 'beverages' })).toBeNull()
  })

  it('is nothing for several things under one name, as some with sugar and some without', () => {
    expect(valuesFor({ name: 'Cola klasyczna 1,5 l', category: 'beverages' })!.kcal).toBe(42)
    const nothing = { kcal: null, from: null, ingredients: null, basis: null }
    for (const name of ['Cola klasyczna lub Cola zero', 'Cola klasyczna lub Cola zero, regularna', 'Zestaw Cola klasyczna']) expect(known({ name, category: 'beverages' })).toEqual(nothing)
    // Also where somebody has put them down as one thing there.
    expect(known({ name: 'Cola klasyczna lub Cola zero', brand: 'Bąbel', category: 'beverages' })).toEqual(nothing)
  })

  it('is what the products of the same line have, where the name says which line that is', () => {
    const yoghurt = (code: string, name: string, brand: string | null, kcal: number, carbsG: number): [ProductRow, [string, string]] => [[code, name, brand, null, kcal, 4, 3, carbsG, 0, 4, 2, 0.1, null], [code, 'mleko, cukier, kultury bakterii']]
    const listed = [
      ...['Jogurt', 'Jogurt naturalny', 'Jogurt gęsty', 'Jogurt pitny'].map((name, at) => yoghurt(`590000000050${at}`, name, null, 60, 4)),
      ...['z płatkami', 'z musem', 'z wiśnią'].map((filling, at) => yoghurt(`590000000060${at}`, `Fantazja ${filling}`, 'Krówka', 158, 24))
    ]
    replaceProductCatalog({ ...PRODUCTS, products: listed.map(([row]) => row), lists: listed.map(([, list]) => list) })
    // As a leaflet calls them; the packs of that line do not say that they are yoghurts.
    const kcal = (name: string) => workedOut({ ...shopProduct({ id: '1', name, category: 'dairy_eggs' }), what: 'jogurt' }).per100?.kcal
    expect(kcal('Jogurt Fantazja Krówka')).toBe(158)
    // That they are of one maker says nothing.
    expect(kcal('Jogurt Krówka')).toBe(60)
  })

  it('of what goes in by the spoon is what its label says, but neither a guess nor scored', () => {
    const label = { kcal: 300, proteinG: 15, fatG: 13, carbsG: 31, fiberG: null, sugarsG: 2, satFatG: 3, saltG: 0.1 }
    const nothing = { kcal: null, from: null, basis: null }
    expect(known({ name: 'Kawa mielona', category: 'beverages', amount: 250, unit: 'g', per100: label, ingredients: 'kawa palona mielona 100 %' })).toMatchObject({ kcal: 300, from: 'label', basis: null })
    // The table has it fresh, and in a small pack it is dried.
    expect(known({ name: 'Bazylia', category: 'spices', amount: 8, unit: 'g' })).toMatchObject(nothing)
    // Stock cubes, whatever they are called, and not the soup.
    const list = 'sól, olej palmowy, skrobia ziemniaczana, aromaty'
    expect(known({ name: 'Rosół z kury w kostkach', category: 'soups_sauces', amount: 120, unit: 'g', ingredients: list })).toMatchObject({ kcal: null, basis: null })
    expect(known({ name: 'Rosół drobiowy (15 sztuk)', category: 'soups_sauces', amount: 135, unit: 'g', per100: label, ingredients: list })).toMatchObject({ kcal: 300, from: 'label', basis: null })
    expect(known({ name: 'Rosół z kury', category: 'soups_sauces', amount: 450, unit: 'g', per100: { ...per100, kcal: 30 }, ingredients: 'woda, mięso z kury, marchew, sól' }).basis).not.toBeNull()
    // By the litre it is ready to drink.
    expect(known({ name: 'Kawa mrożona z mlekiem', category: 'beverages', amount: 250, unit: 'ml', per100: { ...per100, kcal: 60 }, ingredients: 'mleko, woda, cukier, ekstrakt kawy' })).toMatchObject({ kcal: 60, basis: 'counted' })
  })

  it('is not what its page says when that is a form nobody has filled in, or is of the cooked thing', () => {
    const label = (kcal: number, carbsG: number) => ({ kcal, proteinG: 0, fatG: 0, carbsG, fiberG: null, sugarsG: 0, satFatG: 0, saltG: 0 })
    expect(known({ name: 'Pinsa Capriciosa', category: 'baked', per100: label(0, 0) })).toMatchObject({ kcal: null, from: null })
    expect(known({ name: 'Cola zero', category: 'beverages', per100: label(0, 0) })).toMatchObject({ kcal: 0, from: 'label' })
    const pasta = known({ name: 'Makaron pełnoziarnisty penne', category: 'grains', aisle: 'dry', per100: label(156, 26) })
    expect(pasta.from).toBe('table')
    expect(pasta.kcal).toBeGreaterThan(320)
  })

  it('is not an entry nobody has filled in, unless a drink really has nothing', () => {
    expect(known({ name: 'Baton zbożowy', category: 'sweets', barcode: '5900000000145' }).kcal).not.toBe(0)
    expect(known({ name: 'Cola zero', category: 'beverages', barcode: '5900000000152' })).toEqual({ kcal: 0, from: 'barcode', ingredients: null, basis: null })
  })

  it('has no list whose brackets do not fit, for a piece of it is missing or in another place', () => {
    const cake: ProductRow = ['5900000000428', 'Masa makowa', 'Zbożowe', '850 g', 300, 5, 10, 45, null, null, null, null, null]
    const withList = (list: string) => replaceProductCatalog({ ...PRODUCTS, products: [...PRODUCTS.products, cake], lists: [...PRODUCTS.lists, [cake[0], list]] })
    withList('mak, cukier, bakalie bawełniany), skórki (pomarańcze [rodzynki, cukier)]')
    expect(known({ name: 'Masa makowa', barcode: cake[0] })).toMatchObject({ kcal: 300, from: 'barcode', ingredients: null })
    withList('mak, cukier, rodzynki (rodzynki, olej bawełniany)')
    expect(known({ name: 'Masa makowa', barcode: cake[0] }).ingredients).toBe('mak, cukier, rodzynki (rodzynki, olej bawełniany)')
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
  const butter = shopProduct({ id: '11000001', name: 'Masło ekstra', brand: 'PILOS', category: 'dairy_eggs', aisle: 'dairy', barcode: '5900000000015', priceGr: 499, photo: null, picture: null })
  const load = (...products: (typeof milk)[]) => putShelf(products, TODAY)
  const ALL = `/api/v1/shop-products?date=${TODAY}&order=name`
  /** How many foods there are of the shops. */
  const foodsThere = async () => (await db.select({ id: foods.id }).from(foods).where(and(eq(foods.source, SHOP_SOURCE), isNull(foods.deletedAt)))).length

  it('are the same for everybody with a session, and are sent again only when they have changed', async () => {
    expect((await as(null).get(ALL)).status).toBe(401)
    const person = await createPerson()
    expect(await (await as(person).get(ALL)).json()).toEqual({ items: [], total: 0 })

    await load(milk, butter)
    const answer = await as(person).get(ALL)
    const { items, total } = (await answer.json()) as ShopProductList
    expect(total).toBe(2)
    // By name: butter before milk.
    expect(items.toReversed()).toEqual([
      { id: 'biedronka-0000000001', sameAs: [], chain: 'Biedronka', shop: null, listedBy: 'site', photographedOn: null, name: 'Mleko testowe 1 l', brand: 'Mleczna Dolina', url: milk.url, category: 'dairy_eggs', aisle: 'dairy', amount: 1000, unit: 'ml', loose: false, barcode: null, priceGr: null, pricedBy: null, pricedOn: null, priceFrom: null, priceTo: null, readOn: '2026-12-20', hasPicture: true, pictureFrom: 'shop', foodId: shopFoodId(milk), chains: 1, liquid: true, per100: milk.per100, per100From: 'label', ingredients: null, ingredientsFrom: null, per100Page: null, ingredientsPage: null, score: expect.objectContaining({ basis: 'counted' }) as FoodScore },
      // Its values and its size come from the copy of Open Food Facts, by the barcode.
      { id: 'lidl-11000001', sameAs: [], chain: 'Lidl', shop: null, listedBy: 'site', photographedOn: null, name: 'Masło ekstra', brand: 'PILOS', url: butter.url, category: 'dairy_eggs', aisle: 'dairy', amount: 200, unit: 'g', loose: false, barcode: '5900000000015', priceGr: 499, pricedBy: 'site', pricedOn: '2026-12-20', priceFrom: null, priceTo: null, readOn: '2026-12-20', hasPicture: false, pictureFrom: null, foodId: shopFoodId(butter), chains: 1, liquid: false, per100: { kcal: 748, proteinG: 0.7, fatG: 82, carbsG: 0.8, fiberG: null, sugarsG: 0.8, satFatG: 54, saltG: 0.02 }, per100From: 'barcode', ingredients: null, ingredientsFrom: null, per100Page: null, ingredientsPage: null, score: expect.objectContaining({ basis: 'counted' }) as FoodScore }
    ])
    expect(items.map(({ score }) => score!.value > 30)).toEqual([false, true])
    const same = { 'If-None-Match': answer.headers.get('ETag')! }
    expect((await as(person).get(ALL, same)).status).toBe(304)
    await load(milk)
    expect((await as(person).get(ALL, same)).status).toBe(200)
  })

  it('are squeezed on the way, and still sent again only when they have changed', async () => {
    const person = await createPerson()
    await load(milk, butter)
    const squeezed = { 'Accept-Encoding': 'gzip' }
    const answer = await as(person).get(ALL, squeezed)
    expect(answer.headers.get('Content-Encoding')).toBe('gzip')
    expect((JSON.parse(gunzipSync(Buffer.from(await answer.arrayBuffer())).toString()) as ShopProductList).items).toHaveLength(2)
    expect((await as(person).get(ALL, { ...squeezed, 'If-None-Match': answer.headers.get('ETag')! })).status).toBe(304)
  })

  it('of Open Food Facts are found by the words of their names, but for those a shop has', async () => {
    const person = await createPerson()
    const found = async (q: string) => ((await (await as(person).get(`/api/v1/shop-products/others?q=${encodeURIComponent(q)}`)).json()) as SimilarProductList).items.map(({ name, quantity }) => `${name} ${quantity}`)
    expect((await as(null).get('/api/v1/shop-products/others?q=twarog')).status).toBe(401)
    // Of two names that fit as well, the shorter one first.
    expect(await found('maslo')).toEqual(['Masło ekstra 200 g', 'Masło ekstra 300 g', 'Masło orzechowe 350 g'])
    expect(await found('TWARÓG tłusty')).toEqual(['Twaróg półtłusty 250 g'])
    expect(await found('sad')).toEqual(['Ser gouda null', 'Sok jabłkowy 1 l'])
    for (const none of ['', 'se', 'maslo sad']) expect(await found(none)).toEqual([])
    await load(milk, butter)
    expect(await found('maslo ekstra')).toEqual(['Masło ekstra 300 g'])
  })

  it('for small children are not food everybody finds, and have no score', async () => {
    const person = await createPerson()
    await load(milk, { ...milk, id: '0000000002', name: 'Mus jabłko banan 100 g', category: null, aisle: 'other', amount: 100, unit: 'g', forChildren: true })
    expect(await foodsThere()).toBe(1)
    const { items } = (await (await as(person).get(ALL)).json()) as ShopProductList
    expect(items.map(({ foodId, per100From, score }) => [foodId, per100From, score === null])).toEqual([[shopFoodId(milk), 'label', false], [null, 'label', true]])
  })

  it('show their photographs', async () => {
    const person = await createPerson()
    await load(milk, butter)
    writePicture(milk, Buffer.from('webp'))
    const picture = await as(person).get('/api/v1/shop-products/biedronka-0000000001/picture')
    expect([picture.status, picture.headers.get('Content-Type'), await picture.text()]).toEqual([200, 'image/webp', 'webp'])
    expect((await as(null).get('/api/v1/shop-products/biedronka-0000000001/picture')).status).toBe(401)
    for (const id of ['lidl-11000001', 'lidl-99']) expect((await as(person).get(`/api/v1/shop-products/${id}/picture`)).status).toBe(404)
    expect((await as(person).get(`/api/v1/shop-products/${encodeURIComponent('../shop-products')}/picture`)).status).toBe(422)
  })

  it('are there once where the shop lists them twice, though both are kept, with their photographs and as food', async () => {
    const person = await createPerson()
    // A dessert that only the photographs tell apart, and one of its flavours listed again.
    const [vanilla, chocolate, again] = ['0000000005', '0000000006', '0000000007'].map((id) => ({ ...milk, id, name: 'Deser testowy z sosem 200 g', brand: 'Zott', amount: 200, unit: 'g' as const, per100: null }))
    for (const [product, photograph] of [[vanilla, 'vanilla'], [chocolate, 'chocolate'], [again, 'vanilla']] as const) writePicture(product!, Buffer.from(photograph))
    await load(milk, vanilla!, chocolate!, { ...again!, per100: milk.per100 })
    const { items } = (await (await as(person).get(ALL)).json()) as ShopProductList
    // It says more, for it has values.
    expect(items.map(({ id, sameAs }) => [id, ...sameAs.map((twin) => twin.id)])).toEqual([['biedronka-0000000006'], ['biedronka-0000000007', 'biedronka-0000000005'], ['biedronka-0000000001']])
    for (const id of ['0000000005', '0000000007']) expect(await (await as(person).get(`/api/v1/shop-products/biedronka-${id}/picture`)).text()).toBe('vanilla')

    await load({ ...milk, ingredients: 'mleko' }, { ...milk, id: '0000000009', ingredients: 'Mleko.' })
    expect(await foodsThere()).toBe(2)
    const once = (await (await as(person).get(ALL)).json()) as ShopProductList
    // The other one is still known by its own name, page and food.
    expect(once.items.map(({ id, sameAs, foodId }) => [id, sameAs, foodId])).toEqual([['biedronka-0000000001', [{ id: 'biedronka-0000000009', name: milk.name, brand: milk.brand, url: milk.url, foodId: shopFoodId({ ...milk, id: '0000000009' }) }], shopFoodId(milk)]])
  })

  it('lend their prices to the shopping list of a person who goes to that chain', async () => {
    replaceShopCatalog(SHOPS)
    try {
      const person = await createPerson()
      await load(milk, butter, { ...butter, id: '11000002', readOn: '2026-05-01' })
      const prices = async (...names: string[]) => ((await (await as(person).post('/api/v1/prices/of-names', { date: TODAY, names })).json()) as { items: Price[] }).items
      expect(await prices('masło')).toEqual([])
      await as(person).put(`/api/v1/shops/${newId()}`, { sourceId: 'node/1' })
      for (const name of ['masło', 'Masło ekstra (PILOS)']) expect(await prices(name, 'mleko')).toEqual([{ id: `site:lidl-11000001:lidl:${normaliseText(name)}`, chain: 'Lidl', name: 'Masło ekstra (PILOS)', product: null, foodId: null, priceGr: 499, amount: null, unit: null, loose: false, source: 'site', seenOn: '2026-12-20', shopId: null, askedAs: name }])
      // One that names its last day holds until then.
      await load({ ...butter, priceFrom: '2026-12-14', priceTo: '2026-12-20' }, { ...butter, id: '11000002', name: 'Masło klarowane', priceFrom: '2026-12-18', priceTo: TODAY })
      expect((await prices('masło')).map(({ id }) => id)).toEqual(['site:lidl-11000002:lidl:maslo'])
      expect(((await (await as(person).get(ALL)).json()) as ShopProductList).items.map(({ priceTo }) => priceTo).sort()).toEqual(['2026-12-20', TODAY])
    } finally {
      replaceShopCatalog(null)
    }
  })

  it('with values are food everybody finds, loaded again without a second row, and are what an offer of that name is about', async () => {
    const seed = async (...products: (typeof milk)[]) => {
      await load(...products)
      return foodsThere()
    }
    expect(await foodsThere()).toBe(0)
    // The butter has the values of its barcode. A guess after similar products is not enough to count a day with, and food for children is not in the search.
    const biscuits = { ...butter, id: '11000002', name: 'Herbatniki maślane', brand: null, category: 'sweets' as const, barcode: null }
    expect(await seed(milk, butter, biscuits, { ...milk, id: '0000000002', name: 'Mleczko testowe', forChildren: true })).toBe(2)
    const butters = (await (await as(await createPerson()).get(`/api/v1/foods?q=${encodeURIComponent('masło ekstra pilos')}`)).json()) as { items: Food[] }
    expect(butters.items[0]).toMatchObject({ id: shopFoodId(butter), brand: 'PILOS', kcal: 748, source: 'custom', custom: false })
    expect(await seed({ ...milk, per100: { ...milk.per100!, kcal: 61 } })).toBe(1)
    const person = await createPerson()
    const found = (await (await as(person).get(`/api/v1/foods?q=${encodeURIComponent('mleko testowe')}`)).json()) as { items: Food[] }
    expect(found.items[0]).toMatchObject({ id: shopFoodId(milk), brand: 'Mleczna Dolina', kcal: 61, source: 'custom', custom: false })
    // One that turns out to be for children is taken out of the search, until the shop puts it right.
    const search = async () => ((await (await as(person).get(`/api/v1/foods?q=${encodeURIComponent('mleko testowe')}`)).json()) as { items: Food[] }).items.map(({ id, kcal }) => [id, kcal])
    expect(await seed({ ...milk, forChildren: true })).toBe(0)
    expect(await search()).not.toContainEqual([shopFoodId(milk), expect.anything()])
    expect(await seed({ ...milk, per100: { ...milk.per100!, kcal: 61 } })).toBe(1)
    expect(await search()).toContainEqual([shopFoodId(milk), 61])

    replaceSites(leafletSites({}))
    const offer = { chain: 'Biedronka', product: 'mleko', category: 'dairy_eggs', amount: 1000, unit: 'ml', priceGr: 299, regularPriceGr: null, condition: null, validFrom: '2026-12-20', validTo: '2026-12-23' }
    const [same, other] = [newId(), newId()]
    await as(person).put('/api/v1/offers', { items: [{ id: same, offer: { ...offer, name: 'Mleko testowe Mleczna Dolina, 1 l' } }, { id: other, offer: { ...offer, name: 'Mleko bez laktozy Mleczna Dolina, 1 l' } }] })
    await db.insert(leafletSettings).values({ userId: person.id, on: true, everyDays: 2, chains: ['Biedronka'] })
    await loadSites(person.id, ['Biedronka'], TODAY, () => new Date('2026-12-21T10:00:00Z'))
    const { items } = (await (await as(person).get(`/api/v1/offers?date=${TODAY}`)).json()) as { items: Offer[] }
    expect(items.find(({ id }) => id === same)?.matched).toMatchObject({ foodId: shopFoodId(milk), by: 'chain', per100: { kcal: 61 } })
    expect(items.find(({ id }) => id === other)?.matched).toBeNull()

    // A food taken back is what no offer is about, neither one matched before nor a new one.
    await seed({ ...milk, forChildren: true })
    const again = newId()
    await as(person).put('/api/v1/offers', { items: [{ id: again, offer: { ...offer, name: 'Mleko testowe Mleczna Dolina, 1 l', priceGr: 279, validTo: '2026-12-22' } }] })
    await loadSites(person.id, ['Biedronka'], TODAY, () => new Date('2026-12-21T11:00:00Z'))
    const now = ((await (await as(person).get(`/api/v1/offers?date=${TODAY}`)).json()) as { items: Offer[] }).items
    expect([same, again].map((id) => now.find((one) => one.id === id)!.matched)).toEqual([null, null])
    expect(await db.select({ food: offers.productFoodId, by: offers.productBy }).from(offers).where(eq(offers.id, again))).toEqual([{ food: null, by: null }])
  })
})
