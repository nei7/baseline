/** Products from the shop of Biedronka: what is read from their pages, and how they get into the app. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/db/client'
import { foods, leafletSettings } from '../src/db/schema'
import { loadSites } from '../src/leaflets/service'
import { replaceLeafletSites } from '../src/leaflets/sources'
import { SHOP_SOURCE, type ShopFood, seedShopFoods, shopFoodId, valuesOf } from '../src/nutrition/shop-foods'
import { as, createPerson } from './helpers'
import { leafletSites } from './setup/leaflets'

const table = (rows: [string, string][], per = 'W 100 g') =>
  `<table class="product-description__table"><thead><tr><th></th><th>${per}</th></tr></thead><tbody>${rows.map(([name, value]) => `<tr> <td>${name}</td> <td>${value}</td> </tr>`).join('')}</tbody></table>`
const ROLLS: [string, string][] = [['Wartość energetyczna kcal', '441 kcal'], ['Zawartość tłuszczów (ogólnie)', '15 g'], ['Kwasy tłuszczowe nasycone', '1.6 g'], ['Zawartość węglowodanów', '63 g'], ['Cukry', '5,3 g'], ['Zawartość błonnika', '3.8 g'], ['Zawartość białek', '12 g'], ['Zawartość soli', '1.5 g']]

describe('the values on the page of a product', () => {
  it('are read under both names the shop gives them', () => {
    expect(valuesOf(`<table class="product-description__table"><tr><td>Inne</td></tr></table>${table(ROLLS)}`)).toEqual({ kcal: 441, fatG: 15, satFatG: 1.6, carbsG: 63, sugarsG: 5.3, fiberG: 3.8, proteinG: 12, saltG: 1.5 })
    expect(valuesOf(table([['Wartość energetyczna', '253 kJ / 60 kcal'], ['Tłuszcz', '0.9 g'], ['w tym kwasy tłuszczowe nasycone', '0.6 g'], ['Węglowodany', '10 g'], ['w tym cukry', '10 g'], ['Białko', '2.9 g'], ['Sól', '0.11 g']], 'W 100 ml'))).toEqual({ kcal: 60, fatG: 0.9, satFatG: 0.6, carbsG: 10, sugarsG: 10, fiberG: null, proteinG: 2.9, saltG: 0.11 })
  })

  it('are left out when they are missing, of a portion, or impossible', () => {
    expect(valuesOf('<html>')).toBeNull()
    expect(valuesOf(table(ROLLS.slice(0, 6)))).toBeNull()
    expect(valuesOf(table(ROLLS, 'W porcji'))).toBeNull()
    expect(valuesOf(table([['Wartość energetyczna', '44 kcal'], ...ROLLS.slice(1)]))).toBeNull()
  })
})

describe('the products', () => {
  const folder = mkdtempSync(join(tmpdir(), 'shop-foods-'))
  afterEach(async () => {
    replaceLeafletSites(null)
    vi.restoreAllMocks()
    // One database for all the tests, and others count the catalogue.
    await db.delete(foods).where(eq(foods.source, SHOP_SOURCE))
    rmSync(folder, { recursive: true, force: true })
  })

  it('are found by everybody, loaded again without a second row, and are what an offer of that name is about', async () => {
    const milk: ShopFood = { id: '0000000001', name: 'Mleko testowe 1 l', brand: 'Mleczna Dolina', category: 'dairy_eggs', kcal: 60, proteinG: 3, fatG: 3.2, carbsG: 4.7, fiberG: null, sugarsG: 4.7, satFatG: 2, saltG: 0.1 }
    const path = join(folder, 'foods.json')
    const load = async (food: ShopFood) => {
      writeFileSync(path, JSON.stringify({ meta: { source: 'x', asOf: '2026-12-21' }, foods: [food] }))
      return db.transaction((tx) => seedShopFoods(tx, path))
    }
    expect(await db.transaction((tx) => seedShopFoods(tx, join(folder, 'none.json')))).toBe(0)
    await load(milk)
    expect(await load({ ...milk, kcal: 61 })).toBe(1)
    const person = await createPerson()
    const found = (await (await as(person).get(`/api/v1/foods?q=${encodeURIComponent('mleko testowe')}`)).json()) as { items: object[] }
    expect(found.items[0]).toMatchObject({ id: shopFoodId(milk.id), brand: 'Mleczna Dolina', kcal: 61, source: 'custom', custom: false })

    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    replaceLeafletSites(leafletSites({}))
    const offer = { chain: 'Biedronka', product: 'mleko', category: 'dairy_eggs', amount: 1000, unit: 'ml', priceGr: 299, regularPriceGr: null, condition: null, validFrom: '2026-12-20', validTo: '2026-12-23' }
    const [same, other] = [newId(), newId()]
    await as(person).put('/api/v1/offers', { items: [{ id: same, offer: { ...offer, name: 'Mleko testowe Mleczna Dolina, 1 l' } }, { id: other, offer: { ...offer, name: 'Mleko bez laktozy Mleczna Dolina, 1 l' } }] })
    await db.insert(leafletSettings).values({ userId: person.id, on: true, everyDays: 2, chains: ['Biedronka'] })
    await loadSites(person.id, ['Biedronka'], '2026-12-21', () => new Date('2026-12-21T10:00:00Z'))
    const { items } = (await (await as(person).get('/api/v1/offers?date=2026-12-21')).json()) as { items: { id: string, matched: object | null }[] }
    expect(items.find(({ id }) => id === same)?.matched).toMatchObject({ foodId: shopFoodId(milk.id), by: 'chain', per100: { kcal: 61 } })
    expect(items.find(({ id }) => id === other)?.matched).toBeNull()
  })
})
