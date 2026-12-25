/** Tens of thousands of products of many chains: nobody gets them all, so each asks for those that matter to them. */
import { type Food, type Price, type ShopChainList, type SitePrice, type ShopProduct as ShownProduct, type ShopProductList, type ShopProducts, type ShopProductsLike, findable, fitOf, newId, typedWords } from '@baseline/shared'
import { afterEach, describe, expect, it } from 'vitest'
import { shopFoodId } from '../src/nutrition/shop-foods'
import type { ShopProduct } from '../src/products/facts'
import { replaceShopCatalog } from '../src/shops/catalog'
import { sameWords } from '../src/products/words'
import { type Person, as, createPerson } from './helpers'
import { emptyShelf, putShelf, shopProduct } from './setup/shop-products'
import { SHOPS } from './setup/shops'

const TODAY = '2026-12-25'
const values = (kcal: number, proteinG: number): NonNullable<ShopProduct['per100']> => ({ kcal, proteinG, fatG: 2, carbsG: Math.round((kcal - 18 - 4 * proteinG) / 4), fiberG: null, sugarsG: 1, satFatG: 1, saltG: 0.1 })
const of = (chain: string, id: string, name: string, more: Partial<ShopProduct> = {}) => shopProduct({ chain, id, name, category: 'dairy_eggs', aisle: 'dairy', ...more })

afterEach(emptyShelf)

const get = async <Body>(person: Person, path: string): Promise<Body> => {
  const answer = await as(person).get(`/api/v1${path}`)
  expect(answer.status).toBe(200)
  return (await answer.json()) as Body
}
const find = (person: Person, query: Record<string, string>) => get<ShopProductList>(person, `/shop-products?${new URLSearchParams({ date: TODAY, ...query }).toString()}`)
const namesOf = ({ items }: { items: { name: string }[] }) => items.map(({ name }) => name)

