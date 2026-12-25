/**
 * One person never sees or changes what belongs to another. Every module adds its cases here:
 * create something as A, then try everything on it as B.
 */
import Anthropic from '@anthropic-ai/sdk'
import { addDays, newId, startOfIsoWeek } from '@baseline/shared'
import { eq, inArray } from 'drizzle-orm'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { replaceClaude } from '../src/assistant/claude'
import { runTool } from '../src/assistant/tools'
import { readWeek } from '../src/assistant/week'
import { replaceWakaTime } from '../src/coding/wakatime'
import { db } from '../src/db/client'
import { codingDays, connectionActions, leafletSettings, leaflets, offerPictures, remindersSent } from '../src/db/schema'
import { replaceProductCatalog } from '../src/nutrition/product-catalog'
import { replaceMailer } from '../src/reminders/mail'
import { EDGE, EVERYTHING, type Person, as, connected, connectionOf, createInviteAs, createPerson, nightOn, nightsOf, sendNights, signUpWithInvite, trackersOf, uniqueEmail, validProfile } from './helpers'
import { replaceShopCatalog } from '../src/shops/catalog'
import { type Reply, type SentRequest, call, respond, text } from './setup/claude'
import { PRODUCTS } from './setup/products'
import { emptyShelf, putShelf, shopProduct } from './setup/shop-products'
import { SHOPS } from './setup/shops'
import { wakaTime } from './setup/wakatime'
import { at, coded, hours, phoneDay, sendScreen } from './time-days'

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

  it('are counted by their rules from the days of their own person, also when a rule is only tried', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const rule = { weekly: false, all: [{ of: 'journal', least: 1 }] }
    const [ofA, ofB] = [newId(), newId()]
    await as(a).put(`/api/v1/habits/${ofA}`, { ...habit, rule })
    await as(b).put(`/api/v1/habits/${ofB}`, { ...habit, name: 'Tylko B', rule })
    await as(a).put(`/api/v1/journal/${newId()}`, { date: DAY, kind: 'free', title: null, body: 'tylko A', answers: {} })

    // A's entry keeps A's habit, and is counted for nobody else.
    const today = async (who: Person) => ((await (await as(who).get(`/api/v1/today?date=${DAY}`)).json()) as { habits: unknown[] }).habits
    expect(await today(a)).toMatchObject([{ log: { status: 'done', auto: true }, counted: { value: 1 } }])
    expect(await today(b)).toMatchObject([{ log: null, counted: { value: 0 } }])
    const counted = async (who: Person) => ((await (await as(who).get('/api/v1/me/export')).json()) as { tables: Record<string, { habitId: string }[]> }).tables.habit_counts!.map(({ habitId }) => habitId)
    expect([new Set(await counted(a)), new Set(await counted(b))]).toEqual([new Set([ofA]), new Set([ofB])])

    // A rule that is tried looks at the days of the one who asks, and nobody asks without a session.
    const tried = (who: Person | null) => as(who).post('/api/v1/habits/try', { kind: 'boolean', rule, target: null, minimalTarget: null, schedule: { type: 'daily' }, date: DAY })
    expect(await (await tried(a)).json()).toMatchObject({ kept: 1, known: 28 })
    expect(await (await tried(b)).json()).toMatchObject({ kept: 0, known: 28 })
    expect((await tried(null)).status).toBe(401)
  })
})

describe('exercises, plans, workouts and measurements', () => {
  const DAY = '2026-06-10'
  const ownExercise = { name: 'Tylko A', equipment: 'cable', tracking: 'weight_reps', primaryMuscles: ['shoulders'], secondaryMuscles: [] }
  const prescription = { sets: 3, repMin: 6, repMax: 8, targetRir: 2, restSec: 120, progression: { type: 'double', incrementKg: 2.5 } }

  it('are invisible and untouchable for anybody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const exerciseId = newId()
    const programId = newId()
    const workoutId = newId()
    const setId = newId()
    const program = {
      name: 'Plan A',
      note: null,
      active: true,
      days: [{ id: newId(), name: 'Dzień', weekdays: [], exercises: [{ id: newId(), exerciseId, supersetGroup: null, note: null, ...prescription }] }]
    }
    const workout = {
      rev: 1,
      date: DAY,
      name: 'Trening A',
      startedAt: `${DAY}T17:00:00Z`,
      finishedAt: `${DAY}T18:00:00Z`,
      programId,
      programDayId: program.days[0]!.id,
      bodyweightKg: null,
      note: 'prywatne',
      exercises: [
        {
          id: newId(),
          exerciseId,
          supersetGroup: null,
          note: null,
          prescription,
          sets: [{ id: setId, type: 'working', weightKg: 20, reps: 12, rir: null, durationSec: null, completedAt: `${DAY}T17:10:00Z` }]
        }
      ]
    }
    expect((await as(a).put(`/api/v1/exercises/${exerciseId}`, ownExercise)).status).toBe(200)
    expect((await as(a).put(`/api/v1/programs/${programId}`, program)).status).toBe(200)
    expect((await as(a).put(`/api/v1/workouts/${workoutId}`, workout)).status).toBe(200)
    expect((await as(a).put(`/api/v1/measurements/weight/${DAY}`, { value: 82 })).status).toBe(200)

    // B sees the catalogue and nothing of A.
    const exercisesOfB = (await (await as(b).get('/api/v1/exercises')).json()) as { items: { id: string, custom: boolean }[] }
    expect(exercisesOfB.items.some((item) => item.id === exerciseId || item.custom)).toBe(false)
    expect(await (await as(b).get('/api/v1/programs')).json()).toEqual({ items: [] })
    expect(await (await as(b).get(`/api/v1/workouts?from=${DAY}&to=${DAY}`)).json()).toEqual({ items: [] })
    expect(await (await as(b).get(`/api/v1/measurements?metric=weight&from=${DAY}&to=${DAY}`)).json()).toEqual({ items: [] })
    expect(await (await as(b).get(`/api/v1/training/pack?date=${DAY}`)).json()).toEqual({ programs: [], activeWorkout: null, history: [], bodyweightKg: null, lastProgramDayId: null, recent: [] })
    const summaryOfB = (await (await as(b).get(`/api/v1/training/summary?date=${DAY}&weeks=1`)).json()) as { weeks: unknown[] }
    expect(summaryOfB.weeks).toMatchObject([{ workouts: 0, hardSets: 0, muscles: [] }])
    expect((await as(b).get(`/api/v1/workouts/${workoutId}`)).status).toBe(404)
    expect((await as(b).get(`/api/v1/exercises/${exerciseId}/progress`)).status).toBe(404)

    // B cannot change any of it, take over an id, or use A's exercise in something of their own.
    expect((await as(b).put(`/api/v1/exercises/${exerciseId}`, { ...ownExercise, name: 'Przejęte' })).status).toBe(404)
    expect((await as(b).put(`/api/v1/programs/${programId}`, { ...program, name: 'Przejęty' })).status).toBe(404)
    expect((await as(b).put(`/api/v1/workouts/${workoutId}`, { ...workout, rev: 2, name: 'Przejęty' })).status).toBe(404)
    expect((await as(b).put(`/api/v1/programs/${newId()}`, { ...program, days: [{ ...program.days[0]!, id: newId(), exercises: [{ ...program.days[0]!.exercises[0]!, id: newId() }] }] })).status).toBe(422)
    expect((await as(b).put(`/api/v1/workouts/${newId()}`, { ...workout, programId: null, programDayId: null, exercises: [{ ...workout.exercises[0]!, id: newId(), sets: [] }] })).status).toBe(422)
    // Removing answers the same as for something that never existed, and removes nothing.
    expect((await as(b).delete(`/api/v1/exercises/${exerciseId}`)).status).toBe(200)
    expect((await as(b).delete(`/api/v1/programs/${programId}`)).status).toBe(200)
    expect((await as(b).delete(`/api/v1/workouts/${workoutId}`)).status).toBe(200)
    expect((await as(b).delete(`/api/v1/measurements/weight/${DAY}`)).status).toBe(200)

    const stillThere = (await (await as(a).get(`/api/v1/training/pack?date=${DAY}`)).json()) as {
      programs: { name: string }[]
      history: { exerciseId: string }[]
      bodyweightKg: number | null
      recent: { name: string }[]
    }
    expect(stillThere.programs).toMatchObject([{ name: 'Plan A' }])
    expect(stillThere.recent).toMatchObject([{ name: 'Trening A' }])
    expect(stillThere.history).toMatchObject([{ exerciseId }])
    expect(stillThere.bodyweightKg).toBe(82)
    expect(await (await as(a).get(`/api/v1/workouts/${workoutId}`)).json()).toMatchObject({ name: 'Trening A', note: 'prywatne' })
    const exercisesOfA = (await (await as(a).get('/api/v1/exercises')).json()) as { items: { id: string, archived: boolean }[] }
    expect(exercisesOfA.items.find((item) => item.id === exerciseId)).toMatchObject({ archived: false })
    // 30 for the workout and 5 for the weighing: nothing of B's attempts touched the ledger.
    expect(await (await as(a).get('/api/v1/progress')).json()).toMatchObject({ overall: { xp: 35 } })
  })

  it('keep the same day apart for two people', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    await as(a).put(`/api/v1/measurements/weight/${DAY}`, { value: 70 })
    await as(b).put(`/api/v1/measurements/weight/${DAY}`, { value: 90 })
    const weightOf = async (who: typeof a) => ((await (await as(who).get(`/api/v1/measurements?metric=weight&from=${DAY}&to=${DAY}`)).json()) as { items: { value: number }[] }).items[0]?.value
    expect(await weightOf(a)).toBe(70)
    expect(await weightOf(b)).toBe(90)
  })
})

