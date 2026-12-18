/** Barcodes against a stand-in for Open Food Facts. */
import { type BarcodeLookup, newId } from '@baseline/shared'
import { afterEach, describe, expect, it } from 'vitest'
import { replaceOpenFoodFacts } from '../src/nutrition/open-food-facts'
import { type Person, as, createPerson } from './helpers'
import { KEFIR, KEFIR_CODE, openFoodFacts } from './setup/open-food-facts'

const lookUp = async (who: Person, code: string) => (await (await as(who).get(`/api/v1/foods/barcode/${code}`)).json()) as BarcodeLookup
const product = { name: 'Mój kefir', brand: null, kcal: 50, proteinG: 3.4, fatG: 2, carbsG: 4.7, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingLabel: null, servingG: null }

function connect(products: Record<string, unknown> = { [KEFIR_CODE]: KEFIR }) {
  const stand = openFoodFacts(products)
  replaceOpenFoodFacts({ contact: 'ktos@example.test', fetch: stand.fetch })
  return stand
}
afterEach(() => replaceOpenFoodFacts(null))

describe('a barcode', () => {
  it('brings what Open Food Facts knows, and tells it nothing but the code and who runs the server', async () => {
    const stand = connect()
    const person = await createPerson()
    expect(await lookUp(person, KEFIR_CODE)).toEqual({
      barcode: KEFIR_CODE,
      outcome: 'found',
      food: null,
      product: { name: 'Kefir', brand: 'Mleczarnia Testowa', kcal: 51, proteinG: 3.4, fatG: 2, carbsG: 4.7, fiberG: null, sugarsG: 4.7, satFatG: 1.2, saltG: 0.1, servingG: 420 }
    })
    expect(stand.requests).toHaveLength(1)
    const [request] = stand.requests
    expect(request!.url).toMatch(/^https:\/\/world\.openfoodfacts\.org\/api\/v3\.4\/product\/5902057001748\?fields=[a-z_,]+$/)
    expect([...request!.headers.keys()].sort()).toEqual(['accept', 'user-agent'])
    expect(request!.headers.get('user-agent')).toMatch(/^Baseline\/[\d.]+ \(ktos@example\.test\)$/)
    // Nothing was saved by looking.
    expect(await (await as(person).get('/api/v1/foods')).json()).toEqual({ items: [] })
  })

  it('finds the own product once it is saved, and asks nobody', async () => {
    const stand = connect()
    const person = await createPerson()
    const id = newId()
    const saved = await as(person).put(`/api/v1/foods/${id}`, { ...product, barcode: KEFIR_CODE })
    expect(await saved.json()).toMatchObject({ id, barcode: KEFIR_CODE })
    expect(await lookUp(person, KEFIR_CODE)).toMatchObject({ outcome: 'own', food: { id, name: 'Mój kefir' }, product: null })

    // An app from before barcodes says nothing about it, and takes nothing away.
    expect(await (await as(person).put(`/api/v1/foods/${id}`, { ...product, kcal: 52 })).json()).toMatchObject({ kcal: 52, barcode: KEFIR_CODE })
    expect(stand.requests).toEqual([])

    await as(person).delete(`/api/v1/foods/${id}`)
    expect(await lookUp(person, KEFIR_CODE)).toMatchObject({ outcome: 'found', food: null })
  })

  it('is one code, with or without the zeros in front', async () => {
    connect({})
    const person = await createPerson()
    expect(await lookUp(person, '036000291452')).toMatchObject({ barcode: '0036000291452', outcome: 'unknown', product: null })
  })

  it('is refused when a digit is wrong, before anybody is asked', async () => {
    const stand = connect()
    const person = await createPerson()
    expect((await as(person).get('/api/v1/foods/barcode/5902057001749')).status).toBe(422)
    expect((await as(person).get('/api/v1/foods/barcode/kefir')).status).toBe(422)
    expect((await as(person).put(`/api/v1/foods/${newId()}`, { ...product, barcode: '5902057001749' })).status).toBe(422)
    expect((await as(person).put(`/api/v1/foods/${newId()}`, { ...product, barcode: '036000291452' })).status).toBe(422)
    expect(stand.requests).toEqual([])
  })

  it('leaves out what no label could say, and takes kilojoules where there are no kilocalories', async () => {
    connect({ [KEFIR_CODE]: { product_name: '  Kefir \n naturalny ', product_name_pl: '', brands: '', serving_quantity: '0', nutriments: { 'energy-kcal_100g': 5100, 'energy-kj_100g': '213', 'proteins_100g': -1, 'fat_100g': 'dużo', 'carbohydrates_100g': '4.7' } } })
    const person = await createPerson()
    expect((await lookUp(person, KEFIR_CODE)).product).toEqual({ name: 'Kefir naturalny', brand: null, kcal: 51, proteinG: null, fatG: null, carbsG: 4.7, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingG: null })
    connect({ [KEFIR_CODE]: { nutriments: {} } })
    expect(await lookUp(person, KEFIR_CODE)).toMatchObject({ outcome: 'unknown', product: null })
  })

  it('says so when Open Food Facts does not answer, or is not to be asked', async () => {
    const person = await createPerson()
    for (const answer of [() => Promise.reject(new Error('no network')), async () => new Response('busy', { status: 503 }), async () => new Response('<html>')]) {
      replaceOpenFoodFacts({ contact: 'ktos@example.test', fetch: answer as typeof fetch })
      expect(await lookUp(person, KEFIR_CODE)).toMatchObject({ outcome: 'unavailable', product: null })
    }
    const stand = openFoodFacts({ [KEFIR_CODE]: KEFIR })
    replaceOpenFoodFacts({ contact: null, fetch: stand.fetch })
    expect(await lookUp(person, KEFIR_CODE)).toMatchObject({ outcome: 'disabled' })
    expect(stand.requests).toEqual([])
  })

  it('does not ask more often than Open Food Facts allows', async () => {
    const stand = connect()
    const person = await createPerson()
    const outcomes: string[] = []
    for (let turn = 0; turn < 16; turn++) outcomes.push((await lookUp(person, KEFIR_CODE)).outcome)
    expect(outcomes.slice(0, 14).every((outcome) => outcome === 'found')).toBe(true)
    expect(outcomes.slice(14)).toEqual(['unavailable', 'unavailable'])
    expect(stand.requests).toHaveLength(14)
  })
})
