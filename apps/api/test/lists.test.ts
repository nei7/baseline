/** The shops whose lists say almost all of a product: read into tiles by a file for each, and put into the database by one that is the same for all. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ShopProductQuerySchema, addDays } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/db/client'
import { shopLooks, shopProducts } from '../src/db/schema'
import { replaceSites } from '../src/http/asking'
import { pictureAddress, replaceProductCatalog } from '../src/nutrition/product-catalog'
import { useDataFolder } from '../src/products/folder'
import { putList, refreshList } from '../src/products/lists'
import { sitePricesOf } from '../src/products/asked-prices'
import { listShopProducts } from '../src/products/service'
import { productsOf, putProducts } from '../src/products/store'
import { type ListedShop, type Tile, amountOf, listOf, takenFrom } from '../src/products/tiles'
import { leafletSites } from './setup/leaflets'
import { PRODUCTS } from './setup/products'
import { NOBODY, emptyShelf } from './setup/shop-products'

const TODAY = '2026-12-25'
const tile = (id: string, name: string, more: Partial<Tile> = {}): Tile => ({ id, name, url: `https://sklep.example/${id}`, path: ['Nabiał', 'Sery'], ...more })

let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'lists-'))
  useDataFolder(folder)
})
afterEach(async () => {
  replaceSites(null)
  vi.restoreAllMocks()
  await emptyShelf()
  useDataFolder(null)
  rmSync(folder, { recursive: true, force: true })
})

const facts = (one: Tile) => takenFrom(one, TODAY)?.facts

describe('a tile of a shop', () => {
  it.each([
    ['Ser gouda 150 g', null, 150, 'g'],
    ['Napój gazowany 6 x 330 ml', null, 1980, 'ml'],
    ['Tortilla pszenna (6 x 40 g) 240 g', null, 240, 'g'],
    ['Ogórki konserwowe 880 g / 430 g', null, 880, 'g'],
    ['Szynka', '25 dag', 250, 'g'],
    ['Sok jabłkowy', '33 cl', 330, 'ml'],
    ['Woda', '1,5 litra', 1500, 'ml'],
    ['Jajka', '10 sztuk', 10, 'piece'],
    ['Mąka typ 500', '1 kg', 1000, 'g'],
    ['Herbata', 'opakowanie', null, null],
    ['Herbata malinowa 20*1,5g', null, 30, 'g'],
    ['Kasza jaglana', '4 × 100 g', 400, 'g'],
    ['Herbata czarna 100 torebek x 2 g', null, 200, 'g'],
    ['Herbata czarna 25tx2g', null, 50, 'g'],
    ['Lizaki 80 szt. x 8g', null, 640, 'g'],
    ['Tortilla 280 g (4 szt x 25 cm)', '280 g', 280, 'g'],
    ['Herbatka dzika róża (20 tb.) 3.5 g', null, 70, 'g'],
    ['Herbata czarna (20 torebek) 30 g', null, 30, 'g'],
    ['Jogurt naturalny 370g+30g', null, 400, 'g'],
    ['Napój 2 l + 200 ml gratis', null, 2200, 'ml'],
    ['Kotleciki z kurczaka 250 g + sos 25 ml', null, 250, 'g'],
    ['Szynka 90 g + 10 g (100 g)', '90 g + 10 g', 100, 'g'],
    // A weight says more than a count, unless the name has a weight as well: that may be of one, or of all.
    ['Cebula 6-8 szt.', '1 kg', 1000, 'g'],
    ['Jaja z chowu ekologicznego - 10 szt. BIO', '1 szt.', 10, 'piece'],
    ['Baton 30 g 24 szt.', '30 g', 24, 'piece'],
    ['Tuszka z kurczaka 1400-2100 g', 'ok. 1.8 kg', 1800, 'g'],
    ['Tuszka z kurczaka 1400-2100 g', null, null, null],
    ['Makaron no55 - 500g', null, 500, 'g']
  ])('%s, %s: %s %s', (name, size, amount, unit) => expect(amountOf(name, size)).toEqual({ amount, unit }))

  it('has its name without the brand, and is not shouted', () => {
    expect(facts(tile('1', 'SEREK WIEJSKI LEKKI 200 G', { brand: 'PIĄTNICA' }))).toMatchObject({ name: 'Serek wiejski lekki 200 g', brand: 'Piątnica', amount: 200, unit: 'g' })
    expect(facts(tile('2', 'DR. OETKER Budyń waniliowy 40 g', { brand: 'DR. OETKER' }))).toMatchObject({ name: 'Budyń waniliowy 40 g', brand: 'Dr. Oetker' })
    expect(facts(tile('3', 'COCA-COLA Napój 1 l', { brand: 'COCA-COLA' }))).toMatchObject({ name: 'Napój 1 l', brand: 'Coca-Cola' })
    expect(facts(tile('4', '*Jabłka  Golden BIO 1 kg #'))).toMatchObject({ name: 'Jabłka Golden BIO 1 kg', amount: 1000 })
  })

  it('says that its price is for a kilogram elsewhere than in its name', () => {
    const weighed = (name: string, byWeight = true) => facts(tile('1', name, { byWeight }))?.name
    expect(['Jabłka (kg)', 'SZYNKA WIEP.KG. ', 'Kiełbasa lisiecka kg Dobre Pole', 'Ser 1,5 kg', 'Raki 21 szt./kg', 'Krówka mleczna, luz', 'Mango suszone kg luz Nux'].map((name) => weighed(name))).toEqual(['Jabłka', 'Szynka wiep.', 'Kiełbasa lisiecka Dobre Pole', 'Ser 1,5 kg', 'Raki 21 szt./kg', 'Krówka mleczna', 'Mango suszone Nux'])
    expect(weighed('Ser na kg', false)).toBe('Ser na kg')
  })

  it('has no word of what one gets back for the bottle', () => {
    const drink = (name: string) => facts(tile('1', name, { path: ['Napoje'], size: '50 g' }))
    for (const words of [' + kaucja 50 gr', ' do ceny doliczana jest kaucja 0,50 zł.', ' KAUCJA DRS', ' + 50 gr kaucji', ' (cena zawiera 1 zł kaucji za butelkę)', ' do ceny + kaucja 50 g']) {
      expect(drink(`Woda gazowana 1,5l${words}`)).toMatchObject({ name: 'Woda gazowana 1,5l', amount: 1500, unit: 'ml' })
    }
    expect(drink('Kaucja za butelkę')).toBeUndefined()
  })

  it.each([
    ['Ser topiony Hochland 90 g', 'Hochland', 'Ser topiony 90 g', 'Hochland'],
    ['CAŁUSKI 140G KOPERNIK', 'Kopernik', 'Całuski 140g', 'Kopernik'],
    ['Hortex - Kopytka - 400 g', 'Hortex', 'Kopytka - 400 g', 'Hortex'],
    ['Przekąska jabłkowa BobSnail, 30 g', 'Bob Snail', 'Przekąska jabłkowa, 30 g', 'Bob Snail'],
    // It would be cut in two, or be nothing but a size.
    ['Lody z Oreo 480 ml', 'Oreo', 'Lody z Oreo 480 ml', 'Oreo'],
    ['Coca-Cola 1 l', 'Coca-Cola', 'Coca-Cola 1 l', null]
  ])('%s of %s is %s', (whole, by, name, brand) => expect(facts(tile('1', whole, { brand: by }))).toMatchObject({ name, brand }))

  it('keeps its brand in its name where all the rest is a taste', () => {
    const called = (whole: string, by: string, path: string[] = []) => {
      const { name, brand } = facts(tile('1', whole, { brand: by, path }))!
      return [name, brand]
    }
    expect(called('Pringles Papryka 165 g', 'Pringles')).toEqual(['Pringles Papryka 165 g', null])
    expect(called('TOBLERONE Mleko 35 g', 'TOBLERONE')).toEqual(['Toblerone Mleko 35 g', null])
    // Some shops give the brand apart.
    expect(called('Śliwka Nałęczowska 190 g', 'Solidarność')).toEqual(['Solidarność Śliwka Nałęczowska 190 g', null])
    // The shelf alone says what it is: nothing is known of the brand.
    expect(called('Rolnik Żurawina cała 300 g', 'Rolnik', ['Dżemy i konfitury'])).toEqual(['Żurawina cała 300 g', 'Rolnik'])
    // Its name says it, and a spice is what it is called.
    expect(called('Crunchips Papryka chipsy 130 g', 'Crunchips')).toEqual(['Papryka chipsy 130 g', 'Crunchips'])
    expect(called('Prymat Papryka słodka 20 g', 'Prymat')).toEqual(['Papryka słodka 20 g', 'Prymat'])
  })

  it('costs what it costs outside an offer, and the offer stands next to that', () => {
    expect(takenFrom(tile('1', 'Ser gouda 150 g', { priceGr: 499, regularPriceGr: 699, offerFrom: '2026-12-20', offerTo: '2026-12-27' }), TODAY)).toMatchObject({ facts: { priceGr: 699 }, offer: { priceGr: 499, from: '2026-12-20', to: '2026-12-27', onOffer: true } })
    // Until when, nobody says: what it costs always is all there is to know.
    expect(takenFrom(tile('1', 'Ser gouda 150 g', { priceGr: 499, regularPriceGr: 699 }), TODAY)).toMatchObject({ facts: { priceGr: 699 }, offer: null })
    // A leaflet has only the price of its days.
    expect(takenFrom(tile('1', 'Ser gouda 150 g', { priceGr: 499, offerFrom: '2026-12-22', offerTo: '2026-12-27' }), TODAY)).toMatchObject({ facts: { priceGr: 499, priceFrom: '2026-12-22', priceTo: '2026-12-27' }, offer: null })
    expect(facts(tile('1', 'Ser gouda 150 g', { priceGr: 499, offerTo: '2026-12-24' }))?.priceGr).toBeNull()
    expect(facts(tile('1', 'Pomidory 500 g', { byWeight: true, priceGr: 1299 }))).toMatchObject({ amount: 1000, unit: 'g', loose: true, priceGr: 1299 })
  })

  it('has no price that nobody would pay', () => {
    expect([49900, 99900, 99990, 999900].map((priceGr) => facts(tile('1', 'Ser gouda 150 g', { priceGr }))?.priceGr)).toEqual([49900, null, null, null])
  })

  it('has no size that its price speaks against', () => {
    const size = (name: string, priceGr: number, more: Partial<Tile> = {}) => facts(tile('1', name, { priceGr, ...more }))?.amount
    // Of one sachet, of nobody knows how many.
    expect([size('Herbata czarna 2 g', 1199), size('Szafran 2 g', 13134), size('Herbata czarna 100 g', 1199)]).toEqual([null, 2, 100])
    // A comma that has moved, and the price of one lollipop.
    expect([size('Algi suszone 2.7 kg', 169), size('Lizaki 2400 g', 229), size('Cukier 1 kg', 149)]).toEqual([null, null, 1000])
    expect([size('Woda źródlana 5 l', 199, { path: ['Napoje', 'Woda'] }), size('Ziemniaki 5 kg', 399, { path: ['Warzywa'] })]).toEqual([5000, 5000])
  })

  it('says only what can be true', () => {
    expect(facts(tile('1', 'Ser gouda 150 g', { barcode: '5900000000015', per100: { kcal: 340, proteinG: 25, fatG: 27, carbsG: 0 } }))).toMatchObject({ barcode: '5900000000015', per100: { kcal: 340, saltG: null } })
    expect(facts(tile('1', 'Ser gouda 150 g', { barcode: '5900000000016', per100: { kcal: 3400, proteinG: 25, fatG: 27, carbsG: 0 } }))).toMatchObject({ barcode: null, per100: null })
    // What a shop weighs has a number of the shop.
    expect(facts(tile('1', 'Ser gouda', { barcode: '2900000000018' }))?.barcode).toBeNull()
    expect(facts(tile('zł/1', 'Ser gouda'))).toBeUndefined()
    expect(facts(tile('1', '500'))).toBeUndefined()
  })

  it('has a list of ingredients only when it is whole', () => {
    expect(listOf('Składniki: mleko, sól, kultury bakterii')).toBe('mleko, sól, kultury bakterii')
    expect(listOf('mleko, sól, barwnik (karoteny')).toBeNull()
    expect(listOf('brak')).toBeNull()
    expect(listOf(null)).toBeNull()
  })
})

describe('the list of a shop', () => {
  const shop = { chain: 'Testowy' }
  const names = async () => (await productsOf(['Testowy'])).map(({ name }) => name)

  it('puts in what is new, goes on with what is known, and lets go of what is not there for weeks', async () => {
    await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 599 }), tile('2', 'Ser edamski 150 g', { priceGr: 649 }), tile('3', 'Twaróg 250 g')], addDays(TODAY, -35))
    await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 599 }), tile('2', 'Ser edamski 150 g', { priceGr: 699 })], addDays(TODAY, -7))
    // The curd was seen four weeks before.
    expect(await names()).toEqual(['Ser gouda 150 g', 'Ser edamski 150 g', 'Twaróg 250 g'])
    expect(await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 599 }), tile('2', 'Ser edamski 150 g', { priceGr: 699 })], TODAY)).toEqual({ products: 2, gone: 1 })
    const [gouda, edam, ...others] = await productsOf(['Testowy'])
    expect(others).toEqual([])
    expect(gouda?.prices).toEqual([{ priceGr: 599, amount: 150, unit: 'g', from: addDays(TODAY, -35), to: TODAY }])
    expect(edam?.prices).toEqual([
      { priceGr: 649, amount: 150, unit: 'g', from: addDays(TODAY, -35), to: addDays(TODAY, -35) },
      { priceGr: 699, amount: 150, unit: 'g', from: addDays(TODAY, -7), to: TODAY }
    ])
    // It is back, with what it has cost.
    await putList(shop, [tile('1', 'Ser gouda 150 g'), tile('3', 'Twaróg 250 g', { priceGr: 399 })], addDays(TODAY, 7))
    expect(await names()).toContain('Twaróg 250 g')
  })

  it('keeps what is on no list any more, but still on its site', async () => {
    await putList(shop, [tile('1', 'Ser gouda 150 g'), tile('2', 'Ser edamski 150 g'), tile('3', 'Twaróg 250 g')], addDays(TODAY, -35))
    expect(await putList(shop, [tile('1', 'Ser gouda 150 g')], TODAY, new Set(['3', '4']))).toEqual({ products: 1, gone: 1 })
    expect((await productsOf(['Testowy'])).map(({ name, readOn }) => [name, readOn])).toEqual([['Ser gouda 150 g', TODAY], ['Twaróg 250 g', TODAY]])
  })

  it('knows a price that is still to come, and asks for it from its first day on', async () => {
    await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 499, offerFrom: '2026-12-28', offerTo: '2026-12-31' })], TODAY)
    const priced = async (date: string) => (await listShopProducts(NOBODY, ShopProductQuerySchema.parse({ date, priced: 'true' }))).items.map(({ priceGr, priceFrom, priceTo }) => [priceGr, priceFrom, priceTo])
    expect([await priced(TODAY), await priced('2026-12-28'), await priced('2027-01-01')]).toEqual([[], [[499, '2026-12-28', '2026-12-31']], []])
  })

  it('keeps an offer of some days next to the price', async () => {
    const onOffer = tile('1', 'Ser gouda 150 g', { priceGr: 499, regularPriceGr: 599, offerFrom: '2026-12-21', offerTo: '2026-12-27' })
    await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 599 })], addDays(TODAY, -7))
    await putList(shop, [onOffer], TODAY)
    await putList(shop, [onOffer], addDays(TODAY, 1))
    expect((await productsOf(['Testowy']))[0]).toMatchObject({
      priceGr: 599,
      prices: [
        { priceGr: 499, from: '2026-12-21', to: '2026-12-27', onOffer: true },
        { priceGr: 599, from: addDays(TODAY, -7), to: addDays(TODAY, 1) }
      ]
    })
  })

  it('says who delivers, where the shop does not show itself what it has, and whose price that is', async () => {
    await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 599, listedBy: 'wolt', shop: 'Kraków, Rynek' }), tile('2', 'Ser edamski 150 g', { priceGr: 649 })], addDays(TODAY, -7))
    // From now on the shop itself has a price for it.
    await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 549 }), tile('2', 'Ser edamski 150 g', { priceGr: 649, listedBy: 'wolt' })], TODAY)
    const [gouda, edam] = (await listShopProducts(NOBODY, ShopProductQuerySchema.parse({ date: TODAY, chains: 'Testowy', order: 'name' }))).items.toSorted((a, b) => (a.id < b.id ? -1 : 1))
    expect(gouda).toMatchObject({ listedBy: 'site', pricedBy: 'site', shop: null })
    expect(edam).toMatchObject({ listedBy: 'wolt', pricedBy: 'wolt', pricedOn: TODAY })
    expect((await productsOf(['Testowy']))[0]?.prices).toEqual([
      { priceGr: 599, amount: 150, unit: 'g', from: addDays(TODAY, -7), to: addDays(TODAY, -7), by: 'wolt' },
      { priceGr: 549, amount: 150, unit: 'g', from: TODAY, to: TODAY }
    ])
    // Who delivers asks more than the shop: a shopping list is not counted by that.
    expect((await sitePricesOf(['Testowy'], ['Ser gouda', 'Ser edamski'], addDays(TODAY, -90), TODAY)).map(({ name }) => name)).toEqual(['Ser gouda 150 g'])
  })

  it('believes no list that has lost more than half', async () => {
    await putList(shop, ['1', '2', '3', '4', '5'].map((id) => tile(id, `Ser numer ${id}`)), addDays(TODAY, -7))
    await expect(putList(shop, [tile('1', 'Ser numer 1'), tile('2', 'Ser numer 2')], TODAY)).rejects.toThrow('far less')
    await expect(putList(shop, [], TODAY)).rejects.toThrow('far less')
    expect(await names()).toHaveLength(5)
  })

  it('does not go back to a list that was read before the last one', async () => {
    await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 649 })], TODAY)
    await expect(putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 599 })], addDays(TODAY, -3))).rejects.toThrow(`looked at since, on ${TODAY}`)
    expect((await productsOf(['Testowy']))[0]?.priceGr).toBe(649)
    // The same one twice is no harm.
    expect(await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 649 })], TODAY)).toEqual({ products: 1, gone: 0 })
  })

  it('has a photograph of Open Food Facts for as long as the shop shows none', async () => {
    replaceProductCatalog(PRODUCTS)
    try {
      const one = async () => (await productsOf(['Testowy']))[0]!
      const theirs = pictureAddress('5900000000015', 'front_pl.4', 400)
      // By the barcode, and by the name and the brand of just one product there.
      await putList(shop, [tile('1', 'Masło 82% 200 g', { barcode: '5900000000015' }), tile('2', 'Twaróg chudy 250 g', { brand: 'Mleczarnia Testowa' }), tile('3', 'Twaróg chudy 250 g')], TODAY)
      expect((await productsOf(['Testowy'])).map(({ photo }) => photo)).toEqual([theirs, pictureAddress('5900000000053', 'front_pl.9', 400), null])
      await putProducts([{ ...(await one()), picture: theirs }])
      const list = (photo: string | null) => [tile('1', 'Masło 82% 200 g', { barcode: '5900000000015', photo }), tile('2', 'Twaróg chudy 250 g', { brand: 'Mleczarnia Testowa' })]
      await putList(shop, list(null), addDays(TODAY, 7))
      expect(await one()).toMatchObject({ photo: theirs, picture: theirs })
      // The one that is kept is of another address now, so the new one is fetched when somebody looks.
      await putList(shop, list('https://zdjecia.example/maslo.jpg'), addDays(TODAY, 14))
      expect(await one()).toMatchObject({ photo: 'https://zdjecia.example/maslo.jpg', picture: null })
    } finally {
      replaceProductCatalog(null)
    }
  })

  it('takes a number given to another thing for that thing', async () => {
    await putList(shop, [tile('1', 'Ser gouda 150 g', { priceGr: 599, barcode: '5900000000015', ingredients: 'mleko, sól' })], addDays(TODAY, -7))
    await putList(shop, [tile('1', 'Sok jabłkowy 1 l', { priceGr: 399 })], TODAY)
    expect((await productsOf(['Testowy']))[0]).toMatchObject({ name: 'Sok jabłkowy 1 l', barcode: null, ingredients: null, prices: [{ priceGr: 399 }] })
  })
})

describe('looking at a listed shop', () => {
  const LIST = 'https://sklep.example/sery'
  const page = (id: string) => `https://sklep.example/${id}`
  const shop: ListedShop = {
    chain: 'Testowy',
    hosts: ['sklep.example'],
    photos: ['zdjecia.example'],
    list: async (ask) => (JSON.parse(await ask(LIST)) as [string, string][]).map(([id, name]) => tile(id, name)),
    page: { of: ({ url }) => url, read: (html) => (html === 'nic' ? null : { ingredients: html, barcode: '5900000000015' }) }
  }
  const list = JSON.stringify([['1', 'Ser gouda 150 g'], ['2', 'Ser edamski 150 g']])
  const lookedAt = async () => (await db.select().from(shopLooks).where(eq(shopLooks.name, 'Testowy')))[0]

  it('reads the pages of what it has not read yet, and those that are old', async () => {
    const site = leafletSites({ [LIST]: list, [page('1')]: 'Składniki: mleko, sól' })
    replaceSites(site)
    expect(await refreshList(shop, TODAY)).toEqual({ chain: 'Testowy', products: 2, gone: 0, read: 2 })
    expect(await productsOf(['Testowy'])).toMatchObject([{ ingredients: 'mleko, sól', barcode: '5900000000015', pageReadOn: TODAY }, { ingredients: null, pageReadOn: TODAY }])
    expect(await lookedAt()).toMatchObject({ asOf: TODAY, busyUntil: null })

    site.asked.length = 0
    expect(await refreshList(shop, addDays(TODAY, 7))).toMatchObject({ read: 0 })
    expect(site.asked).toEqual([LIST])
    expect((await productsOf(['Testowy']))[0]).toMatchObject({ ingredients: 'mleko, sól', readOn: addDays(TODAY, 7) })
    // One a week, the first number first, as both are equally old.
    expect(await refreshList(shop, addDays(TODAY, 90), undefined, 1)).toMatchObject({ read: 1 })
    expect((await productsOf(['Testowy'])).map(({ pageReadOn }) => pageReadOn)).toEqual([addDays(TODAY, 90), TODAY])
  })

  it('says more than the address where a page needs it', async () => {
    const site = leafletSites({ [LIST]: list, [page('1')]: 'mleko, sól', [page('2')]: 'mleko' })
    const said: [string, string | undefined][] = []
    replaceSites({ pauseMs: 0, fetch: (url, init) => (said.push([url, init.headers.Cookie]), site.fetch(url)) })
    await refreshList({ ...shop, page: { ...shop.page!, headers: ({ id }) => ({ Cookie: `punkt=${id}` }) } }, TODAY)
    expect(said).toEqual([[LIST, undefined], [page('1'), 'punkt=1'], [page('2'), 'punkt=2']])
  })

  it('takes the photograph the page has before that of Open Food Facts', async () => {
    replaceProductCatalog(PRODUCTS)
    try {
      const shows = (photo: string | null): ListedShop => ({ ...shop, page: { of: ({ url }) => url, read: () => ({ barcode: '5900000000015', photo }) } })
      replaceSites(leafletSites({ [LIST]: list, [page('1')]: 'strona', [page('2')]: 'strona' }))
      await refreshList(shows(null), TODAY, undefined, 1)
      expect((await productsOf(['Testowy'])).map(({ photo }) => photo)).toEqual([pictureAddress('5900000000015', 'front_pl.4', 400), null])
      await refreshList(shows('https://zdjecia.example/ser.jpg'), addDays(TODAY, 90))
      // Neither is lost when the list is read again without the pages.
      await refreshList(shows(null), addDays(TODAY, 97))
      expect((await productsOf(['Testowy'])).map(({ photo }) => photo)).toEqual(['https://zdjecia.example/ser.jpg', 'https://zdjecia.example/ser.jpg'])
    } finally {
      replaceProductCatalog(null)
    }
  })

  it('has the name without the brand that only the page says, also the next week', async () => {
    replaceSites(leafletSites({ [LIST]: JSON.stringify([['1', 'Ser gouda Mleczna Dolina 150 g'], ['2', 'Actimel Truskawka 100 g']]), [page('1')]: 'MLECZNA DOLINA', [page('2')]: 'ACTIMEL' }))
    const branded: ListedShop = { ...shop, page: { ...shop.page!, read: (html) => ({ brand: html }) } }
    for (const day of [TODAY, addDays(TODAY, 7)]) {
      await refreshList(branded, day)
      expect(await productsOf(['Testowy'])).toMatchObject([{ name: 'Ser gouda 150 g', brand: 'Mleczna Dolina', readOn: day }, { name: 'Actimel Truskawka 100 g', brand: null, readOn: day }])
    }
  })

  it('asks for no page of what another page has said already', async () => {
    const site = leafletSites({ [LIST]: list, [page('1')]: 'mleko, sól' })
    replaceSites(site)
    const talkative: ListedShop = { ...shop, page: { ...shop.page!, others: () => new Map([['2', { ingredients: 'mleko, sól, annato' }], ['3', { ingredients: 'woda' }]]) } }
    expect(await refreshList(talkative, TODAY)).toMatchObject({ read: 1 })
    expect(site.asked).toEqual([LIST, page('1')])
    expect(await productsOf(['Testowy'])).toMatchObject([{ ingredients: 'mleko, sól', pageReadOn: TODAY }, { ingredients: 'mleko, sól, annato', pageReadOn: TODAY }])
  })

  it('leaves everything as it was when the site does not answer', async () => {
    replaceSites(leafletSites({ [LIST]: list }))
    await refreshList(shop, TODAY)
    replaceSites(leafletSites({}))
    await expect(refreshList(shop, addDays(TODAY, 7))).rejects.toThrow('404')
    expect(await productsOf(['Testowy'])).toHaveLength(2)
    // The day of the last time stays, so that it is asked again.
    expect(await lookedAt()).toMatchObject({ asOf: TODAY, busyUntil: null })
  })

  it('is asked by one at a time', async () => {
    await db.insert(shopLooks).values({ name: 'Testowy', busyUntil: new Date(Date.now() + 60_000) })
    expect(await refreshList(shop, TODAY)).toBeNull()
    expect(await db.select().from(shopProducts)).toEqual([])
  })
})