describe('nights and the trackers they come from', () => {
  const DAY = '2026-06-10'
  const sleepOf = async (who: Person) => (await nightsOf(who, DAY)).map((night) => night.asleepMin)

  it('belong to the one who slept, and keep only their habits', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const habit = { name: 'Siedem godzin snu', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: { type: 'daily' }, templateId: null, auto: { type: 'sleep', hours: 7 }, effectiveFrom: DAY }
    expect((await as(b).put(`/api/v1/habits/${newId()}`, habit)).status).toBe(200)
    expect((await sendNights(a, [nightOn(DAY, { asleepMin: 450 })])).status).toBe(200)

    // B sees no night, and A's sleep does not keep B's habit.
    expect(await sleepOf(b)).toEqual([])
    expect(await (await as(b).get(`/api/v1/today?date=${DAY}`)).json()).toMatchObject({ habits: [{ log: null }], progress: { overall: { xp: 0 } } })

    // Both wear the same strap: B's nights are rows of their own, and removing them leaves A's alone.
    await sendNights(b, [nightOn(DAY, { asleepMin: 400 })])
    expect([await sleepOf(a), await sleepOf(b)]).toEqual([[450], [400]])
    await sendNights(b, [], { complete: { from: DAY, to: DAY } })
    expect([await sleepOf(a), await sleepOf(b)]).toEqual([[450], []])
    await as(b).delete(`/api/v1/trackers/${EDGE.id}`)
    expect([await sleepOf(a), (await trackersOf(a)).length, await trackersOf(b)]).toEqual([[450], 1, []])
    expect((await as(null).get(`/api/v1/nights?from=${DAY}&to=${DAY}`)).status).toBe(401)

    const fileOf = async (who: Person) => (await (await as(who).get('/api/v1/nights/export')).text()).split('\r\n').length - 2
    expect([await fileOf(a), await fileOf(b)]).toEqual([1, 0])
    expect((await as(null).get('/api/v1/nights/export')).status).toBe(401)
  })

  it('are looked at closely only by the one who slept', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const all = (value: number, length: number) => Array.from({ length }, () => value)
    const pulse = { tracker: EDGE, days: [addDays(DAY, -1), DAY].map((date) => ({ date, beats: all(60, 288), stillBeats: all(60, 288), hrv: all(50, 288) })) }
    await sendNights(a, [nightOn(DAY, { stages: 'l'.repeat(960) })])
    expect((await as(a).put('/api/v1/heart', pulse)).status).toBe(200)
    const closely = async (who: Person) => {
      const response = await as(who).get(`/api/v1/nights/${DAY}`)
      return [response.status, await response.json()]
    }
    expect(await closely(a)).toMatchObject([200, { stages: 'l'.repeat(960), heart: { beats: all(60, 96), hrv: all(50, 96) } }])
    expect((await closely(b))[0]).toBe(404)

    // B slept through the same hours with the same strap: the timeline and the pulse of A are not in that night.
    await sendNights(b, [nightOn(DAY, { asleepMin: 400 })])
    expect(await closely(b)).toMatchObject([200, { night: { asleepMin: 400 }, stages: null, heart: null }])
    expect((await as(null).get(`/api/v1/nights/${DAY}`)).status).toBe(401)
  })

  it('cannot be sent, chosen or given a key by somebody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const id = newId()
    const { key } = (await (await as(a).post('/api/v1/trackers', { id, name: 'Skrypt' })).json()) as { key: string }
    expect((await as(b).post(`/api/v1/trackers/${id}/key`)).status).toBe(404)
    expect((await as(b).put('/api/v1/trackers/main', { id })).status).toBe(404)
    // Neither A's tracker to one of B, nor one of B to A's.
    await sendNights(b, [])
    expect((await as(b).put(`/api/v1/trackers/${id}/joined`, { to: EDGE.id })).status).toBe(404)
    expect((await as(b).put(`/api/v1/trackers/${EDGE.id}/joined`, { to: id })).status).toBe(404)
    expect((await trackersOf(a))[0]!.joinedTo).toBeNull()
    await as(b).delete(`/api/v1/trackers/${EDGE.id}`)
    expect((await as(b).delete(`/api/v1/trackers/${id}`)).status).toBe(200)

    // The key of A still works, for A, also when the session of B comes with it.
    const sent = await as(b).put('/api/v1/nights', { nights: [nightOn(DAY)] }, { Authorization: `Bearer ${key}` })
    expect(sent.status).toBe(200)
    expect([await sleepOf(a), await sleepOf(b)]).toEqual([[431], []])

    // The same id is free for B, and is another tracker.
    expect((await as(b).post('/api/v1/trackers', { id, name: 'Moja' })).status).toBe(200)
    expect([(await trackersOf(a))[0]!.name, (await trackersOf(b))[0]!.name]).toEqual(['Skrypt', 'Moja'])
  })
})

describe('steps and the pulse', () => {
  const DAY = '2026-06-10'
  const from = (value: number, length: number) => Array.from({ length }, () => value)

  it('belong to the one whose body it was', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const workout = newId()
    const body = { date: DAY, name: 'Trening', startedAt: `${DAY}T16:00:00.000Z`, finishedAt: `${DAY}T17:00:00.000Z`, programId: null, programDayId: null, bodyweightKg: null, note: null, rev: 1, exercises: [] }
    expect((await as(a).put(`/api/v1/workouts/${workout}`, body)).status).toBe(200)

    const steps = { tracker: EDGE, days: [{ date: DAY, steps: from(100, 24), wornMin: from(60, 24) }] }
    const heart = { tracker: EDGE, days: [{ date: DAY, beats: from(60, 288), stillBeats: from(60, 288), hrv: from(50, 288) }] }
    const inWorkout = { tracker: EDGE, startedAt: body.startedAt, beats: from(120, 12) }
    expect((await as(a).put('/api/v1/steps', steps)).status).toBe(200)
    expect((await as(a).put('/api/v1/heart', heart)).status).toBe(200)
    expect((await as(a).put(`/api/v1/workouts/${workout}/heart`, inWorkout)).status).toBe(200)

    const stepsOf = async (who: Person) => ((await (await as(who).get(`/api/v1/steps?from=${DAY}&to=${DAY}`)).json()) as { items: { total: number }[] }).items.map(({ total }) => total)
    const pulseOf = async (who: Person) => ((await (await as(who).get(`/api/v1/heart/${DAY}`)).json()) as { average: number | null }).average
    // B sees none of it and cannot add to the workout of A.
    expect([await stepsOf(b), await pulseOf(b), await trackersOf(b)]).toEqual([[], null, []])
    expect((await as(b).get(`/api/v1/workouts/${workout}/heart`)).status).toBe(404)
    expect((await as(b).put(`/api/v1/workouts/${workout}/heart`, inWorkout)).status).toBe(404)
    expect(await trackersOf(b)).toEqual([])

    // The same strap on the wrist of B is another tracker: its days, its choice and its end are not those of A.
    await as(b).put('/api/v1/steps', { ...steps, days: [{ ...steps.days[0], steps: from(10, 24) }] })
    await as(b).put('/api/v1/heart', { ...heart, days: [{ ...heart.days[0], beats: from(80, 288) }] })
    expect([await stepsOf(a), await pulseOf(a), await stepsOf(b), await pulseOf(b)]).toEqual([[2400], 60, [240], 80])
    await as(b).delete(`/api/v1/trackers/${EDGE.id}`)
    expect([await stepsOf(a), await pulseOf(a), await stepsOf(b), await pulseOf(b)]).toEqual([[2400], 60, [], null])
    expect(await (await as(a).get(`/api/v1/workouts/${workout}/heart`)).json()).toMatchObject({ average: 120, trackers: [EDGE.id] })

    for (const path of [`/api/v1/steps?from=${DAY}&to=${DAY}`, `/api/v1/heart/${DAY}`, `/api/v1/workouts/${workout}/heart`]) expect((await as(null).get(path)).status).toBe(401)
  })

  it('make a load only from the nights and the profile of the same person', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const heart = { tracker: EDGE, days: [{ date: DAY, beats: from(150, 288), stillBeats: from(150, 288), hrv: from(50, 288) }] }
    const nights = [-2, -1, 0].map((by) => nightOn(addDays(DAY, by)))
    const loadOf = async (who: Person) => {
      const { items, basis } = (await (await as(who).get(`/api/v1/load?from=${DAY}&to=${DAY}`)).json()) as { items: { load: number | null }[], basis: { highest: number } | null }
      return { loads: items.map(({ load }) => load), highest: basis?.highest ?? null }
    }
    await as(a).put('/api/v1/me/profile', { ...validProfile, maxHeartRate: 190 })
    await sendNights(a, nights)
    await as(a).put('/api/v1/heart', heart)
    const ofA = await loadOf(a)
    expect(ofA).toEqual({ loads: [expect.any(Number)], highest: 190 })
    expect(await loadOf(b)).toEqual({ loads: [], highest: null })

    // The same pulse on the wrist of B has no number: what is known of A says nothing of B.
    await as(b).put('/api/v1/heart', heart)
    expect(await loadOf(b)).toEqual({ loads: [null], highest: null })
    await as(b).put('/api/v1/me/profile', { ...validProfile, maxHeartRate: 160 })
    await sendNights(b, nights)
    const ofB = await loadOf(b)
    expect(ofB).toEqual({ loads: [expect.any(Number)], highest: 160 })
    expect(ofB.loads).not.toEqual(ofA.loads)
    expect(await loadOf(a)).toEqual(ofA)

    expect((await as(null).get(`/api/v1/load?from=${DAY}&to=${DAY}`)).status).toBe(401)
  })
})

