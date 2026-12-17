/** Sessions without cookies: how the mobile app logs in, and what must not change for browsers. */
import { describe, expect, it } from 'vitest'
import { PASSWORD, app, as, createInviteAs, createPerson, uniqueEmail } from './helpers'

const TOKEN = 'set-auth-token'

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(`/api/auth${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) })
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` })
const me = (token: string) => app.request('/api/v1/me', { headers: bearer(token) })

async function logIn(email: string, password = PASSWORD): Promise<string> {
  const response = await post('/sign-in/email', { email, password })
  expect(response.status).toBe(200)
  const token = response.headers.get(TOKEN)
  expect(token).toBeTypeOf('string')
  return token!
}

describe('a session as a token', () => {
  it('opens what the cookie opens, for the same person', async () => {
    const person = await createPerson()
    const response = await me(await logIn(person.email))
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ user: { id: person.id } })
  })

  it('comes with a registration too', async () => {
    const { token: invite } = await createInviteAs(await createPerson())
    const email = uniqueEmail('mobile')
    const response = await post('/sign-up/email', { name: 'Ola', email, password: PASSWORD }, { 'X-Invite-Token': invite })
    expect(response.status).toBe(200)
    expect(await (await me(response.headers.get(TOKEN)!)).json()).toMatchObject({ user: { email } })
  })

  it('ends at sign-out, which needs no Origin when there is no cookie', async () => {
    const token = await logIn((await createPerson()).email)
    expect((await post('/sign-out', {}, bearer(token))).status).toBe(200)
    expect((await me(token)).status).toBe(401)
  })

  it('is replaced when the password changes', async () => {
    const person = await createPerson()
    const old = await logIn(person.email)
    const response = await post('/change-password', { currentPassword: PASSWORD, newPassword: `${PASSWORD} again`, revokeOtherSessions: true }, bearer(old))
    expect(response.status).toBe(200)
    expect((await me(old)).status).toBe(401)
    expect((await me(response.headers.get(TOKEN)!)).status).toBe(200)
  })

  it('is refused without its signature, or with another one', async () => {
    const person = await createPerson()
    const response = await post('/sign-in/email', { email: person.email, password: PASSWORD })
    // What the body of a login says is the bare token, the way the database keeps it.
    const { token: bare } = (await response.json()) as { token: string }
    expect((await me(bare)).status).toBe(401)
    expect((await me(`${bare}.bm90LXRoZS1zaWduYXR1cmU`)).status).toBe(401)
    expect((await me('')).status).toBe(401)
  })

  it('does not let another site change anything', async () => {
    const token = await logIn((await createPerson()).email)
    const response = await app.request('/api/v1/me/delete', { method: 'POST', headers: { ...bearer(token), 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{}' })
    expect(response.status).toBe(403)
  })
})

describe('a browser', () => {
  it.each([
    ['Origin', { Origin: 'http://localhost:3000' }],
    ['Sec-Fetch-Site', { 'Sec-Fetch-Site': 'same-origin', Origin: 'http://localhost:3000' }]
  ])('gets its cookie and never the token (%s)', async (_, headers) => {
    const person = await createPerson()
    const response = await post('/sign-in/email', { email: person.email, password: PASSWORD }, headers)
    expect(response.status).toBe(200)
    expect(response.headers.get(TOKEN)).toBeNull()
    expect(response.headers.getSetCookie().join()).toContain('HttpOnly')
  })

  it('is not told the token when it asks for its session either', async () => {
    const person = await createPerson()
    const response = await as(person).get('/api/auth/get-session', { 'Sec-Fetch-Site': 'same-origin' })
    expect(response.status).toBe(200)
    expect(response.headers.get(TOKEN)).toBeNull()
  })
})