describe('the list of all products', () => {
  const MILKS = [
    of('Frisco', '1', 'Kakao i mleko', { priceGr: 899, barcode: '5900000001012' }),
    of('Frisco', '2', 'Mleko świeże', { brand: 'Łaciate' }),
    of('Kaufland', '3', 'Kawomleko w proszku', { priceGr: 1299 }),
    of('Kaufland', '4', 'Mleko UHT', { priceGr: 349, per100: values(50, 3) }),
    of('Auchan', '5', 'Śmietana 100% mleka')
  ]

  it('is looked through by all the words, or parts of them, whatever their order and letters', async () => {
    const person = await createPerson()
    await putShelf(MILKS)
    expect(namesOf(await find(person, { q: 'mleko', order: 'name' }))).toEqual(['Kakao i mleko', 'Kawomleko w proszku', 'Mleko świeże', 'Mleko UHT', 'Śmietana 100% mleka'])
    expect(namesOf(await find(person, { q: 'LACIATE mle' }))).toEqual(['Mleko świeże'])
    expect(namesOf(await find(person, { q: 'mleko kaufland', order: 'name' }))).toEqual(['Kawomleko w proszku', 'Mleko UHT'])
    // Signs that mean something to the database mean nothing here.
    expect(namesOf(await find(person, { q: '0% m' }))).toEqual(['Śmietana 100% mleka'])
    expect((await find(person, { q: 'm%o' })).total).toBe(0)
    expect(namesOf(await find(person, { q: 'mlek_ uht\\' }))).toEqual(['Mleko UHT'])
  })

  it('is looked through whatever the ending of a word, and however a size or a brand is written', async () => {
    const person = await createPerson()
    await putShelf([
      of('Frisco', '1', 'Jaja z wolnego wybiegu', { amount: 10, unit: 'piece' }),
      of('Frisco', '2', 'Makaron z jajkami'),
      of('Kaufland', '3', 'Chipsy solone', { brand: "Lay's", amount: 1500, unit: 'g' }),
      of('Kaufland', '4', 'Coca-Cola zero', { amount: 1500, unit: 'ml' })
    ])
    const names = async (q: string) => namesOf(await find(person, { q }))
    for (const q of ['jajka', 'jaja']) expect(await names(q)).toEqual(['Jaja z wolnego wybiegu', 'Makaron z jajkami'])
    expect(await names('jajko 10 szt.')).toEqual(['Jaja z wolnego wybiegu'])
    for (const q of ['lays', "lay's 1,5 kg"]) expect(await names(q)).toEqual(['Chipsy solone'])
    for (const q of ['coca cola', 'cola 1.5l', 'coca-cola 1500 ml']) expect(await names(q)).toEqual(['Coca-Cola zero'])
  })

  it('has first what is called as was typed, by the same rule as the app', async () => {
    const person = await createPerson()
    await putShelf(MILKS)
    // On the page those with a price are first, but a whole word goes before that.
    expect(namesOf(await find(person, { q: 'mleko' }))).toEqual(['Mleko UHT', 'Mleko świeże', 'Kakao i mleko', 'Śmietana 100% mleka', 'Kawomleko w proszku'])
    expect(namesOf(await find(person, {}))).toEqual(['Kakao i mleko', 'Kawomleko w proszku', 'Mleko UHT', 'Mleko świeże', 'Śmietana 100% mleka'])
    // To eat, those with values, and then the short names.
    expect(namesOf(await find(person, { q: 'mleko', order: 'match' }))).toEqual(['Mleko UHT', 'Mleko świeże', 'Kakao i mleko', 'Śmietana 100% mleka', 'Kawomleko w proszku'])
    const fits = (q: string) => MILKS.toSorted((a, b) => (a.name < b.name ? -1 : 1)).map((milk) => fitOf(findable({ ...milk, names: [milk.name] }), typedWords(q)))
    expect(fits('Mleko')).toEqual([3, 7, 0, 0, 3])
    // A brand begins a name too, and part of a word says less than a whole one.
    for (const [q, first] of [['łaciate mleko', 'Mleko świeże'], ['mle', 'Mleko UHT'], ['śmiet', 'Śmietana 100% mleka']] as const) expect(namesOf(await find(person, { q }))[0]).toBe(first)
  })

  it('is narrowed down by what is asked for, all of it at once', async () => {
    const person = await createPerson()
    const list = 'mleko pasteryzowane, kultury bakterii'
    await putShelf([
      of('Frisco', '1', 'Skyr', { priceGr: 299, amount: 150, unit: 'g', per100: values(64, 11), ingredients: list }),
      of('Kaufland', '2', 'Skyr waniliowy', { per100: values(80, 9), ingredients: list }),
      of('Lidl', '3', 'Serek', { priceGr: 199, priceTo: '2026-12-24' }),
      of('Lidl', '4', 'Chipsy', { category: 'snacks', aisle: 'sweets', priceGr: 599, priceTo: TODAY, per100: { ...values(530, 6), fatG: 33, saltG: 2 }, ingredients: 'ziemniaki, olej palmowy, sól' }),
      of('Carrefour', '5900000001029', 'Zestaw prezentowy', { category: null, aisle: 'other', listedBy: 'brand', photographedOn: '2025-01-01', picture: null })
    ])
    const names = async (query: Record<string, string>) => namesOf(await find(person, { order: 'name', ...query }))
    expect(await names({ chains: 'Frisco, Kaufland' })).toEqual(['Skyr', 'Skyr waniliowy'])
    expect(await names({ chains: 'Nigdzie' })).toEqual([])
    expect(await names({ aisle: 'sweets' })).toEqual(['Chipsy'])
    expect(await names({ claims: 'high_protein' })).toEqual(['Skyr', 'Skyr waniliowy'])
    // Of what costs that only until yesterday, nobody knows what it costs today.
    expect(await names({ priced: 'true' })).toEqual(['Chipsy', 'Skyr'])
    expect(await names({ confirmed: 'true' })).toEqual(['Chipsy', 'Serek', 'Skyr', 'Skyr waniliowy'])
    expect(await names({ rated: 'true' })).toEqual(['Skyr', 'Skyr waniliowy'])
    expect(await names({ withList: 'true' })).toEqual(['Chipsy', 'Skyr', 'Skyr waniliowy'])
    expect(await names({ withList: 'true', priced: 'true', claims: 'high_protein', q: 'sk' })).toEqual(['Skyr'])
    for (const wrong of ['aisle=attic', 'claims=tasty', 'limit=101', 'order=luck', 'offset=-1']) expect((await as(person).get(`/api/v1/shop-products?date=${TODAY}&${wrong}`)).status).toBe(422)
    expect((await as(person).get('/api/v1/shop-products')).status).toBe(422)
  })

  it('stands in the order asked for, by name in Polish where that says nothing, a part at a time', async () => {
    const person = await createPerson()
    await putShelf([
      of('Frisco', '1', 'Makaron', { priceGr: 499, amount: 500, unit: 'g', per100: values(350, 12) }),
      of('Frisco', '2', 'Łosoś', { priceGr: 2499, amount: 100, unit: 'g', per100: values(200, 20), ingredients: 'łosoś, sól' }),
      of('Frisco', '3', 'Lody'),
      of('Frisco', '4', 'Żurek', { priceGr: 499 }),
      of('Frisco', '5', 'Ćwikła')
    ])
    expect(namesOf(await find(person, { order: 'name' }))).toEqual(['Ćwikła', 'Lody', 'Łosoś', 'Makaron', 'Żurek'])
    expect(namesOf(await find(person, { order: 'price' }))).toEqual(['Makaron', 'Żurek', 'Łosoś', 'Ćwikła', 'Lody'])
    expect(namesOf(await find(person, { order: 'protein' }))).toEqual(['Makaron', 'Łosoś', 'Ćwikła', 'Lody', 'Żurek'])
    const byScore = (await find(person, { order: 'score' })).items.map(({ score }) => score?.value ?? -1)
    expect(byScore).toEqual(byScore.toSorted((a, b) => b - a))
    expect(byScore[0]).toBeGreaterThan(50)
    const parts = await Promise.all(['0', '2', '4', '6'].map((offset) => find(person, { order: 'name', limit: '2', offset })))
    expect(parts.map(namesOf)).toEqual([['Ćwikła', 'Lody'], ['Łosoś', 'Makaron'], ['Żurek'], []])
    expect(parts.map(({ total }) => total)).toEqual([5, 5, 5, 5])
  })

  it('says which chains it has, the one with the most first, and when each was looked through', async () => {
    const person = await createPerson()
    await putShelf([of('Frisco', '1', 'Lody'), of('Żabka', '2', 'Hot dog'), of('Żabka', '3', 'Kanapka')], TODAY)
    expect(await get<ShopChainList>(person, '/shop-products/chains')).toEqual({ items: [{ chain: 'Żabka', products: 2, asOf: TODAY }, { chain: 'Frisco', products: 1, asOf: TODAY }] })
    for (const path of ['/shop-products/chains', `/shop-products?date=${TODAY}`, `/shop-products/mine?date=${TODAY}`, '/shop-products/frisco-1', '/shop-products/like?name=Lody&plain=Lody&chain=Frisco']) expect((await as(null).get(`/api/v1${path}`)).status).toBe(401)
  })
})