describe('the time on the phone and how days were spent', () => {
  const DAY = '2026-06-10'
  const PHONE = { id: 'baseline.phone.7f', name: 'Telefon' }
  const inHour = (hour: number, value: number) => Array.from({ length: 24 }, (_, at) => (at === hour ? value : 0))
  /** A whole day with the phone in the hand once, from ten. */
  const screen = (seconds: number) => ({ tracker: PHONE, days: [{ date: DAY, until: 86_400, unlocks: inHour(10, 1), sessions: [{ at: 36_000, seconds }], apps: [{ id: 'org.mozilla.firefox', name: 'Firefox', seconds: inHour(10, seconds) }] }] })
  const dayOf = async (who: Person) => (await (await as(who).get(`/api/v1/time/${DAY}`)).json()) as { screen: { seconds: number } | null }
  const reportOf = async (who: Person) => (await (await as(who).get(`/api/v1/time?from=${DAY}&to=${DAY}`)).json()) as { days: { screenSec: number | null }[] }
  /** The phone of the day as each of the two routes reads it, and how many days of it are kept. */
  const phoneOf = async (who: Person) => {
    const { tables } = (await (await as(who).get('/api/v1/me/export')).json()) as { tables: { screen_days: unknown[] } }
    return [(await dayOf(who)).screen?.seconds ?? null, (await reportOf(who)).days.map(({ screenSec }) => screenSec), tables.screen_days.length]
  }

  it('is kept and forgotten only for the one whose phone it was', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    expect((await as(a).put('/api/v1/screen', screen(1800))).status).toBe(200)

    // B sees none of it and has nothing of it to forget.
    expect([await phoneOf(b), await trackersOf(b)]).toEqual([[null, [], 0], []])
    expect(await (await as(b).delete('/api/v1/screen')).json()).toEqual({ days: 0 })
    expect(await phoneOf(a)).toEqual([1800, [1800], 1])

    // The same phone in the hand of B is another one: its day, its forgetting and its end are not those of A.
    expect(await (await as(b).put('/api/v1/screen', screen(600))).json()).toEqual({ saved: 1 })
    expect([await phoneOf(a), await phoneOf(b)]).toEqual([[1800, [1800], 1], [600, [600], 1]])
    expect(await (await as(b).delete('/api/v1/screen')).json()).toEqual({ days: 1 })
    expect([await phoneOf(a), await phoneOf(b)]).toEqual([[1800, [1800], 1], [null, [], 0]])
    await as(b).put('/api/v1/screen', screen(600))
    await as(b).delete(`/api/v1/trackers/${PHONE.id}`)
    // The days of a phone go away with its tracker, so those of A being there says that the tracker of A is.
    expect([await phoneOf(a), await phoneOf(b)]).toEqual([[1800, [1800], 1], [null, [], 0]])

    expect((await as(null).put('/api/v1/screen', screen(600))).status).toBe(401)
    expect((await as(null).delete('/api/v1/screen')).status).toBe(401)
  })

  it('is read back only from what the same person recorded', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const exerciseId = newId()
    const set = { id: newId(), type: 'working', weightKg: 60, reps: 8, rir: null, durationSec: null, completedAt: `${DAY}T16:10:00.000Z` }
    const workout = { rev: 1, date: DAY, name: 'Nogi', startedAt: `${DAY}T16:00:00.000Z`, finishedAt: `${DAY}T17:00:00.000Z`, programId: null, programDayId: null, bodyweightKg: null, note: null }
    const task = { kind: 'task', title: 'Raport', notes: '', date: DAY, time: '09:00', durationMin: 30, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null }
    const steps = { tracker: PHONE, days: [{ date: DAY, steps: inHour(12, 900), wornMin: Array<null>(24).fill(null) }] }

    // A night, a workout with a set done, a task with an hour, steps, the phone, and an hour of coding from eight as WakaTime would report it.
    await sendNights(a, [nightOn(DAY)])
    expect((await as(a).put(`/api/v1/exercises/${exerciseId}`, { name: 'Tylko A', equipment: 'cable', tracking: 'weight_reps', primaryMuscles: ['shoulders'], secondaryMuscles: [] })).status).toBe(200)
    expect((await as(a).put(`/api/v1/workouts/${newId()}`, { ...workout, exercises: [{ id: newId(), exerciseId, supersetGroup: null, note: null, prescription: null, sets: [set] }] })).status).toBe(200)
    expect((await as(a).put(`/api/v1/planner/items/${newId()}`, task)).status).toBe(200)
    expect((await as(a).put('/api/v1/steps', steps)).status).toBe(200)
    expect((await as(a).put('/api/v1/screen', screen(1800))).status).toBe(200)
    await db.insert(codingDays).values({ userId: a.id, localDate: DAY, until: 86_400, totalS: 3600, spans: [[28_800, 3600, 'baseline']], projects: [{ name: 'baseline', seconds: 3600 }], languages: [{ name: 'TypeScript', seconds: 3600 }], editors: [], categories: [] })

    const ofA = { sleep: { hours: 7.2 }, workouts: [{ name: 'Nogi' }], plan: [{ title: 'Raport' }], coding: { seconds: 3600 }, screen: { seconds: 1800, phones: 1 }, steps: inHour(12, 900), focus: { seconds: 3600 }, aroundSleep: { afterSec: 0, pickedUpMin: 150 } }
    const totalsOfA = { days: [{ screenSec: 1800, codingSec: 3600, focusSec: 3600, workouts: 1, sleepHours: 7.2, steps: 900 }], apps: [{ name: 'Firefox' }], projects: [{ name: 'baseline' }], languages: [{ name: 'TypeScript' }] }
    expect([await dayOf(a), await reportOf(a)]).toMatchObject([ofA, totalsOfA])
    // None of it is in the day of B, nor among the days of B.
    expect(await dayOf(b)).toEqual({ date: DAY, sleep: null, workouts: [], plan: [], coding: null, screen: null, steps: null, focus: null, aroundSleep: null })
    expect(await reportOf(b)).toMatchObject({ days: [], apps: [], projects: [], languages: [], screenByHour: null, codingByHour: null })

    // The phone of B that day stands next to nothing of A: no night to be around, no coding to break into.
    await as(b).put('/api/v1/screen', screen(600))
    expect(await dayOf(b)).toMatchObject({ sleep: null, workouts: [], plan: [], coding: null, screen: { seconds: 600, phones: 1 }, steps: null, focus: null, aroundSleep: null })
    expect((await reportOf(b)).days).toEqual([{ date: DAY, screenSec: 600, unlocks: 1, screenWhole: true, codingSec: null, focusSec: null, workouts: 0, workoutSec: 0, sleepHours: null, steps: null }])
    expect([await dayOf(a), await reportOf(a)]).toMatchObject([ofA, totalsOfA])

    for (const path of [`/api/v1/time/${DAY}`, `/api/v1/time?from=${DAY}&to=${DAY}`]) expect((await as(null).get(path)).status).toBe(401)
  })
})

