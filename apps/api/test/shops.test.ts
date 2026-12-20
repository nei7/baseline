import { type NearbyShop, type PlaceList, type Shop, newId } from '@baseline/shared'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { replaceShopCatalog, shopOf, shopsNear } from '../src/shops/catalog'
import { type Person, as, createPerson } from './helpers'
import { CORNER, SHOPS } from './setup/shops'

beforeAll(() => replaceShopCatalog(SHOPS))
afterAll(() => replaceShopCatalog(null))

const places = async (who: Person, query: string) => ((await (await as(who).post('/api/v1/shops/places', { query })).json()) as PlaceList).places
const mine = async (who: Person) => ((await (await as(who).get('/api/v1/shops')).json()) as { items: Shop[] }).items

describe('shops nearby', () => {
  it('come the nearest first, with how far they are and the day they were known', async () => {
    const person = await createPerson()
    const response = await as(person).post('/api/v1/shops/nearby', { ...CORNER, radiusM: 1000 })
    expect(response.status).toBe(200)
    const { items, asOf } = (await response.json()) as { items: NearbyShop[], asOf: string }
    expect(asOf).toBe('2026-12-20')
    expect(items.map((shop) => shop.name)).toEqual(['Lidl', 'U Zosi', 'Żabka Długa', 'Biedronka'])
    expect(items[0]).toEqual({ sourceId: 'node/1', name: 'Lidl', chain: 'Lidl', kind: 'supermarket', address: 'Projektowa 1, Lublin', lat: 51.2503, lon: 22.5702, openingHours: 'Mo-Sa 06:00-22:00; Su off', distanceM: 36 })
    expect(items[2]).toMatchObject({ chain: 'Żabka', kind: 'convenience' })
    expect(items[1]).toMatchObject({ address: null, chain: 'U Zosi' })
  })

  it('are only those within reach', async () => {
    const person = await createPerson()
    const near = async (radiusM: number) => ((await (await as(person).post('/api/v1/shops/nearby', { ...CORNER, radiusM })).json()) as { items: NearbyShop[] }).items.length
    expect([await near(100), await near(20_000)]).toEqual([2, 5])
    expect((await as(person).post('/api/v1/shops/nearby', { ...CORNER, radiusM: 100_000 })).status).toBe(422)
    expect((await as(person).post('/api/v1/shops/nearby', { lat: 91, lon: 0, radiusM: 1000 })).status).toBe(422)
  })
})

describe('a crowded corner', () => {
  it('leaves room for a supermarket behind a hundred small shops', () => {
    const small = Array.from({ length: 100 }, (_, index): (typeof SHOPS)['shops'][number] => [`node/${100 + index}`, 'Żabka', 0, 'c', null, null, null, CORNER.lat, CORNER.lon, null])
    replaceShopCatalog({ ...SHOPS, shops: [...small, ...SHOPS.shops] })
    try {
      const { items } = shopsNear(CORNER, 1000)
      expect(items.filter((shop) => shop.kind === 'convenience')).toHaveLength(60)
      expect(items.filter((shop) => shop.kind === 'supermarket').map((shop) => shop.name)).toEqual(['Lidl', 'Biedronka'])
      expect(items.map((shop) => shop.distanceM)).toEqual(items.map((shop) => shop.distanceM).toSorted((a, b) => a - b))
    } finally {
      replaceShopCatalog(SHOPS)
    }
  })
})

