import { type ProgressGoal, type ProgressOverview, addDays, newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { exerciseCatalog } from '../src/training/catalog'
import { type Person, as, createPerson, validProfile } from './helpers'

// Days that are surely in the past; nothing here depends on the clock.
const MONDAY = '2026-06-08'
const WEDNESDAY = '2026-06-10'
const SUNDAY = '2026-06-14'

const overview = async (who: Person, date = WEDNESDAY) => {
  const response = await as(who).get(`/api/v1/progress/overview?date=${date}`)
  if (response.status !== 200) throw new Error(`the overview failed: ${response.status} ${await response.text()}`)
  return (await response.json()) as ProgressOverview
}
const checkin = (who: Person, date: string) => as(who).put(`/api/v1/checkins/${date}`, { mood: 3, energy: null, stress: null, sleepHours: null, sleepQuality: null, tags: [], note: null })
const task = (doneDate: string | null) => ({ kind: 'task', title: 'Rzecz', notes: '', date: null, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate, activity: null })

describe('the year and achievements', () => {
  it('are read from what was recorded, with the day each one was reached', async () => {
    const person = await createPerson()
    for (let day = 0; day < 7; day++) await checkin(person, addDays('2026-06-01', day))
    await as(person).put(`/api/v1/planner/items/${newId()}`, task('2026-06-07'))
    const { days, achievements, progress } = await overview(person)
    expect(days).toHaveLength(7)
    expect(days.at(-1)).toEqual({ date: '2026-06-07', xp: 10 })
    const of = (key: string) => achievements.find((one) => one.key === key)!
    expect(of('checkins')).toMatchObject({ value: 7, area: 'mind', tiers: [{ count: 1, reachedOn: '2026-06-01' }, { count: 7, reachedOn: '2026-06-07' }, { count: 30, reachedOn: null }, {}] })
    expect(of('active_days').tiers[0]).toEqual({ count: 7, reachedOn: '2026-06-07' })
    expect(of('workouts').value).toBe(0)
    expect(progress.overall.xp).toBe(40)
  })
})

describe('the challenges of a week', () => {
  it('stay as they were set, also when something is logged late for the weeks before', async () => {
    const person = await createPerson()
    const { challenges } = await overview(person)
    expect(challenges).toEqual([
      { key: 'checkins', area: 'mind', target: 3, done: 0 },
      { key: 'habits', area: 'organisation', target: 5, done: 0 },
      { key: 'tasks', area: 'organisation', target: 3, done: 0 }
    ])
    for (let day = 1; day < 7; day++) await checkin(person, addDays(MONDAY, -day))
    expect((await overview(person, SUNDAY)).challenges.map(({ key, target }) => [key, target])).toEqual([['checkins', 3], ['habits', 5], ['tasks', 3]])
    // The next week takes the good one into account.
    expect((await overview(person, '2026-06-15')).challenges[0]).toMatchObject({ key: 'checkins', target: 4 })
  })

  it('earn their points once when reached, and give them back when undone in the same week', async () => {
    const person = await createPerson()
    const ids = [newId(), newId(), newId()]
    await overview(person)
    for (const id of ids) await as(person).put(`/api/v1/planner/items/${id}`, task(WEDNESDAY))
    const reached = await overview(person)
    expect(reached.challenges[2]).toMatchObject({ key: 'tasks', target: 3, done: 3 })
    // Three tasks at 5, and 25 for the challenge, in the level shown in the same answer.
    expect(reached.progress.areas.organisation.xp).toBe(40)
    expect((await overview(person, SUNDAY)).progress.areas.organisation.xp).toBe(40)
    await as(person).put(`/api/v1/planner/items/${ids[0]}`, task(null))
    expect((await overview(person)).progress.areas.organisation.xp).toBe(10)
  })
})

describe('goals', () => {
  const goal = (extra: Record<string, unknown> = {}) => ({ kind: 'weight', exerciseId: null, targetKg: 78, date: WEDNESDAY, ...extra })
  const weigh = async (who: Person, from: string, weeks: number, start: number, perWeek: number) => {
    for (let week = 0; week < weeks; week++) await as(who).put(`/api/v1/measurements/weight/${addDays(from, week * 7)}`, { value: start + week * perWeek })
  }

  it('measure the way from where it began, and say when the pace leads there', async () => {
    const person = await createPerson()
    expect((await as(person).put(`/api/v1/goals/${newId()}`, goal())).status).toBe(422)
    await weigh(person, '2026-05-06', 6, 86, -1)
    const id = newId()
    const saved = (await (await as(person).put(`/api/v1/goals/${id}`, goal())).json()) as ProgressGoal
    expect(saved).toMatchObject({ id, kind: 'weight', startDate: WEDNESDAY, targetKg: 78, fraction: 0, reached: false })
    expect(saved.currentKg).toBe(saved.startKg)
    expect(saved.perWeekKg).toBeLessThan(0)
    expect(saved.forecast! > WEDNESDAY).toBe(true)

    // Two weeks on it is some way along; a changed target keeps the start.
    await weigh(person, '2026-06-17', 2, 80, -1)
    const later = (await overview(person, '2026-06-24')).goals[0]!
    expect(later.fraction).toBeGreaterThan(0)
    expect((await (await as(person).put(`/api/v1/goals/${id}`, goal({ targetKg: 90, date: '2026-06-24' }))).json())).toMatchObject({ startKg: saved.startKg, targetKg: 90, fraction: 0, forecast: null })

    await as(person).delete(`/api/v1/goals/${id}`)
    expect((await overview(person)).goals).toEqual([])
    expect((await as(person).put(`/api/v1/goals/${id}`, goal())).status).toBe(409)
  })

  it('does not count down to a weight below the healthy range for the height', async () => {
    const person = await createPerson()
    await weigh(person, MONDAY, 1, 62, 0)
    await as(person).put('/api/v1/me/profile', { ...validProfile, heightCm: 180 })
    const refused = await as(person).put(`/api/v1/goals/${newId()}`, goal({ targetKg: 59 }))
    expect(refused.status).toBe(422)
    expect(await refused.json()).toMatchObject({ issues: [{ path: 'targetKg', message: 'underweight' }] })
    expect((await as(person).put(`/api/v1/goals/${newId()}`, goal({ targetKg: 60 }))).status).toBe(200)
  })

  it('follows the estimated max of a lift', async () => {
    const person = await createPerson()
    const bench = exerciseCatalog().exercises.find((entry) => entry.key === 'Barbell_Bench_Press_-_Medium_Grip')!
    const train = (date: string, weightKg: number) =>
      as(person).put(`/api/v1/workouts/${newId()}`, {
        rev: 1, date, name: 'Trening', startedAt: `${date}T17:00:00Z`, finishedAt: `${date}T18:00:00Z`, programId: null, programDayId: null, bodyweightKg: null, note: null,
        exercises: [{ id: newId(), exerciseId: bench.id, supersetGroup: null, note: null, prescription: null, sets: [{ id: newId(), type: 'working', weightKg, reps: 5, rir: null, durationSec: null, completedAt: `${date}T17:10:00Z` }] }]
      })
    const lift = { kind: 'lift', exerciseId: bench.id, targetKg: 100, date: WEDNESDAY }
    expect((await as(person).put(`/api/v1/goals/${newId()}`, lift)).status).toBe(422)
    for (let week = 0; week < 5; week++) expect((await train(addDays('2026-05-13', week * 7), 70 + week * 2)).status).toBe(200)
    const saved = (await (await as(person).put(`/api/v1/goals/${newId()}`, lift)).json()) as ProgressGoal
    // 78 kg for five is about 91 by Epley, rising by 2 × 7/6 a week.
    expect(saved).toMatchObject({ kind: 'lift', exerciseName: 'Wyciskanie sztangi na ławce poziomej', currentKg: 91, perWeekKg: 2.33, reached: false })
    // Nine kilograms at that pace: a little over 27 days.
    expect(saved.forecast).toBe('2026-07-08')
    // A lift names its exercise, a weight does not.
    expect((await as(person).put(`/api/v1/goals/${newId()}`, { ...lift, exerciseId: null })).status).toBe(422)
    expect((await as(person).put(`/api/v1/goals/${newId()}`, { ...lift, exerciseId: newId() })).status).toBe(404)
  })
})
