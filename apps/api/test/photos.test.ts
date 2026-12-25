/** Photographs of the products of the listed shops: they come when somebody first looks, one at a time from each host. */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { eq } from 'drizzle-orm'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/db/client'
import { shopProducts } from '../src/db/schema'
import { replaceSites } from '../src/http/asking'
import { replaceOpenFoodFacts } from '../src/nutrition/open-food-facts'
import { pictureAddress, replaceProductCatalog } from '../src/nutrition/product-catalog'
import { useDataFolder } from '../src/products/folder'
import { fetchPhotographs, isWithinReach, photographOf } from '../src/products/photos'
import { as, createPerson } from './helpers'
import { PICTURE, leafletSites } from './setup/leaflets'
import { PRODUCTS } from './setup/products'
import { emptyShelf, putShelf, shopProduct } from './setup/shop-products'

vi.mock(import('../src/products/chains'), () => ({ LISTED_SHOPS: [{ chain: 'Testowy', hosts: ['testowy.test'], photos: ['zdjecia.test', 'inne.test', 'zamkniete.test'], list: () => Promise.resolve([]) }] }))

const photo = (name: string, host = 'zdjecia.test') => `https://${host}/${name}.png`
const of = (id: string, address: string | null) => shopProduct({ chain: 'Testowy', id, name: `Kefir ${id}`, photo: address, picture: null })
const asked = (id: string, address: string | null) => ({ id: `testowy-${id}`, chain: 'Testowy', number: id, photo: address })
const pictureOf = async (id: string) => (await db.select({ photo: shopProducts.photo, picture: shopProducts.picture }).from(shopProducts).where(eq(shopProducts.id, `testowy-${id}`)))[0]

let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'photos-'))
  useDataFolder(folder)
})
afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  replaceSites(null)
  replaceOpenFoodFacts(null)
  await emptyShelf()
  useDataFolder(null)
  rmSync(folder, { recursive: true, force: true })
})

/** A site that answers when it is told to. */
function slowSite() {
  const open: Record<string, () => void> = {}
  const order: string[] = []
  const fetch = (url: string) =>
    new Promise<Response>((resolve) => {
      const name = url.split('/').at(-1)!.replace('.png', '')
      order.push(name)
      open[name] = () => resolve(new Response(new Uint8Array(PICTURE)))
    })
  replaceSites({ fetch, pauseMs: 0 })
  /** Lets one go once it has been asked for. */
  const send = async (name: string) => {
    await vi.waitFor(() => expect(open[name]).toBeDefined())
    open[name]!()
  }
  return { order, send }
}

