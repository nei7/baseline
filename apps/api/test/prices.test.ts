/** Prices outside offers: those paid, those before an offer in a leaflet, and the copy of Open Prices. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type OfferInput, type PastPrice, type Price, type PriceHistory, type PriceInput, newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from 'vitest'
import { db } from '../src/db/client'
import { offers } from '../src/db/schema'
import { replaceProductCatalog } from '../src/nutrition/product-catalog'
import { replaceOpenPrices } from '../src/prices/open-prices'
import { type ShopProduct, useShopProductsIn, writeShopProducts } from '../src/products/file'
import { replaceShopCatalog } from '../src/shops/catalog'
import { type Person, as, createPerson } from './helpers'
import { OPEN_PRICES } from './setup/open-prices'
import { PRODUCTS } from './setup/products'
import { shopProduct } from './setup/shop-products'
import { SHOPS } from './setup/shops'

const DAY = '2026-12-20'
const milk: PriceInput = { chain: 'Biedronka', name: 'Mleko 2% Łaciate', foodId: null, priceGr: 429, amount: 1000, unit: 'ml', loose: false, paidOn: '2026-12-18' }

const prices = async (who: Person, date = DAY) => (await (await as(who).get(`/api/v1/prices?date=${date}`)).json()) as { items: Price[], openPricesAsOf: string | null }

beforeAll(() => {
  replaceShopCatalog(SHOPS)
  replaceOpenPrices(OPEN_PRICES)
  replaceProductCatalog(PRODUCTS)
})
afterAll(() => {
  replaceShopCatalog(null)
  replaceOpenPrices(null)
  replaceProductCatalog(null)
})

describe('prices', () => {
  it('hold what the person paid, for half a year, and the same request twice leaves one', async () => {
    const person = await createPerson()
    const [id, old] = [newId(), newId()]
    for (let time = 0; time < 2; time++) expect(await (await as(person).put(`/api/v1/prices/${id}`, milk)).json()).toMatchObject({ id, source: 'paid', seenOn: '2026-12-18', shopId: null })
    await as(person).put(`/api/v1/prices/${old}`, { ...milk, paidOn: '2026-05-01' })
    expect((await prices(person)).items).toMatchObject([{ id, chain: 'Biedronka', priceGr: 429, amount: 1000, unit: 'ml', loose: false }])
    expect((await prices(person, '2026-10-01')).items.map((price) => price.id)).toEqual([old, id])

    await as(person).put(`/api/v1/prices/${id}`, { ...milk, priceGr: 399 })
    expect((await prices(person)).items).toMatchObject([{ id, priceGr: 399 }])
    for (let time = 0; time < 2; time++) expect((await as(person).delete(`/api/v1/prices/${id}`)).status).toBe(200)
    expect((await prices(person)).items).toEqual([])
    expect((await as(person).put(`/api/v1/prices/${id}`, milk)).status).toBe(409)
  })

  it('refuses an amount without a unit, a food that does not exist, and a day of long ago', async () => {
    const person = await createPerson()
    expect((await as(person).put(`/api/v1/prices/${newId()}`, { ...milk, paidOn: '0226-12-18' })).status).toBe(422)
    expect((await as(person).put(`/api/v1/prices/${newId()}`, { ...milk, unit: null })).status).toBe(422)
    expect((await as(person).put(`/api/v1/prices/${newId()}`, { ...milk, priceGr: 0 })).status).toBe(422)
    expect((await as(person).put(`/api/v1/prices/${newId()}`, { ...milk, foodId: newId() })).status).toBe(422)
    expect((await as(person).put(`/api/v1/prices/${newId()}`, { ...milk, amount: null, unit: null })).status).toBe(200)
  })

  it('take the price before an offer from the leaflet, as the offer is now', async () => {
    const person = await createPerson()
    const offerId = newId()
    const butter = { chain: 'Lidl', name: 'Masło ekstra Pilos', product: 'masło', category: 'dairy_eggs', amount: 200, unit: 'g', priceGr: 499, regularPriceGr: 799, condition: null, validFrom: '2026-12-15', validTo: '2026-12-24' }
    await as(person).put('/api/v1/offers', { items: [{ id: offerId, offer: butter }, { id: newId(), offer: { ...butter, regularPriceGr: null } }] })
    expect((await prices(person)).items).toEqual([
      { id: offerId, chain: 'Lidl', name: 'masło', product: null, foodId: null, priceGr: 799, amount: 200, unit: 'g', loose: false, source: 'leaflet', seenOn: '2026-12-15', shopId: null }
    ])
    await as(person).put('/api/v1/offers', { items: [{ id: offerId, offer: { ...butter, name: 'Ziemniaki luz', product: 'ziemniaki', amount: 1000, regularPriceGr: 349 } }] })
    expect((await prices(person)).items).toMatchObject([{ id: offerId, name: 'ziemniaki', priceGr: 349, loose: true }])
  })

  it('come from Open Prices only for the chains of the shops the person follows', async () => {
    const person = await createPerson()
    expect(await prices(person)).toEqual({ items: [], openPricesAsOf: '2026-12-15' })
    await as(person).put(`/api/v1/shops/${newId()}`, { sourceId: 'node/1' })
    const { items } = await prices(person)
    // Both shops of the chain: the screen puts the one the person chose first.
    expect(items).toMatchObject([
      { id: 'open-prices:101', chain: 'Lidl', name: 'Mleko 3,2%', priceGr: 389, amount: 1000, unit: 'ml', loose: false, source: 'open_prices', seenOn: '2026-12-10', shopId: 'node/1' },
      { id: 'open-prices:102', name: 'Jabłka', amount: 1000, unit: 'g', loose: true, shopId: 'node/5' }
    ])
    expect(items.length).toBe(2)
  })
})

describe('the price history', () => {
  const milkOf = (changes: Partial<OfferInput> = {}): OfferInput => ({ chain: 'Lidl', name: 'Mleko świeże 3,2% Pilos', product: 'mleko', category: 'dairy_eggs', amount: 1000, unit: 'ml', priceGr: 299, regularPriceGr: 389, condition: null, validFrom: '2026-12-14', validTo: '2026-12-20', ...changes })

  const shelve = (...products: ShopProduct[]) => {
    const folder = mkdtempSync(join(tmpdir(), 'price-history-'))
    useShopProductsIn(folder)
    writeShopProducts({ asOf: DAY, busyUntil: null, products })
    onTestFinished(() => {
      useShopProductsIn(null)
      rmSync(folder, { recursive: true, force: true })
    })
  }
  const offered = async (who: Person, ...offers: OfferInput[]) => {
    const ids = offers.map(() => newId())
    expect((await as(who).put('/api/v1/offers', { items: offers.map((offer, at) => ({ id: ids[at], offer })) })).status).toBe(200)
    return ids
  }
  const historyOf = async (who: Person, id: string, date = DAY) => {
    const answer = await as(who).get(`/api/v1/prices/history/${id}?date=${date}`)
    expect(answer.status).toBe(200)
    return ((await answer.json()) as PriceHistory).items
  }
  const told = (items: PastPrice[]) => items.map(({ source, priceGr, from, to }) => `${source} ${priceGr} ${from.slice(5)}–${to.slice(5)}`).sort()

  it('has everything known of a product: every offer, the prices before them, its site, Open Prices and the person', async () => {
    shelve(
      shopProduct({ id: '11000009', name: 'Mleko świeże 3,2%', brand: 'Pilos', amount: 1000, unit: 'ml', barcode: '5900000000015', priceGr: 399, prices: [{ priceGr: 379, amount: 1000, unit: 'ml', from: '2026-11-02', to: '2026-11-30' }, { priceGr: 399, amount: 1000, unit: 'ml', from: '2026-12-07', to: '2026-12-20' }] }),
      shopProduct({ id: '11000010', name: 'Mleko świeże 2%', brand: 'Pilos', amount: 1000, unit: 'ml', priceGr: 349 })
    )
    const person = await createPerson()
    const [now, , , later] = await offered(
      person,
      milkOf(),
      // Over for longer than a thing stays among the products.
      milkOf({ validFrom: '2026-06-01', validTo: '2026-06-07', priceGr: 279, regularPriceGr: null, condition: 'przy zakupie 6' }),
      milkOf({ name: 'Mleko świeże 2% Pilos' }),
      milkOf({ validFrom: '2026-12-28', validTo: '2027-01-03', priceGr: 199 })
    )
    const paid = newId()
    await as(person).put(`/api/v1/prices/${paid}`, { ...milk, chain: 'Lidl', name: 'Mleko świeże 3,2% (Pilos)', priceGr: 409, paidOn: '2026-03-02' })
    await as(person).put(`/api/v1/prices/${newId()}`, { ...milk, name: 'Mleko świeże 3,2% (Pilos)' })
    const all = ['leaflet 389 12-14–12-14', 'offer 279 06-01–06-07', 'offer 299 12-14–12-20', 'open_prices 389 12-10–12-10', 'paid 409 03-02–03-02', 'site 379 11-02–11-30', 'site 399 12-07–12-20']
    const items = await historyOf(person, 'lidl-11000009')
    expect(told(items)).toEqual(all)
    expect(items.find(({ source }) => source === 'paid')).toEqual({ id: paid, source: 'paid', priceGr: 409, amount: 1000, unit: 'ml', loose: false, from: '2026-03-02', to: '2026-03-02', condition: null })
    expect(items.find(({ priceGr }) => priceGr === 279)?.condition).toBe('przy zakupie 6')
    // By any of its offers it is the same thing, also by one that has not begun.
    for (const id of [now!, later!]) expect(told(await historyOf(person, id))).toEqual(all)
    expect(told(await historyOf(person, 'lidl-11000010'))).toEqual(['leaflet 389 12-14–12-14', 'offer 299 12-14–12-20', 'site 349 12-20–12-20'])
    // Nobody else has these offers and this price.
    expect(told(await historyOf(await createPerson(), 'lidl-11000009'))).toEqual(['open_prices 389 12-10–12-10', 'site 379 11-02–11-30', 'site 399 12-07–12-20'])
  })

  it('is there for a thing seen only in leaflets, without the offers the person removed', async () => {
    const person = await createPerson()
    const carp = milkOf({ chain: 'Dino', name: 'Karp luz', product: 'karp', amount: 1000, unit: 'g', regularPriceGr: null, priceGr: 1999 })
    const [first, , removed] = await offered(person, carp, { ...carp, name: 'Luz karp', validFrom: '2026-12-07', validTo: '2026-12-13', priceGr: 2199 }, { ...carp, validFrom: '2026-11-30', validTo: '2026-12-06', priceGr: 99 }, { ...carp, chain: 'Biedronka' })
    await as(person).delete(`/api/v1/offers/${removed}`)
    const items = await historyOf(person, first!)
    expect(told(items)).toEqual(['offer 1999 12-14–12-20', 'offer 2199 12-07–12-13'])
    expect(items.every(({ loose }) => loose)).toBe(true)
    // What it cost is typed in under the name on the card.
    await as(person).put(`/api/v1/prices/${newId()}`, { chain: 'Dino', name: 'Karp luz', foodId: null, priceGr: 2599, amount: 1000, unit: 'g', loose: true, paidOn: DAY })
    expect(told(await historyOf(person, first!))).toContain('paid 2599 12-20–12-20')
  })

  it('is one for a product its shop lists twice, at the address of either', async () => {
    const twice = shopProduct({ id: '11000011', name: 'Kefir', brand: 'Pilos', amount: 400, unit: 'g', priceGr: 249, ingredients: 'mleko, kultury bakterii', prices: [{ priceGr: 219, amount: 400, unit: 'g', from: '2026-10-05', to: '2026-11-30' }, { priceGr: 249, amount: 400, unit: 'g', from: '2026-12-07', to: '2026-12-20' }] })
    shelve(twice, { ...twice, id: '11000012', prices: [{ priceGr: 249, amount: 400, unit: 'g', from: '2026-12-14', to: '2026-12-20' }] })
    const person = await createPerson()
    await offered(person, milkOf({ name: 'Kefir Pilos', product: 'kefir', amount: 400, unit: 'g', priceGr: 199, regularPriceGr: null }))
    for (const id of ['lidl-11000011', 'lidl-11000012']) expect(told(await historyOf(person, id))).toEqual(['offer 199 12-14–12-20', 'site 219 10-05–11-30', 'site 249 12-07–12-20', 'site 249 12-14–12-20'])
  })

  it('knows what was typed in under the name of the other of the two', async () => {
    const one = shopProduct({ chain: 'Biedronka', id: '0000000011', name: 'Kefir 400 g', brand: 'Mleczko', category: 'dairy_eggs', amount: 400, unit: 'g', ingredients: 'mleko, kultury bakterii' })
    shelve(one, { ...one, id: '0000000012', name: 'Kefir Mleczko 400 g' })
    const person = await createPerson()
    const typed = { ...milk, foodId: null, amount: 400, unit: 'g', paidOn: DAY }
    await as(person).put(`/api/v1/prices/${newId()}`, { ...typed, name: 'Kefir 400 g (Mleczko)', priceGr: 311 })
    await as(person).put(`/api/v1/prices/${newId()}`, { ...typed, name: 'Kefir Mleczko 400 g (Mleczko)', priceGr: 322 })
    for (const id of ['biedronka-0000000011', 'biedronka-0000000012']) expect(told(await historyOf(person, id))).toEqual(['paid 311 12-20–12-20', 'paid 322 12-20–12-20'])
  })

  it('is as it was known on the day, and one offer that begins on it is there', async () => {
    shelve(shopProduct({ id: '11000013', name: 'Kefir', brand: 'Pilos', amount: 400, unit: 'g', priceGr: 259, prices: [{ priceGr: 249, amount: 400, unit: 'g', from: '2026-12-07', to: '2026-12-21' }, { priceGr: 259, amount: 400, unit: 'g', from: '2026-12-28', to: '2026-12-28' }] }))
    const person = await createPerson()
    await offered(person, milkOf({ name: 'Kefir Pilos', product: 'kefir', amount: 400, unit: 'g', priceGr: 199, regularPriceGr: null, validFrom: DAY, validTo: '2026-12-23' }))
    await as(person).put(`/api/v1/prices/${newId()}`, { ...milk, chain: 'Lidl', name: 'Kefir (Pilos)', priceGr: 269, amount: 400, unit: 'g', paidOn: '2026-12-21' })
    expect(told(await historyOf(person, 'lidl-11000013'))).toEqual(['offer 199 12-20–12-23', 'site 249 12-07–12-20'])
    expect(told(await historyOf(person, 'lidl-11000013', '2026-12-19'))).toEqual(['site 249 12-07–12-19'])
  })

  it('takes from its product how much is in a pack, and whether it is weighed', async () => {
    replaceOpenPrices({ ...OPEN_PRICES, prices: [[201, 'Lidl', 'node/1', 'Szynka', '5900000000688', 999, 500, 'g', 0, '2026-12-10'], [202, 'Biedronka', 'way/2', 'Szynka', '5900000000688', 1099, 450, 'g', 0, '2026-12-11']] })
    onTestFinished(() => replaceOpenPrices(OPEN_PRICES))
    shelve(
      shopProduct({ id: '11000014', name: 'Szynka gotowana', brand: 'Pikok', category: 'sausages', amount: 450, unit: 'g', barcode: '5900000000688' }),
      shopProduct({ id: '11000015', name: 'Papryka żółta', category: 'vegetables', amount: 1000, unit: 'g', loose: true })
    )
    const person = await createPerson()
    await offered(person, milkOf({ name: 'Papryka żółta', product: 'papryka', category: 'vegetables', unit: 'g', regularPriceGr: null }))
    // Whoever typed it in took the wrong size, and the other chain has prices of its own.
    expect(await historyOf(person, 'lidl-11000014')).toMatchObject([{ source: 'open_prices', priceGr: 999, amount: 450, unit: 'g' }])
    expect(await historyOf(person, 'lidl-11000015')).toMatchObject([{ source: 'offer', loose: true }])
  })

  it('of an offer without a product has the prices of its barcode, unless only the model has chosen that', async () => {
    const person = await createPerson()
    const [id] = await offered(person, milkOf({ regularPriceGr: null }))
    for (const [productBy, sources] of [['model', ['offer']], ['chain', ['offer', 'open_prices']], ['person', ['offer', 'open_prices']]] as const) {
      await db.update(offers).set({ productBarcode: '5900000000015', productBy }).where(eq(offers.id, id!))
      expect((await historyOf(person, id!)).map(({ source }) => source).sort()).toEqual(sources)
    }
  })

  it('is refused for what is not there, or not the person\'s', async () => {
    const person = await createPerson()
    const [id] = await offered(person, milkOf())
    const ask = async (who: Person, of: string) => (await as(who).get(`/api/v1/prices/history/${of}?date=${DAY}`)).status
    expect(await ask(await createPerson(), id!)).toBe(404)
    expect(await ask(person, newId())).toBe(404)
    expect(await ask(person, 'lidl-404')).toBe(404)
    expect(await ask(person, 'cokolwiek')).toBe(422)
    await as(person).delete(`/api/v1/offers/${id}`)
    expect(await ask(person, id!)).toBe(404)
  })
})
