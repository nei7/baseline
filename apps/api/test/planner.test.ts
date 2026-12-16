import { newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { exerciseCatalog } from '../src/training/catalog'
import { type Person, as, createPerson } from './helpers'

// Days that are surely in the past; nothing here depends on the clock.
const MONDAY = '2026-06-08'
const TUESDAY = '2026-06-09'
const WEDNESDAY = '2026-06-10'
const THURSDAY = '2026-06-11'
const FRIDAY = '2026-06-12'

const taskOf = (extra: Record<string, unknown> = {}) => ({
  kind: 'task',
  title: 'Zadzwonić do dentysty',
  notes: '',
  date: WEDNESDAY,
  time: null,
  durationMin: null,
  priority: 'normal',
  energy: null,
  repeat: null,
  doneDate: null,
  activity: null,
  ...extra
})
const eventOf = (extra: Record<string, unknown> = {}) => taskOf({ kind: 'event', title: 'Wizyta', time: '17:00', durationMin: 45, ...extra })
const every = (unit: string, extra: Record<string, unknown> = {}) => ({ every: unit, interval: 1, weekdays: [], until: null, ...extra })

type Item = {
  id: string
  kind: string
  title: string
  date: string | null
  time: string | null
  doneDate: string | null
  doneAt: string | null
  seriesId: string | null
  repeat: unknown
  activity: unknown
}
type Saved = { item: Item, next: Item | null, removedId: string | null, xpGained: number }

const put = async (who: Person, id: string, body: unknown) => {
  const response = await as(who).put(`/api/v1/planner/items/${id}`, body)
  if (response.status !== 200) throw new Error(`saving an item failed: ${response.status} ${await response.text()}`)
  return (await response.json()) as Saved
}
const list = async (who: Person, from: string, to: string, open = false) =>
  ((await (await as(who).get(`/api/v1/planner/items?from=${from}&to=${to}${open ? '&open=true' : ''}`)).json()) as { items: Item[] }).items
const xpOf = async (who: Person) => ((await (await as(who).get('/api/v1/progress')).json()) as { areas: { organisation: { xp: number } } }).areas.organisation.xp
const titles = (items: Item[]) => items.map((item) => item.title).sort()

describe('tasks and events', () => {
  it('keeps an item with the id the client chose, and the same request twice leaves one', async () => {
    const person = await createPerson()
    const id = newId()
    const task = taskOf({ time: '09:30', durationMin: 15, priority: 'high', energy: 'low', notes: 'numer w telefonie' })
    const saved = await put(person, id, task)
    expect(saved).toMatchObject({ item: { id, ...task, seriesId: null, doneAt: null }, next: null, removedId: null, xpGained: 0 })

    await put(person, id, task)
    await put(person, newId(), eventOf())
    const items = await list(person, WEDNESDAY, WEDNESDAY)
    expect(items.map((item) => [item.kind, item.time])).toEqual([['task', '09:30'], ['event', '17:00']])
  })

  it('lists what is planned for the days or done on them and, when asked, every task still to do', async () => {
    const person = await createPerson()
    await put(person, newId(), taskOf({ title: 'na środę' }))
    await put(person, newId(), taskOf({ title: 'z poniedziałku', date: MONDAY }))
    await put(person, newId(), taskOf({ title: 'bez dnia', date: null }))
    await put(person, newId(), taskOf({ title: 'zrobione w piątek', date: MONDAY, doneDate: FRIDAY }))
    await put(person, newId(), taskOf({ title: 'zrobione we wtorek', date: TUESDAY, doneDate: TUESDAY }))
    await put(person, newId(), eventOf({ title: 'piątkowa wizyta', date: FRIDAY }))

    expect(titles(await list(person, THURSDAY, FRIDAY))).toEqual(['piątkowa wizyta', 'zrobione w piątek'])
    expect(titles(await list(person, THURSDAY, FRIDAY, true))).toEqual(['bez dnia', 'na środę', 'piątkowa wizyta', 'z poniedziałku', 'zrobione w piątek'])
  })

  it('lists a repeating event for any later days, until its rule ends', async () => {
    const person = await createPerson()
    await put(person, newId(), eventOf({ title: 'co tydzień', date: MONDAY, repeat: every('week', { until: '2026-07-06' }) }))
    await put(person, newId(), eventOf({ title: 'raz', date: MONDAY }))

    expect(titles(await list(person, '2026-06-29', '2026-07-05'))).toEqual(['co tydzień'])
    expect(titles(await list(person, '2026-07-07', '2026-07-10'))).toEqual([])
    // Before it starts there is nothing either.
    expect(titles(await list(person, '2026-06-01', '2026-06-07'))).toEqual([])
  })

  it('removes an item, and a removed one cannot be brought back by its id', async () => {
    const person = await createPerson()
    const id = newId()
    await put(person, id, taskOf())
    expect((await as(person).delete(`/api/v1/planner/items/${id}`)).status).toBe(200)
    expect(await list(person, WEDNESDAY, WEDNESDAY, true)).toEqual([])
    expect((await as(person).put(`/api/v1/planner/items/${id}`, taskOf())).status).toBe(409)
    // Removing what is not there is no error: a repeated request must not fail.
    expect((await as(person).delete(`/api/v1/planner/items/${id}`)).status).toBe(200)
    expect((await as(person).delete(`/api/v1/planner/items/${newId()}`)).status).toBe(200)
  })

  it('refuses what cannot be right', async () => {
    const person = await createPerson()
    const refused = async (body: unknown) => (await as(person).put(`/api/v1/planner/items/${newId()}`, body)).status
    expect(await refused(taskOf({ date: null, time: '10:00' }))).toBe(422)
    expect(await refused(taskOf({ title: '  ' }))).toBe(422)
    expect(await refused(eventOf({ date: null, time: null }))).toBe(422)
    expect(await refused(eventOf({ doneDate: WEDNESDAY }))).toBe(422)
    expect(await refused(taskOf({ repeat: every('month', { weekdays: [1] }) }))).toBe(422)
    // A task cannot have been done on a day that has not come yet.
    expect(await refused(taskOf({ date: null, doneDate: '2999-01-01' }))).toBe(422)

    expect((await as(person).get(`/api/v1/planner/items?from=${FRIDAY}&to=${MONDAY}`)).status).toBe(422)
    expect((await as(person).get('/api/v1/planner/items?from=2026-01-01&to=2026-12-31')).status).toBe(422)
    expect((await as(person).get('/api/v1/planner/layers?from=2026-01-01&to=2026-12-31&date=2026-06-10')).status).toBe(422)
  })
})

describe('ticking a task off', () => {
  it('earns points once, for the day it was done on, and opening it again gives them back', async () => {
    const person = await createPerson()
    const id = newId()
    await put(person, id, taskOf())

    const done = await put(person, id, taskOf({ doneDate: THURSDAY }))
    expect(done).toMatchObject({ item: { doneDate: THURSDAY }, xpGained: 5 })
    expect(done.item.doneAt).not.toBeNull()
    // The same request again, or a change of the title, earns nothing more and keeps the moment.
    const again = await put(person, id, taskOf({ doneDate: THURSDAY, title: 'Zadzwonić do dentystki' }))
    expect(again).toMatchObject({ item: { doneAt: done.item.doneAt }, xpGained: 0 })
    expect(await xpOf(person)).toBe(5)

    const opened = await put(person, id, taskOf())
    expect(opened).toMatchObject({ item: { doneDate: null, doneAt: null }, xpGained: 0 })
    expect(await xpOf(person)).toBe(0)
  })

  it('counts six tasks a day and no more', async () => {
    const person = await createPerson()
    const gained: number[] = []
    for (let n = 0; n < 7; n++) gained.push((await put(person, newId(), taskOf({ title: `rzecz ${n}`, doneDate: WEDNESDAY }))).xpGained)
    expect(gained).toEqual([5, 5, 5, 5, 5, 5, 0])
    expect(await xpOf(person)).toBe(30)
    // Another day counts on its own.
    expect((await put(person, newId(), taskOf({ doneDate: THURSDAY }))).xpGained).toBe(5)
  })

  it('keeps the points of a task that is removed after it was done', async () => {
    const person = await createPerson()
    const id = newId()
    await put(person, id, taskOf({ doneDate: WEDNESDAY }))
    await as(person).delete(`/api/v1/planner/items/${id}`)
    expect(await xpOf(person)).toBe(5)
  })

  it('keeps what was expected of an activity and how it was', async () => {
    const person = await createPerson()
    const id = newId()
    const expected = { expectPleasure: 3, expectMastery: 4, gotPleasure: null, gotMastery: null }
    expect((await put(person, id, taskOf({ title: 'Spacer nad rzeką', activity: expected }))).item.activity).toEqual(expected)
    const rated = { ...expected, gotPleasure: 7, gotMastery: 6 }
    expect((await put(person, id, taskOf({ title: 'Spacer nad rzeką', activity: rated, doneDate: WEDNESDAY }))).item.activity).toEqual(rated)
    expect((await list(person, WEDNESDAY, WEDNESDAY))[0]).toMatchObject({ activity: rated })
  })
})

describe('a repeating task', () => {
  const weekly = every('week', { weekdays: [3] })

  it('gets its next round when it is done, once', async () => {
    const person = await createPerson()
    const id = newId()
    await put(person, id, taskOf({ title: 'Podlać kwiaty', repeat: weekly, time: '18:00', energy: 'low' }))

    const done = await put(person, id, taskOf({ title: 'Podlać kwiaty', repeat: weekly, time: '18:00', energy: 'low', doneDate: WEDNESDAY }))
    expect(done.next).toMatchObject({ title: 'Podlać kwiaty', kind: 'task', date: '2026-06-17', time: '18:00', doneDate: null, seriesId: id, repeat: weekly })
    // The request sent again makes no second round.
    expect((await put(person, id, taskOf({ title: 'Podlać kwiaty', repeat: weekly, time: '18:00', energy: 'low', doneDate: WEDNESDAY }))).next).toBeNull()
    const open = (await list(person, WEDNESDAY, WEDNESDAY, true)).filter((item) => item.doneDate === null)
    expect(open.map((item) => item.date)).toEqual(['2026-06-17'])

    // The round after that belongs to the same task.
    const second = await put(person, done.next!.id, taskOf({ title: 'Podlać kwiaty', repeat: weekly, date: '2026-06-17', doneDate: '2026-06-17' }))
    expect(second.next).toMatchObject({ date: '2026-06-24', seriesId: id })
  })

  it('leaves no queue of missed rounds when it is done late', async () => {
    const person = await createPerson()
    const done = await put(person, newId(), taskOf({ date: MONDAY, repeat: every('day'), doneDate: THURSDAY }))
    expect(done.next).toMatchObject({ date: FRIDAY })
  })

  it('keeps counting from its first day when a round is moved', async () => {
    const person = await createPerson()
    const monthly = every('month')
    const first = await put(person, newId(), taskOf({ title: 'Czynsz', date: '2026-01-31', repeat: monthly, doneDate: '2026-01-31' }))
    expect(first.next).toMatchObject({ date: '2026-02-28' })

    // The February round is moved to 2 March and done then: the next one is 31 March, not 2 April or 28 March.
    await put(person, first.next!.id, taskOf({ title: 'Czynsz', date: '2026-03-02', repeat: monthly }))
    const second = await put(person, first.next!.id, taskOf({ title: 'Czynsz', date: '2026-03-02', repeat: monthly, doneDate: '2026-03-02' }))
    expect(second.next).toMatchObject({ date: '2026-03-31' })
  })

  it('starts counting anew when its rule is changed', async () => {
    const person = await createPerson()
    const id = newId()
    await put(person, id, taskOf({ date: MONDAY, repeat: every('week') }))
    // Now every three days, from Wednesday.
    const done = await put(person, id, taskOf({ date: WEDNESDAY, repeat: every('day', { interval: 3 }), doneDate: WEDNESDAY }))
    expect(done.next).toMatchObject({ date: '2026-06-13' })
  })

  it('ends with its rule', async () => {
    const person = await createPerson()
    const done = await put(person, newId(), taskOf({ repeat: every('day', { until: WEDNESDAY }), doneDate: WEDNESDAY }))
    expect(done.next).toBeNull()
  })

  it('loses its next round when it is opened again, unless that round was touched', async () => {
    const person = await createPerson()
    const id = newId()
    const done = await put(person, id, taskOf({ repeat: weekly, doneDate: WEDNESDAY }))
    const nextId = done.next!.id

    const opened = await put(person, id, taskOf({ repeat: weekly }))
    expect(opened.removedId).toBe(nextId)
    expect((await list(person, MONDAY, '2026-06-30', true)).map((item) => item.id)).toEqual([id])

    // Done again, the same round comes back.
    const redone = await put(person, id, taskOf({ repeat: weekly, doneDate: WEDNESDAY }))
    expect(redone.next).toMatchObject({ id: nextId, date: '2026-06-17', doneDate: null })
    // And once more opened and done: it is still one round.
    expect((await put(person, id, taskOf({ repeat: weekly }))).removedId).toBe(nextId)
    expect((await put(person, id, taskOf({ repeat: weekly, doneDate: WEDNESDAY }))).next).toMatchObject({ id: nextId })

    // A round the person changed stays theirs.
    await put(person, nextId, taskOf({ title: 'Zadzwonić do dentysty, tym razem naprawdę', date: '2026-06-17', repeat: weekly }))
    expect((await put(person, id, taskOf({ repeat: weekly }))).removedId).toBeNull()
    expect((await list(person, MONDAY, '2026-06-30', true)).map((item) => item.id).sort()).toEqual([id, nextId].sort())
  })

  it('asks again what to expect of an activity in the next round', async () => {
    const person = await createPerson()
    const rated = { expectPleasure: 2, expectMastery: 5, gotPleasure: 6, gotMastery: 6 }
    const done = await put(person, newId(), taskOf({ title: 'Basen', repeat: weekly, activity: rated, doneDate: WEDNESDAY }))
    expect(done.next!.activity).toEqual({ expectPleasure: null, expectMastery: null, gotPleasure: null, gotMastery: null })
  })

  it('has no further rounds once it is removed', async () => {
    const person = await createPerson()
    const id = newId()
    await put(person, id, taskOf({ repeat: weekly }))
    await as(person).delete(`/api/v1/planner/items/${id}`)
    expect(await list(person, MONDAY, '2026-08-31', true)).toEqual([])
  })
})

describe('what else is on the days', () => {
  const catalog = exerciseCatalog()
  const bench = catalog.exercises.find((entry) => entry.key === 'Barbell_Bench_Press_-_Medium_Grip')!
  const programExercise = () => ({ id: newId(), exerciseId: bench.id, supersetGroup: null, note: null, sets: 3, repMin: 6, repMax: 8, targetRir: 2, restSec: 120, progression: { type: 'double', incrementKg: 2.5 } })
  const workoutOn = (date: string) => ({
    rev: 1,
    date,
    name: 'Trening A',
    startedAt: `${date}T17:00:00Z`,
    finishedAt: `${date}T18:00:00Z`,
    programId: null,
    programDayId: null,
    bodyweightKg: null,
    note: null,
    exercises: [
      {
        id: newId(),
        exerciseId: bench.id,
        supersetGroup: null,
        note: null,
        prescription: null,
        sets: [{ id: newId(), type: 'working', weightKg: 60, reps: 8, rir: null, durationSec: null, completedAt: `${date}T17:10:00Z` }]
      }
    ]
  })
  const layers = async (who: Person, from: string, to: string, today: string) =>
    (await (await as(who).get(`/api/v1/planner/layers?from=${from}&to=${to}&date=${today}`)).json()) as {
      workouts: { date: string, name: string, done: boolean, workoutId: string | null }[]
      questionnaires: { date: string, questionnaire: string }[]
    }

  it('shows workouts done and, from today on, the days the active plan has a workout for', async () => {
    const person = await createPerson()
    const program = {
      name: 'Plan',
      note: null,
      active: true,
      templateKey: null,
      days: [
        { id: newId(), name: 'Góra', weekdays: [1, 4], exercises: [programExercise()] },
        { id: newId(), name: 'Dół', weekdays: [2, 5], exercises: [programExercise()] }
      ]
    }
    expect((await as(person).put(`/api/v1/programs/${newId()}`, program)).status).toBe(200)
    const mondayId = newId()
    const thursdayId = newId()
    expect((await as(person).put(`/api/v1/workouts/${mondayId}`, workoutOn(MONDAY))).status).toBe(200)
    expect((await as(person).put(`/api/v1/workouts/${thursdayId}`, workoutOn(THURSDAY))).status).toBe(200)

    // Seen on Wednesday: Monday's workout is done, Tuesday's was missed and is not held against anybody,
    // Thursday already has a workout done (logged ahead in this test), Friday is planned.
    expect((await layers(person, MONDAY, FRIDAY, WEDNESDAY)).workouts).toEqual([
      { date: MONDAY, name: 'Trening A', done: true, workoutId: mondayId },
      { date: THURSDAY, name: 'Trening A', done: true, workoutId: thursdayId },
      { date: FRIDAY, name: 'Dół', done: false, workoutId: null }
    ])
    // The week after is all plan.
    expect((await layers(person, '2026-06-15', '2026-06-21', WEDNESDAY)).workouts.map((workout) => [workout.date, workout.name])).toEqual([
      ['2026-06-15', 'Góra'],
      ['2026-06-16', 'Dół'],
      ['2026-06-18', 'Góra'],
      ['2026-06-19', 'Dół']
    ])
  })

  it('has no planned workouts when the days of the plan simply take turns', async () => {
    const person = await createPerson()
    const program = { name: 'Plan', note: null, active: true, templateKey: null, days: [{ id: newId(), name: 'A', weekdays: [], exercises: [programExercise()] }] }
    expect((await as(person).put(`/api/v1/programs/${newId()}`, program)).status).toBe(200)
    expect(await layers(person, MONDAY, FRIDAY, MONDAY)).toEqual({ workouts: [], questionnaires: [] })
  })

  it('puts a questionnaire on the day it comes round again, and on today once that day has passed', async () => {
    const person = await createPerson()
    expect((await as(person).put(`/api/v1/questionnaires/phq9/responses/${MONDAY}`, { answers: [1, 1, 1, 1, 1, 1, 1, 1, 0], difficulty: 1 })).status).toBe(200)

    // Answered on 8 June: worth answering again two weeks later.
    expect((await layers(person, '2026-06-15', '2026-06-30', '2026-06-15')).questionnaires).toEqual([{ date: '2026-06-22', questionnaire: 'phq9' }])
    expect((await layers(person, '2026-06-08', '2026-06-21', '2026-06-15')).questionnaires).toEqual([])
    // Seen in July, it waits on the day the person is looking from. The one never answered is not pushed.
    expect((await layers(person, '2026-07-01', '2026-07-10', '2026-07-03')).questionnaires).toEqual([{ date: '2026-07-03', questionnaire: 'phq9' }])
  })
})