describe('one thing in several chains', () => {
  const milk = { brand: 'Łaciate', amount: 1000, unit: 'ml' as const, barcode: '5900000001050' }
  const MILK = [
    of('Frisco', '1', 'Mleko UHT 3,2%', { ...milk, priceGr: 499, per100: values(60, 3), ingredients: 'mleko' }),
    of('Kaufland', '2', 'UHT mleko tłuste', { ...milk, priceGr: 449, listedBy: 'glovo' }),
    // Neither says its barcode, but nothing else goes by this name.
    of('Lidl', '3', 'Mleko 3,2% UHT 1 l', { ...milk, barcode: null, priceGr: 519 }),
    of('Auchan', '4', 'Łaciate mleko UHT 3,2% 1 l', { ...milk, brand: null, barcode: null }),
    of('Lidl', '5', 'Mleko UHT 3,2% 1 l', { ...milk, brand: 'Pilos', barcode: null, priceGr: 299 })
  ]
  const idsOf = ({ items }: { items: ShownProduct[] }) => items.map(({ id }) => id)
  const thingOf = async (person: Person, id: string, query: Record<string, string> = {}) => {
    const { items } = await find(person, { once: 'true', limit: '100', ...query })
    return items.some((item) => item.id === id)
  }

  it('is in the list once where that is asked for, and always says how many others have it', async () => {
    const person = await createPerson()
    await putShelf(MILK)
    const all = await find(person, { order: 'price' })
    expect(all.items.map(({ id, chains }) => [id, chains])).toEqual([['lidl-5', 1], ['kaufland-2', 4], ['frisco-1', 4], ['lidl-3', 4], ['auchan-4', 4]])
    expect(all.total).toBe(5)
    // The price of the shop itself goes before that of who delivers from it.
    const once = await find(person, { order: 'price', once: 'true' })
    expect(idsOf(once)).toEqual(['lidl-5', 'frisco-1'])
    expect(once).toMatchObject({ total: 2, items: [{ chains: 1 }, { chains: 4 }] })
    // What many have goes before what only one has, among those with a price.
    expect(idsOf(await find(person, { once: 'true' }))).toEqual(['frisco-1', 'lidl-5'])
    // Of those that are asked for.
    expect(idsOf(await find(person, { once: 'true', chains: 'Kaufland,Auchan' }))).toEqual(['kaufland-2'])
    expect(idsOf(await find(person, { once: 'true', q: 'łaciate 3,2' }))).toEqual(['frisco-1'])
    expect(idsOf(await find(person, { once: 'true', q: 'tłuste' }))).toEqual(['kaufland-2'])
    expect(await find(person, { once: 'true', limit: '1', offset: '1', order: 'price' })).toMatchObject({ total: 2, items: [{ id: 'frisco-1' }] })
  })

  it('is that of a shop the person goes to', async () => {
    replaceShopCatalog(SHOPS)
    try {
      const [person, other] = [await createPerson(), await createPerson()]
      await putShelf(MILK)
      await as(person).put(`/api/v1/shops/${newId()}`, { sourceId: 'node/1' })
      expect(idsOf(await find(person, { once: 'true', order: 'price' }))).toEqual(['lidl-5', 'lidl-3'])
      expect(idsOf(await find(other, { once: 'true', order: 'price' }))).toEqual(['lidl-5', 'frisco-1'])
    } finally {
      replaceShopCatalog(null)
    }
  })

  it('has everywhere what one shop says of it, and is one food', async () => {
    const person = await createPerson()
    await putShelf(MILK)
    const { items } = await find(person, { order: 'name', limit: '100' })
    const milks = items.filter(({ id }) => id !== 'lidl-5')
    expect(milks.map(({ per100 }) => per100?.kcal)).toEqual([60, 60, 60, 60])
    expect(milks.map(({ id, ingredientsFrom, ingredientsPage }) => [id, ingredientsFrom, ingredientsPage?.name ?? null]).sort()).toEqual([['auchan-4', 'elsewhere', 'Frisco'], ['frisco-1', 'label', null], ['kaufland-2', 'elsewhere', 'Frisco'], ['lidl-3', 'elsewhere', 'Frisco']])
    // Lidl was here first, and people have eaten what it sells under its number.
    expect(new Set(milks.map(({ foodId }) => foodId))).toEqual(new Set([shopFoodId({ chain: 'Lidl', id: '3' })]))
  })

  it('is only what goes by one name and has one size, with a brand in it', async () => {
    const person = await createPerson()
    const jar = { brand: 'Pudliszki', amount: 480, unit: 'g' as const }
    const grown = { category: 'fruits', aisle: 'produce', amount: 1000, unit: 'g', loose: true } as const
    await putShelf([
      // Two things under one name: nobody knows which of them the third one is.
      of('Frisco', '1', 'Ketchup łagodny', { ...jar, barcode: '5900000001067' }),
      of('Lisek', '2', 'Ketchup łagodny', { ...jar, barcode: '5900000001074' }),
      of('Auchan', '3', 'Ketchup łagodny 480 g', jar),
      // Each chain has its own maker of these.
      of('Frisco', '4', 'Pierogi ruskie', { amount: 400, unit: 'g' }),
      of('Lisek', '5', 'Pierogi ruskie', { amount: 400, unit: 'g' }),
      of('Frisco', '6', 'Banany', { ...grown, ingredients: 'banany, wosk' }),
      of('Lisek', '7', 'Banany 1 kg', grown),
      of('Frisco', '8', 'Musztarda', jar),
      of('Lisek', '9', 'Musztarda', { ...jar, amount: 180 }),
      // Two that one chain keeps apart, and which of them another one has nobody knows.
      of('Lisek', '10', 'Deser ryżowy', { ...jar, brand: 'Monte', ingredients: 'mleko, wiśnie' }),
      of('Lisek', '11', 'Deser ryżowy', { ...jar, brand: 'Monte', ingredients: 'mleko, jabłka' }),
      of('Auchan', '12', 'Deser ryżowy 480 g', { ...jar, brand: 'Monte' })
    ])
    const { items } = await find(person, { limit: '100' })
    expect(items.flatMap(({ id, chains }) => (chains > 1 ? [[id, chains]] : []))).toEqual([['frisco-6', 2], ['lisek-7', 2]])
    expect(items.find(({ id }) => id === 'auchan-12')).toMatchObject({ ingredients: null })
    // What is said of the bananas of one shop is not said of all.
    expect(items.find(({ id }) => id === 'lisek-7')).toMatchObject({ ingredients: null })
    expect(await thingOf(person, 'auchan-3')).toBe(true)
    expect(await thingOf(person, 'lisek-7')).toBe(false)
  })

  it('goes by every name a chain has for it', async () => {
    const person = await createPerson()
    const jam = { brand: 'Herbapol', amount: 280, unit: 'g' as const }
    const [one, other] = [{ ...jam, barcode: '5900000001081', shop: 'Warszawa' }, { ...jam, barcode: '5900000001081', shop: 'Kielce' }]
    await putShelf([
      of('Społem', 'warszawa-1', 'Dżem porzeczkowy', { ...one, ingredients: 'porzeczki, cukier' }),
      of('Społem', 'kielce-2', 'Dżem z czarnych porzeczek', other),
      // Without a barcode, and called as the one of the two that is not shown.
      of('Auchan', '3', 'Dżem z czarnych porzeczek 280 g', jam)
    ])
    const { items } = await find(person, { order: 'price' })
    expect(items.map(({ id, chains, ingredients }) => [id, chains, ingredients]).sort()).toEqual([['auchan-3', 2, 'porzeczki, cukier'], ['spolem-warszawa-1', 2, 'porzeczki, cukier']])
  })

  it('is known by its words whether the size stands in its name or next to it', () => {
    const words = (name: string, amount: number | null, unit: ShopProduct['unit'], brand: string | null = null) => sameWords({ name, brand, amount, unit })
    expect(words('Mleko UHT 3,2% 1 l', 1000, 'ml', 'Łaciate')).toBe(words('Łaciate mleko UHT 3.2 %', 1000, 'ml'))
    expect(words('Baton Snickers 150 g (3 x 50 g)', 150, 'g')).toBe('baton snickers')
    expect(words('Baton Snickers 3×50g', 150, 'g')).toBe('baton snickers')
    // Any other number says which one it is.
    expect(words('Baton 20 g białka 60 g', 60, 'g')).toBe('20 baton bialka g')
    expect(words('Ogórki konserwowe 870 g / 410 g', 870, 'g')).toContain('410')
    expect(words('Jaja 10 szt.', 10, 'piece')).toBe('jaja')
  })
})

