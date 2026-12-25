/** The own brands of the chains that have a file of their own (chains/), and of those without a list: how they come in next to what a chain lists, and go. */
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type ShopProductList, addDays } from '@baseline/shared'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { replaceSites } from '../src/http/asking'
import { replaceOpenFoodFacts } from '../src/nutrition/open-food-facts'
import { pictureAddress, replaceProductCatalog } from '../src/nutrition/product-catalog'
import { useDataFolder } from '../src/products/folder'
import { refreshList } from '../src/products/lists'
import { replaceOwnBrands } from '../src/products/own-brand-products'
import { chainsWithoutList, refreshOwnBrands } from '../src/products/own-brand-refresh'
import { looks, productsOf } from '../src/products/store'
import type { ListedShop, Tile } from '../src/products/tiles'
import { areOwnBrandsDue } from '../src/products/weekly'
import { as, createPerson } from './helpers'
import { leafletSites } from './setup/leaflets'
import { BUTTER, GOUDA, GROATS, OWN_BRANDS, WITH_OWN_BRANDS } from './setup/own-brands'
import { emptyShelf, shopProduct, stock } from './setup/shop-products'

vi.mock(import('../src/products/chains'), () => ({ LISTED_SHOPS: [{ chain: 'Testowy', hosts: ['testowy.test'], photos: [], list: () => Promise.resolve([]) }] }))

const TODAY = '2026-12-25'
const NEXT_WEEK = addDays(TODAY, 7)

const pageOf = (id: string) => `https://testowy.test/${id}`
const tile = (id: string, name: string, more: Partial<Tile> = {}): Tile => ({ id, name, url: pageOf(id), path: ['Nabiał'], ...more })
const MILK = tile('1', 'Mleko świeże 2% 1 l', { priceGr: 399 })
/** One that lists these, and whose pages say nothing but the barcode. */
const shop = (...tiles: Tile[]): ListedShop => ({ chain: 'Testowy', hosts: ['testowy.test'], photos: [], list: () => Promise.resolve(tiles) })
const withPages = (...tiles: Tile[]): ListedShop => ({ ...shop(...tiles), page: { of: ({ url }) => url, read: (html) => ({ barcode: html }) } })

const brandsOf = async (chain: string) => (await productsOf([chain])).filter(({ listedBy }) => listedBy === 'brand').map(({ id }) => id)

let folder: string
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'own-brand-refresh-'))
  useDataFolder(folder)
  await emptyShelf()
  replaceProductCatalog(WITH_OWN_BRANDS)
  replaceOwnBrands(OWN_BRANDS)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(async () => {
  useDataFolder(null)
  replaceProductCatalog(null)
  replaceOwnBrands(null)
  replaceSites(null)
  replaceOpenFoodFacts(null)
  vi.restoreAllMocks()
  rmSync(folder, { recursive: true, force: true })
  await emptyShelf()
})