describe('scores and aims', () => {
  const DAY = '2026-06-10'
  type AimRow = { kind: string, active: boolean, amount: number | null, value: number | null, met: boolean }

  it('are those of one person, from their own nights, steps and numbers', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const steps = { tracker: EDGE, days: [{ date: DAY, steps: Array.from({ length: 24 }, (_, hour) => (hour === 12 ? 9000 : null)), wornMin: Array<null>(24).fill(null) }] }
    const aimsOf = async (who: Person) =>
      ((await (await as(who).get(`/api/v1/aims?date=${DAY}`)).json()) as { items: AimRow[] }).items.filter(({ kind }) => kind === 'sleep_hours' || kind === 'steps').map(({ active, amount, value, met }) => [active, amount, value, met])
    const needOf = async (who: Person) => ((await (await as(who).get(`/api/v1/scores?from=${DAY}&to=${DAY}`)).json()) as { items: { sleep: { needFrom: string, needMin: number } | null }[] }).items.map(({ sleep }) => [sleep?.needFrom, sleep?.needMin])
    const xpOf = async (who: Person) => ((await (await as(who).get('/api/v1/progress')).json()) as { overall: { xp: number } }).overall.xp

    expect((await as(a).put('/api/v1/aims/sleep_hours', { date: DAY, active: true, amount: 7 })).status).toBe(200)
    expect((await as(a).put('/api/v1/aims/steps', { date: DAY, active: true, amount: 8000 })).status).toBe(200)
    await sendNights(a, [nightOn(DAY)])
    await as(a).put('/api/v1/steps', steps)
    const ofA = [[true, 7, 7.2, true], [true, 8000, 9000, true]]
    expect(await aimsOf(a)).toEqual(ofA)
    expect(await aimsOf(b)).toEqual([[false, null, null, false], [false, null, null, false]])
    expect([await needOf(a), await needOf(b)]).toEqual([[['aim', 420]], []])
    expect([await xpOf(a), await xpOf(b)]).toEqual([30, 0])

    // The same night and the same steps of B meet no aim of A, and are measured against no hours of A.
    await sendNights(b, [nightOn(DAY)])
    await as(b).put('/api/v1/steps', steps)
    expect(await aimsOf(b)).toEqual([[false, null, 7.2, false], [false, null, 9000, false]])
    expect(await needOf(b)).toEqual([['default', 480]])
    expect(await xpOf(b)).toBe(0)

    // An aim of B is no aim of A.
    await as(b).put('/api/v1/aims/steps', { date: DAY, active: true, amount: 10_000 })
    await as(b).put('/api/v1/aims/sleep_hours', { date: DAY, active: true, amount: 9 })
    expect(await aimsOf(a)).toEqual(ofA)
    expect([await needOf(a), await needOf(b)]).toEqual([[['aim', 420]], [['aim', 540]]])
    expect([await xpOf(a), await xpOf(b)]).toEqual([30, 0])

    for (const path of [`/api/v1/aims?date=${DAY}`, `/api/v1/scores?from=${DAY}&to=${DAY}`]) expect((await as(null).get(path)).status).toBe(401)
    expect((await as(null).put('/api/v1/aims/steps', { date: DAY, active: true, amount: 8000 })).status).toBe(401)
  })
})

describe('the link with WakaTime and the days of coding', () => {
  it('are those of one person, and nobody else reads or removes them', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const none = { linked: false, problem: null, lastAt: null, days: 0, firstDay: null, lastDay: null }
    // The one account has coded on whatever day it is.
    replaceWakaTime(wakaTime({ waka_tok_of_a: { days: (today) => ({ [today]: { spans: [[60, 600, 'only of A']] } }) } }))
    try {
      expect(await (await as(a).put('/api/v1/coding/link', { token: 'waka_tok_of_a' })).json()).toMatchObject({ linked: true, problem: null, days: 1 })
      expect(await (await as(b).get('/api/v1/coding/link')).json()).toMatchObject(none)

      // A reading B asks for and a removal with the days are about B, who has neither.
      expect(await (await as(b).post('/api/v1/coding/refresh')).json()).toMatchObject(none)
      expect(await (await as(b).delete('/api/v1/coding/link?days=true')).json()).toMatchObject(none)
      expect(await (await as(a).get('/api/v1/coding/link')).json()).toMatchObject({ linked: true, problem: null, days: 1 })
      expect(await (await as(a).post('/api/v1/coding/refresh')).json()).toMatchObject({ linked: true, problem: null, days: 1 })

      // The copy of an account has the days of that account only.
      expect(await (await as(a).get('/api/v1/me/export')).text()).toContain('only of A')
      expect(await (await as(b).get('/api/v1/me/export')).text()).not.toContain('only of A')

      for (const path of ['/api/v1/coding/link', '/api/v1/coding/link?days=true']) expect((await as(null).delete(path)).status).toBe(401)
      expect((await as(null).post('/api/v1/coding/refresh')).status).toBe(401)
      expect(await (await as(a).delete('/api/v1/coding/link?days=true')).json()).toMatchObject(none)
    } finally {
      replaceWakaTime(null)
    }
  })
})

describe('the journal', () => {
  const DAY = '2026-06-10'

  it('is invisible and untouchable for anybody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const entryId = newId()
    const entry = { date: DAY, kind: 'free', title: null, body: 'tylko dla mnie', answers: {} }
    expect((await as(a).put(`/api/v1/journal/${entryId}`, entry)).status).toBe(200)

    // B sees none of it.
    expect(await (await as(b).get(`/api/v1/journal?from=${DAY}&to=${DAY}`)).json()).toEqual({ items: [] })
    expect((await as(b).get(`/api/v1/journal/${entryId}`)).status).toBe(404)

    // B cannot change it or take over its id; removing it does nothing.
    expect((await as(b).put(`/api/v1/journal/${entryId}`, { ...entry, body: 'przejęte' })).status).toBe(404)
    expect((await as(b).delete(`/api/v1/journal/${entryId}`)).status).toBe(200)

    expect(await (await as(a).get(`/api/v1/journal/${entryId}`)).json()).toMatchObject({ body: 'tylko dla mnie' })
    expect(await (await as(a).get('/api/v1/progress')).json()).toMatchObject({ areas: { mind: { xp: 10 } } })
  })
})

describe('own products, the meal diary and targets', () => {
  const DAY = '2026-06-10'
  const product = { name: 'Produkt tylko A', brand: null, kcal: 250, proteinG: 10, fatG: 10, carbsG: 30, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingLabel: null, servingG: null }

  it('are invisible and untouchable for anybody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const foodId = newId()
    const entryId = newId()
    expect((await as(a).put(`/api/v1/foods/${foodId}`, { ...product, barcode: '5902057001748' })).status).toBe(200)
    expect((await as(a).put(`/api/v1/diary/${entryId}`, { kind: 'food', date: DAY, meal: 'lunch', foodId, grams: 200 })).status).toBe(200)
    expect((await as(a).put('/api/v1/nutrition/targets', { kcal: 2000, proteinG: 120, fatG: 60, carbsG: 245, fiberG: 28, method: null, effectiveFrom: DAY })).status).toBe(200)

    // B sees the catalogue and nothing of A: not in a search, not as recent, not by id.
    const found = (await (await as(b).get('/api/v1/foods?q=produkt%20tylko')).json()) as { items: { id: string, custom: boolean }[] }
    expect(found.items.some((item) => item.id === foodId || item.custom)).toBe(false)
    expect(await (await as(b).get('/api/v1/foods')).json()).toEqual({ items: [] })
    expect((await as(b).get(`/api/v1/foods/${foodId}`)).status).toBe(404)
    expect(await (await as(b).get('/api/v1/foods/barcode/5902057001748')).json()).toMatchObject({ outcome: 'disabled', food: null })
    expect(await (await as(b).get(`/api/v1/nutrition/days/${DAY}`)).json()).toMatchObject({ entries: [], totals: { kcal: 0 }, targets: null })
    expect(await (await as(b).get(`/api/v1/nutrition/targets?date=${DAY}`)).json()).toEqual({ targets: null })

    // B cannot change it, take over an id, or log A's product.
    expect((await as(b).put(`/api/v1/foods/${foodId}`, { ...product, name: 'Przejęty' })).status).toBe(404)
    expect((await as(b).put(`/api/v1/diary/${entryId}`, { kind: 'quick', date: DAY, meal: 'lunch', name: 'Przejęty', kcal: 1, proteinG: null, fatG: null, carbsG: null })).status).toBe(404)
    expect((await as(b).put(`/api/v1/diary/${newId()}`, { kind: 'food', date: DAY, meal: 'lunch', foodId, grams: 100 })).status).toBe(422)
    expect((await as(b).delete(`/api/v1/foods/${foodId}`)).status).toBe(200)
    expect((await as(b).delete(`/api/v1/diary/${entryId}`)).status).toBe(200)

    expect(await (await as(a).get(`/api/v1/nutrition/days/${DAY}`)).json()).toMatchObject({ entries: [{ id: entryId, name: 'Produkt tylko A', kcal: 500 }], totals: { kcal: 500 }, targets: { kcal: 2000 } })
    expect(await (await as(a).get(`/api/v1/foods/${foodId}`)).json()).toMatchObject({ archived: false })
    expect(await (await as(a).get('/api/v1/progress')).json()).toMatchObject({ areas: { nutrition: { xp: 10 } } })
  })
})

