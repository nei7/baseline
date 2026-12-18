/** Nights measured by a strap: kept as the phone sends them, one for each day the person woke up on. */
import { type Night, type NightInput, addDays } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { as, createPerson } from './helpers'

// Days that are surely in the past; nothing here depends on the clock.
const DAY = '2026-06-10'

const night = (date: string, extra: Partial<NightInput> = {}): NightInput => ({
  startedAt: `${addDays(date, -1)}T21:30:00.000Z`,
  endedAt: `${date}T05:10:00.000Z`,
  asleepMin: 431,
  deepMin: 82,
  remMin: 97,
  lightMin: 252,
  restingHr: 52,
  hrvMs: 64.2,
  breathsPerMin: 14.1,
  source: 'wtf.openstrap.openstrap_edge',
  ...extra
})

const bare: Partial<NightInput> = { deepMin: null, remMin: null, lightMin: null, restingHr: null, hrvMs: null, breathsPerMin: null }

describe('nights', () => {
  it('are kept as they came and read back in order of day', async () => {
    const person = await createPerson()
    const next = addDays(DAY, 1)
    const saved = await as(person).put(`/api/v1/nights/${next}`, night(next, bare))
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ night: { date: next, ...night(next, bare) }, xpGained: 0, progress: { overall: { xp: 0 } } })
    await as(person).put(`/api/v1/nights/${DAY}`, night(DAY))

    const listed = (await (await as(person).get(`/api/v1/nights?from=${DAY}&to=${next}`)).json()) as { items: Night[] }
    expect(listed.items).toMatchObject([
      { date: DAY, ...night(DAY) },
      { date: next, ...night(next, bare) }
    ])
    expect(await (await as(person).get(`/api/v1/nights?from=${next}&to=${next}`)).json()).toMatchObject({ items: [{ date: next }] })
  })

  it('are replaced when the app they come from works one out again', async () => {
    const person = await createPerson()
    await as(person).put(`/api/v1/nights/${DAY}`, night(DAY))
    // The same request again, then a longer night without a pulse.
    await as(person).put(`/api/v1/nights/${DAY}`, night(DAY))
    await as(person).put(`/api/v1/nights/${DAY}`, night(DAY, { asleepMin: 440, restingHr: null }))
    const listed = (await (await as(person).get(`/api/v1/nights?from=${DAY}&to=${DAY}`)).json()) as { items: Night[] }
    expect(listed.items).toHaveLength(1)
    expect(listed.items[0]).toMatchObject({ asleepMin: 440, restingHr: null, hrvMs: 64.2 })
  })

  it('can be taken back, also twice', async () => {
    const person = await createPerson()
    await as(person).put(`/api/v1/nights/${DAY}`, night(DAY))
    for (let time = 0; time < 2; time++) {
      const removed = await as(person).delete(`/api/v1/nights/${DAY}`)
      expect(removed.status).toBe(200)
      expect(await removed.json()).toEqual({ date: DAY })
    }
    expect(await (await as(person).get(`/api/v1/nights?from=${DAY}&to=${DAY}`)).json()).toEqual({ items: [] })
  })

  it('reject what cannot be a night', async () => {
    const person = await createPerson()
    const send = async (date: string, input: unknown) => {
      const response = await as(person).put(`/api/v1/nights/${date}`, input)
      const body = (await response.json()) as { code?: string, issues?: { path: string }[] }
      return [response.status, body.issues?.map((issue) => issue.path)]
    }
    expect(await send(DAY, night(DAY, { endedAt: night(DAY).startedAt, asleepMin: 0 }))).toEqual([422, ['endedAt']])
    expect(await send(DAY, night(DAY, { asleepMin: 700 }))).toEqual([422, ['asleepMin']])
    expect(await send(DAY, night(DAY, { hrvMs: 900 }))).toEqual([422, ['hrvMs']])
    expect((await send('2026-02-30', night(DAY)))[0]).toBe(422)
    // Nobody has slept through a night that has not come yet.
    const ahead = addDays(new Date().toISOString().slice(0, 10), 2)
    expect((await send(ahead, night(ahead)))[0]).toBe(422)
    expect((await as(person).get(`/api/v1/nights?from=${DAY}&to=${addDays(DAY, -1)}`)).status).toBe(422)
    expect(await (await as(person).get(`/api/v1/nights?from=${addDays(DAY, -30)}&to=${ahead}`)).json()).toEqual({ items: [] })
  })

  it('go into the export of the account', async () => {
    const person = await createPerson()
    await as(person).put(`/api/v1/nights/${DAY}`, night(DAY))
    const exported = await (await as(person).get('/api/v1/me/export')).text()
    expect(exported).toContain('wtf.openstrap.openstrap_edge')
  })
})
