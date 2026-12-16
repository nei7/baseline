/** Behaviour of the HTTP layer that every route shares. */
import { describe, expect, it } from 'vitest'
import { throttle } from '../src/http/throttle'
import { PASSWORD, app, as, createPerson, validProfile } from './helpers'

describe('health', () => {
  it('answers without a session and reports the database', async () => {
    const response = await app.request('/api/health')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok', version: '0.1.0', database: 'ok' })
  })
})

describe('unknown routes', () => {
  it('get a problem document under /api', async () => {
    const response = await app.request('/api/v1/nothing-here')
    expect(response.status).toBe(404)
    expect(response.headers.get('content-type')).toContain('application/problem+json')
    expect(await response.json()).toMatchObject({ code: 'not_found', status: 404 })
  })
})

describe('reference', () => {
  it('serves the contract and the page that renders it', async () => {
    const contract = await app.request('/api/openapi.json')
    expect(contract.status).toBe(200)
    expect(((await contract.json()) as { info: { title: string } }).info.title).toBe('Baseline API')
    expect((await app.request('/api/docs')).status).toBe(200)
  })
})

describe('requests from another site', () => {
  it('cannot change anything, even with a valid session', async () => {
    const person = await createPerson()
    const forged = await as(person).put('/api/v1/me/profile', validProfile, { Origin: 'https://evil.example' })
    expect(forged.status).toBe(403)
    expect(await forged.json()).toMatchObject({ code: 'forbidden' })
    expect(await (await as(person).get('/api/v1/me')).json()).toMatchObject({ profile: null })
  })

  it('cannot log anybody in', async () => {
    const person = await createPerson()
    const response = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ email: person.email, password: PASSWORD })
    })
    expect(response.status).toBe(403)
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it('is told nothing by CORS', async () => {
    const response = await app.request('/api/v1/me', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'PUT' } })
    expect(response.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('does not stop the app itself', async () => {
    const person = await createPerson()
    const own = await as(person).put('/api/v1/me/profile', validProfile, { Origin: 'http://localhost:3000' })
    expect(own.status).toBe(200)
  })
})

describe('sessions', () => {
  it('end at sign-out', async () => {
    const person = await createPerson()
    expect((await as(person).get('/api/v1/me')).status).toBe(200)
    const out = await as(person).post('/api/auth/sign-out', {})
    expect(out.status).toBe(200)
    expect((await as(person).get('/api/v1/me')).status).toBe(401)
  })

  it('are not created by a wrong password', async () => {
    const person = await createPerson()
    const response = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: person.email, password: 'not the password' })
    })
    expect(response.status).toBe(401)
    expect(response.headers.getSetCookie()).toEqual([])
  })
})

describe('throttle', () => {
  it('allows `limit` hits per key in the window and then waits for the oldest to leave it', () => {
    let now = 0
    const allowed = throttle(2, 1000, () => now)
    expect([allowed('a'), allowed('a'), allowed('a')]).toEqual([true, true, false])
    expect(allowed('b')).toBe(true)
    now = 999
    expect(allowed('a')).toBe(false)
    now = 1000
    expect(allowed('a')).toBe(true)
  })
})