describe('a photograph', () => {
  it('comes from the shop the first time, and is kept here from then on', async () => {
    const person = await createPerson()
    await putShelf([of('1', photo('kefir')), of('2', photo('nic')), of('3', photo('obcy', 'obcy.test')), of('4', null)])
    const sites = leafletSites({ [photo('kefir')]: PICTURE })
    replaceSites(sites)
    const { items } = (await (await as(person).get('/api/v1/shop-products?date=2026-12-25&order=name')).json()) as { items: { id: string, hasPicture: boolean, pictureFrom: string | null }[] }
    // One on a host nobody has named is not to be had.
    expect(items.map(({ hasPicture, pictureFrom }) => [hasPicture, pictureFrom])).toEqual([[true, 'shop'], [true, 'shop'], [false, null], [false, null]])
    for (let time = 0; time < 2; time++) {
      const answer = await as(person).get('/api/v1/shop-products/testowy-1/picture')
      expect([answer.status, answer.headers.get('Content-Type')]).toEqual([200, 'image/webp'])
    }
    expect(sites.asked).toEqual([photo('kefir')])
    // Where the shop has none, nobody is told again that there is one.
    expect((await as(person).get('/api/v1/shop-products/testowy-2/picture')).status).toBe(404)
    expect(await pictureOf('2')).toEqual({ photo: null, picture: null })
    for (const id of ['3', '4']) expect((await as(person).get(`/api/v1/shop-products/testowy-${id}/picture`)).status).toBe(404)
    expect(isWithinReach({ chain: 'Testowy', photo: photo('x', 'obcy.test') })).toBe(false)
    // Of the chains looked at with their photographs one may be missing still.
    expect(['marketdino.pl', 'zdjecia.test'].map((host) => isWithinReach({ chain: 'Dino', photo: photo('x', host) }))).toEqual([true, false])
  })

  it('whose address leads nowhere is none, and does not stand in the way of the others', async () => {
    const person = await createPerson()
    await putShelf([of('1', '/zdjecia/kefir.jpg'), of('2', photo('kefir'))])
    const { items } = (await (await as(person).get('/api/v1/shop-products?date=2026-12-25&order=name')).json()) as { items: { hasPicture: boolean }[] }
    expect(items.map(({ hasPicture }) => hasPicture)).toEqual([false, true])
    expect((await as(person).get('/api/v1/shop-products/testowy-1/picture')).status).toBe(404)
  })

  it('that Open Food Facts does not have is none, but one that has not come may come another day', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const jpeg = await sharp({ create: { width: 300, height: 400, channels: 3, background: 'green' } }).jpeg().toBuffer()
    const at = (name: string) => pictureAddress('5900000000015', name, 400)
    await putShelf([of('1', at('front_pl.1')), of('2', at('front_pl.2')), of('3', at('front_pl.3'))])
    const answers: Record<string, () => Response> = { [at('front_pl.1')]: () => new Response(null, { status: 404 }), [at('front_pl.2')]: () => new Response(new Uint8Array(jpeg)) }
    replaceOpenFoodFacts({ contact: null, fetch: (input) => Promise.resolve(answers[String(input)]?.() ?? new Response('busy', { status: 503 })) })
    expect(await photographOf(asked('1', at('front_pl.1')))).toBeNull()
    expect(await pictureOf('1')).toEqual({ photo: null, picture: null })
    expect(await photographOf(asked('2', at('front_pl.2')))).not.toBeNull()
    await expect(photographOf(asked('3', at('front_pl.3')))).rejects.toMatchObject({ status: 503 })
    expect(await pictureOf('3')).toEqual({ photo: at('front_pl.3'), picture: null })
  })

  it('that the shop does not have after all is that of Open Food Facts the next time', async () => {
    replaceProductCatalog(PRODUCTS)
    await putShelf([{ ...of('1', photo('nic')), barcode: '5900000000015' }])
    replaceSites(leafletSites({}))
    expect(await photographOf(asked('1', photo('nic')))).toBeNull()
    expect(await pictureOf('1')).toEqual({ photo: pictureAddress('5900000000015', 'front_pl.4', 400), picture: null })
    replaceProductCatalog(null)
  })

  it('that was wanted last comes first, those nobody looks at any more do not come, and one is asked for once', async () => {
    await putShelf(['1', '2', '3', '4'].map((id) => of(id, photo(id))))
    const { order, send } = slowSite()
    const gone = new AbortController()
    const looks = ['1', '2', '3', '4', '4'].map((id) => photographOf(asked(id, photo(id)), id === '3' ? gone.signal : undefined).then(() => id, () => `not ${id}`))
    gone.abort()
    for (const id of ['1', '4', '2']) await send(id)
    expect(await Promise.all(looks)).toEqual(['1', '2', 'not 3', '4', '4'])
    expect(order).toEqual(['1', '4', '2'])
    expect((await pictureOf('4'))?.picture).toBe(photo('4'))
  })

  it('that takes long is not waited for, but keeps its place, and is there the next time', async () => {
    const person = await createPerson()
    await putShelf(['1', '2'].map((id) => of(id, photo(id))))
    const { order, send } = slowSite()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const looks = ['1', '2'].map((id) => photographOf(asked(id, photo(id))).catch((error: unknown) => (error as { status: number }).status))
    await vi.advanceTimersByTimeAsync(9000)
    expect(await Promise.all(looks)).toEqual([503, 503])
    vi.useRealTimers()
    for (const id of ['1', '2']) await send(id)
    await vi.waitFor(async () => expect((await pictureOf('2'))?.picture).toBe(photo('2')))
    expect(order).toEqual(['1', '2'])
    expect((await as(person).get('/api/v1/shop-products/testowy-2/picture')).status).toBe(200)
    expect(order).toHaveLength(2)
  })

  it('of a host that refuses is not asked for again for an hour, while the others go on', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    await putShelf([of('1', photo('1', 'zamkniete.test')), of('2', photo('2', 'zamkniete.test')), of('3', photo('3', 'inne.test'))])
    const sites = leafletSites({ [photo('1', 'zamkniete.test')]: () => new Response('no', { status: 403 }), [photo('3', 'inne.test')]: PICTURE })
    replaceSites(sites)
    const look = (id: string, host: string) => photographOf(asked(id, photo(id, host))).then((webp) => webp !== null, (error: unknown) => (error as { status: number }).status)
    expect(await look('1', 'zamkniete.test')).toBe(503)
    expect(await look('2', 'zamkniete.test')).toBe(503)
    expect(await look('3', 'inne.test')).toBe(true)
    expect(sites.asked).toEqual([photo('1', 'zamkniete.test'), photo('3', 'inne.test')])
    // It is still the photograph of the product, for another day.
    expect(await pictureOf('1')).toEqual({ photo: photo('1', 'zamkniete.test'), picture: null })
  })

  it('of each product can be fetched ahead, by whoever has the time', async () => {
    await putShelf([of('5', photo('5')), of('6', photo('6')), of('7', null)])
    replaceSites(leafletSites({ [photo('5')]: PICTURE, [photo('6')]: PICTURE }))
    expect(await fetchPhotographs('Testowy', () => undefined)).toBe(2)
    expect(await fetchPhotographs('Testowy', () => undefined)).toBe(0)
  })
})
