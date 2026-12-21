/** Products an offer may be about, from the copy of Open Food Facts. */
import { type FoodScore, type SimilarProductList, barcodeOf, newId } from '@baseline/shared'
import { replaceGenericFoods } from '../src/offers/products'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { replaceOpenFoodFacts } from '../src/nutrition/open-food-facts'
import { type ProductRow, type Wanted, amountOf, pictureAddress, replaceProductCatalog, similarProducts } from '../src/nutrition/product-catalog'
import { type Person, as, createPerson } from './helpers'
import { PHOTO, PRODUCTS } from './setup/products'

beforeAll(() => {
  replaceProductCatalog(PRODUCTS)
  replaceGenericFoods([])
})
afterAll(() => {
  replaceProductCatalog(null)
  replaceGenericFoods(null)
})

const wanted = (name: string, product: string, amount: number | null = null, unit: Wanted['unit'] = null): Wanted => ({ name, product, amount, unit })
const found = (...offer: Parameters<typeof wanted>) => similarProducts(wanted(...offer)).map(([barcode, name, , quantity]) => [barcode.slice(-2), name, quantity])

describe('products like an offer', () => {
  it('are found by the words of the name, and the size of the pack decides between equals', () => {
    expect(PRODUCTS.products.every(([barcode]) => barcodeOf(barcode) === barcode)).toBe(true)
    expect(found('Masło ekstra Łąka 82%', 'masło', 300, 'g')).toEqual([['22', 'Masło ekstra', '300 g'], ['15', 'Masło ekstra', '200 g']])
    expect(found('MASŁO EKSTRA ŁĄKA', 'masło', 200, 'g')[0]).toEqual(['15', 'Masło ekstra', '200 g'])
    expect(found('Twarogi półtłuste Mleczarnia Testowa', 'twaróg')[0]).toEqual(['46', 'Twaróg półtłusty', '250 g'])
  })

  it('are not there twice', () => {
    const older: ProductRow = ['5900000000077', 'MASŁO EKSTRA ŁĄKA', 'Łąka', '200g', 748, 0.7, 82, 0.8, null, 0.8, 54, 0.02, 'front_pl.1']
    replaceProductCatalog({ ...PRODUCTS, products: [...PRODUCTS.products, older] })
    try {
      expect(found('Masło ekstra Łąka', 'masło', 200, 'g').map(([code]) => code)).toEqual(['15', '22'])
    } finally {
      replaceProductCatalog(PRODUCTS)
    }
  })

  it('may leave out what they are when the rest of the name says it', () => {
    expect(found('Ser żółty gouda Sad', 'ser żółty')).toEqual([['84', 'Ser gouda', null]])
    expect(found('Nabiał twaróg chudy Mleczarnia Testowa', 'nabiał')[0]).toEqual(['53', 'Twaróg chudy', '250 g'])
  })

  it('have more in common than the brand', () => {
    expect(found('Baton Sad', 'baton')).toEqual([])
    expect(found('Papryka czerwona', 'papryka')).toEqual([])
    expect(found('', '')).toEqual([])
  })

  it('read how much is in a pack', () => {
    expect(['200 g', '4 x 125g', '0,5 l', '1L', '33 cl', '6 sztuk', null].map(amountOf)).toEqual([
      { amount: 200, unit: 'g' },
      { amount: 500, unit: 'g' },
      { amount: 500, unit: 'ml' },
      { amount: 1000, unit: 'ml' },
      { amount: 330, unit: 'ml' },
      null,
      null
    ])
  })

  it('have their pictures where Open Food Facts keeps them', () => {
    expect(pictureAddress('5900000000015', 'front_pl.4', 200)).toBe('https://images.openfoodfacts.org/images/products/590/000/000/0015/front_pl.4.200.jpg')
    expect(pictureAddress('20198084', 'front_en.62', 400)).toBe('https://images.openfoodfacts.org/images/products/000/002/019/8084/front_en.62.400.jpg')
  })
})

describe('the routes', () => {
  afterEach(() => {
    replaceOpenFoodFacts(null)
    vi.restoreAllMocks()
  })

  const offer = { chain: 'Dino', name: 'Masło ekstra Łąka', product: 'masło', category: 'dairy_eggs', amount: 200, unit: 'g', priceGr: 499, regularPriceGr: null, condition: null, validFrom: '2026-12-20', validTo: '2026-12-24' }
  const note = async (person: Person) => {
    const id = newId()
    expect((await as(person).put('/api/v1/offers', { items: [{ id, offer }] })).status).toBe(200)
    return id
  }
  const productsOf = async (person: Person, id: string) => (await (await as(person).get(`/api/v1/offers/${id}/products`)).json()) as SimilarProductList

  it('offer a few products with their values, and say which of them the person has', async () => {
    const person = await createPerson()
    const id = await note(person)
    const { items, asOf } = await productsOf(person, id)
    expect(asOf).toBe('2026-12-20')
    expect(items).toHaveLength(2)
    expect(items[0]).toEqual({ barcode: '5900000000015', foodId: null, name: 'Masło ekstra', brand: 'Łąka', quantity: '200 g', hasPicture: true, liquid: false, per100: { kcal: 748, proteinG: 0.7, fatG: 82, carbsG: 0.8, fiberG: null, sugarsG: 0.8, satFatG: 54, saltG: 0.02 }, score: expect.objectContaining({ lowers: ['saturated'], industrial: [], basis: 'counted' }) as FoodScore })

    const { barcode, name, brand, per100 } = items[0]!
    const foodId = newId()
    expect((await as(person).put(`/api/v1/foods/${foodId}`, { name, brand, ...per100, servingLabel: null, servingG: null, barcode })).status).toBe(200)
    expect((await productsOf(person, id)).items.map((item) => item.foodId)).toEqual([foodId, null])
    expect((await productsOf(await createPerson(), await note(person))).items).toBeUndefined()
    expect((await as(person).get(`/api/v1/offers/${newId()}/products`)).status).toBe(404)
  })

  it('pass the picture on, so that the browser connects to nobody else', async () => {
    const person = await createPerson()
    const asked: [string, string | null][] = []
    const stand = (contact: string | null, answer: () => Response) =>
      replaceOpenFoodFacts({
        contact,
        fetch: async (url, init) => {
          asked.push([String(url), new Headers(init?.headers).get('user-agent')])
          return answer()
        }
      })
    const get = (barcode: string) => as(person).get(`/api/v1/products/${barcode}/picture`)
    stand(null, () => new Response(PHOTO))
    const response = await get('5900000000015')
    expect([response.status, response.headers.get('content-type'), response.headers.get('cache-control')]).toEqual([200, 'image/jpeg', 'private, max-age=604800'])
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PHOTO)
    expect(asked).toEqual([['https://images.openfoodfacts.org/images/products/590/000/000/0015/front_pl.4.200.jpg', expect.stringMatching(/^Baseline\/\S+$/)]])

    // Nothing is asked for a code it has no copy of, however right the code is.
    expect((await get('5902057001748')).status).toBe(404)
    expect((await get('123')).status).toBe(422)
    expect(asked).toHaveLength(1)

    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    stand(null, () => new Response('<svg onload="x">'))
    expect((await get('5900000000015')).status).toBe(503)
    stand(null, () => new Response(null, { status: 404 }))
    expect((await get('5900000000015')).status).toBe(503)
  })
})
