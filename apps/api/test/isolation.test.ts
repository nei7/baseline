/**
 * One person never sees or changes what belongs to another. Every module adds its cases here:
 * create something as A, then try everything on it as B.
 */
import { newId } from '@baseline/shared'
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

describe('habits, their logs, check-ins and day modes', () => {
  const DAY = '2026-06-10'
  const habit = {
    name: 'Tylko A',
    kind: 'boolean',
    area: 'mind',
    unit: null,
    target: null,
    minimalTarget: null,
    cue: null,
    minimalLabel: null,
    schedule: { type: 'daily' },
    templateId: null,
    effectiveFrom: DAY
  }

  it('are invisible and untouchable for anybody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const id = newId()
    await as(a).put(`/api/v1/habits/${id}`, habit)
    await as(a).put(`/api/v1/habits/${id}/logs/${DAY}`, { status: 'done' })
    await as(a).put(`/api/v1/checkins/${DAY}`, { mood: 2, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: 'prywatne' })
    await as(a).put(`/api/v1/days/${DAY}/mode`, { mode: 'hard' })

    // B sees nothing of it.
    expect(await (await as(b).get('/api/v1/habits')).json()).toEqual({ items: [] })
    expect(await (await as(b).get(`/api/v1/today?date=${DAY}`)).json()).toMatchObject({ habits: [], checkin: null, mode: 'normal', progress: { overall: { xp: 0 } } })
    expect(await (await as(b).get(`/api/v1/checkins?from=${DAY}&to=${DAY}`)).json()).toEqual({ items: [] })
    expect((await as(b).get(`/api/v1/habits/${id}/history?from=${DAY}&to=${DAY}`)).status).toBe(404)

    // B cannot change it, log it, clear its log or take over its id.
    expect((await as(b).put(`/api/v1/habits/${id}`, { ...habit, name: 'Przejęty' })).status).toBe(404)
    expect((await as(b).put(`/api/v1/habits/${id}/logs/${DAY}`, { status: 'skipped' })).status).toBe(404)
    expect((await as(b).delete(`/api/v1/habits/${id}/logs/${DAY}`)).status).toBe(404)
    // Deleting answers the same as for a habit that never existed, and deletes nothing.
    expect((await as(b).delete(`/api/v1/habits/${id}`)).status).toBe(200)

    const stillThere = (await (await as(a).get(`/api/v1/today?date=${DAY}`)).json()) as {
      mode: string
      habits: { habit: { name: string }, log: { status: string } | null }[]
      checkin: { note: string | null } | null
      progress: { overall: { xp: number } }
    }
    expect(stillThere.mode).toBe('hard')
    expect(stillThere.habits).toMatchObject([{ habit: { name: 'Tylko A' }, log: { status: 'done' } }])
    expect(stillThere.checkin?.note).toBe('prywatne')
    expect(stillThere.progress.overall.xp).toBe(15)
  })

  it('keep the same day apart for two people', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    await as(a).put(`/api/v1/checkins/${DAY}`, { mood: 1, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null })
    await as(b).put(`/api/v1/checkins/${DAY}`, { mood: 5, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null })
    expect(await (await as(a).get(`/api/v1/today?date=${DAY}`)).json()).toMatchObject({ checkin: { mood: 1 } })
    expect(await (await as(b).get(`/api/v1/today?date=${DAY}`)).json()).toMatchObject({ checkin: { mood: 5 } })
  })
})
