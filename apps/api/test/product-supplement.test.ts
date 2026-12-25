/** What the shops here sell without anybody having marked it for Poland in Open Food Facts: what of it is kept, and what the app takes from the file in its data folder, or does without. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import type { ShopProduct as Shown, ShopProductList } from '@baseline/shared'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { exported, productIn } from '../scripts/exported-products'
import { type ProductRow, type SupplementFile, catalogDigest, ingredientsUnder, pictureAddress, productUnder, replaceProductCatalog, supplementPath } from '../src/nutrition/product-catalog'
import { useDataFolder, writeWhole } from '../src/products/folder'
import { workedOut } from '../src/products/known'
import { photoElsewhere } from '../src/products/pictures'
import { type Sold, sieved } from '../src/products/supplement-sieve'
import { workOut } from '../src/products/worked'
import { as, createPerson } from './helpers'
import { PRODUCTS } from './setup/products'
import { emptyShelf, shopProduct, stock } from './setup/shop-products'

const TODAY = '2026-12-25'

const CHOCOLATE = '4000000000013'
const PASTA = '4000000000020'
const PIZZA = '4000000000037'
const LIST = 'cukier, masło kakaowe, mleko w proszku, orzechy laskowe'

const row = (barcode: string, name: string, [kcal, proteinG, fatG, carbsG]: [number, number, number, number], picture: string | null = 'front_de.4'): ProductRow => [barcode, name, 'Słodki Dom', '100 g', kcal, proteinG, fatG, carbsG, null, null, null, 0.2, picture]
const MILK_CHOCOLATE = row(CHOCOLATE, 'Vollmilchschokolade', [560, 8, 36, 50])
const SPAGHETTI = row(PASTA, 'Spaghetti n. 5', [355, 13, 1.5, 71])
const NOTHING_IN_IT = row(PIZZA, 'Pizza', [0, 0, 0, 0])

const supplement = (products: ProductRow[], lists: [string, string][] = []): SupplementFile => ({ meta: { ...PRODUCTS.meta, asOf: '2026-12-19' }, products, lists })
const putInPlace = (file: SupplementFile) => writeWhole(supplementPath(), file)

let folder: string
beforeEach(async () => {
  folder = mkdtempSync(join(tmpdir(), 'product-supplement-'))
  useDataFolder(folder)
  replaceProductCatalog(PRODUCTS)
  await emptyShelf()
})
afterEach(async () => {
  useDataFolder(null)
  replaceProductCatalog(null)
  rmSync(folder, { recursive: true, force: true })
  await emptyShelf()
})

describe('what is kept of a thing sold here', () => {
  const sold = (more: Partial<Sold> = {}): Sold => ({ as: [{ name: 'Czekolada mleczna z orzechami', category: 'sweets' }], hasValues: false, hasList: false, ...more })
  const listOf = (text: string) => {
    const kept = sieved(MILK_CHOCOLATE, text, sold())
    return typeof kept === 'string' ? kept : kept.list
  }

  it('is what no shop says of it', () => {
    expect(sieved(MILK_CHOCOLATE, LIST, sold())).toEqual({ row: MILK_CHOCOLATE, list: LIST })
    expect(sieved(MILK_CHOCOLATE, LIST, sold({ hasList: true }))).toEqual({ row: MILK_CHOCOLATE, list: null })
    // The list may be open where the values are not.
    expect(sieved(MILK_CHOCOLATE, LIST, sold({ hasValues: true }))).toEqual({ row: MILK_CHOCOLATE, list: LIST })
    expect([sieved(MILK_CHOCOLATE, '', sold({ hasValues: true })), sieved(MILK_CHOCOLATE, LIST, sold({ hasValues: true, hasList: true }))]).toEqual(['saidByShops', 'saidByShops'])
  })

  it('has a list only in Polish, and whole', () => {
    expect(['Zucker, Kakaobutter, Vollmilchpulver, Haselnüsse', 'mango', "ananas, jus d'ananas", 'durum wheat semolina', 'kakao maslac, šećer, kakao masa'].map(listOf)).toEqual([null, null, null, null, null])
    // Of a pack with several languages the part in Polish, if nothing comes after it.
    expect(listOf(`Zutaten: Zucker, Kakaobutter. Składniki: ${LIST}`)).toBe(LIST)
    expect(listOf(`Składniki: ${LIST}. Zutaten: Zucker, Kakaobutter, Haselnüsse`)).toBeNull()
    expect(listOf('cukier, masło kakaowe (z kakao, mleko w proszku')).toBeNull()
  })

  it('cannot be what such a thing never has', () => {
    const pizza = { as: [{ name: 'Pizza margherita', category: 'meals' as const }] }
    expect(sieved(NOTHING_IN_IT, '', sold(pizza))).toBe('impossible')
    expect(sieved(row(PIZZA, 'Pizza', [12, 11, 9, 30]), '', sold(pizza))).toBe('impossible')
    // One of the shops takes it for something else.
    expect(sieved(NOTHING_IN_IT, '', sold({ as: [...pizza.as, { name: 'Woda mineralna', category: 'beverages' }] }))).toMatchObject({ row: NOTHING_IN_IT })
  })
})

describe('the export', () => {
  const CELLS = {
    code: CHOCOLATE, product_name: 'Vollmilchschokolade', quantity: '100 g', brands: 'Słodki Dom, Süßes', stores: '', categories_tags: 'en:chocolates', countries_tags: 'en:germany',
    image_url: 'https://images.openfoodfacts.org/images/products/400/000/000/0013/front_de.4.400.jpg', last_image_datetime: '2025-01-01T00:00:00Z', last_modified_datetime: '2025-01-02T00:00:00Z', ingredients_text: LIST,
    'energy-kcal_100g': '560', 'energy-kj_100g': '', proteins_100g: '8', fat_100g: '36', carbohydrates_100g: '50', fiber_100g: '', sugars_100g: '', 'saturated-fat_100g': '', salt_100g: '0.2'
  }
  const read = async (...lines: string[][]) => {
    const path = join(folder, 'products.csv.gz')
    writeFileSync(path, gzipSync(lines.map((cells) => `${cells.join('\t')}\n`).join('')))
    const found = []
    for await (const product of exported(path)) found.push([product.code, product.cell('countries_tags'), productIn(product, product.code)])
    return found
  }

  it('is read a line at a time, whatever order its columns have', async () => {
    const lines = [Object.keys(CELLS), Object.values(CELLS), Object.values({ ...CELLS, code: PASTA, product_name: '' }), Object.values({ ...CELLS, code: PIZZA, fat_100g: '' })]
    const all = [[CHOCOLATE, 'en:germany', MILK_CHOCOLATE], [PASTA, 'en:germany', 'noName'], [PIZZA, 'en:germany', 'noValues']]
    expect(await read(...lines)).toEqual(all)
    expect(await read(...lines.map((cells) => cells.toReversed()))).toEqual(all)
  })

  it('is refused when a column has gone', async () => {
    await expect(read(Object.keys(CELLS).slice(0, -1), Object.values(CELLS).slice(0, -1))).rejects.toThrow('no columns salt_100g')
  })
})

describe('what is known by it', () => {
  const chocolate = { ...shopProduct({ id: '1', name: 'Czekolada mleczna z orzechami', brand: 'Słodki Dom', category: 'sweets' }), barcode: CHOCOLATE }

  it('is what stands under the barcode of a product, and what it looks like', () => {
    putInPlace(supplement([MILK_CHOCOLATE, SPAGHETTI], [[CHOCOLATE, LIST]]))
    expect(workedOut(chocolate)).toMatchObject({ per100: { kcal: 560, proteinG: 8, fatG: 36, carbsG: 50 }, per100From: 'barcode', ingredients: LIST, ingredientsFrom: 'barcode', quantity: '100 g', score: { basis: 'counted' } })
    expect(photoElsewhere(chocolate)).toBe(pictureAddress(CHOCOLATE, 'front_de.4', 400))
    // What the shop says itself goes first.
    const per100 = { kcal: 540, proteinG: 7, fatG: 34, carbsG: 51, fiberG: null, sugarsG: null, satFatG: null, saltG: null }
    expect(workedOut({ ...chocolate, per100 })).toMatchObject({ per100: { kcal: 540 }, per100From: 'label', ingredients: LIST })
  })

  it('is nothing without the file, or under another barcode', () => {
    const nothing = { per100: null, per100From: null, ingredients: null, ingredientsFrom: null, score: null }
    expect(workedOut(chocolate)).toMatchObject(nothing)
    expect([productUnder(CHOCOLATE), ingredientsUnder(CHOCOLATE), photoElsewhere(chocolate)]).toEqual([undefined, null, null])
    putInPlace(supplement([SPAGHETTI]))
    expect(workedOut(chocolate)).toMatchObject(nothing)
    // What is marked for Poland stays as it is.
    expect([productUnder('5900000000015')?.[1], ingredientsUnder('5900000000039')]).toEqual(['Masło ekstra', PRODUCTS.lists[0]![1]])
  })

  it('is not found by the name, which is in any language', () => {
    putInPlace(supplement([row(CHOCOLATE, 'Czekolada mleczna z orzechami', [560, 8, 36, 50])], [[CHOCOLATE, LIST]]))
    expect(workedOut({ ...chocolate, barcode: null })).toMatchObject({ per100: null, ingredients: null })
  })

  it('is not what cannot be, nor a list with a gap', () => {
    putInPlace(supplement([NOTHING_IN_IT, MILK_CHOCOLATE], [[CHOCOLATE, 'cukier, masło kakaowe (z kakao, mleko w proszku']]))
    expect(workedOut({ ...shopProduct({ id: '2', name: 'Pizza margherita', category: 'meals' }), barcode: PIZZA })).toMatchObject({ per100: null })
    expect(workedOut(chocolate)).toMatchObject({ per100From: 'barcode', ingredients: null })
  })

  it('is worked out anew when the file comes, is another one, or goes', async () => {
    const before = catalogDigest()
    await stock([shopProduct({ id: '11000001', name: chocolate.name, category: 'sweets', barcode: CHOCOLATE }), shopProduct({ id: '11000002', name: 'Makaron spaghetti', category: 'grains', barcode: PASTA })], TODAY)
    const person = as(await createPerson())
    const energy = async () => ((await (await person.get(`/api/v1/shop-products?date=${TODAY}`)).json()) as ShopProductList).items.toSorted((a, b) => a.id.localeCompare(b.id)).map(({ per100, per100From }: Pick<Shown, 'per100' | 'per100From'>) => (per100From === 'barcode' ? per100!.kcal : null))
    expect([await workOut(), await workOut(), await energy()]).toEqual([2, 0, [null, null]])
    putInPlace(supplement([MILK_CHOCOLATE]))
    expect([await workOut(), await workOut(), await energy()]).toEqual([2, 0, [560, null]])
    const digest = catalogDigest()
    putInPlace(supplement([MILK_CHOCOLATE, SPAGHETTI]))
    expect([await workOut(), await energy()]).toEqual([2, [560, 355]])
    expect(new Set([before, digest, catalogDigest()]).size).toBe(3)
    rmSync(supplementPath())
    expect([await workOut(), await energy(), catalogDigest()]).toEqual([2, [null, null], before])
  })
})
