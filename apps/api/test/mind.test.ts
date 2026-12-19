import { newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { type Person, as, createPerson } from './helpers'

// Days that are surely in the past; nothing here depends on the clock.
const DAY = '2026-06-10'
const NEXT_DAY = '2026-06-11'

const entryOf = (extra: Record<string, unknown> = {}) => ({ date: DAY, kind: 'free', title: null, body: 'Dziś było trochę lżej.', answers: {}, ...extra })
const xpOf = async (who: Person) => ((await (await as(who).get('/api/v1/progress')).json()) as { overall: { xp: number }, areas: { mind: { xp: number } } }).areas.mind.xp
const journalOf = async (who: Person, from = DAY, to = NEXT_DAY) => ((await (await as(who).get(`/api/v1/journal?from=${from}&to=${to}`)).json()) as { items: { id: string, date: string, kind: string, body: string, answers: Record<string, string> }[] }).items

describe('the journal', () => {
  it('keeps an entry with the id the client chose, and earns points for the first one of a day', async () => {
    const person = await createPerson()
    const id = newId()
    const saved = await as(person).put(`/api/v1/journal/${id}`, entryOf({ title: 'Środa' }))
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ entry: { id, date: DAY, kind: 'free', title: 'Środa', body: 'Dziś było trochę lżej.', answers: {} }, xpGained: 10 })

    // The same request again changes nothing; a second entry the same day earns nothing more.
    expect(await (await as(person).put(`/api/v1/journal/${id}`, entryOf({ title: 'Środa' }))).json()).toMatchObject({ xpGained: 0 })
    expect(await (await as(person).put(`/api/v1/journal/${newId()}`, entryOf({ body: 'Drugi wpis.' }))).json()).toMatchObject({ xpGained: 0 })
    expect(await xpOf(person)).toBe(10)
    expect(await journalOf(person)).toHaveLength(2)

    const read = await as(person).get(`/api/v1/journal/${id}`)
    expect(await read.json()).toMatchObject({ id, title: 'Środa' })
  })

  it('keeps the answers to the questions of its kind, without the empty ones', async () => {
    const person = await createPerson()
    const id = newId()
    const answers = { first: 'Spacer, bo wyszło słońce', second: '   ', third: 'Telefon do mamy, bo sama zadzwoniłam' }
    const saved = await as(person).put(`/api/v1/journal/${id}`, entryOf({ kind: 'three_good_things', body: '', answers }))
    expect(await saved.json()).toMatchObject({ entry: { kind: 'three_good_things', body: '', answers: { first: answers.first, third: answers.third } } })
    expect((await journalOf(person))[0]?.answers).not.toHaveProperty('second')
  })

  it('lists entries newest first between two days', async () => {
    const person = await createPerson()
    await as(person).put(`/api/v1/journal/${newId()}`, entryOf({ body: 'starszy' }))
    await as(person).put(`/api/v1/journal/${newId()}`, entryOf({ date: NEXT_DAY, body: 'nowszy' }))
    expect((await journalOf(person)).map((entry) => entry.body)).toEqual(['nowszy', 'starszy'])
    expect((await journalOf(person, DAY, DAY)).map((entry) => entry.body)).toEqual(['starszy'])
    expect((await as(person).get(`/api/v1/journal?from=${NEXT_DAY}&to=${DAY}`)).status).toBe(422)
  })

  it('gives the points back when the last entry of a day goes, and moves them with an entry', async () => {
    const person = await createPerson()
    const first = newId()
    const second = newId()
    await as(person).put(`/api/v1/journal/${first}`, entryOf())
    await as(person).put(`/api/v1/journal/${second}`, entryOf({ body: 'Drugi.' }))

    expect((await as(person).delete(`/api/v1/journal/${first}`)).status).toBe(200)
    // One entry is still there for the day.
    expect(await xpOf(person)).toBe(10)
    // Moved to the next day: the points go with it, they are not doubled.
    await as(person).put(`/api/v1/journal/${second}`, entryOf({ date: NEXT_DAY, body: 'Drugi.' }))
    expect(await xpOf(person)).toBe(10)

    await as(person).delete(`/api/v1/journal/${second}`)
    expect(await xpOf(person)).toBe(0)
    expect(await journalOf(person)).toEqual([])
    expect((await as(person).get(`/api/v1/journal/${second}`)).status).toBe(404)
    // A device that did not hear about the removal cannot bring the entry back.
    expect((await as(person).put(`/api/v1/journal/${second}`, entryOf())).status).toBe(409)
    expect((await as(person).delete(`/api/v1/journal/${second}`)).status).toBe(200)
  })

  it('refuses an empty entry, an unknown kind and a day to come', async () => {
    const person = await createPerson()
    expect((await as(person).put(`/api/v1/journal/${newId()}`, entryOf({ body: '  ' }))).status).toBe(422)
    expect((await as(person).put(`/api/v1/journal/${newId()}`, entryOf({ kind: 'diary' }))).status).toBe(422)
    expect((await as(person).put(`/api/v1/journal/${newId()}`, entryOf({ date: '2999-01-01' }))).status).toBe(422)
  })

  it('keeps a habit that is kept by writing', async () => {
    const person = await createPerson()
    const habitId = newId()
    await as(person).put(`/api/v1/habits/${habitId}`, {
      name: 'Trzy dobre rzeczy',
      kind: 'boolean',
      area: 'mind',
      unit: null,
      target: null,
      minimalTarget: null,
      cue: null,
      minimalLabel: null,
      schedule: { type: 'daily' },
      templateId: 'three-good-things',
      auto: { type: 'journal', kind: 'three_good_things' },
      effectiveFrom: DAY
    })
    const logOf = async () => ((await (await as(person).get(`/api/v1/today?date=${DAY}`)).json()) as { habits: { log: { status: string, auto: boolean } | null }[] }).habits[0]?.log

    // Another kind of entry does not keep it.
    await as(person).put(`/api/v1/journal/${newId()}`, entryOf())
    expect(await logOf()).toBeNull()

    const id = newId()
    const saved = await as(person).put(`/api/v1/journal/${id}`, entryOf({ kind: 'three_good_things', body: '', answers: { first: 'Kawa na balkonie' } }))
    // The journal's points for the day were already earned; the habit's are new.
    expect(await saved.json()).toMatchObject({ xpGained: 10 })
    expect(await logOf()).toMatchObject({ status: 'done', auto: true })

    await as(person).delete(`/api/v1/journal/${id}`)
    expect(await logOf()).toBeNull()
    expect(await xpOf(person)).toBe(10)
  })
})
