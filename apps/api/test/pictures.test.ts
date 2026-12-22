/** Photographs of the person's own exercises and recipes: how they are kept, and when they go. */
import { newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import sharp, { type Sharp } from 'sharp'
import { describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { pictures } from '../src/db/schema'
import { catalogFoodId, foodCatalog } from '../src/nutrition/catalog'
import { savePicture } from '../src/pictures/service'
import { type Person, as, createPerson } from './helpers'

const drawn = (width = 40, height = 20) => sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 40 } } })
const base64 = async (picture: Sharp) => (await picture.toBuffer()).toString('base64')

const at = (id: string) => `/api/v1/pictures/${id}`
async function send(person: Person): Promise<string> {
  const id = newId()
  expect((await as(person).put(at(id), { image: await base64(drawn().jpeg()) })).status).toBe(200)
  return id
}
const isThere = async (person: Person, id: string) => (await as(person).get(at(id))).status === 200

describe('a photograph', () => {
  it('is drawn anew: smaller, the right way up, and without where it was taken', async () => {
    const person = await createPerson()
    const id = newId()
    // A phone writes the picture lying down, and says how to turn it.
    const image = await base64(drawn(3000, 1500).withExif({ IFD0: { Make: 'Phone' }, IFD3: { GPSLatitude: '52/1 13/1 0/1' } }).withMetadata({ orientation: 6 }).jpeg())
    const answer = await as(person).put(at(id), { image })
    expect([answer.status, await answer.json()]).toEqual([200, { id }])

    const picture = await as(person).get(at(id))
    expect(picture.headers.get('content-type')).toBe('image/webp')
    expect(picture.headers.get('cache-control')).toBe('private, max-age=604800, immutable')
    const { format, width, height, exif, orientation } = await sharp(Buffer.from(await picture.arrayBuffer())).metadata()
    expect({ format, width, height, exif, orientation }).toEqual({ format: 'webp', width: 640, height: 1280, exif: undefined, orientation: undefined })
  })

  it('sent again changes nothing, and one that is no photograph is not kept', async () => {
    const person = await createPerson()
    const id = await send(person)
    const before = await (await as(person).get(at(id))).arrayBuffer()
    expect((await as(person).put(at(id), { image: await base64(drawn(10, 10).png()) })).status).toBe(200)
    expect(Buffer.from(await (await as(person).get(at(id))).arrayBuffer()).equals(Buffer.from(before))).toBe(true)

    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>').toString('base64')
    for (const image of ['', 'nie obraz', Buffer.from('nie obraz').toString('base64'), svg, `data:image/png;base64,${await base64(drawn().png())}`]) {
      const other = newId()
      expect((await as(person).put(at(other), { image })).status, image.slice(0, 30)).toBe(422)
      expect(await isThere(person, other)).toBe(false)
    }
  })

  it('may be as large as a photograph is, unlike every other request', async () => {
    const person = await createPerson()
    const noise = await base64(sharp({ create: { width: 1000, height: 700, channels: 3, background: 'white', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).png({ compressionLevel: 0 }))
    expect(noise.length).toBeGreaterThan(2_000_000)
    expect((await as(person).put(at(newId()), { image: noise })).status).toBe(200)
    expect((await as(person).put(at(newId()), { image: 'A'.repeat(3_600_000) })).status).toBe(422)
  })

  it('that nothing named for a week is deleted when the next one comes', async () => {
    const person = await createPerson()
    const [left, named, fresh] = [await send(person), await send(person), await send(person)]
    await as(person).put(`/api/v1/exercises/${newId()}`, { ...exercise, pictureId: named })
    const long = new Date(Date.now() - 8 * 24 * 60 * 60_000)
    for (const id of [left, named]) await db.update(pictures).set({ createdAt: long }).where(eq(pictures.id, id))
    await savePicture(person.id, newId(), await base64(drawn().jpeg()))
    expect([await isThere(person, left), await isThere(person, named), await isThere(person, fresh)]).toEqual([false, true, true])
  })

  it('is in the export of the account, in base64', async () => {
    const person = await createPerson()
    const id = await send(person)
    const { tables } = (await (await as(person).get('/api/v1/me/export')).json()) as { tables: Record<string, { id: string, webp: string }[]> }
    expect(tables.pictures!.map((row) => row.id)).toEqual([id])
    expect((await sharp(Buffer.from(tables.pictures![0]!.webp, 'base64')).metadata()).format).toBe('webp')
  })
})

const exercise = { name: 'Wyciskanie na maszynie w moim klubie', equipment: 'machine', tracking: 'weight_reps', primaryMuscles: ['chest'], secondaryMuscles: ['triceps'] }
const FILM = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=95s'

describe('an own exercise', () => {
  type Saved = { id: string, steps: string[], filmUrl: string | null, pictureId: string | null }

  it('has steps, a film and a photograph, and an app that does not know them leaves them alone', async () => {
    const person = await createPerson()
    const id = newId()
    const pictureId = await send(person)
    const path = `/api/v1/exercises/${id}`
    expect(await (await as(person).put(path, exercise)).json()).toMatchObject({ steps: [], filmUrl: null, pictureId: null })

    const more = { steps: ['Ustaw siedzisko.', 'Wypchnij uchwyty.'], filmUrl: FILM, pictureId }
    expect(await (await as(person).put(path, { ...exercise, ...more })).json()).toMatchObject(more)
    expect(await (await as(person).put(path, { ...exercise, name: 'Inna nazwa' })).json()).toMatchObject({ name: 'Inna nazwa', ...more })
    const { items } = (await (await as(person).get('/api/v1/exercises')).json()) as { items: Saved[] }
    expect(items.find((one) => one.id === id)).toMatchObject(more)
    // One from the catalogue has none of them.
    expect(items.find((one) => one.id !== id)).toMatchObject({ steps: [], filmUrl: null, pictureId: null })

    expect(await (await as(person).put(path, { ...exercise, steps: [], filmUrl: null, pictureId: null })).json()).toMatchObject({ steps: [], filmUrl: null, pictureId: null })
    expect(await isThere(person, pictureId)).toBe(false)
  })

  it('has one photograph, and keeps it after it is removed: old workouts still show it', async () => {
    const person = await createPerson()
    const path = `/api/v1/exercises/${newId()}`
    const [first, second] = [await send(person), await send(person)]
    await as(person).put(path, { ...exercise, pictureId: first })
    await as(person).put(path, { ...exercise, pictureId: second })
    expect([await isThere(person, first), await isThere(person, second)]).toEqual([false, true])
    await as(person).delete(path)
    await savePicture(person.id, newId(), await base64(drawn().jpeg()), new Date(Date.now() + 30 * 24 * 60 * 60_000))
    expect(await isThere(person, second)).toBe(true)
  })
})

describe('a recipe', () => {
  type Saved = { pictureId: string | null, steps: { text: string, pictureId: string | null }[] }
  const foodId = catalogFoodId(foodCatalog().foods[0]!)
  const recipe = (extra: Record<string, unknown> = {}) => ({ name: 'Brokuł', ingredients: [{ foodId, grams: 200, measure: null }], steps: [{ text: 'Umyj.', timerMin: null }, { text: 'Gotuj.', timerMin: 5 }], minutes: 10, cookedG: null, servings: 2, ...extra })

  it('has a photograph of the dish and of its steps', async () => {
    const person = await createPerson()
    const path = `/api/v1/recipes/${newId()}`
    const [dish, washing, cooking] = [await send(person), await send(person), await send(person)]
    const full = recipe({ pictureId: dish, steps: [{ text: 'Umyj.', timerMin: null, pictureId: washing }, { text: 'Gotuj.', timerMin: 5, pictureId: cooking }] })
    expect((await (await as(person).put(path, full)).json()) as Saved).toMatchObject({ pictureId: dish, steps: [{ pictureId: washing }, { pictureId: cooking }] })
    expect((await (await as(person).get(path)).json()) as Saved).toMatchObject({ pictureId: dish, steps: [{ pictureId: washing }, { pictureId: cooking }] })

    // An app that does not know about them sends neither: a step with other words has none.
    const older = recipe({ steps: [{ text: 'Umyj i osusz.', timerMin: null }, { text: 'Gotuj.', timerMin: 6 }] })
    expect((await (await as(person).put(path, older)).json()) as Saved).toMatchObject({ pictureId: dish, steps: [{ pictureId: null }, { pictureId: cooking }] })
    expect([await isThere(person, dish), await isThere(person, washing), await isThere(person, cooking)]).toEqual([true, false, true])

    // Two steps may show the same one: it goes with the last of them.
    await as(person).put(path, recipe({ pictureId: null, steps: [{ text: 'Umyj.', timerMin: null, pictureId: cooking }, { text: 'Gotuj.', timerMin: 5, pictureId: cooking }] }))
    await as(person).put(path, recipe({ steps: [{ text: 'Umyj.', timerMin: null, pictureId: null }, { text: 'Gotuj.', timerMin: 5, pictureId: cooking }] }))
    expect([await isThere(person, dish), await isThere(person, cooking)]).toEqual([false, true])
  })

  it('takes them with it when it is removed, but not one another recipe shows', async () => {
    const person = await createPerson()
    const [first, second] = [newId(), newId()]
    const [shared, own] = [await send(person), await send(person)]
    await as(person).put(`/api/v1/recipes/${first}`, recipe({ pictureId: shared, steps: [{ text: 'Umyj.', timerMin: null, pictureId: own }] }))
    await as(person).put(`/api/v1/recipes/${second}`, recipe({ pictureId: shared }))
    expect((await as(person).delete(`/api/v1/foods/${first}`)).status).toBe(200)
    expect([await isThere(person, shared), await isThere(person, own)]).toEqual([true, false])
  })
})
