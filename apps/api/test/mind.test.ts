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

describe('the questionnaires', () => {
  const responsesOf = async (who: Person, questionnaire: string) =>
    ((await (await as(who).get(`/api/v1/questionnaires/${questionnaire}/responses`)).json()) as { items: { date: string, score: number, severity: string, followUp: boolean, selfHarm: boolean }[] }).items

  it('work out the score and the band from the answers, on the server', async () => {
    const person = await createPerson()
    // The example of the authors' manual: 16 points.
    const saved = await as(person).put(`/api/v1/questionnaires/phq9/responses/${DAY}`, { answers: [1, 1, 1, 2, 2, 3, 3, 3, 0], difficulty: 2 })
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({
      response: { questionnaire: 'phq9', date: DAY, answers: [1, 1, 1, 2, 2, 3, 3, 3, 0], difficulty: 2, score: 16, severity: 'moderately_severe', followUp: true, selfHarm: false },
      xpGained: 10
    })

    const anxiety = await as(person).put(`/api/v1/questionnaires/gad7/responses/${DAY}`, { answers: [1, 1, 1, 1, 0, 0, 0], difficulty: 3 })
    // The GAD-7 has no extra question; an answer to it is not kept.
    expect(await anxiety.json()).toMatchObject({ response: { score: 4, severity: 'minimal', followUp: false, difficulty: null }, xpGained: 10 })
    expect(await xpOf(person)).toBe(20)
  })

  it('flag thoughts of death or self-harm whatever the total', async () => {
    const person = await createPerson()
    const saved = await as(person).put(`/api/v1/questionnaires/phq9/responses/${DAY}`, { answers: [0, 0, 0, 0, 0, 0, 0, 0, 1], difficulty: null })
    expect(await saved.json()).toMatchObject({ response: { score: 1, severity: 'minimal', followUp: false, selfHarm: true } })
  })

  it('keep one set of answers per day, list them oldest first, and give the points back when one is removed', async () => {
    const person = await createPerson()
    await as(person).put(`/api/v1/questionnaires/phq9/responses/${NEXT_DAY}`, { answers: [1, 1, 1, 1, 1, 0, 0, 0, 0], difficulty: 1 })
    await as(person).put(`/api/v1/questionnaires/phq9/responses/${DAY}`, { answers: [2, 2, 2, 2, 2, 0, 0, 0, 0], difficulty: 1 })
    // Corrected the same day: replaced, and no second reward.
    expect(await (await as(person).put(`/api/v1/questionnaires/phq9/responses/${DAY}`, { answers: [2, 2, 2, 2, 1, 0, 0, 0, 0], difficulty: 1 })).json()).toMatchObject({ xpGained: 0 })

    expect((await responsesOf(person, 'phq9')).map((response) => [response.date, response.score])).toEqual([
      [DAY, 9],
      [NEXT_DAY, 5]
    ])
    expect(await responsesOf(person, 'gad7')).toEqual([])

    expect((await as(person).delete(`/api/v1/questionnaires/phq9/responses/${DAY}`)).status).toBe(200)
    expect((await responsesOf(person, 'phq9')).map((response) => response.date)).toEqual([NEXT_DAY])
    expect(await xpOf(person)).toBe(10)
    expect((await as(person).delete(`/api/v1/questionnaires/phq9/responses/${DAY}`)).status).toBe(200)
  })

  it('refuse answers that do not fit, unknown questionnaires and days to come', async () => {
    const person = await createPerson()
    const seven = [1, 1, 1, 1, 1, 1, 1]
    expect((await as(person).put(`/api/v1/questionnaires/phq9/responses/${DAY}`, { answers: seven, difficulty: null })).status).toBe(422)
    expect((await as(person).put(`/api/v1/questionnaires/gad7/responses/${DAY}`, { answers: [1, 1, 1, 1, 1, 1, 4], difficulty: null })).status).toBe(422)
    expect((await as(person).put(`/api/v1/questionnaires/bdi/responses/${DAY}`, { answers: seven, difficulty: null })).status).toBe(422)
    expect((await as(person).put('/api/v1/questionnaires/gad7/responses/2999-01-01', { answers: seven, difficulty: null })).status).toBe(422)
    expect(await xpOf(person)).toBe(0)
  })
})

describe('the safety plan', () => {
  const empty = { warningSigns: [], coping: [], distractions: [], supporters: [], professionals: [], safePlace: [], reasons: [] }
  const plan = {
    ...empty,
    warningSigns: ['Przestaję odpisywać ludziom'],
    coping: ['Spacer dookoła osiedla', 'Zimny prysznic'],
    supporters: [{ name: 'Ola', phone: '600 100 200' }],
    professionals: [{ name: 'Telefon zaufania', phone: '116 123' }],
    reasons: ['Mój pies']
  }

  it('does not exist until it is written, then is read back as written', async () => {
    const person = await createPerson()
    expect(await (await as(person).get('/api/v1/safety-plan')).json()).toEqual({ plan: null })

    const saved = await as(person).put(`/api/v1/safety-plan?date=${DAY}`, plan)
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ plan, xpGained: 20 })
    expect(await (await as(person).get('/api/v1/safety-plan')).json()).toMatchObject({ plan })

    // Changed later: replaced whole, and the points for writing it are earned once.
    const changed = { ...plan, coping: ['Spacer dookoła osiedla'] }
    expect(await (await as(person).put(`/api/v1/safety-plan?date=${NEXT_DAY}`, changed)).json()).toMatchObject({ plan: changed, xpGained: 0 })
    expect(await xpOf(person)).toBe(20)
  })

  it('earns nothing while it is empty', async () => {
    const person = await createPerson()
    expect(await (await as(person).put(`/api/v1/safety-plan?date=${DAY}`, empty)).json()).toMatchObject({ plan: empty, xpGained: 0 })
    expect((await as(person).put(`/api/v1/safety-plan?date=${DAY}`, { ...empty, coping: [''] })).status).toBe(422)
  })
})