describe('places', () => {
  it('are found by a town, a street in it or a postcode, with or without Polish letters', async () => {
    const person = await createPerson()
    expect(await places(person, 'lublin')).toEqual([{ label: 'Lublin', lat: 51.2512, lon: 22.5702 }])
    expect((await places(person, 'Lublin, ul. Dluga 7')).map((place) => place.label)).toEqual(['Lublin, Długa'])
    expect(await places(person, '20-209')).toEqual([{ label: '20-209 Lublin', lat: 51.2503, lon: 22.5702 }])
    expect((await places(person, '20-346 Lublin Długa')).map((place) => place.label)).toEqual(['Lublin, Długa'])
    // No shop says it is on this street, but the town is known.
    expect((await places(person, 'Lublin, Nieznana 4')).map((place) => place.label)).toEqual(['Lublin'])
    // A street alone could be anywhere, and half a word is a beginning.
    expect(await places(person, 'Projektowa')).toEqual([])
    expect((await places(person, 'świd')).map((place) => place.label)).toEqual(['Świdnik'])
    expect(await places(person, 'Atlantyda')).toEqual([])
    expect(await places(person, '12')).toEqual([])
  })

  it('are the town itself when its whole name was typed, not the ones that have it in theirs', async () => {
    const person = await createPerson()
    const [lidl, ...others] = SHOPS.shops
    replaceShopCatalog({ ...SHOPS, shops: [lidl!, ...others, ['node/8', 'Dino', 0, 's', null, 'Lublin Mały', null, 53, 20, null]] })
    try {
      expect((await places(person, 'Lublin')).map((place) => place.label)).toEqual(['Lublin'])
      expect((await places(person, 'Lubl')).map((place) => place.label)).toEqual(['Lublin', 'Lublin Mały'])
    } finally {
      replaceShopCatalog(SHOPS)
    }
  })

  it('of one name are told apart', async () => {
    const person = await createPerson()
    expect((await places(person, 'Nowa Wieś')).map((place) => place.label).sort()).toEqual(['Nowa Wieś (05-806)', 'Nowa Wieś (62-300)'])
  })
})

describe('the shops a person goes to', () => {
  it('are copies, added once however often that is asked', async () => {
    const person = await createPerson()
    const id = newId()
    for (let time = 0; time < 2; time++) expect(await (await as(person).put(`/api/v1/shops/${id}`, { sourceId: 'node/1' })).json()).toMatchObject({ id, name: 'Lidl', address: 'Projektowa 1, Lublin' })
    // The same shop from another device keeps the id it has.
    expect(await (await as(person).put(`/api/v1/shops/${newId()}`, { sourceId: 'node/1' })).json()).toMatchObject({ id })
    expect(await mine(person)).toHaveLength(1)

    for (let time = 0; time < 2; time++) expect((await as(person).delete(`/api/v1/shops/${id}`)).status).toBe(200)
    expect(await mine(person)).toEqual([])
    expect((await as(person).put(`/api/v1/shops/${id}`, { sourceId: 'node/1' })).status).toBe(409)
    expect((await as(person).put(`/api/v1/shops/${newId()}`, { sourceId: 'node/1' })).status).toBe(200)
  })

  it('have to be in the list of shops, one under each id', async () => {
    const person = await createPerson()
    const id = newId()
    expect((await as(person).put(`/api/v1/shops/${id}`, { sourceId: 'node/999' })).status).toBe(422)
    expect((await as(person).put(`/api/v1/shops/${id}`, { sourceId: 'Lidl' })).status).toBe(422)
    expect((await as(person).put(`/api/v1/shops/${id}`, { sourceId: 'node/1' })).status).toBe(200)
    expect((await as(person).put(`/api/v1/shops/${id}`, { sourceId: 'way/2' })).status).toBe(409)
  })
})

describe('the file that ships with the server', () => {
  it('has the shops of the whole country', () => {
    replaceShopCatalog(null)
    try {
      // The middle of Warsaw, Kraków and Gdańsk.
      for (const at of [{ lat: 52.2297, lon: 21.0122 }, { lat: 50.0614, lon: 19.9372 }, { lat: 54.3521, lon: 18.6464 }]) {
        const { items } = shopsNear(at, 1500)
        expect(items.length).toBeGreaterThan(20)
        expect(shopOf(items[0]!.sourceId)).toMatchObject({ name: items[0]!.name })
      }
    } finally {
      replaceShopCatalog(SHOPS)
    }
  })
})