describe('recipes and the shopping list', () => {
  it('are invisible and untouchable for anybody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const { items } = (await (await as(a).get('/api/v1/foods?q=jajko')).json()) as { items: { id: string }[] }
    const recipeId = newId()
    const itemId = newId()
    const recipe = { name: 'Danie tylko A', ingredients: [{ foodId: items[0]!.id, grams: 100, measure: null }], steps: [{ text: 'Tajny krok', timerMin: null }], minutes: null, cookedG: null, servings: 1 }
    const item = { name: 'Kupuje tylko A', foodId: recipeId, category: null, grams: 100, measure: null, done: false }
    expect((await as(a).put(`/api/v1/recipes/${recipeId}`, recipe)).status).toBe(200)
    expect((await as(a).put(`/api/v1/shopping/items/${itemId}`, item)).status).toBe(200)

    expect(await (await as(b).get('/api/v1/recipes')).json()).toEqual({ items: [] })
    for (const [person, status] of [[a, 200], [b, 404]] as const) for (const path of [`recipes/${recipeId}`, `recipes/${recipeId}/nutrients?date=2026-06-10`, `foods/${recipeId}/nutrients?date=2026-06-10`]) expect((await as(person).get(`/api/v1/${path}`)).status).toBe(status)
    expect(JSON.stringify(await (await as(b).get('/api/v1/recipes/ready')).json())).not.toContain('tylko A')
    expect(await (await as(b).get('/api/v1/shopping/items')).json()).toEqual({ items: [] })

    // B cannot change either, take over an id, or point at A's dish; removing it does nothing.
    expect((await as(b).put(`/api/v1/recipes/${recipeId}`, { ...recipe, name: 'Przejęte' })).status).toBe(404)
    // Nor ask what a dish of A's dish would score: to B it is a food that is not there.
    expect((await as(a).post('/api/v1/recipes/score', { ingredients: [{ foodId: recipeId, grams: 100 }] })).status).toBe(200)
    expect((await as(b).post('/api/v1/recipes/score', { ingredients: [{ foodId: recipeId, grams: 100 }] })).status).toBe(422)
    expect((await as(b).put(`/api/v1/shopping/items/${itemId}`, { ...item, foodId: null, name: 'Przejęte' })).status).toBe(404)
    expect((await as(b).put(`/api/v1/shopping/items/${newId()}`, item)).status).toBe(422)
    expect((await as(b).delete(`/api/v1/shopping/items/${itemId}`)).status).toBe(200)
    expect((await as(b).delete(`/api/v1/foods/${recipeId}`)).status).toBe(200)

    expect(await (await as(a).get(`/api/v1/recipes/${recipeId}`)).json()).toMatchObject({ name: 'Danie tylko A' })
    expect(await (await as(a).get('/api/v1/shopping/items')).json()).toMatchObject({ items: [{ id: itemId, name: 'Kupuje tylko A', done: false }] })
  })

  it('shopping lists take nothing from anybody else, and hide what is on them', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const [listId, itemId] = [newId(), newId()]
    const item = { name: 'Prezent dla B', foodId: null, category: null, grams: null, measure: null, done: false }
    expect((await as(a).put(`/api/v1/shopping/lists/${listId}`, { name: 'Lista tylko A' })).status).toBe(200)
    expect((await as(a).put(`/api/v1/shopping/items/${itemId}`, { ...item, listId })).status).toBe(200)

    expect(await (await as(b).get('/api/v1/shopping')).json()).toEqual({ lists: [], items: [] })
    expect((await as(b).put(`/api/v1/shopping/lists/${listId}`, { name: 'Przejęta' })).status).toBe(404)
    // To B it is a list that is not there.
    expect((await as(b).put(`/api/v1/shopping/items/${newId()}`, { ...item, listId })).status).toBe(422)
    expect((await as(b).delete(`/api/v1/shopping/lists/${listId}`)).status).toBe(200)
    expect(await (await as(a).get('/api/v1/shopping')).json()).toMatchObject({ lists: [{ id: listId, name: 'Lista tylko A' }], items: [{ id: itemId, listId }] })
  })

  it('meal plans are seen and changed by nobody else, and tell nothing of their dishes', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const { items } = (await (await as(a).get('/api/v1/foods?q=jajko')).json()) as { items: { id: string }[] }
    const [planId, recipeId] = [newId(), newId()]
    await as(a).put(`/api/v1/recipes/${recipeId}`, { name: 'Danie tylko A', ingredients: [{ foodId: items[0]!.id, grams: 400, measure: null }], steps: [], minutes: null, cookedG: null, servings: 1 })
    const days = [{ id: newId(), items: [{ id: newId(), meal: 'lunch', foodId: recipeId, portions: 1, grams: null }] }]
    const plan = { rev: 1, name: 'Plan tylko A', days }
    expect((await as(a).put(`/api/v1/meal-plans/${planId}`, plan)).status).toBe(200)

    expect(await (await as(b).get('/api/v1/meal-plans')).json()).toEqual({ items: [] })
    expect((await as(b).put(`/api/v1/meal-plans/${planId}`, { rev: 9, name: 'Przejęty', days: [{ id: newId(), items: [] }] })).status).toBe(404)
    // To B the dish of A is a food that is not there.
    expect((await as(b).put(`/api/v1/meal-plans/${newId()}`, plan)).status).toBe(422)
    for (const [path, more] of [['rating', {}], ['ingredients', {}], ['proposal', { meatless: false, seed: 1 }]] as const) {
      expect((await as(a).post(`/api/v1/meal-plans/${path}`, { date: '2026-06-10', days, ...more })).status, path).toBe(200)
      expect((await as(b).post(`/api/v1/meal-plans/${path}`, { date: '2026-06-10', days, ...more })).status, path).toBe(422)
    }
    // Nor is it ever proposed to B.
    const empty = Array.from({ length: 14 }, () => ({ id: newId(), items: [] }))
    expect(await (await as(b).post('/api/v1/meal-plans/proposal', { date: '2026-06-10', days: empty, meatless: false, seed: 1 })).text()).not.toContain('tylko A')
    expect((await as(b).delete(`/api/v1/meal-plans/${planId}`)).status).toBe(200)
    expect(await (await as(a).get('/api/v1/meal-plans')).json()).toMatchObject({ items: [{ id: planId, name: 'Plan tylko A' }] })
  })

  it('new recipes are never made of a food of somebody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const foodId = newId()
    expect((await as(a).put(`/api/v1/foods/${foodId}`, { name: 'Tajny makaron', brand: null, kcal: 100, proteinG: 1, fatG: 1, carbsG: 1, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingLabel: null, servingG: null })).status).toBe(200)
    const dish = { name: 'Makaron', minutes: 10, ingredients: [{ food: 1, product: 1, grams: 100, measure: null }], steps: [{ text: 'Ugotuj.', timerMin: null }] }
    const stand: typeof fetch = async (_, init) => respond(JSON.parse(String(init?.body)) as SentRequest, { content: [text(JSON.stringify({ recipes: [dish] }))] })
    replaceClaude(new Anthropic({ apiKey: 'stand-in', fetch: stand, maxRetries: 0 }))
    try {
      for (const [person, mine] of [[a, true], [b, false]] as const) {
        const { items } = (await (await as(person).post('/api/v1/recipes/ideas', { products: [{ name: 'makaron', foodId }], servings: 1, without: [] })).json()) as { items: { ingredients: { foodId: string, name: string }[] }[] }
        expect([items[0]!.ingredients[0]!.foodId === foodId, items[0]!.ingredients[0]!.name === 'Tajny makaron']).toEqual([mine, mine])
      }
    } finally {
      replaceClaude(null)
    }
  })
})