describe('products by what somebody asks about', () => {
  const idsOf = ({ items }: { items: ShownProduct[] }) => items.map(({ id }) => id).sort()

  it('are those the offers of a person and the prices they paid may be about', async () => {
    const [person, other] = [await createPerson(), await createPerson()]
    const page = 'https://kaufland.test/p/2'
    await putShelf([
      of('Kaufland', '1', 'Masło ekstra', { brand: 'K-Classic' }),
      of('Kaufland', '2', 'Twaróg półtłusty', { url: page }),
      of('Frisco', '3', 'Masło ekstra', { brand: 'K-Classic' }),
      of('Carrefour', '4', 'Kefir naturalny'),
      of('Frisco', '5', 'Skyr', { per100: values(64, 11) }),
      of('Frisco', '6', 'Lody')
    ])
    const offer = { chain: 'Kaufland', product: 'masło', category: 'dairy_eggs', amount: 200, unit: 'g', priceGr: 499, regularPriceGr: null, condition: null, validFrom: '2026-12-22', validTo: '2026-12-28' }
    const skyr = newId()
    await as(person).put('/api/v1/offers', { items: [
      { id: newId(), offer: { ...offer, name: 'K-Classic Masło ekstra 200 g' } },
      { id: skyr, offer: { ...offer, chain: 'Frisco', name: 'Coś innego', product: 'skyr' } },
      { id: newId(), offer: { ...offer, chain: 'Frisco', name: 'Lody', product: 'lody', validFrom: '2026-08-01', validTo: '2026-08-07' } }
    ] })
    const chosen = await as(person).put(`/api/v1/offers/${skyr}/product`, { barcode: null, foodId: shopFoodId({ chain: 'Frisco', id: '5' }) })
    expect(chosen.status).toBe(200)
    // On the map its shop is called otherwise.
    await as(person).put(`/api/v1/prices/${newId()}`, { chain: 'Carrefour Express', name: 'Kefir naturalny', foodId: null, priceGr: 429, amount: 400, unit: 'g', loose: false, paidOn: '2026-12-18' })
    expect(idsOf(await get<ShopProducts>(person, `/shop-products/mine?date=${TODAY}`))).toEqual(['carrefour-4', 'frisco-5', 'kaufland-1'])
    expect(await get<ShopProducts>(other, `/shop-products/mine?date=${TODAY}`)).toEqual({ items: [] })
  })

  it('are found by the foods they are, one food in several chains', async () => {
    const person = await createPerson()
    const skyr = { barcode: '5900000001036', per100: values(64, 11) }
    await putShelf([of('Frisco', '1', 'Skyr naturalny', skyr), of('Lisek', '2', 'Skyr', skyr), of('Lisek', '3', 'Kefir', { per100: values(50, 3) })])
    const { items } = await find(person, { order: 'name' })
    const [kefir, first, second] = items.map(({ foodId }) => foodId)
    expect(first).toBe(second)
    expect(first).not.toBe(kefir)
    const ask = async (...foodIds: string[]) => (await (await as(person).post('/api/v1/shop-products/of-foods', { foodIds })).json()) as ShopProducts
    expect(idsOf(await ask(first!, newId()))).toEqual(['frisco-1', 'lisek-2'])
    expect(idsOf(await ask(newId()))).toEqual([])
    expect((await as(person).post('/api/v1/shop-products/of-foods', { foodIds: [] })).status).toBe(422)
    expect((await as(null).post('/api/v1/shop-products/of-foods', { foodIds: [newId()] })).status).toBe(401)
  })

  it('are there at every number a shop has had for them', async () => {
    const person = await createPerson()
    const milk = { brand: 'Łaciate', amount: 1000, unit: 'ml' as const, per100: values(60, 3) }
    // The same barcode in two shops of one chain.
    await putShelf([of('E.Leclerc', 'bielany-1', 'Mleko 2% 1 l', { ...milk, barcode: '5900000001043', shop: 'Warszawa, Bielany', priceGr: 399 }), of('E.Leclerc', 'ursynow-9', 'Mleko UHT 2% 1 l', { ...milk, barcode: '5900000001043', shop: 'Warszawa, Ursynów', priceGr: 419 })])
    const { items: [shown], total } = await find(person, {})
    expect(total).toBe(1)
    for (const id of ['eleclerc-bielany-1', 'eleclerc-ursynow-9']) expect(await get<ShownProduct>(person, `/shop-products/${id}`)).toEqual(shown)
    expect(shown!.sameAs).toHaveLength(1)
    expect(['Warszawa, Bielany', 'Warszawa, Ursynów']).toContain(shown!.shop)
    expect((await as(person).get('/api/v1/shop-products/eleclerc-bielany-2')).status).toBe(404)
  })

  it('are of the same name in other chains, and of the same kind in any', async () => {
    const person = await createPerson()
    await putShelf([
      of('Frisco', '1', 'Ser gouda w plastrach', { brand: 'Hochland' }),
      of('Kaufland', '2', 'Gouda ser w plastrach', { brand: 'Hochland' }),
      of('Kaufland', '3', 'Ser edamski w plastrach'),
      of('Kaufland', '4', 'Ser gouda'),
      of('Kaufland', '5', 'Mleko'),
      of('Lidl', '6', 'Bułka z serem gouda', { category: 'baked', aisle: 'bakery' })
    ])
    const like = (name: string, plain: string, more = '') => get<ShopProductsLike>(person, `/shop-products/like?${new URLSearchParams({ name, plain, chain: 'Frisco' }).toString()}${more}`)
    const { same, namesakes, alike, words } = await like('Hochland Ser gouda w plastrach', 'Ser gouda w plastrach', '&category=dairy_eggs')
    expect([same, namesakes.map(({ id }) => id)]).toEqual([[], ['kaufland-2']])
    // The more they have in common, the sooner; the page itself leaves out the thing itself.
    expect(alike.map(({ id }) => id)).toEqual(['frisco-1', 'kaufland-2', 'kaufland-4', 'kaufland-3'])
    expect(words).toMatchObject({ of: 6, holders: { goud: 4, edamsk: 1 } })
    expect(await like('Nic takiego', 'Nic takiego')).toMatchObject({ same: [], namesakes: [] })
    // The very same thing under another name, for whoever says which one it is.
    await putShelf([of('Frisco', '1', 'Gouda plastry', { barcode: '5900000001081' }), of('Lisek', '2', 'Ser żółty holenderski', { barcode: '5900000001081' }), of('Kaufland', '3', 'Gouda plastry'), of('Aldi', '4', 'Edam')])
    const ids = async (more: string) => {
      const { same, namesakes } = await like('Gouda plastry', 'Gouda plastry', more)
      return [same, namesakes].map((some) => some.map(({ id }) => id))
    }
    expect(await ids('')).toEqual([[], ['kaufland-3']])
    expect(await ids('&id=frisco-1')).toEqual([['lisek-2'], ['kaufland-3']])
    expect(await ids('&id=frisco-99')).toEqual([[], ['kaufland-3']])
    expect((await like('Mleko', 'Mleko')).alike).toEqual([])
  })
})

