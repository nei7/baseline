/**
 * One person never sees or changes what belongs to another. Every module adds its cases here:
 * create something as A, then try everything on it as B.
 */
import { describe, expect, it } from 'vitest'
import { as, createInviteAs, createPerson, signUpWithInvite, uniqueEmail, validProfile } from './helpers'

describe('profiles and progress', () => {
  it('belong to the person who is logged in', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    await as(a).put('/api/v1/me/profile', { ...validProfile, displayName: 'Only A' })

    expect(await (await as(b).get('/api/v1/me')).json()).toMatchObject({ user: { id: b.id }, profile: null })
    expect(await (await as(b).get('/api/v1/progress')).json()).toMatchObject({ overall: { xp: 0 } })
    expect(await (await as(a).get('/api/v1/progress')).json()).toMatchObject({ overall: { xp: 20 } })
  })
})

describe('invitations', () => {
  it('are visible only to the person who created them', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const invite = await createInviteAs(a, { note: 'from A' })

    const listedByB = (await (await as(b).get('/api/v1/invites')).json()) as { items: unknown[] }
    expect(listedByB.items).toEqual([])
  })

  it('cannot be removed by somebody else, who learns nothing about them', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const invite = await createInviteAs(a)

    const attempt = await as(b).delete(`/api/v1/invites/${invite.id}`)
    expect(attempt.status).toBe(404)
    // Still there, and still working.
    expect((await signUpWithInvite(invite.token, { email: uniqueEmail() })).status).toBe(200)
  })

  it('cannot be overwritten by somebody else reusing the id', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const invite = await createInviteAs(a)

    expect((await as(b).post('/api/v1/invites', { id: invite.id })).status).toBe(409)
    const listedByA = (await (await as(a).get('/api/v1/invites')).json()) as { items: { id: string }[] }
    expect(listedByA.items.map((item) => item.id)).toEqual([invite.id])
  })
})
