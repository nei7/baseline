import { describe, expect, it } from 'vitest'
import { as, createPerson, validProfile } from './helpers'

describe('GET /api/v1/me', () => {
  it('returns the person, with no profile before onboarding', async () => {
    const person = await createPerson('Ala')
    const response = await as(person).get('/api/v1/me')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ user: { id: person.id, email: person.email, name: 'Ala' }, profile: null })
  })
})

describe('PUT /api/v1/me/profile', () => {
  it('saves the profile and returns it', async () => {
    const person = await createPerson()
    const profile = { ...validProfile, sex: 'male', birthDate: '1998-04-12', heightCm: 181.5 }
    const saved = await as(person).put('/api/v1/me/profile', profile)
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ profile })
    expect(await (await as(person).get('/api/v1/me')).json()).toMatchObject({ profile })
  })

  it('replaces the profile as a whole on a later save', async () => {
    const person = await createPerson()
    await as(person).put('/api/v1/me/profile', { ...validProfile, sex: 'female', heightCm: 170 })
    const second = await as(person).put('/api/v1/me/profile', { ...validProfile, displayName: 'Ola', timeZone: 'America/New_York', dayStartHour: 0 })
    expect(await second.json()).toMatchObject({
      profile: { displayName: 'Ola', timeZone: 'America/New_York', dayStartHour: 0, sex: null, heightCm: null }
    })
  })

  it('keeps the highest pulse when a save leaves it out, and clears it on null', async () => {
    const person = await createPerson()
    const saved = async (profile: object) => ((await (await as(person).put('/api/v1/me/profile', profile)).json()) as { profile: { maxHeartRate: number | null } }).profile.maxHeartRate
    expect(await saved(validProfile)).toBeNull()
    expect(await saved({ ...validProfile, maxHeartRate: 187 })).toBe(187)
    // An app from before this field sends the whole profile without it.
    expect(await saved({ ...validProfile, displayName: 'Ola', sex: 'female' })).toBe(187)
    expect(await (await as(person).get('/api/v1/me')).json()).toMatchObject({ profile: { displayName: 'Ola', sex: 'female', maxHeartRate: 187 } })
    expect(await saved({ ...validProfile, maxHeartRate: null })).toBeNull()
    expect(await (await as(person).get('/api/v1/me')).json()).toMatchObject({ profile: { maxHeartRate: null } })
  })

  it('takes a highest pulse only as a whole number a wrist could measure', async () => {
    const person = await createPerson()
    const status = async (maxHeartRate: unknown) => (await as(person).put('/api/v1/me/profile', { ...validProfile, maxHeartRate })).status
    expect(await Promise.all([99, 231, 150.5, '150'].map(status))).toEqual([422, 422, 422, 422])
    expect([await status(100), await status(230)]).toEqual([200, 200])
  })

  it('trims the name', async () => {
    const person = await createPerson()
    const saved = await as(person).put('/api/v1/me/profile', { ...validProfile, displayName: '  Ala  ' })
    expect(await saved.json()).toMatchObject({ profile: { displayName: 'Ala' } })
  })

  it('rejects values outside the contract and says which', async () => {
    const person = await createPerson()
    const response = await as(person).put('/api/v1/me/profile', {
      ...validProfile,
      displayName: '',
      locale: 'de',
      timeZone: 'Europe/Atlantis',
      dayStartHour: 12,
      birthDate: '1998-02-30',
      heightCm: 20
    })
    expect(response.status).toBe(422)
    expect(response.headers.get('content-type')).toContain('application/problem+json')
    const problem = (await response.json()) as { code: string; issues: { path: string }[] }
    expect(problem.code).toBe('validation_error')
    expect(problem.issues.map((issue) => issue.path).sort()).toEqual(['birthDate', 'dayStartHour', 'displayName', 'heightCm', 'locale', 'timeZone'])
    expect(await (await as(person).get('/api/v1/me')).json()).toMatchObject({ profile: null })
  })

  it('rejects a body that is not JSON', async () => {
    const person = await createPerson()
    const response = await as(person).put('/api/v1/me/profile', undefined, { 'Content-Type': 'application/json' })
    expect([400, 422]).toContain(response.status)
    expect(await response.json()).toMatchObject({ code: 'validation_error' })
  })
})

describe('progress', () => {
  it('starts at level 1 with nothing earned', async () => {
    const person = await createPerson()
    const response = await as(person).get('/api/v1/progress')
    expect(response.status).toBe(200)
    const empty = { level: 1, xp: 0, intoLevel: 0, levelSpan: 100, fraction: 0 }
    expect(await response.json()).toEqual({ overall: empty, areas: { strength: empty, nutrition: empty, mind: empty, organisation: empty } })
  })

  it('gives the first points for finishing onboarding, once', async () => {
    const person = await createPerson()
    await as(person).put('/api/v1/me/profile', validProfile)
    const earned = { level: 1, xp: 20, intoLevel: 20, levelSpan: 100, fraction: 0.2 }
    expect(await (await as(person).get('/api/v1/progress')).json()).toMatchObject({ overall: earned, areas: { organisation: earned, strength: { xp: 0 } } })

    // Saving again, as every later edit does, earns nothing more.
    await as(person).put('/api/v1/me/profile', { ...validProfile, displayName: 'Ola' })
    await as(person).put('/api/v1/me/profile', validProfile)
    expect(await (await as(person).get('/api/v1/progress')).json()).toMatchObject({ overall: earned })
  })
})