describe('shops and offers', () => {
  const DAY = '2026-06-10'

  it('are invisible and untouchable for anybody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    replaceShopCatalog(SHOPS)
    replaceProductCatalog(PRODUCTS)
    try {
      const [shopId, offerId] = [newId(), newId()]
      const offer = { chain: 'Lidl', name: 'Promocja tylko A', product: 'masło', category: null, amount: null, unit: null, priceGr: 499, regularPriceGr: null, condition: null, validFrom: DAY, validTo: DAY }
      expect((await as(a).put(`/api/v1/shops/${shopId}`, { sourceId: 'node/1' })).status).toBe(200)
      expect((await as(a).put('/api/v1/offers', { items: [{ id: offerId, offer }] })).status).toBe(200)

      expect(await (await as(b).get('/api/v1/shops')).json()).toEqual({ items: [] })
      expect(await (await as(b).get(`/api/v1/offers?date=${DAY}`)).json()).toEqual({ items: [] })

      // B cannot change either or take over an id, also not next to an offer of their own; removing does nothing.
      await db.insert(offerPictures).values({ offerId, userId: a.id, webp: Buffer.from('picture') })
      for (const [person, status] of [[a, 200], [b, 404]] as const) for (const part of ['picture', 'products', `nutrients?date=${DAY}`]) expect((await as(person).get(`/api/v1/offers/${offerId}/${part}`)).status).toBe(status)
      expect((await as(b).put(`/api/v1/offers/${offerId}/product`, { barcode: '5900000000015', foodId: null })).status).toBe(404)
      // Nor can A give it a product of B's.
      const ofB = newId()
      expect((await as(b).put(`/api/v1/foods/${ofB}`, { name: 'Masło B', brand: null, kcal: 740, proteinG: 1, fatG: 82, carbsG: 1, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingLabel: null, servingG: null })).status).toBe(200)
      expect((await as(a).put(`/api/v1/offers/${offerId}/product`, { barcode: null, foodId: ofB })).status).toBe(404)
      expect((await as(a).put(`/api/v1/offers/${offerId}/product`, { barcode: '5900000000015', foodId: null })).status).toBe(200)
      expect((await as(b).put(`/api/v1/shops/${shopId}`, { sourceId: 'way/2' })).status).toBe(404)
      expect((await as(b).put('/api/v1/offers', { items: [{ id: newId(), offer }, { id: offerId, offer: { ...offer, name: 'Przejęta' } }] })).status).toBe(404)
      expect(await (await as(b).get(`/api/v1/offers?date=${DAY}`)).json()).toEqual({ items: [] })
      expect((await as(b).delete(`/api/v1/shops/${shopId}`)).status).toBe(200)
      expect((await as(b).delete(`/api/v1/offers/${offerId}`)).status).toBe(200)
      // The same shop is B's own when B adds it.
      expect((await as(b).put(`/api/v1/shops/${newId()}`, { sourceId: 'node/1' })).status).toBe(200)

      // Leaflets loaded by themselves: what A chose, and what was read for A, says nothing to B.
      await db.insert(leafletSettings).values({ userId: a.id, on: true, everyDays: 3, chains: ['Dino'] })
      await db.insert(leaflets).values({ id: newId(), userId: a.id, chain: 'Dino', title: 'Gazetka tylko A', url: 'https://marketdino.pl/', validFrom: '2026-01-01', validTo: '2099-12-31', pages: 1 })
      expect(await (await as(b).get('/api/v1/leaflets')).json()).toMatchObject({ settings: { on: false, chains: [] }, items: [] })
      expect((await as(b).put('/api/v1/leaflets', { on: false, everyDays: 7, chains: [] })).status).toBe(200)
      expect(await (await as(a).get('/api/v1/leaflets')).json()).toMatchObject({ settings: { on: true, everyDays: 3, chains: ['Dino'] }, items: [{ title: 'Gazetka tylko A' }] })

      expect(await (await as(a).get('/api/v1/shops')).json()).toMatchObject({ items: [{ id: shopId, name: 'Lidl' }] })
      expect(await (await as(a).get(`/api/v1/offers?date=${DAY}`)).json()).toMatchObject({ items: [{ id: offerId, name: 'Promocja tylko A' }] })
      // Once it is over, it stands among A's products, and among nobody else's.
      expect(await (await as(a).get('/api/v1/offers/ended?date=2026-06-11')).json()).toMatchObject({ items: [{ id: offerId, hasPicture: true }] })
      expect(await (await as(b).get('/api/v1/offers/ended?date=2026-06-11')).json()).toEqual({ items: [], earlier: [] })
      expect((await as(a).get(`/api/v1/prices/history/${offerId}?date=2026-06-11`)).status).toBe(200)
      expect((await as(b).get(`/api/v1/prices/history/${offerId}?date=2026-06-11`)).status).toBe(404)
    } finally {
      replaceShopCatalog(null)
      replaceProductCatalog(null)
    }
  })
})

describe('prices', () => {
  it('are invisible and untouchable for anybody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const id = newId()
    const price = { chain: 'Lidl', name: 'Cena tylko A', foodId: null, priceGr: 399, amount: null, unit: null, loose: false, paidOn: '2026-06-10' }
    expect((await as(a).put(`/api/v1/prices/${id}`, price)).status).toBe(200)
    expect(await (await as(b).get('/api/v1/prices?date=2026-06-10')).json()).toMatchObject({ items: [] })
    expect((await as(b).put(`/api/v1/prices/${id}`, { ...price, name: 'Przejęta' })).status).toBe(404)
    expect((await as(b).delete(`/api/v1/prices/${id}`)).status).toBe(200)
    expect(await (await as(a).get('/api/v1/prices?date=2026-06-10')).json()).toMatchObject({ items: [{ id, name: 'Cena tylko A' }] })
  })

  it('and offers say which products of the shops a person is given, and nobody learns of the products of others', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    await putShelf([shopProduct({ id: '1', name: 'Kefir tylko A' }), shopProduct({ id: '2', name: 'Maślanka tylko A' }), shopProduct({ id: '3', name: 'Mleko' })])
    try {
      const offer = { chain: 'Lidl', name: 'Kefir tylko A', product: 'kefir', category: null, amount: null, unit: null, priceGr: 499, regularPriceGr: null, condition: null, validFrom: '2026-06-10', validTo: '2026-06-10' }
      expect((await as(a).put('/api/v1/offers', { items: [{ id: newId(), offer }] })).status).toBe(200)
      expect((await as(a).put(`/api/v1/prices/${newId()}`, { chain: 'Lidl', name: 'Maślanka tylko A', foodId: null, priceGr: 399, amount: null, unit: null, loose: false, paidOn: '2026-06-10' })).status).toBe(200)
      const mine = async (person: typeof a) => ((await (await as(person).get('/api/v1/shop-products/mine?date=2026-06-11')).json()) as { items: { name: string }[] }).items.map(({ name }) => name)
      expect(await mine(a)).toEqual(['Kefir tylko A', 'Maślanka tylko A'])
      expect(await mine(b)).toEqual([])
    } finally {
      await emptyShelf()
    }
  })
})

describe('tasks, events and what the calendar shows', () => {
  const DAY = '2026-06-10'
  const task = { kind: 'task', title: 'tylko moje', notes: '', date: DAY, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null }

  it('are invisible and untouchable for anybody else', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const taskId = newId()
    const inboxId = newId()
    expect((await as(a).put(`/api/v1/planner/items/${taskId}`, task)).status).toBe(200)
    expect((await as(a).put(`/api/v1/planner/items/${inboxId}`, { ...task, date: null })).status).toBe(200)
    const workoutId = newId()
    const workout = { rev: 1, date: DAY, name: 'Trening A', startedAt: `${DAY}T17:00:00Z`, finishedAt: `${DAY}T18:00:00Z`, programId: null, programDayId: null, bodyweightKg: null, note: null, exercises: [] }
    expect((await as(a).put(`/api/v1/workouts/${workoutId}`, workout)).status).toBe(200)

    // B sees none of it: not on the day, not among the open tasks, not on the calendar.
    expect(await (await as(b).get(`/api/v1/planner/items?from=${DAY}&to=${DAY}&open=true`)).json()).toEqual({ items: [] })
    expect(await (await as(b).get(`/api/v1/planner/layers?from=${DAY}&to=2026-06-30&date=${DAY}`)).json()).toEqual({ workouts: [] })

    // B cannot change it, tick it off or take over its id; removing it does nothing.
    expect((await as(b).put(`/api/v1/planner/items/${taskId}`, { ...task, title: 'przejęte' })).status).toBe(404)
    expect((await as(b).put(`/api/v1/planner/items/${taskId}`, { ...task, doneDate: DAY })).status).toBe(404)
    expect((await as(b).delete(`/api/v1/planner/items/${taskId}`)).status).toBe(200)
    expect((await as(b).delete(`/api/v1/planner/items/${inboxId}`)).status).toBe(200)

    const mine = (await (await as(a).get(`/api/v1/planner/items?from=${DAY}&to=${DAY}&open=true`)).json()) as { items: { id: string, title: string, doneDate: string | null }[] }
    expect(mine.items.map((item) => [item.id, item.title, item.doneDate]).sort()).toEqual([[taskId, 'tylko moje', null], [inboxId, 'tylko moje', null]].sort())
    expect(await (await as(a).get(`/api/v1/planner/layers?from=${DAY}&to=2026-06-30&date=${DAY}`)).json()).toEqual({ workouts: [{ date: DAY, name: 'Trening A', done: true, workoutId }] })
    expect(await (await as(b).get('/api/v1/progress')).json()).toMatchObject({ areas: { organisation: { xp: 0 } } })
  })
})