describe('the food search among so many', () => {
  const foods = async (person: Person, q: string, more = '') => (await get<{ items: Food[] }>(person, `/foods?q=${encodeURIComponent(q)}${more}`)).items
  const MANY = Array.from({ length: 40 }, (_, at) => of('Frisco', String(at + 1), `Pierś z kurczaka ${String.fromCharCode(97 + (at % 26)).repeat(3 + (at % 5))} nr ${at}`, { category: 'poultry', aisle: 'meat', per100: values(110, 22) }))

  it('keeps places for what the app itself knows', async () => {
    const person = await createPerson()
    await putShelf(MANY)
    const found = await foods(person, 'pierś z kurczaka')
    expect(found).toHaveLength(30)
    expect(found[0]).toMatchObject({ source: expect.stringMatching(/^usda/) as string })
    expect(found.filter(({ source }) => source !== 'custom').length).toBeGreaterThanOrEqual(10)
    // Whoever asks the shops themselves needs none of theirs here.
    expect((await foods(person, 'pierś z kurczaka', '&shops=false')).every(({ source }) => source !== 'custom')).toBe(true)
  })

  it('has one line for what several chains sell under one name', async () => {
    const person = await createPerson()
    const skyr = { brand: 'Testowy', per100: values(64, 11) }
    await putShelf([of('Frisco', '1', 'Skyr jagodowy', skyr), of('Kaufland', '2', 'Skyr jagodowy', skyr), of('Kaufland', '3', 'Skyr jagodowy', { ...skyr, brand: 'Inny' })])
    expect((await foods(person, 'skyr jagodowy')).filter(({ name }) => name === 'Skyr jagodowy').map(({ brand }) => brand).sort()).toEqual(['Inny', 'Testowy'])
  })

  it('finds a thing of a shop although it is misspelt, and one eaten before first', async () => {
    const person = await createPerson()
    const [skyr, other] = [of('Frisco', '1', 'Skyr jagodowy', { per100: values(64, 11) }), of('Frisco', '2', 'Skyr jagodowy z chia', { per100: values(70, 10) })]
    await putShelf([skyr, other])
    expect((await foods(person, 'skir jagodwy')).map(({ id }) => id)).toContain(shopFoodId(skyr))
    await as(person).put(`/api/v1/diary/${newId()}`, { kind: 'food', date: '2026-06-10', meal: 'snack', foodId: shopFoodId(other), grams: 150 })
    expect((await foods(person, 'skyr jagodowy'))[0]).toMatchObject({ id: shopFoodId(other), lastGrams: 150 })
    // What the person has eaten is theirs by now, whoever sells it.
    expect((await foods(person, 'skyr jagodowy', '&shops=false')).map(({ id }) => id)).toEqual([shopFoodId(other)])
  })
})

