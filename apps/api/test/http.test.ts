/** Behaviour of the HTTP layer that every route shares. */
import type { NetworkInterfaceInfo } from 'node:os'
import { describe, expect, it } from 'vitest'
import { allowedOrigins, appOrigins } from '../src/http/origins'
import { throttle } from '../src/http/throttle'
import { PASSWORD, app, as, createPerson, validProfile } from './helpers'

describe('health', () => {
  it('answers without a session and reports the database', async () => {
    const response = await app.request('/api/health')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ status: 'ok', version: '0.5.0', database: 'ok' })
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

describe('the dev server opened from another device in the network', () => {
  const lan = { eth0: [address('192.168.1.20', 'IPv4'), address('2a02:1:2::7', 'IPv6'), address('fe80::1', 'IPv6')], lo: [address('127.0.0.1', 'IPv4', true)] }

  it("counts this computer's own addresses as the app, with the same scheme and port", () => {
    expect(appOrigins('http://localhost:3000', false, lan)).toEqual(['http://localhost:3000', 'http://192.168.1.20:3000', 'http://[2a02:1:2::7]:3000'])
  })

  it('is not a thing in production', () => {
    expect(appOrigins('https://baseline.example.com', true, lan)).toEqual(['https://baseline.example.com'])
  })

  it('can log in and save from that address', async () => {
    const own = allowedOrigins().at(-1)!
    const person = await createPerson()
    const login = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: own },
      body: JSON.stringify({ email: person.email, password: PASSWORD })
    })
    expect(login.status).toBe(200)
    expect((await as(person).put('/api/v1/me/profile', validProfile, { Origin: own })).status).toBe(200)
  })

  it('does not let another machine in the network in', async () => {
    const person = await createPerson()
    expect((await as(person).put('/api/v1/me/profile', validProfile, { Origin: 'http://192.0.2.99:3000' })).status).toBe(403)
  })
})

function address(value: string, family: 'IPv4' | 'IPv6', internal = false): NetworkInterfaceInfo {
  return family === 'IPv4'
    ? { address: value, family, internal, netmask: '255.255.255.0', mac: '00:00:00:00:00:00', cidr: null }
    : { address: value, family, internal, netmask: 'ffff:ffff:ffff:ffff::', mac: '00:00:00:00:00:00', cidr: null, scopeid: 0 }
}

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