describe('the assistant', () => {
  const DAY = '2026-06-10'
  const allow = { plan: true, habits: true, training: true, nutrition: true, shopping: true, mood: true, journal: true, body: true, screen: true, coding: true }

  it('finds and proposes only what its person may use', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const exercise = newId()
    const food = newId()
    expect((await as(a).put(`/api/v1/exercises/${exercise}`, { name: 'Tajne ćwiczenie', equipment: 'other', tracking: 'weight_reps', primaryMuscles: ['chest'], secondaryMuscles: [] })).status).toBeLessThan(300)
    expect((await as(a).put(`/api/v1/foods/${food}`, { name: 'Tajny produkt', brand: null, kcal: 100, proteinG: 1, fatG: 1, carbsG: 1, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingLabel: null, servingG: null })).status).toBeLessThan(300)
    const program = { name: 'Plan', days: [{ name: 'A', weekdays: [], exercises: [{ exerciseId: exercise, sets: 3, repMin: 5, repMax: 8 }] }] }
    const recipe = { name: 'Danie', ingredients: [{ foodId: food, grams: 100 }], steps: [], servings: 1 }
    const asPerson = (userId: string) => ({ userId, today: DAY, allow })
    for (const [person, mine] of [[a, true], [b, false]] as const) {
      const context = asPerson(person.id)
      expect((await runTool(context, 'search_exercises', { name: 'tajne', muscle: 'any', equipment: 'any' })).content.includes(exercise)).toBe(mine)
      expect((await runTool(context, 'propose_program', program)).proposal !== undefined).toBe(mine)
      expect((await runTool(context, 'propose_recipe', recipe)).proposal !== undefined).toBe(mine)
    }
  })

  it('reads the time of days only of its person, for a question and for the review of a week', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    await sendScreen(a, phoneDay(DAY, [at(21, 0, 30)], { apps: [{ id: 'org.mozilla.firefox', name: 'Tajna aplikacja', seconds: hours({ 21: 1800 }) }] }))
    await coded(a, DAY, 3600, { projects: [{ name: 'tajny projekt', seconds: 3600 }] })

    const told = async (person: Person) => JSON.parse((await runTool({ userId: person.id, today: DAY, allow }, 'get_time', { from: DAY, to: DAY })).content)
    expect(await told(a)).toMatchObject({ days: [{ date: DAY, coding: { minutes: 60, projects: [{ name: 'tajny projekt' }] }, phone: { minutes: 30, apps: [{ name: 'Tajna aplikacja' }] } }] })
    expect(await told(b)).toEqual({ from: DAY, to: DAY, days: [], notShared: [] })

    const factsOf = async (person: Person) => (await readWeek(person.id, startOfIsoWeek(DAY), DAY, allow, false)).facts
    expect((await factsOf(a)).time).toMatchObject({ screen: { days: 1, perDayMin: 30 }, coding: { days: 1, minutes: 60 } })
    expect(await factsOf(b)).not.toHaveProperty('time')
  })

  it('keeps conversations, proposals, summaries and the bill to their person', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    for (const person of [a, b]) await as(person).put('/api/v1/assistant/settings', { enabled: true, allow })
    await as(a).put(`/api/v1/journal/${newId()}`, { date: DAY, kind: 'free', title: null, body: 'tylko dla mnie', answers: {} })
    await as(a).put('/api/v1/offers', { items: [{ id: newId(), offer: { chain: 'Lidl', name: 'sekretna promocja', product: 'ryż', category: 'grains', amount: null, unit: null, priceGr: 499, regularPriceGr: null, condition: null, validFrom: DAY, validTo: DAY } }] })
    await as(a).put(`/api/v1/shopping/items/${newId()}`, { name: 'sekretne zakupy', foodId: null, category: null, grams: null, measure: null, done: false })

    const sent: string[] = []
    const script: Reply[] = [
      { content: [call('p', 'propose_plan', { items: [{ kind: 'task', title: 'sekret A', notes: null, date: DAY, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null }] })] },
      { content: [text('Gotowe.')] },
      { content: [text('{"headline":"Dzień A","good":[],"noticed":[],"suggestions":[]}')] },
      { content: [call('j', 'get_journal', { from: DAY, to: DAY }), call('l', 'get_plan', { from: DAY, to: DAY }), call('o', 'get_offers', { query: '', category: 'any', claims: [] }), call('s', 'get_shopping_list', {}), call('r', 'find_recipes', { query: 'ryż' })] },
      { content: [text('Nic tu nie ma.')] }
    ]
    const stand: typeof fetch = async (_, init) => {
      sent.push(String(init?.body))
      return respond(JSON.parse(String(init?.body)) as SentRequest, script.shift()!)
    }
    replaceClaude(new Anthropic({ apiKey: 'stand-in', fetch: stand, maxRetries: 0 }))
    try {
      const conversation = newId()
      const question = { id: newId(), text: 'sekretne pytanie A', date: DAY }
      await (await as(a).post(`/api/v1/assistant/conversations/${conversation}/messages`, question)).text()
      const mine = (await (await as(a).get(`/api/v1/assistant/conversations/${conversation}`)).json()) as { messages: { actions: { id: string }[] }[] }
      const action = mine.messages[1]!.actions[0]!
      expect((await as(a).put(`/api/v1/assistant/summaries/day/${DAY}`)).status).toBe(200)

      // B sees none of it and cannot get into it.
      expect(await (await as(b).get('/api/v1/assistant/conversations')).json()).toEqual({ items: [] })
      expect((await as(b).get(`/api/v1/assistant/conversations/${conversation}`)).status).toBe(404)
      expect((await as(b).post(`/api/v1/assistant/conversations/${conversation}/messages`, { ...question, id: newId() })).status).toBe(404)
      expect((await as(b).post(`/api/v1/assistant/conversations/${newId()}/messages`, question)).status).toBe(409)
      expect((await as(b).put(`/api/v1/assistant/actions/${action.id}/decision`, { accept: true, date: DAY })).status).toBe(404)
      expect((await as(b).delete(`/api/v1/assistant/conversations/${conversation}`)).status).toBe(200)
      expect(await (await as(b).get(`/api/v1/assistant/summaries?date=${DAY}`)).json()).toEqual({ day: null, week: null })
      expect(await (await as(b).get('/api/v1/assistant')).json()).toMatchObject({ spentUsd: 0 })

      // The review of A's week, and the switch that has it written by itself, are A's alone.
      script.unshift({ content: [text(JSON.stringify({ headline: 'Tydzień A.', overview: 'tylko dla mnie', sections: [], good: [], noticed: [], suggestions: [] }))] })
      expect((await as(a).put(`/api/v1/assistant/summaries/week/${DAY}`)).status).toBe(200)
      expect((await as(a).get(`/api/v1/assistant/weeks/${DAY}`)).status).toBe(200)
      expect((await as(a).put('/api/v1/assistant/weekly', { on: true, time: '07:30' })).status).toBe(200)
      expect((await as(b).get(`/api/v1/assistant/weeks/${DAY}`)).status).toBe(404)
      expect(await (await as(b).get('/api/v1/assistant/weeks')).json()).toEqual({ items: [] })
      expect(await (await as(b).get('/api/v1/assistant')).json()).toMatchObject({ weekly: { on: false, time: '08:00' } })
      await as(a).put('/api/v1/assistant/weekly', { on: false, time: '07:30' })

      // Nor does the model, working for B, read anything of A.
      await (await as(b).post(`/api/v1/assistant/conversations/${newId()}/messages`, { id: newId(), text: 'Co mam dziś?', date: DAY })).text()
      expect(sent.slice(-2).join()).not.toMatch(/sekret|tylko dla mnie/)
      expect(await (await as(a).get(`/api/v1/assistant/conversations/${conversation}`)).json()).toMatchObject({ messages: [{}, { actions: [{ status: 'pending' }] }] })
    } finally {
      replaceClaude(null)
    }
  })
})

describe('goals, challenges and reminders', () => {
  const DAY = '2026-06-10'

  it('belong to one person', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    await as(a).put(`/api/v1/measurements/weight/${DAY}`, { value: 80 })
    const goalId = newId()
    const goal = { kind: 'weight', exerciseId: null, targetKg: 78, date: DAY }
    expect((await as(a).put(`/api/v1/goals/${goalId}`, goal)).status).toBe(200)
    await as(a).put('/api/v1/reminders/settings', { plan: '08:00', workout: null, checkin: null })
    await as(a).put('/api/v1/reminders/habits', { on: true, names: true })
    const habitId = newId()
    const habit = { name: 'Tajny nawyk', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: { type: 'daily' }, templateId: null, effectiveFrom: DAY, time: '08:00' }
    expect((await as(a).put(`/api/v1/habits/${habitId}`, habit)).status).toBe(200)
    // B answers for nothing of A: not for a habit, and what B answers of a reminder is B's own row.
    expect((await as(b).post('/api/v1/reminders/answer', { kind: 'habit', date: DAY, habitId, answer: 'quiet' })).status).toBe(404)
    expect((await as(b).post('/api/v1/reminders/answer', { kind: 'plan', date: DAY, answer: 'quiet' })).status).toBe(200)
    expect(await db.select({ userId: remindersSent.userId }).from(remindersSent).where(inArray(remindersSent.userId, [a.id, b.id]))).toEqual([{ userId: b.id }])
    expect(await (await as(b).get('/api/v1/reminders')).json()).toMatchObject({ habits: { on: false, names: false } })
    replaceMailer(async () => undefined)
    await as(a).put('/api/v1/reminders/mail', { on: true })

    const seen = (await (await as(b).get(`/api/v1/progress/overview?date=${DAY}`)).json()) as { goals: unknown[], days: unknown[], achievements: { value: number }[] }
    expect(seen).toMatchObject({ goals: [], days: [] })
    expect(seen.achievements.every((achievement) => achievement.value === 0)).toBe(true)
    expect(await (await as(b).get('/api/v1/reminders')).json()).toMatchObject({ settings: { plan: null }, mail: { address: b.email, on: false } })
    await as(b).put('/api/v1/reminders/mail', { on: false })
    expect(await (await as(a).get('/api/v1/reminders')).json()).toMatchObject({ mail: { address: a.email, on: true } })
    replaceMailer(null)
    await as(b).put(`/api/v1/measurements/weight/${DAY}`, { value: 60 })
    expect((await as(b).put(`/api/v1/goals/${goalId}`, goal)).status).toBe(404)
    expect((await as(b).delete(`/api/v1/goals/${goalId}`)).status).toBe(200)
    expect(await (await as(a).get(`/api/v1/progress/overview?date=${DAY}`)).json()).toMatchObject({ goals: [{ id: goalId, startKg: 80 }] })
  })
})

