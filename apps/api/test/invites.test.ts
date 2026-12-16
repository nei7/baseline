/** The app is closed: an account can be created only with an invitation, once, in time, and by the right address. */
import { newId } from '@baseline/shared'
import { eq } from 'drizzle-orm'
import { beforeAll, describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { invites } from '../src/db/schema'
import { type Person, app, as, cookiesOf, createInviteAs, createPerson, signUpWithInvite, uniqueEmail } from './helpers'

let host: Person

beforeAll(async () => {
  host = await createPerson('Host')
})

describe('registration', () => {
  it('is refused without an invitation', async () => {
    const response = await signUpWithInvite(null, { email: uniqueEmail() })
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ code: 'INVITE_REQUIRED' })
  })

  it('is refused with a made-up invitation', async () => {
    const response = await signUpWithInvite('A'.repeat(43), { email: uniqueEmail() })
    expect(response.status).toBe(403)
  })

  it('works with a valid invitation and logs the person in', async () => {
    const invite = await createInviteAs(host)
    expect(invite.url).toBe(`http://localhost:3000/register?invite=${invite.token}`)

    const email = uniqueEmail('invited')
    const response = await signUpWithInvite(invite.token, { email })
    expect(response.status).toBe(200)

    const me = await app.request('/api/v1/me', { headers: { Cookie: cookiesOf(response) } })
    expect(me.status).toBe(200)
    expect(await me.json()).toMatchObject({ user: { email }, profile: null })
  })

  it('accepts an invitation only once', async () => {
    const invite = await createInviteAs(host)
    expect((await signUpWithInvite(invite.token, { email: uniqueEmail() })).status).toBe(200)
    expect((await signUpWithInvite(invite.token, { email: uniqueEmail() })).status).toBe(403)

    const listed = (await (await as(host).get('/api/v1/invites')).json()) as { items: { id: string; state: string; usedAt: string | null }[] }
    const used = listed.items.find((item) => item.id === invite.id)
    expect(used).toMatchObject({ state: 'used' })
    expect(used?.usedAt).not.toBeNull()
  })

  it('lets exactly one of two simultaneous registrations through', async () => {
    const invite = await createInviteAs(host)
    const results = await Promise.all([signUpWithInvite(invite.token, { email: uniqueEmail() }), signUpWithInvite(invite.token, { email: uniqueEmail() })])
    expect(results.map((response) => response.status).sort()).toEqual([200, 403])
  })

  it('keeps an invitation for one address to that address', async () => {
    const email = uniqueEmail('named')
    const invite = await createInviteAs(host, { email: email.toUpperCase() })
    expect(invite.email).toBe(email)

    expect((await signUpWithInvite(invite.token, { email: uniqueEmail('somebody-else') })).status).toBe(403)
    // The refusal did not use the invitation up.
    expect((await signUpWithInvite(invite.token, { email })).status).toBe(200)
  })

  it('refuses an invitation past its date', async () => {
    const invite = await createInviteAs(host)
    await db
      .update(invites)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(invites.id, invite.id))
    expect((await signUpWithInvite(invite.token, { email: uniqueEmail() })).status).toBe(403)
  })

  it('gives the invitation back when the registration itself fails', async () => {
    const invite = await createInviteAs(host)
    const tooShort = await signUpWithInvite(invite.token, { email: uniqueEmail(), password: 'short' })
    expect(tooShort.status).toBeGreaterThanOrEqual(400)

    const taken = await signUpWithInvite(invite.token, { email: host.email })
    expect(taken.status).toBeGreaterThanOrEqual(400)

    expect((await signUpWithInvite(invite.token, { email: uniqueEmail() })).status).toBe(200)
  })
})

describe('checking a link', () => {
  it('says whether it can be used, without a session', async () => {
    const invite = await createInviteAs(host)
    const fresh = await app.request(`/api/v1/invites/check?token=${invite.token}`)
    expect(fresh.status).toBe(200)
    expect(await fresh.json()).toEqual({ valid: true, email: null })

    await signUpWithInvite(invite.token, { email: uniqueEmail() })
    expect(await (await app.request(`/api/v1/invites/check?token=${invite.token}`)).json()).toEqual({ valid: false, email: null })
    expect(await (await app.request('/api/v1/invites/check?token=nonsense')).json()).toEqual({ valid: false, email: null })
  })

  it('returns the address an invitation is tied to, so the form can fill it in', async () => {
    const email = uniqueEmail('prefill')
    const invite = await createInviteAs(host, { email })
    expect(await (await app.request(`/api/v1/invites/check?token=${invite.token}`)).json()).toEqual({ valid: true, email })
  })
})

describe('managing invitations', () => {
  it('lists them newest first and never shows a link again', async () => {
    const person = await createPerson()
    const first = await createInviteAs(person, { note: 'first' })
    const second = await createInviteAs(person, { note: 'second' })

    const listed = (await (await as(person).get('/api/v1/invites')).json()) as { items: Record<string, unknown>[] }
    expect(listed.items.map((item) => item.id)).toEqual([second.id, first.id])
    for (const item of listed.items) {
      expect(item).not.toHaveProperty('token')
      expect(item).not.toHaveProperty('url')
      expect(item.state).toBe('open')
    }
  })

  it('stores only a hash of the link', async () => {
    const invite = await createInviteAs(host)
    const rows = await db.select().from(invites).where(eq(invites.id, invite.id))
    expect(rows[0]?.tokenHash).toMatch(/^[0-9a-f]{64}$/)
    expect(JSON.stringify(rows[0])).not.toContain(invite.token)
  })

  it('refuses to create a second invitation with the same id', async () => {
    const id = newId()
    expect((await as(host).post('/api/v1/invites', { id })).status).toBe(200)
    const again = await as(host).post('/api/v1/invites', { id })
    expect(again.status).toBe(409)
    expect(await again.json()).toMatchObject({ code: 'conflict' })
  })

  it('removes an unused invitation, after which its link is dead', async () => {
    const invite = await createInviteAs(host)
    const removed = await as(host).delete(`/api/v1/invites/${invite.id}`)
    expect(removed.status).toBe(200)
    expect(await removed.json()).toEqual({ id: invite.id })
    expect((await signUpWithInvite(invite.token, { email: uniqueEmail() })).status).toBe(403)
    expect((await as(host).delete(`/api/v1/invites/${invite.id}`)).status).toBe(404)
  })

  it('keeps a used invitation as a record', async () => {
    const invite = await createInviteAs(host)
    await signUpWithInvite(invite.token, { email: uniqueEmail() })
    const response = await as(host).delete(`/api/v1/invites/${invite.id}`)
    expect(response.status).toBe(409)
  })

  it('validates what it is given', async () => {
    const response = await as(host).post('/api/v1/invites', { id: 'not-a-uuid', email: 'not-an-address', validDays: 400 })
    expect(response.status).toBe(422)
    const problem = (await response.json()) as { code: string; issues: { path: string }[] }
    expect(problem.code).toBe('validation_error')
    expect(problem.issues.map((issue) => issue.path).sort()).toEqual(['email', 'id', 'validDays'])
  })
})
