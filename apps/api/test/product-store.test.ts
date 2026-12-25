/** The products of the shops in the database: taken over from the older file, worked out only where something has changed, and looked at once a week. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { addDays } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/db/client'
import { foodUsage, foods, shopProducts } from '../src/db/schema'
import { replaceProductCatalog } from '../src/nutrition/product-catalog'
import { shopFoodId } from '../src/nutrition/shop-foods'
import type { ShopProduct } from '../src/products/facts'
import { useDataFolder } from '../src/products/folder'
import { takeOverFile } from '../src/products/older-file'
import { beginLooks, endLooks, forgetLongGone, leaveProducts, looks, productsOf, putProducts, shelfOf } from '../src/products/store'
import { listsDue, sourcesDue } from '../src/products/weekly'
import { workOut } from '../src/products/worked'
import { createPerson } from './helpers'
import { PRODUCTS } from './setup/products'
import { emptyShelf, putShelf, shopProduct, stock } from './setup/shop-products'

vi.mock(import('../src/products/chains'), () => ({ LISTED_SHOPS: ['Pierwszy', 'Drugi'].map((chain) => ({ chain, hosts: [], photos: [], list: () => Promise.resolve([]) })) }))

const TODAY = '2026-12-25'

let folder: string
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'store-'))
  useDataFolder(folder)
  replaceProductCatalog(PRODUCTS)
  await emptyShelf()
})
afterEach(async () => {
  replaceProductCatalog(null)
  useDataFolder(null)
  rmSync(folder, { recursive: true, force: true })
  await emptyShelf()
})

const valued = (id: string, name: string, more: Partial<ShopProduct> = {}) => shopProduct({ id, name, category: 'dairy_eggs', aisle: 'dairy', per100: { kcal: 60, proteinG: 3.2, fatG: 3.2, carbsG: 4.7, fiberG: null, sugarsG: 4.7, satFatG: 2, saltG: 0.1 }, ...more })
const rowOf = async (id: string) => (await db.select().from(shopProducts).where(eq(shopProducts.id, id)))[0]!

describe('the file of an older version', () => {
  const file = (content: object) => writeFileSync(join(folder, 'shop-products.json'), JSON.stringify(content))

  it('is put into the database once, with the prices, the days and the pages without food', async () => {
    const { prices: _, ...before } = shopProduct({ id: '11000001', name: 'Mleko 1 l', priceGr: 399, amount: 1000, unit: 'ml', readOn: '2026-12-01' })
    file({
      asOf: '2026-12-22',
      glovoAsOf: '2026-12-23',
      products: [before, shopProduct({ chain: 'Biedronka', id: '0000000001', name: 'Kefir', prices: [{ priceGr: 299, amount: 400, unit: 'g', from: '2026-11-01', to: '2026-12-01' }] })],
      notFood: [{ chain: 'Dino', id: 'mydlo-5900000000015', readOn: '2026-12-10' }]
    })
    expect(await takeOverFile()).toBe(2)
    const { products, notFood } = await shelfOf(['Biedronka', 'Lidl', 'Dino'])
    // The first files had no prices so far, only the last one.
    expect(products.map(({ name, prices }) => [name, prices])).toEqual([
      ['Kefir', [{ priceGr: 299, amount: 400, unit: 'g', from: '2026-11-01', to: '2026-12-01' }]],
      ['Mleko 1 l', [{ priceGr: 399, amount: 1000, unit: 'ml', from: '2026-12-01', to: '2026-12-01' }]]
    ])
    expect(notFood).toEqual([{ chain: 'Dino', id: 'mydlo-5900000000015', readOn: '2026-12-10' }])
    expect([...(await looks())].sort().map(([name, { asOf, busy }]) => [name, asOf, busy])).toEqual([['Biedronka', '2026-12-22', false], ['Dino', '2026-12-22', false], ['Glovo', '2026-12-23', false], ['Lidl', '2026-12-22', false]])
    // The database is what counts from then on.
    file({ asOf: '2026-12-22', products: [] })
    expect(await takeOverFile()).toBeNull()
    expect(await productsOf(['Lidl'])).toHaveLength(1)
  })

  it('is put in from its beginning where the first time was cut short', async () => {
    const products = ['1', '2', '3'].map((id) => shopProduct({ id, name: `Kefir ${id}` }))
    file({ asOf: '2026-12-22', products })
    await putProducts(products.slice(0, 1))
    expect(await takeOverFile()).toBe(3)
    expect(await productsOf(['Lidl'])).toHaveLength(3)
    // One that was not read to its end is known as well, and is looked at again.
    expect(await sourcesDue(TODAY)).toEqual(['Glovo'])
    expect(await takeOverFile()).toBeNull()
  })

  it('may not be there', async () => {
    expect(await takeOverFile()).toBeNull()
    expect(await sourcesDue(TODAY)).toEqual([])
  })
})

describe('what is known of the products', () => {
  it('is worked out again only for those that something has changed for', async () => {
    await stock([valued('1', 'Mleko 2% 1 l'), valued('2', 'Kefir 400 g'), valued('3', 'Maślanka 500 g')])
    expect(await workOut()).toBe(3)
    expect(await workOut()).toBe(0)
    const before = await rowOf('lidl-1')
    expect(before).toMatchObject({ known: { per100From: 'label' }, foodId: shopFoodId({ chain: 'Lidl', id: '1' }) })
    // Read again, and nothing new was there.
    await putProducts(await productsOf(['Lidl']))
    expect(await workOut()).toBe(0)
    await putProducts([valued('2', 'Kefir 400 g', { priceGr: 249, amount: 400, unit: 'g' })])
    expect(await workOut()).toBe(1)
    expect((await rowOf('lidl-2')).proteinPerZloty).toBeGreaterThan(0)
    // Another catalogue may know more of any of them.
    replaceProductCatalog({ ...PRODUCTS, products: PRODUCTS.products.slice(1) })
    expect(await workOut()).toBe(3)
  })

  it('goes by what other chains say of the same barcode, and by what they say now', async () => {
    const barcode = '5900000000107'
    const bare = shopProduct({ chain: 'Pierwszy', id: '7', name: 'Kefir naturalny 400 g', barcode, category: 'dairy_eggs' })
    await stock([bare, valued('70', 'Kefir naturalny 400 g', { chain: 'Drugi', barcode })])
    expect(await workOut()).toBe(2)
    expect((await rowOf('pierwszy-7')).known).toMatchObject({ per100: { kcal: 60 }, per100From: 'elsewhere', per100Page: { name: 'Drugi' } })
    // One thing is one food, whoever sells it.
    expect((await rowOf('pierwszy-7')).foodId).toBe((await rowOf('drugi-70')).foodId)
    expect(await db.select({ name: foods.name }).from(foods).where(eq(foods.source, 'shop'))).toEqual([{ name: 'Kefir naturalny 400 g' }])
    const [other] = await productsOf(['Drugi'])
    await putProducts([{ ...other!, per100: { ...other!.per100!, kcal: 64 } }])
    // In how many chains it is does not change when one of them is read again.
    expect((await rowOf('drugi-70')).chains).toBe(2)
    expect(await workOut()).toBe(2)
    expect((await rowOf('pierwszy-7')).known?.per100?.kcal).toBe(64)
  })

  it('is one food under the number of a chain that was here first', async () => {
    const barcode = '5900000000107'
    await putShelf([valued('1', 'Kefir 400 g', { barcode }), valued('70', 'Kefir 400 g', { chain: 'Drugi', barcode })])
    expect((await rowOf('drugi-70')).foodId).toBe(shopFoodId({ chain: 'Lidl', id: '1' }))
  })
})

describe('a product that is not listed any more', () => {
  it('keeps what it has cost for two years, and its food for good', async () => {
    await putShelf([valued('1', 'Kefir 400 g', { priceGr: 249, amount: 400, unit: 'g' }), valued('2', 'Maślanka 500 g')])
    const { foodId } = await rowOf('lidl-1')
    await leaveProducts(['lidl-1'], TODAY)
    await workOut()
    expect((await productsOf(['Lidl'])).map(({ id }) => id)).toEqual(['2'])
    expect((await db.select().from(foods).where(eq(foods.id, foodId!)))[0]?.deletedAt).toBeNull()
    await forgetLongGone(addDays(TODAY, 729))
    expect((await rowOf('lidl-1')).goneOn).toBe(TODAY)
    await forgetLongGone(addDays(TODAY, 730))
    expect(await rowOf('lidl-1')).toBeUndefined()
  })

  it('is still among what somebody has eaten, also when it went before there was a database of the shops', async () => {
    const { id: userId } = await createPerson()
    const [eaten, never] = ['7', '8'].map((id) => ({ id: shopFoodId({ chain: 'Lidl', id }), source: 'shop', name: `Kefir ${id}`, kcal: 50, proteinG: 3, fatG: 2, carbsG: 5 }))
    await db.insert(foods).values([eaten!, never!])
    await db.insert(foodUsage).values({ userId, foodId: eaten!.id, lastGrams: 200 })
    await putShelf([valued('1', 'Maślanka 500 g')])
    const isFound = async (id: string) => (await db.select().from(foods).where(eq(foods.id, id)))[0]?.deletedAt === null
    expect([await isFound(eaten!.id), await isFound(never!.id)]).toEqual([true, false])
  })
})

describe('the weekly look', () => {
  it('is at the shops somebody has looked through by hand, one week after the last time', async () => {
    expect(await listsDue(TODAY)).toEqual([])
    await beginLooks(['Pierwszy'])
    // Somebody is there now.
    expect(await listsDue(TODAY)).toEqual([])
    await endLooks(['Pierwszy'], TODAY)
    expect(await listsDue(addDays(TODAY, 6))).toEqual([])
    expect((await listsDue(addDays(TODAY, 7))).map(({ chain }) => chain)).toEqual(['Pierwszy'])
    // One that did not come to its end is looked at again.
    await beginLooks(['Drugi'])
    await endLooks(['Drugi'], null)
    expect((await listsDue(TODAY)).map(({ chain }) => chain)).toEqual(['Drugi'])
  })
})