describe('photographs', () => {
  it('are shown to nobody else, are not taken over by their id, and cannot be named in the exercises and recipes of others', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const id = newId()
    const image = (await sharp({ create: { width: 8, height: 8, channels: 3, background: 'red' } }).jpeg().toBuffer()).toString('base64')
    expect((await as(a).put(`/api/v1/pictures/${id}`, { image })).status).toBe(200)

    expect((await as(b).get(`/api/v1/pictures/${id}`)).status).toBe(404)
    expect((await as(b).put(`/api/v1/pictures/${id}`, { image })).status).toBe(404)
    const exercise = { name: 'Moje', equipment: 'machine', tracking: 'weight_reps', primaryMuscles: ['chest'], secondaryMuscles: [], pictureId: id }
    expect(await (await as(b).put(`/api/v1/exercises/${newId()}`, exercise)).json()).toMatchObject({ pictureId: null })
    const foodId = newId()
    await as(b).put(`/api/v1/foods/${foodId}`, { name: 'Ryż', brand: null, kcal: 350, proteinG: 7, fatG: 1, carbsG: 78, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingLabel: null, servingG: null })
    const recipe = { name: 'Danie', ingredients: [{ foodId, grams: 100, measure: null }], steps: [{ text: 'Gotuj.', timerMin: null, pictureId: id }], minutes: null, cookedG: null, servings: 1, pictureId: id }
    expect(await (await as(b).put(`/api/v1/recipes/${newId()}`, recipe)).json()).toMatchObject({ pictureId: null, steps: [{ pictureId: null }] })
    expect((await as(a).get(`/api/v1/pictures/${id}`)).status).toBe(200)
  })
})

describe('connections of other assistants', () => {
  const DAY = '2026-06-10'
  const settings = { name: 'Przejęte', allow: EVERYTHING, mayWrite: true, mayEdit: true }

  it('belong to the person who made them, with the list of what they did', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const itemId = newId()
    await as(a).put(`/api/v1/planner/items/${itemId}`, { kind: 'task', title: 'tylko moje', notes: '', date: DAY, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null })
    const mine = await connected({ mayEdit: true }, a)
    expect((await mine.call('edit_plan_item', { itemId, title: 'zmienione przez asystenta A' })).isError).toBe(false)
    const { id } = mine.connection
    const [change] = ((await (await as(a).get(`/api/v1/connections/${id}/changes`)).json()) as { items: { id: string }[] }).items

    // B sees no connection, and cannot switch it, take its key, read its list, put anything back or take over its id.
    expect(await (await as(b).get('/api/v1/connections')).json()).toEqual({ items: [] })
    expect((await as(b).put(`/api/v1/connections/${id}`, settings)).status).toBe(404)
    expect((await as(b).post(`/api/v1/connections/${id}/key`)).status).toBe(404)
    expect((await as(b).get(`/api/v1/connections/${id}/changes`)).status).toBe(404)
    expect((await as(b).post(`/api/v1/connections/${id}/changes/${change!.id}/restore`)).status).toBe(404)
    expect((await as(b).post('/api/v1/connections', { id, ...settings })).status).toBe(409)
    expect((await as(b).delete(`/api/v1/connections/${id}`)).status).toBe(200)
    // Nor through a connection of their own: a change is put back only by the one whose it is.
    const theirs = await connectionOf(b)
    expect((await as(b).post(`/api/v1/connections/${theirs.id}/changes/${change!.id}/restore`)).status).toBe(404)
    expect((await as(a).post(`/api/v1/connections/${theirs.id}/changes/${change!.id}/restore`)).status).toBe(404)

    expect(await (await as(a).get('/api/v1/connections')).json()).toMatchObject({ items: [{ id, name: 'Claude', mayWrite: false, mayEdit: true }] })
    expect((await mine.call('get_now')).isError).toBe(false)
    expect(await (await as(a).get(`/api/v1/connections/${id}/changes`)).json()).toMatchObject({ items: [{ id: change!.id, restoredAt: null, canRestore: true }] })
  })

  it('reach only what belongs to their person, whatever id an assistant sends', async () => {
    const a = await createPerson('A')
    const b = await createPerson('B')
    const [habitId, itemId, foodId, exerciseId, programId, dayId, recipeId] = [newId(), newId(), newId(), newId(), newId(), newId(), newId()]
    await as(a).put(`/api/v1/habits/${habitId}`, { name: 'Tylko A', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: { type: 'daily' }, templateId: null, effectiveFrom: DAY })
    await as(a).put(`/api/v1/planner/items/${itemId}`, { kind: 'task', title: 'tylko moje', notes: '', date: DAY, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null })
    await as(a).put(`/api/v1/foods/${foodId}`, { name: 'Tajny produkt', brand: null, kcal: 100, proteinG: 1, fatG: 1, carbsG: 1, fiberG: null, sugarsG: null, satFatG: null, saltG: null, servingLabel: null, servingG: null })
    await as(a).put(`/api/v1/exercises/${exerciseId}`, { name: 'Tajne ćwiczenie', equipment: 'other', tracking: 'weight_reps', primaryMuscles: ['chest'], secondaryMuscles: [] })
    const entry = { exerciseId, supersetGroup: null, note: null, sets: 3, repMin: 5, repMax: 8, targetRir: null, restSec: null, progression: { type: 'double', incrementKg: 2.5 } }
    await as(a).put(`/api/v1/programs/${programId}`, { name: 'Plan A', note: null, active: true, days: [{ id: dayId, name: 'Dzień', weekdays: [], exercises: [{ id: newId(), ...entry }] }] })
    await as(a).put(`/api/v1/recipes/${recipeId}`, { name: 'Danie tylko A', ingredients: [{ foodId, grams: 100, measure: null }], steps: [{ text: 'Tajny krok', timerMin: null }], minutes: null, cookedG: null, servings: 1 })
    const state = async () => JSON.stringify(await Promise.all([`/api/v1/today?date=${DAY}`, `/api/v1/planner/items?from=${DAY}&to=${DAY}&open=true`, '/api/v1/programs', `/api/v1/recipes/${recipeId}`, '/api/v1/exercises', `/api/v1/nutrition/days/${DAY}`].map(async (path) => (await as(a).get(path)).json())))
    const before = await state()

    // B's assistant may read, add and change everything of B's, and gets nowhere with what is A's.
    const { call, connection } = await connected({ mayWrite: true, mayEdit: true }, b)
    const today: string = (await call('get_now')).data.date
    const attempts: [string, Record<string, unknown>][] = [
      ['get_recipe', { recipeId }],
      ['tick_habit', { habitId }],
      ['complete_task', { itemId }],
      ['add_meal', { date: today, meal: 'lunch', foods: [{ foodId, name: 'Zgadywany', grams: 100 }] }],
      ['add_recipe', { name: 'Z cudzego', ingredients: [{ foodId, grams: 100 }], steps: [], servings: 1 }],
      ['add_shopping_items', { items: [{ name: 'Zgadywany', foodId, grams: 100, pieces: 0 }] }],
      ['add_training_plan', { name: 'Z cudzym', days: [{ name: 'A', weekdays: [], exercises: [{ exerciseId, sets: 3, repMin: 5, repMax: 8 }] }] }],
      ['edit_plan_item', { itemId, title: 'przejęte' }],
      ['edit_training_plan', { programId, name: 'przejęty' }],
      ['edit_recipe', { recipeId, name: 'przejęte' }],
      ['edit_exercise', { exerciseId, name: 'przejęte' }]
    ]
    // The names are the assistant's own guesses: a refusal may repeat them, and nothing of A's.
    for (const [name, input] of attempts) {
      const answer = await call(name, input)
      expect(answer.isError, name).toBe(true)
      expect(answer.text, name).not.toMatch(/tajn|tylko/i)
    }
    // An exercise that is somebody else's is no exercise: it reads like one that was never there.
    expect((await call('get_exercise', { exerciseId })).isError).toBe(true)
    expect((await call('search_exercises', { name: 'tajne', muscle: 'any', equipment: 'any' })).data.exercises).toEqual([])
    expect((await call('search_foods', { name: 'tajny' })).data).toEqual([])
    expect((await call('find_recipes', { query: 'tylko' })).data.recipes).toEqual([])
    expect((await call('get_training_plans')).data.plans).toEqual([])

    expect(await state()).toBe(before)
    expect(await db.select().from(connectionActions).where(eq(connectionActions.connectionId, connection.id))).toEqual([])
    for (const path of ['/api/v1/programs', '/api/v1/recipes', '/api/v1/shopping/items']) expect(await (await as(b).get(path)).json(), path).toEqual({ items: [] })
  })
})