describe('the own brands of a chain with a list', () => {
  it('come in once it has been read, and go when they are on it', async () => {
    expect(await refreshList(shop(MILK), TODAY)).toEqual({ chain: 'Testowy', products: 1, gone: 0, read: 0 })
    expect(await brandsOf('Testowy')).toEqual([GOUDA, BUTTER])
    expect((await productsOf(['Testowy'])).find(({ id }) => id === GOUDA)).toMatchObject({ name: 'Ser gouda w plastrach', brand: 'Testowa Dolina', amount: 150, photographedOn: '2026-02-03', priceGr: null, readOn: TODAY, photo: pictureAddress(GOUDA, 'front_pl.5', 400), picture: null })
    // The same words and size, under a number of the shop.
    await refreshList(shop(MILK, tile('2', 'Testowa Dolina ser gouda w plastrach 150 g', { priceGr: 599 })), NEXT_WEEK)
    expect(await brandsOf('Testowy')).toEqual([BUTTER])
    expect(await brandsOf('Bez Listy')).toEqual([])
  })

  it('do not make the list look as if it had far less than before', async () => {
    await refreshList(shop(MILK), TODAY)
    // Three of the chain, of which the list has one.
    expect(await refreshList(shop(MILK), NEXT_WEEK)).toMatchObject({ products: 1, gone: 0 })
  })

  it('are only those that none of its shops has', async () => {
    const [bielany, ursynow] = ['Warszawa, Bielany', 'Warszawa, Ursynów']
    await refreshList(shop({ ...MILK, shop: bielany }, tile('2', 'Ser gouda w plastrach 150 g', { brand: 'Testowa Dolina', shop: ursynow })), TODAY)
    expect(await brandsOf('Testowy')).toEqual([BUTTER])
    await refreshList(shop({ ...MILK, shop: bielany }, tile('2', 'Ser gouda w plastrach 150 g', { brand: 'Testowa Dolina', shop: ursynow }), tile('3', 'Masełko', { barcode: BUTTER, shop: bielany })), NEXT_WEEK)
    expect(await brandsOf('Testowy')).toEqual([])
  })

  it('are told apart by the barcodes that only its pages have, and are not looked for on its pages themselves', async () => {
    const site = leafletSites({ [pageOf('1')]: 'nic', [pageOf('2')]: BUTTER })
    replaceSites(site)
    // The page of one that somebody delivers is read like any other.
    const list = withPages(MILK, tile('2', 'Osełka', { listedBy: 'wolt' }))
    await refreshList(list, TODAY)
    expect(await brandsOf('Testowy')).toEqual([GOUDA])
    // Once more on the same day: all of its pages have been read.
    expect(await refreshList(list, TODAY)).toMatchObject({ read: 0 })
    expect(site.asked).toEqual([pageOf('1'), pageOf('2')])
    expect(console.warn).not.toHaveBeenCalled()
  })

  it('come in also when its pages stop coming', async () => {
    replaceSites(leafletSites(Object.fromEntries(['1', '2', '3', '4', '5'].map((id) => [pageOf(id), () => new Response(null, { status: 500 })]))))
    await expect(refreshList(withPages(...['1', '2', '3', '4', '5'].map((id) => tile(id, `Jogurt numer ${id}`))), TODAY)).rejects.toThrow('stopped answering')
    expect(await brandsOf('Testowy')).toEqual([GOUDA, BUTTER])
  })

  it('keep what they cost while it listed them', async () => {
    await refreshList(shop(MILK, tile(GOUDA, 'Ser gouda w plastrach 150 g', { barcode: GOUDA, priceGr: 599 })), TODAY)
    expect(await brandsOf('Testowy')).toEqual([BUTTER])
    await refreshList(shop(MILK), addDays(TODAY, 35))
    expect((await productsOf(['Testowy'])).find(({ id }) => id === GOUDA)).toMatchObject({ listedBy: 'brand', priceGr: null, prices: [{ priceGr: 599, from: TODAY, to: TODAY }] })
  })
})

describe('the own brands of a chain without a list', () => {
  it('come in as soon as somebody has looked at any shop, and are looked after once a week', async () => {
    expect(chainsWithoutList()).toEqual(['Bez Listy'])
    expect(await areOwnBrandsDue(TODAY)).toBe(false)
    await stock([shopProduct({ id: '11000001', name: 'Dżem' })], addDays(TODAY, -3))
    expect(await areOwnBrandsDue(TODAY)).toBe(true)
    expect(await refreshOwnBrands(TODAY)).toBe(1)
    expect([await brandsOf('Bez Listy'), await brandsOf('Testowy'), await brandsOf('Lidl')]).toEqual([[GROATS], [], []])
    expect([await areOwnBrandsDue(TODAY), await areOwnBrandsDue(addDays(TODAY, 6)), await areOwnBrandsDue(NEXT_WEEK)]).toEqual([false, false, true])
    // Nobody has looked at that chain, so there is no day to tell.
    expect([...(await looks())].find(([name]) => name === 'Bez Listy')).toBeUndefined()
  })

  it('are shown with a photograph that comes when somebody looks, and go with it when nobody knows of them any more', async () => {
    const jpeg = await sharp({ create: { width: 300, height: 400, channels: 3, background: 'green' } }).jpeg().toBuffer()
    replaceOpenFoodFacts({ contact: null, fetch: () => Promise.resolve(new Response(new Uint8Array(jpeg))) })
    await refreshOwnBrands(TODAY)
    const person = as(await createPerson())
    const { items } = (await (await person.get(`/api/v1/shop-products?date=${TODAY}`)).json()) as ShopProductList
    expect(items).toMatchObject([{ id: `bezlisty-${GROATS}`, chain: 'Bez Listy', listedBy: 'brand', photographedOn: '2025-04-05', priceGr: null, hasPicture: true, pictureFrom: 'barcode' }])
    expect((await person.get(`/api/v1/shop-products/bezlisty-${GROATS}/picture`)).status).toBe(200)
    const photograph = join(folder, 'shop-pictures', `bezlisty-${GROATS}.webp`)
    expect(existsSync(photograph)).toBe(true)
    await refreshOwnBrands(NEXT_WEEK)
    expect((await productsOf(['Bez Listy']))[0]).toMatchObject({ picture: pictureAddress(GROATS, 'front_pl.5', 400), readOn: NEXT_WEEK })
    replaceOwnBrands({ ...OWN_BRANDS, products: [] })
    expect(await refreshOwnBrands(addDays(TODAY, 14))).toBe(0)
    expect(await productsOf(['Bez Listy'])).toEqual([])
    expect(existsSync(photograph)).toBe(false)
  })
})
