/** Prices outside offers: those paid, those before an offer in a leaflet, and the copy of Open Prices. */
import { type Price, type PriceInput, newId } from '@baseline/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { replaceOpenPrices } from '../src/prices/open-prices'
import { replaceShopCatalog } from '../src/shops/catalog'
import { type Person, as, createPerson } from './helpers'
import { OPEN_PRICES } from './setup/open-prices'
import { SHOPS } from './setup/shops'

const DAY = '2026-12-20'
const milk: PriceInput = { chain: 'Biedronka', name: 'Mleko 2% Łaciate', foodId: null, priceGr: 429, amount: 1000, unit: 'ml', loose: false, paidOn: '2026-12-18' }

const prices = async (who: Person, date = DAY) => (await (await as(who).get(`/api/v1/prices?date=${date}`)).json()) as { items: Price[], openPricesAsOf: string | null }

beforeAll(() => {
  replaceShopCatalog(SHOPS)
  replaceOpenPrices(OPEN_PRICES)
})
afterAll(() => {
  replaceShopCatalog(null)
  replaceOpenPrices(null)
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

  it('refuses an amount without a unit, and a food that does not exist', async () => {
    const person = await createPerson()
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
      { id: offerId, chain: 'Lidl', name: 'masło', foodId: null, priceGr: 799, amount: 200, unit: 'g', loose: false, source: 'leaflet', seenOn: '2026-12-15', shopId: null }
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