describe('what the sites of the chains ask', () => {
  it('is of the chain, whatever its shop is called on the map', async () => {
    replaceShopCatalog(SHOPS)
    try {
      const person = await createPerson()
      await putShelf([of('Lidl', '1', 'Masło ekstra', { brand: 'Pilos', priceGr: 499, amount: 200, unit: 'g' }), of('Frisco', '2', 'Masło ekstra', { priceGr: 599 })])
      const ask = async (...names: string[]) => ((await (await as(person).post('/api/v1/prices/of-names', { date: TODAY, names })).json()) as { items: Price[] }).items
      expect(await ask('masło')).toEqual([])
      await as(person).put(`/api/v1/shops/${newId()}`, { sourceId: 'node/1' })
      expect((await ask('masło', 'chleb')).map(({ chain, priceGr }) => [chain, priceGr])).toEqual([['Lidl', 499]])
      expect((await as(person).post('/api/v1/prices/of-names', { date: TODAY, names: [] })).status).toBeGreaterThanOrEqual(400)
    } finally {
      replaceShopCatalog(null)
    }
  })

  it('is of what most chains call just so, by the shelf it stands on', async () => {
    replaceShopCatalog(SHOPS)
    try {
      const person = await createPerson()
      for (const sourceId of ['node/1', 'node/7']) await as(person).put(`/api/v1/shops/${newId()}`, { sourceId })
      const [fresh, tinned, sweet] = [{ category: 'vegetables', aisle: 'produce' }, { category: 'vegetables', aisle: 'canned', amount: 400, unit: 'g' }, { category: 'sweets', aisle: 'sweets', amount: 20, unit: 'g' }] as const
      const weighed = { amount: 1000, unit: 'g', loose: true } as const
      await putShelf([
        ...['Frisco', 'Spar', 'Auchan'].flatMap((chain) => [of(chain, '1', 'Pomidory', fresh), of(chain, '2', 'Czosnek', fresh), of(chain, '3', 'Jaja 10 szt.')]),
        of('Lidl', '1', 'Pomidory malinowe', { ...fresh, ...weighed, priceGr: 1299 }),
        of('Lidl', '2', 'Pomidory całe bez skórki 400 g', { ...tinned, priceGr: 299 }),
        of('Lidl', '3', 'Czosnek z chili 190 g', { ...fresh, amount: 190, unit: 'g', priceGr: 199 }),
        of('Lidl', '4', 'Czosnek polski główka', { ...fresh, priceGr: 249 }),
        of('Lidl', '5', 'Jajko niespodzianka', { ...sweet, priceGr: 99 }),
        of('Lidl', '6', 'Jaja przepiórcze 18 szt.', { amount: 18, unit: 'piece', priceGr: 899 }),
        of('Lidl', '7', 'Jaja z wolnego wybiegu 10 szt.', { amount: 10, unit: 'piece', priceGr: 1399 }),
        of('Dino', '8', 'Pomidory krojone 400 g', { ...tinned, priceGr: 349 }),
        of('Dino', '9', 'Kukurydza konserwowa 340 g', { ...tinned, priceGr: 399 })
      ])
      const { items } = (await (await as(person).post('/api/v1/prices/of-names', { date: TODAY, names: ['pomidory', 'Pomidory z puszki', 'Czosnek, surowy', 'jajka', 'Kukurydza z puszki'] })).json()) as { items: SitePrice[] }
      expect(items.map(({ chain, askedAs, name }) => [chain, askedAs, name])).toEqual([
        ['Dino', 'Pomidory z puszki', 'Pomidory krojone 400 g'],
        ['Dino', 'Kukurydza z puszki', 'Kukurydza konserwowa 340 g'],
        ['Lidl', 'pomidory', 'Pomidory malinowe'],
        ['Lidl', 'Pomidory z puszki', 'Pomidory całe bez skórki 400 g'],
        ['Lidl', 'Czosnek, surowy', 'Czosnek polski główka'],
        ['Lidl', 'jajka', 'Jaja z wolnego wybiegu 10 szt.']
      ])
      expect(new Set(items.map(({ id }) => id)).size).toBe(6)
    } finally {
      replaceShopCatalog(null)
    }
  })

  it('is of what is called the most plainly, seen today or some days ago, but not weeks ago', async () => {
    replaceShopCatalog(SHOPS)
    try {
      const person = await createPerson()
      await as(person).put(`/api/v1/shops/${newId()}`, { sourceId: 'node/1' })
      await putShelf([
        of('Lidl', '1', 'Masło klarowane w słoiku', { amount: 500, unit: 'g', priceGr: 1999, readOn: TODAY }),
        of('Lidl', '2', 'Masło ekstra', { amount: 200, unit: 'g', priceGr: 499, readOn: '2026-12-18' }),
        of('Lidl', '3', 'Masło polskie', { amount: 200, unit: 'g', priceGr: 399, readOn: '2026-11-20' })
      ])
      const { items } = (await (await as(person).post('/api/v1/prices/of-names', { date: TODAY, names: ['masło'] })).json()) as { items: Price[] }
      expect(items.map(({ name, priceGr, seenOn }) => [name, priceGr, seenOn])).toEqual([['Masło ekstra', 499, '2026-12-18']])
    } finally {
      replaceShopCatalog(null)
    }
  })

  it('is of who delivers from it only where that is what the shop asks', async () => {
    replaceShopCatalog(SHOPS)
    try {
      const person = await createPerson()
      const butter = { amount: 200, unit: 'g' as const }
      await putShelf([of('Żabka', '1', 'Masło ekstra', { ...butter, priceGr: 699, listedBy: 'pyszne' }), of('Dino', '2', 'Masło ekstra', { ...butter, priceGr: 899, listedBy: 'wolt' })])
      for (const sourceId of ['node/3', 'node/7']) await as(person).put(`/api/v1/shops/${newId()}`, { sourceId })
      const { items } = (await (await as(person).post('/api/v1/prices/of-names', { date: TODAY, names: ['masło'] })).json()) as { items: Price[] }
      expect(items.map(({ chain, priceGr, source }) => [chain, priceGr, source])).toEqual([['Żabka', 699, 'pyszne']])
    } finally {
      replaceShopCatalog(null)
    }
  })
})
