/** Offers, and pages of leaflets read by a stand-in for the Claude API. */
import Anthropic from '@anthropic-ai/sdk'
import { type Offer, type OfferDraft, type OfferInput, addDays, newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest'
import { replaceClaude } from '../src/assistant/claude'
import { db } from '../src/db/client'
import { assistantUsage, leaflets, offerPictures, offers } from '../src/db/schema'
import { replaceProductCatalog } from '../src/nutrition/product-catalog'
import { SEEN_DAYS } from '../src/offers/service'
import { type Person, as, createPerson } from './helpers'
import { type Block, type Reply, type SentRequest, respond, text } from './setup/claude'
import { PRODUCTS } from './setup/products'

const DAY = '2026-12-20'
const butter: OfferInput = { chain: 'Lidl', name: 'Masło ekstra Pilos', product: 'masło', category: 'dairy_eggs', amount: 200, unit: 'g', priceGr: 499, regularPriceGr: 799, condition: 'z aplikacją', validFrom: '2026-12-21', validTo: '2026-12-24' }

const list = async (who: Person, date = DAY) => ((await (await as(who).get(`/api/v1/offers?date=${date}`)).json()) as { items: Offer[] }).items
const save = (who: Person, ...items: { id: string, offer: unknown }[]) => as(who).put('/api/v1/offers', { items })
const ended = async (who: Person, date = DAY) => ((await (await as(who).get(`/api/v1/offers/ended?date=${date}`)).json()) as { items: Offer[] }).items

describe('offers', () => {
  it('are kept until their last day is over, those that begin later too', async () => {
    const person = await createPerson()
    const [first, second] = [newId(), newId()]
    const saved = await save(person, { id: second, offer: { ...butter, chain: 'Biedronka', validTo: '2026-12-31' } }, { id: first, offer: butter })
    expect(saved.status).toBe(200)
    expect(((await saved.json()) as { items: Offer[] }).items.map((offer) => offer.id)).toEqual([second, first])
    expect(await list(person)).toMatchObject([{ id: second, chain: 'Biedronka' }, { id: first, ...butter }])
    expect((await list(person, '2026-12-24')).length).toBe(2)
    expect((await list(person, '2026-12-25')).map((offer) => offer.id)).toEqual([second])
  })

  it('are the same after a request that arrives twice, and change as a whole', async () => {
    const person = await createPerson()
    const id = newId()
    for (let time = 0; time < 2; time++) expect((await save(person, { id, offer: butter })).status).toBe(200)
    await save(person, { id, offer: { ...butter, priceGr: null, regularPriceGr: null, amount: null, unit: null, condition: '1 + 1 gratis' } })
    expect(await list(person)).toMatchObject([{ id, priceGr: null, amount: null, condition: '1 + 1 gratis' }])
    for (let time = 0; time < 2; time++) expect((await as(person).delete(`/api/v1/offers/${id}`)).status).toBe(200)
    expect(await list(person)).toEqual([])
  })

  it('say what their name alone tells, until somebody says which product it is', async () => {
    replaceProductCatalog(PRODUCTS)
    onTestFinished(() => replaceProductCatalog(null))
    const person = await createPerson()
    const [carrots, liquid, drinks, butterId] = [newId(), newId(), newId(), newId()]
    const kept = { validFrom: '2026-12-20', validTo: '2026-12-24', priceGr: 299, regularPriceGr: null, condition: null }
    await save(
      person,
      { id: carrots, offer: { ...kept, chain: 'Lidl', name: 'Marchew polska luz', product: 'marchew', category: 'vegetables', amount: 1000, unit: 'g' } },
      { id: liquid, offer: { ...kept, chain: 'Dino', name: 'Płyn do mycia naczyń Fairy', product: 'płyn do naczyń', category: null, amount: 900, unit: 'ml' } },
      { id: drinks, offer: { ...kept, chain: 'Dino', name: 'Coca-Cola, Coca-Cola Zero, Fanta 1,75 l', product: 'napój gazowany', category: 'beverages', amount: 1750, unit: 'ml' } },
      { id: butterId, offer: butter }
    )
    const of = async (id: string) => (await list(person)).find((offer) => offer.id === id)!
    const carrot = (await of(carrots)).known!
    expect(carrot).toMatchObject({ liquid: false, per100From: 'table', score: { basis: 'counted' } })
    expect(carrot.per100!.kcal).toBeLessThan(50)
    // Not food; and of several, with sugar and without, nothing can be said at once.
    expect((await of(liquid)).known).toBeNull()
    expect((await of(drinks)).known).toEqual({ liquid: true, per100: null, per100From: null, ingredients: null, per100Page: null, ingredientsFrom: null, ingredientsPage: null, score: null })
    expect((await of(butterId)).known).toMatchObject({ per100From: 'table' })
    expect((await as(person).put(`/api/v1/offers/${butterId}/product`, { barcode: '5900000000015', foodId: null })).status).toBe(200)
    expect(await of(butterId)).toMatchObject({ matched: { barcode: '5900000000015', by: 'person', ingredients: null }, known: null })
  })

  it('are not of a product whose entry cannot be right, unless the person says they are', async () => {
    const BAR = '5900000000145'
    replaceProductCatalog({ ...PRODUCTS, products: [...PRODUCTS.products, [BAR, 'Baton zbożowy', 'Zbożowe', '40 g', 0, 0, 0, 0, null, null, null, null, null]] })
    onTestFinished(() => replaceProductCatalog(null))
    const person = await createPerson()
    const id = newId()
    await save(person, { id, offer: { ...butter, name: 'Baton zbożowy', product: 'baton', category: 'sweets', amount: 40 } })
    for (const productBy of ['chain', 'model'] as const) {
      await db.update(offers).set({ productBarcode: BAR, productBy }).where(eq(offers.id, id))
      expect((await list(person))[0]!.matched).toBeNull()
    }
    await as(person).put(`/api/v1/offers/${id}/product`, { barcode: BAR, foodId: null })
    expect((await list(person))[0]!.matched).toMatchObject({ barcode: BAR, by: 'person' })
  })

  it('say what is in them, as the pack of the same product has it', async () => {
    replaceProductCatalog(PRODUCTS)
    onTestFinished(() => replaceProductCatalog(null))
    const person = await createPerson()
    const [curd, spread] = [newId(), newId()]
    await save(person, { id: curd, offer: { ...butter, name: 'Mleczarnia Testowa Twaróg półtłusty 250 g', product: 'twaróg', amount: 250 } }, { id: spread, offer: { ...butter, name: 'Krem do chleba', product: 'krem', amount: 350 } })
    const of = async (id: string) => (await list(person)).find((offer) => offer.id === id)!
    expect((await of(curd)).known).toMatchObject({ per100From: 'same', ingredients: 'mleko pasteryzowane, kultury bakterii mlekowych', ingredientsFrom: 'same' })
    expect((await of(spread)).known).toMatchObject({ ingredients: null, ingredientsFrom: null })
    await as(person).put(`/api/v1/offers/${spread}/product`, { barcode: '5900000000039', foodId: null })
    expect(await of(spread)).toMatchObject({ matched: { by: 'person', ingredients: 'orzeszki ziemne 90 %, cukier, olej palmowy, sól' }, known: null })
  })

  it('are saved all or none', async () => {
    const person = await createPerson()
    const [gone, fresh] = [newId(), newId()]
    await save(person, { id: gone, offer: butter })
    await as(person).delete(`/api/v1/offers/${gone}`)
    expect((await save(person, { id: fresh, offer: butter }, { id: gone, offer: butter })).status).toBe(409)
    expect((await save(person, { id: fresh, offer: butter }, { id: newId(), offer: { ...butter, priceGr: null, condition: null } })).status).toBe(422)
    expect(await list(person)).toEqual([])
    expect(await db.select().from(offers).where(eq(offers.id, fresh))).toEqual([])
  })
})

describe('ended offers', () => {
  const week = (validFrom: string, validTo: string, extra: Partial<OfferInput> = {}): OfferInput => ({ ...butter, validFrom, validTo, ...extra })
  const picture = (who: Person, offerId: string) => db.insert(offerPictures).values({ offerId, userId: who.id, webp: Buffer.from('picture') })
  const ids = (offers: Offer[]) => offers.map(({ id }) => id)

  it('give of two weeks of the same thing only the newer one, and none of them among the offers', async () => {
    const person = await createPerson()
    const [older, newer] = [newId(), newId()]
    await save(person, { id: older, offer: week('2026-12-07', '2026-12-13', { priceGr: 549 }) }, { id: newer, offer: week('2026-12-14', '2026-12-19', { name: 'Pilos masło ekstra' }) })
    expect(await ended(person)).toMatchObject([{ id: newer, name: 'Pilos masło ekstra', priceGr: 499, hasPicture: false, known: { liquid: false, per100: expect.objectContaining({ kcal: expect.any(Number) }) } }])
    expect(await list(person)).toEqual([])
  })

  it('count another size as another thing', async () => {
    const person = await createPerson()
    const [small, large] = [newId(), newId()]
    await save(person, { id: small, offer: week('2026-12-07', '2026-12-13') }, { id: large, offer: week('2026-12-07', '2026-12-12', { amount: 250 }) })
    expect(ids(await ended(person)).sort()).toEqual([small, large].sort())
  })

  it('bring along the newest picture of a thing whose last offer has none', async () => {
    const person = await createPerson()
    const [first, second, last] = [newId(), newId(), newId()]
    await save(person, { id: first, offer: week('2026-11-30', '2026-12-06') }, { id: second, offer: week('2026-12-07', '2026-12-13') }, { id: last, offer: week('2026-12-14', '2026-12-19') })
    await picture(person, first)
    await picture(person, second)
    expect((await ended(person)).map(({ id, hasPicture }) => [id, hasPicture])).toEqual([[second, true], [last, false]])
    // With a picture of its own, the last one stands alone.
    await picture(person, last)
    expect((await ended(person)).map(({ id, hasPicture }) => [id, hasPicture])).toEqual([[last, true]])
  })

  it('leave out a thing whose last offer was removed, until a newer one comes', async () => {
    const person = await createPerson()
    const [older, newer, again] = [newId(), newId(), newId()]
    await save(person, { id: older, offer: week('2026-12-07', '2026-12-13') }, { id: newer, offer: week('2026-12-14', '2026-12-17') })
    await picture(person, older)
    await as(person).delete(`/api/v1/offers/${newer}`)
    expect(await ended(person)).toEqual([])
    await save(person, { id: again, offer: week('2026-12-18', '2026-12-19') })
    expect(ids(await ended(person))).toEqual([older, again])
    // An older one removed says nothing about the thing.
    await as(person).delete(`/api/v1/offers/${older}`)
    expect(ids(await ended(person))).toEqual([again])
  })

  it('give of a thing on offer now, or soon, only the picture of an earlier offer, when the current one has none', async () => {
    const person = await createPerson()
    const other = { name: 'Masło ekstra Łaciate' }
    const [before, now, otherBefore, soon] = [newId(), newId(), newId(), newId()]
    await save(
      person,
      { id: before, offer: week('2026-12-07', '2026-12-13') },
      { id: now, offer: week('2026-12-14', DAY) },
      { id: otherBefore, offer: week('2026-12-07', '2026-12-13', other) },
      { id: soon, offer: week('2026-12-22', '2026-12-24', other) }
    )
    expect(await ended(person)).toEqual([])
    expect(await list(person)).toHaveLength(2)
    await picture(person, before)
    await picture(person, otherBefore)
    expect((await ended(person)).map(({ id, hasPicture }) => [id, hasPicture]).sort()).toEqual([[before, true], [otherBefore, true]].sort())
    // With pictures of their own, they need none.
    await picture(person, now)
    await picture(person, soon)
    expect(await ended(person)).toEqual([])
  })

  it('leave out what is not food, from leaflets that were read with everything on their pages', async () => {
    const [person, other] = [await createPerson(), await createPerson()]
    const [leaflet, page] = ['https://marketdino.pl/gazetki/lista/standard', 'https://marketdino.pl/produkt/mus-jabkowy']
    const leafletAt = (who: Person, url: string) => db.insert(leaflets).values({ id: newId(), userId: who.id, chain: 'Dino', title: 'Gazetka', url, pages: 1 })
    await leafletAt(person, leaflet)
    // What was read for somebody else says nothing about it.
    await leafletAt(other, page)
    const read = async (name: string, leafletUrl: string | null, extra: Partial<OfferInput> = {}, productUrl: string | null = null) => {
      const id = newId()
      await db.insert(offers).values({ id, userId: person.id, ...week('2026-12-14', '2026-12-19', { chain: 'Dino', name, category: null, ...extra }), leafletUrl, productUrl })
      return id
    }
    await read('Proszek do prania', leaflet)
    const bread = await read('Chleb żytni', leaflet, { category: 'baked' })
    const babyFood = await read('Mus jabłkowy', page, {}, page)
    const typedIn = await read('Znicz szklany', null)
    // Of a thing the person once typed in, that offer is the last one that counts.
    const candles = await read('Świece zapachowe', null, { validTo: '2026-12-16' })
    await read('Świece zapachowe', leaflet)
    // One removed is still removed, and does not bring back the one before it.
    await read('Karma dla kota', null, { validTo: '2026-12-16' })
    await as(person).delete(`/api/v1/offers/${await read('Karma dla kota', leaflet)}`)
    // What holds is left as it is, and stands for the thing.
    await read('Mydło w kostce', null, { validTo: '2026-12-16' })
    const soap = await read('Mydło w kostce', leaflet, { validTo: DAY })
    expect(ids(await ended(person)).sort()).toEqual([bread, babyFood, typedIn, candles].sort())
    expect(ids(await list(person))).toEqual([soap])
  })

  it(`reach back ${SEEN_DAYS} days`, async () => {
    const person = await createPerson()
    const back = (days: number) => addDays(DAY, -days)
    const [edge, beyond, past] = [newId(), newId(), newId()]
    await save(
      person,
      { id: edge, offer: week(back(SEEN_DAYS + 6), back(SEEN_DAYS)) },
      { id: beyond, offer: week(back(SEEN_DAYS + 13), back(SEEN_DAYS + 7)) },
      { id: past, offer: week(back(SEEN_DAYS + 6), back(SEEN_DAYS + 1), { name: 'Masło ekstra Łaciate' }) }
    )
    // Not even the picture of an offer from before.
    await picture(person, beyond)
    expect((await ended(person)).map(({ id, hasPicture }) => [id, hasPicture])).toEqual([[edge, false]])
  })
})

// ---- leaflets ---------------------------------------------------------------------------------

const PAGE = `/9j/${'A'.repeat(400)}`
let requests: SentRequest[] = []
let script: Reply[] = []

beforeEach(() => {
  requests = []
  script = []
  const stand: typeof fetch = async (_, init) => {
    const request = JSON.parse(String(init?.body)) as SentRequest
    requests.push(request)
    const step = script.shift()
    if (!step) throw new Error('the script has no answer left')
    return respond(request, step)
  }
  replaceClaude(new Anthropic({ apiKey: 'stand-in', fetch: stand, maxRetries: 0 }))
})
afterEach(() => {
  expect(script, 'answers the model was never asked for').toEqual([])
  replaceClaude(null)
})

const answer = (...read: unknown[]): Reply => ({ content: [text(JSON.stringify({ offers: read }))] })
const { chain: _, ...printed } = butter
const read = (who: Person, body: Record<string, unknown> = {}) => as(who).post('/api/v1/offers/read', { jpeg: PAGE, date: DAY, ...body })
const spent = async (who: Person) => (await db.select().from(assistantUsage).where(eq(assistantUsage.userId, who.id))).map(({ feature, costMicroUsd }) => ({ feature, costMicroUsd }))

describe('a page of a leaflet', () => {
  it('becomes offers to check, and nothing is saved', async () => {
    const person = await createPerson()
    script = [answer(printed)]
    const response = await read(person)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ offers: [printed] })
    expect(await list(person)).toEqual([])

    // The model gets the page and the date, and nothing about the person.
    expect(requests).toHaveLength(1)
    const [message, ...others] = requests[0]!.messages
    expect(others).toEqual([])
    const [image, words] = message!.content as Block[]
    expect(image).toMatchObject({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: PAGE } })
    expect(words).toEqual(text(`Today is ${DAY}. List the offers on this page.`))
    for (const secret of [person.id, person.email, person.name]) expect(JSON.stringify(requests[0])).not.toContain(secret)
    expect(await spent(person)).toEqual([{ feature: 'leaflet', costMicroUsd: 2600 }])
  })

  it('does not need the assistant, which reads the person\'s own data', async () => {
    const person = await createPerson()
    expect(await (await as(person).get('/api/v1/assistant')).json()).toMatchObject({ enabled: false })
    script = [answer()]
    expect(await (await read(person)).json()).toEqual({ offers: [] })
  })

  it('loses only what the model got wrong, and what is not food', async () => {
    const person = await createPerson()
    script = [
      answer(
        { ...printed, priceGr: -5, amount: 200, unit: null, validFrom: '2026-13-40', validTo: 'sobota' },
        { ...printed, name: '  ' },
        { ...printed, name: 'Mleko\n UHT', product: '', priceGr: 4.5, regularPriceGr: 300, validFrom: '2026-12-24', validTo: '2026-12-21' },
        { ...printed, category: 'alcohol', regularPriceGr: 100 },
        { ...printed, name: 'Proszek do prania', category: null },
        { ...printed, name: 'Ser gouda', brand: 'Światowid', pack: '500 g' }
      )
    ]
    const { offers: drafts } = (await (await read(person)).json()) as { offers: OfferDraft[] }
    expect(drafts).toEqual([
      { ...printed, priceGr: null, regularPriceGr: null, amount: null, unit: null, validFrom: null, validTo: null },
      { ...printed, name: 'Mleko UHT', product: 'Mleko UHT', priceGr: null, regularPriceGr: null, validFrom: null, validTo: null },
      { ...printed, name: 'Ser gouda' }
    ])
    expect(JSON.stringify(requests[0]!.system)).toContain('Leave out everything else')
  })

  it('that the model did not finish, or would not read, is paid for and can be tried again', async () => {
    const person = await createPerson()
    const quiet = { content: [text('{"offers":[{"name":"Mas')], stop: 'max_tokens' }
    script = [quiet, { content: [], stop: 'refusal' }]
    for (let time = 0; time < 2; time++) expect(await (await read(person)).json()).toMatchObject({ status: 503, code: 'unavailable' })
    expect(await spent(person)).toHaveLength(2)
  })

  it('is not sent when the model is busy, the budget is used up, or there is no key', async () => {
    const person = await createPerson()
    script = [{ content: [], status: 429 }]
    expect(await (await read(person)).json()).toMatchObject({ status: 429, code: 'rate_limited' })
    expect(await spent(person)).toEqual([])

    await db.insert(assistantUsage).values({ messageId: `big-${person.id}`, userId: person.id, feature: 'chat', model: 'claude-opus-5-5', inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, costMicroUsd: 10_000_000 })
    expect(await (await read(person)).json()).toMatchObject({ status: 429, code: 'budget_exceeded' })
    replaceClaude(null)
    expect(await (await read(person)).json()).toMatchObject({ status: 503, code: 'unavailable' })
    expect(requests).toHaveLength(1)
  })

  it('has to be a JPEG, and may be larger than any other request', async () => {
    const person = await createPerson()
    expect((await read(person, { jpeg: `iVBO${'A'.repeat(400)}` })).status).toBe(422)
    expect((await read(person, { jpeg: `/9j/${'<'.repeat(400)}` })).status).toBe(422)
    script = [answer()]
    expect((await read(person, { jpeg: `/9j/${'A'.repeat(3_000_000)}` })).status).toBe(200)
    expect((await read(person, { jpeg: `/9j/${'A'.repeat(4_300_000)}` })).status).toBe(422)
    // The others keep their limit.
    expect((await as(person).put('/api/v1/offers', { items: [], padding: 'A'.repeat(1_100_000) })).status).toBe(422)
    expect(await (await as(person).put('/api/v1/offers', { items: [], padding: 'A'.repeat(1_100_000) })).json()).toMatchObject({ detail: 'The request body is larger than 1 MB.' })
  })
})
