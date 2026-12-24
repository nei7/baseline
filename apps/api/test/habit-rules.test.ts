/**
 * Habits kept by rules: what the rest of the app records is counted for each day by the rule in
 * force on it, the answer is kept, and a day the person did not log reads as the rule counted it.
 */
import { DAY_S, HabitInputSchema, type HabitTry, type TodayHabit, addDays, newId, usualOf } from '@baseline/shared'
import { and, asc, eq } from 'drizzle-orm'
import { describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { activityEvents, codingDays, habitCounts, habitLogs, habitSchedules, habits, screenDays, trackers } from '../src/db/schema'
import { countDaysBeforeCounts } from '../src/habits/backfill'
import { saveHabit, settleAutoHabits } from '../src/habits/service'
import { getToday } from '../src/today/service'
import { exerciseCatalog } from '../src/training/catalog'
import { type Person, as, createPerson, nightOn, sendNights } from './helpers'

const SQUAT = exerciseCatalog().exercises.find((exercise) => exercise.key === 'Barbell_Squat')!.id

// A Wednesday that is surely in the past. The people live in Warsaw, two hours ahead of UTC in June.
const DAY = '2026-06-10'
const MONDAY = '2026-06-08'
const day = (by: number) => addDays(DAY, by)

/** A moment on the clock of the people. */
const clock = (date: string, time: string) => new Date(`${date}T${time}:00+02:00`)
/** Seconds since midnight. */
const at = (hour: number, minute = 0) => hour * 3600 + minute * 60

const read = async <T>(response: Response | Promise<Response>): Promise<T> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
  return (await answer.json()) as T
}

// ---- habits -------------------------------------------------------------------------------------

type Rule = { weekly: boolean, all: Record<string, unknown>[] }
const one = (condition: Record<string, unknown>): Rule => ({ weekly: false, all: [condition] })

const habitWith = (rule: Rule | null, extra: Record<string, unknown> = {}) => ({
  name: 'Nawyk',
  kind: 'boolean',
  area: 'mind',
  unit: null,
  target: null,
  minimalTarget: null,
  cue: null,
  minimalLabel: null,
  schedule: { type: 'daily' },
  templateId: null,
  rule,
  effectiveFrom: day(-7),
  ...extra
})

/** A habit with an amount, counted by one source. */
const amount = (kind: string, unit: string, target: number, minimalTarget: number | null = null) => ({ kind, unit, target, minimalTarget })

const ruled = async (person: Person, rule: Rule | null, extra: Record<string, unknown> = {}) => {
  const id = newId()
  await read(as(person).put(`/api/v1/habits/${id}`, habitWith(rule, extra)))
  return id
}

const found = (items: TodayHabit[], habitId: string) => items.find(({ habit }) => habit.id === habitId)!

/** The habit on a day that is over, as the first screen gets it. */
const itemOf = async (person: Person, habitId: string, date = DAY) => found((await read<{ habits: TodayHabit[] }>(as(person).get(`/api/v1/today?date=${date}`))).habits, habitId)

/** The same at a moment of the day itself: the route always asks at the moment it is called. */
const itemAt = async (person: Person, habitId: string, date: string, now: Date) => found((await getToday(person.id, date, now)).habits, habitId)

const historyOf = async (person: Person, habitId: string, from: string, to = DAY) =>
  (await read<{ logs: { date: string, status: string, auto: boolean }[] }>(as(person).get(`/api/v1/habits/${habitId}/history?from=${from}&to=${to}`))).logs.map(({ date, status, auto }) => `${date} ${status} ${auto ? 'rule' : 'hand'}`)

/** The days of habits that earned points, with the points. */
async function kept(person: Person): Promise<string[]> {
  const events = await db
    .select({ subject: activityEvents.subject, xp: activityEvents.xp })
    .from(activityEvents)
    .where(and(eq(activityEvents.userId, person.id), eq(activityEvents.type, 'habit_kept')))
  return events.map(({ subject, xp }) => `${subject.slice(subject.indexOf(':') + 1)} ${xp}`).sort()
}

const countsOf = (person: Person) => db.select().from(habitCounts).where(eq(habitCounts.userId, person.id)).orderBy(asc(habitCounts.habitId), asc(habitCounts.localDate))

// ---- what is recorded ---------------------------------------------------------------------------

/** A finished workout with a set done. `start` is on the clock of UTC: 17:00 is seven in the evening in Warsaw. */
const trained = async (person: Person, date: string, start = '17:00', minutes = 60) => {
  const id = newId()
  const startedAt = new Date(`${date}T${start}:00Z`)
  await read(
    as(person).put(`/api/v1/workouts/${id}`, {
      rev: 1,
      date,
      name: 'Trening',
      startedAt: startedAt.toISOString(),
      finishedAt: new Date(startedAt.getTime() + minutes * 60_000).toISOString(),
      programId: null,
      programDayId: null,
      bodyweightKg: null,
      note: null,
      exercises: [
        { id: newId(), exerciseId: SQUAT, supersetGroup: null, note: null, prescription: null, sets: [{ id: newId(), type: 'working', weightKg: 60, reps: 8, rir: null, durationSec: null, completedAt: startedAt.toISOString() }] }
      ]
    })
  )
  return id
}

const checkedIn = (person: Person, date: string, sleepHours: number | null) =>
  read(as(person).put(`/api/v1/checkins/${date}`, { mood: 3, energy: null, stress: null, sleepHours, sleepQuality: null, tags: [], note: null }))

const wrote = (person: Person, date: string, kind = 'free') => read(as(person).put(`/api/v1/journal/${newId()}`, { date, kind, title: null, body: 'Kilka słów', answers: {} }))

/** So many steps in a day, a third of them in each of the hours from ten, eleven and noon. */
const walked = (person: Person, date: string, steps: number) => {
  const third = Math.floor(steps / 3)
  const hours: Record<number, number> = { 10: third, 11: third, 12: steps - 2 * third }
  const tracker = { id: 'com.example.steps', name: 'Krokomierz' }
  return read(as(person).put('/api/v1/steps', { tracker, days: [{ date, steps: Array.from({ length: 24 }, (_, hour) => hours[hour] ?? null), wornMin: Array<null>(24).fill(null) }] }))
}

const ate = async (person: Person, date: string, kcal: number, proteinG: number) => {
  const id = newId()
  await read(as(person).put(`/api/v1/diary/${id}`, { kind: 'quick', date, meal: 'lunch', name: 'Obiad', kcal, proteinG, fatG: null, carbsG: null }))
  return id
}

const targets = (person: Person, effectiveFrom: string, kcal = 2000) => read(as(person).put('/api/v1/nutrition/targets', { kcal, proteinG: 100, fatG: 70, carbsG: 240, fiberG: 30, method: null, effectiveFrom }))

/** What the routes of the phone and of WakaTime do once they have written a day. They are another module's: here the rows go in by hand. */
const settle = (person: Person, date: string, now?: Date) => db.transaction((tx) => settleAutoHabits(person.id, date, tx, now))

const PHONE = 'baseline.phone.test'
const byHour = (of: Record<number, number>) => Array.from({ length: 24 }, (_, hour) => of[hour] ?? 0)

interface Phone {
  /** How far into the day the phone was read. */
  until?: number
  /** When it was unlocked: [seconds since midnight, seconds]. */
  sessions?: [number, number][]
  unlocks?: Record<number, number>
  /** Seconds in an app, by hour. */
  apps?: Record<string, Record<number, number>>
}

/** The phone of a day, read so far. */
async function phoneOn(person: Person, date: string, { until = DAY_S, sessions = [], unlocks = {}, apps = {} }: Phone = {}, now?: Date) {
  await db.insert(trackers).values({ userId: person.id, id: PHONE, name: 'Telefon' }).onConflictDoNothing()
  const row = {
    until,
    totalS: sessions.reduce((sum, [, seconds]) => sum + seconds, 0),
    unlocks: byHour(unlocks),
    sessions,
    apps: Object.entries(apps).map(([id, hours]) => ({ id, name: id, seconds: byHour(hours) }))
  }
  await db
    .insert(screenDays)
    .values({ userId: person.id, localDate: date, trackerId: PHONE, ...row })
    .onConflictDoUpdate({ target: [screenDays.userId, screenDays.localDate, screenDays.trackerId], set: row })
  await settle(person, date, now)
}

interface Coding {
  until?: number
  /** When it was: [seconds since midnight, seconds, project]. null: only the totals of the day are known. */
  spans?: [number, number, string][] | null
  /** The totals, for a day without hours. */
  projects?: Record<string, number>
}

/** The coding of a day, as WakaTime reported it. */
async function codedOn(person: Person, date: string, { until = DAY_S, spans = [], projects }: Coding = {}) {
  const totals = new Map(Object.entries(projects ?? {}))
  for (const [, seconds, project] of spans ?? []) totals.set(project, (totals.get(project) ?? 0) + seconds)
  const row = {
    until,
    totalS: [...totals.values()].reduce((sum, seconds) => sum + seconds, 0),
    spans,
    projects: [...totals].map(([name, seconds]) => ({ name, seconds })),
    languages: [],
    editors: [],
    categories: []
  }
  await db
    .insert(codingDays)
    .values({ userId: person.id, localDate: date, ...row })
    .onConflictDoUpdate({ target: [codingDays.userId, codingDays.localDate], set: row })
  await settle(person, date)
}

// ---- the sources --------------------------------------------------------------------------------

describe('what a rule can count', () => {
  it('counts workouts, also only those that began between two hours, and their minutes', async () => {
    const person = await createPerson()
    const mornings = await ruled(person, one({ of: 'workouts', from: 5, to: 12, least: 1 }), { area: 'strength' })
    const minutes = await ruled(person, one({ of: 'workout_minutes' }), { area: 'strength', ...amount('duration', 'min', 60, 20) })
    expect(await itemOf(person, mornings)).toMatchObject({ log: null, counted: { value: 0, final: true, parts: [{ value: 0, final: true }] } })

    // Ten minutes at seven in the evening: not a morning, and a little of the hour.
    await trained(person, DAY, '17:00', 10)
    expect(await itemOf(person, mornings)).toMatchObject({ log: null, counted: { value: 0 } })
    expect(await itemOf(person, minutes)).toMatchObject({ log: { status: 'partial', value: 10, auto: true }, counted: { value: 10, final: true } })
    expect(await kept(person)).toEqual([])

    // Forty more at eight in the morning: the morning is kept, and the smaller version of the hour.
    await trained(person, DAY, '06:00', 40)
    expect(await itemOf(person, mornings)).toMatchObject({ log: { status: 'done', value: null, auto: true }, counted: { value: 1, final: true } })
    expect(await itemOf(person, minutes)).toMatchObject({ log: { status: 'minimal', value: 50, auto: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`, `${DAY} 10`])

    // One that begins at noon is no longer in the morning. With it the hour is full.
    await trained(person, DAY, '10:00', 15)
    expect(await itemOf(person, mornings)).toMatchObject({ counted: { value: 1 } })
    expect(await itemOf(person, minutes)).toMatchObject({ log: { status: 'done', value: 65, auto: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`, `${DAY} 10`])
  })

  it('counts the hours of sleep, of the check-in first and of the night after it', async () => {
    const person = await createPerson()
    const habit = await ruled(person, one({ of: 'sleep_hours' }), amount('quantity', 'h', 8, 6))
    // Nobody said anything of the night: nothing to go by, and no number.
    expect(await itemOf(person, habit)).toMatchObject({ log: null, counted: null })

    await sendNights(person, [nightOn(DAY, { asleepMin: 300 })])
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'partial', value: 5, auto: true }, counted: { value: 5, final: true } })
    await checkedIn(person, DAY, 7)
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'minimal', value: 7, auto: true } })
    await checkedIn(person, DAY, 8.5)
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'done', value: 8.5, auto: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`])
  })

  it('counts journal entries, all of them or those of some kinds', async () => {
    const person = await createPerson()
    const twice = await ruled(person, one({ of: 'journal', least: 2 }))
    const grateful = await ruled(person, one({ of: 'journal', only: ['three_good_things'], least: 1 }))

    await wrote(person, DAY)
    expect(await itemOf(person, twice)).toMatchObject({ log: null, counted: { value: 1 } })
    expect(await itemOf(person, grateful)).toMatchObject({ log: null, counted: { value: 0 } })
    await wrote(person, DAY, 'three_good_things')
    expect(await itemOf(person, twice)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 2 } })
    expect(await itemOf(person, grateful)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 1 } })
  })

  it('counts steps, hour by hour, as soon as they are sent', async () => {
    const person = await createPerson()
    const steps = await ruled(person, one({ of: 'steps' }), amount('quantity', 'kroków', 8000, 4000))
    const beforeNoon = await ruled(person, one({ of: 'steps', from: 6, to: 12, least: 3000 }))
    expect(await itemOf(person, steps)).toMatchObject({ log: null, counted: null })

    await walked(person, DAY, 3000)
    expect(await itemOf(person, steps)).toMatchObject({ log: { status: 'partial', value: 3000, auto: true } })
    // A third of them were walked after noon.
    expect(await itemOf(person, beforeNoon)).toMatchObject({ log: null, counted: { value: 2000 } })
    expect(await kept(person)).toEqual([])

    await walked(person, DAY, 6000)
    expect(await itemOf(person, steps)).toMatchObject({ log: { status: 'minimal', value: 6000, auto: true } })
    expect(await itemOf(person, beforeNoon)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 4000 } })
    await walked(person, DAY, 9000)
    expect(await itemOf(person, steps)).toMatchObject({ log: { status: 'done', value: 9000, auto: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`, `${DAY} 10`])
  })

  it('counts the phone: all of it, some apps, between hours, and how often it was unlocked', async () => {
    const person = await createPerson()
    const social = await ruled(person, one({ of: 'screen_minutes', only: ['com.instagram.android'], most: 20 }))
    const atWork = await ruled(person, one({ of: 'screen_minutes', from: 9, to: 17, most: 30 }))
    const unlocks = await ruled(person, one({ of: 'unlocks', most: 50 }))
    const read = { sessions: [[at(10), 600], [at(17, 30), 1200]] as [number, number][], unlocks: { 10: 20, 17: 25 }, apps: { 'com.instagram.android': { 10: 300, 17: 600 }, 'org.mozilla.firefox': { 10: 300, 17: 600 } } }

    // Read at six in the evening. The hours of work are over, so they can be said to be kept; the day is not.
    await phoneOn(person, DAY, { ...read, until: at(18) })
    expect(await itemOf(person, atWork)).toMatchObject({ log: { status: 'done', value: null, auto: true }, counted: { value: 10, final: true } })
    expect(await itemOf(person, social)).toMatchObject({ log: null, counted: { value: 15, final: false } })
    expect(await itemOf(person, unlocks)).toMatchObject({ log: null, counted: { value: 45, final: false } })

    await phoneOn(person, DAY, read)
    expect(await itemOf(person, social)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 15, final: true } })
    expect(await itemOf(person, unlocks)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 45, final: true } })
  })

  it('counts coding: before noon, in one project, and what the phone did not break into', async () => {
    const person = await createPerson()
    const beforeNoon = await ruled(person, one({ of: 'coding_minutes', from: 6, to: 12, least: 60 }))
    const onBaseline = await ruled(person, one({ of: 'coding_minutes', only: ['baseline'], least: 90 }))
    const focus = await ruled(person, one({ of: 'focus_minutes', least: 50 }))

    await codedOn(person, DAY, { spans: [[at(9), 3600, 'baseline'], [at(11), 1800, 'dotfiles'], [at(14), 2400, 'baseline']] })
    expect(await itemOf(person, beforeNoon)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 90, final: true } })
    expect(await itemOf(person, onBaseline)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 100, final: true } })
    // Focus needs the phone as well: without a reading of it nobody knows what it broke into.
    expect(await itemOf(person, focus)).toMatchObject({ log: null, counted: null })

    // Five minutes of the phone at half past nine cut the first hour in two; a glance of twenty seconds cuts nothing.
    await phoneOn(person, DAY, { sessions: [[at(9, 30), 300], [at(14, 10), 20]] })
    expect(await itemOf(person, focus)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 125, final: true } })

    // A day of which only the totals are known has no hours: a project can be counted, a morning cannot.
    await codedOn(person, day(1), { spans: null, projects: { baseline: 6000 } })
    expect(await itemOf(person, onBaseline, day(1))).toMatchObject({ log: { status: 'done' }, counted: { value: 100 } })
    expect(await itemOf(person, beforeNoon, day(1))).toMatchObject({ log: null, counted: null })
  })

  it('counts the food diary: protein, whether anything is in it, and energy within the target', async () => {
    const person = await createPerson()
    const protein = await ruled(person, one({ of: 'protein' }), { area: 'nutrition', ...amount('quantity', 'g', 100, 60) })
    const logged = await ruled(person, one({ of: 'food_logged', least: 1 }), { area: 'nutrition' })
    const energy = await ruled(person, one({ of: 'energy_on_target', least: 1 }), { area: 'nutrition' })
    expect(await itemOf(person, protein)).toMatchObject({ log: null, counted: null })
    expect(await itemOf(person, logged)).toMatchObject({ log: null, counted: { value: 0 } })
    // Without a target there is nothing for the energy to be within.
    expect(await itemOf(person, energy)).toMatchObject({ log: null, counted: null })

    const lunch = await ate(person, DAY, 900, 40)
    expect(await itemOf(person, protein)).toMatchObject({ log: { status: 'partial', value: 40, auto: true } })
    expect(await itemOf(person, logged)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 1 } })
    await ate(person, DAY, 1000, 70)
    expect(await itemOf(person, protein)).toMatchObject({ log: { status: 'done', value: 110, auto: true } })

    // The target arrives after the meals: the days lived under it are counted again.
    await targets(person, DAY, 2000)
    expect(await itemOf(person, energy)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 1, final: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`, `${DAY} 10`, `${DAY} 10`])

    // Without the lunch the day is below the band, which is not within it, and the protein is short again.
    await read(as(person).delete(`/api/v1/diary/${lunch}`))
    expect(await itemOf(person, energy)).toMatchObject({ log: null, counted: { value: 0 } })
    expect(await itemOf(person, protein)).toMatchObject({ log: { status: 'minimal', value: 70, auto: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`, `${DAY} 10`])
  })

  it('counts a day again without a tracker that is removed', async () => {
    const person = await createPerson()
    const steps = await ruled(person, one({ of: 'steps', least: 8000 }))
    const phone = await ruled(person, one({ of: 'screen_minutes', most: 120 }))
    await walked(person, DAY, 9000)
    await phoneOn(person, DAY, { sessions: [[at(8), 1800]] })
    expect([await historyOf(person, steps, DAY), await historyOf(person, phone, DAY)]).toEqual([[`${DAY} done rule`], [`${DAY} done rule`]])
    expect(await kept(person)).toEqual([`${DAY} 10`, `${DAY} 10`])

    // What a tracker counted goes with it, and so does what was said of the day because of it.
    await read(as(person).delete('/api/v1/trackers/com.example.steps'))
    expect([await historyOf(person, steps, DAY), await historyOf(person, phone, DAY)]).toEqual([[], [`${DAY} done rule`]])
    await read(as(person).delete(`/api/v1/trackers/${PHONE}`))
    expect(await historyOf(person, phone, DAY)).toEqual([])
    expect((await countsOf(person)).filter(({ localDate }) => localDate === DAY)).toEqual([])
    expect(await kept(person)).toEqual([])
  })
})

// ---- hours over midnight, and next to sleep -----------------------------------------------------

describe('a rule that reaches into the day before', () => {
  it('counts hours over midnight for the day they end in', async () => {
    const person = await createPerson()
    const night = await ruled(person, one({ of: 'screen_minutes', from: 22, to: 6, most: 30 }))

    // The morning alone says nothing: the evening before is part of what is asked about.
    await phoneOn(person, DAY, { until: at(12), sessions: [[at(5), 900]] })
    expect(await itemOf(person, night)).toMatchObject({ log: null, counted: null })

    // The evening before arrives, and the day it ends in is counted with it: ten minutes of the
    // twenty that began at 21:50, five at eleven, and the quarter of an hour at five in the morning.
    await phoneOn(person, day(-1), { sessions: [[at(21, 50), 1200], [at(23), 300]] })
    expect(await itemOf(person, night)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 30, final: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`])
    // The evening is not the night of the day it lies in: that one began an evening nobody read.
    expect(await itemOf(person, night, day(-1))).toMatchObject({ log: null, counted: null })

    // A minute more in the evening, and the night is past its limit.
    await phoneOn(person, day(-1), { sessions: [[at(21, 50), 1200], [at(23), 360]] })
    expect(await itemOf(person, night)).toMatchObject({ log: { status: 'missed', auto: true }, counted: { value: 31, final: true } })
    expect(await kept(person)).toEqual([])
  })

  it('counts the phone in the minutes before sleep and after waking', async () => {
    const person = await createPerson()
    const quiet = await ruled(person, one({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 5 }))
    const slow = await ruled(person, one({ of: 'screen_minutes', near: 'waking', within: 30, most: 10 }))

    // Three minutes of the phone at 22:40. Without a night nobody knows which hour is the one before sleep.
    await phoneOn(person, day(-1), { sessions: [[at(22, 40), 180]] })
    expect(await itemOf(person, quiet)).toMatchObject({ log: null, counted: null })

    // Asleep from 23:30 to 7:30: the hour before sleep lies in the evening before.
    await sendNights(person, [nightOn(DAY)])
    expect(await itemOf(person, quiet)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 3, final: true } })
    // The half hour after waking is of the day itself, which the phone was not read on yet.
    expect(await itemOf(person, slow)).toMatchObject({ log: null, counted: null })
    await phoneOn(person, DAY, { until: at(9), sessions: [[at(7, 40), 240], [at(8, 30), 900]] })
    expect(await itemOf(person, slow)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 4, final: true } })

    // Ten more minutes at 23:10 of the evening before: the day after it is counted again.
    await phoneOn(person, day(-1), { sessions: [[at(22, 40), 180], [at(23, 10), 600]] })
    expect(await itemOf(person, quiet)).toMatchObject({ log: { status: 'missed', auto: true }, counted: { value: 13 } })
    expect(await kept(person)).toEqual([`${DAY} 10`])
  })
})

// ---- weeks --------------------------------------------------------------------------------------

describe('a rule over a week', () => {
  const [monday, tuesday, wednesday, thursday, friday, saturday, sunday] = [0, 1, 2, 3, 4, 5, 6].map((by) => addDays(MONDAY, by)) as [string, string, string, string, string, string, string]
  const weekly = { schedule: { type: 'timesPerWeek', times: 1 } }

  it('gives the log to the one day its sum got there', async () => {
    const person = await createPerson()
    const habit = await ruled(person, { weekly: true, all: [{ of: 'workouts', least: 3 }] }, { ...weekly, area: 'strength' })

    await trained(person, monday)
    const second = await trained(person, tuesday)
    expect(await itemOf(person, habit, tuesday)).toMatchObject({ log: null, counted: { value: 2, final: false } })
    await trained(person, thursday)
    expect(await itemOf(person, habit, thursday)).toMatchObject({ log: { status: 'done', value: null, auto: true }, counted: { value: 3, final: false } })
    // The days after it would only say the same again.
    expect(await itemOf(person, habit, friday)).toMatchObject({ log: null, counted: { value: 3, final: false } })
    await trained(person, saturday)
    expect(await itemOf(person, habit, saturday)).toMatchObject({ log: null, counted: { value: 4 } })
    expect(await kept(person)).toEqual([`${thursday} 10`])

    // Without the workout of Tuesday the week got there two days later, and its points went with it.
    await read(as(person).delete(`/api/v1/workouts/${second}`))
    expect(await itemOf(person, habit, thursday)).toMatchObject({ log: null, counted: { value: 2 } })
    expect(await itemOf(person, habit, saturday)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 3 } })
    expect(await kept(person)).toEqual([`${saturday} 10`])
    // With its Sunday the week is whole.
    expect(await itemOf(person, habit, sunday)).toMatchObject({ log: null, counted: { value: 3, final: true } })
    expect(await historyOf(person, habit, monday, sunday)).toEqual([`${saturday} done rule`])
  })

  it('counts what the week holds from its Monday, also before the habit began', async () => {
    const person = await createPerson()
    await trained(person, monday)
    await trained(person, tuesday)
    const habit = await ruled(person, { weekly: true, all: [{ of: 'workouts', least: 3 }] }, { ...weekly, area: 'strength', effectiveFrom: wednesday })
    expect(await itemOf(person, habit, wednesday)).toMatchObject({ log: null, counted: { value: 2 } })
    await trained(person, friday)
    expect(await historyOf(person, habit, monday, sunday)).toEqual([`${friday} done rule`])
  })

  it('says "at most" of a week on its Sunday, and "past it" on the day it happened', async () => {
    const person = await createPerson()
    const habit = await ruled(person, { weekly: true, all: [{ of: 'screen_minutes', most: 300 }] }, weekly)
    const minutes = (count: number): Phone => ({ sessions: [[at(8), count * 60]] })

    // A week of forty minutes a day: kept once all seven days are read to their end.
    for (const date of [monday, tuesday, wednesday, thursday, friday, saturday]) await phoneOn(person, date, minutes(40))
    await phoneOn(person, sunday, { ...minutes(40), until: at(20) })
    expect(await itemOf(person, habit, sunday)).toMatchObject({ log: null, counted: { value: 280, final: false } })
    await phoneOn(person, sunday, minutes(40))
    expect(await historyOf(person, habit, monday, sunday)).toEqual([`${sunday} done rule`])
    expect(await kept(person)).toEqual([`${sunday} 10`])

    // The week after it: past the limit on its Tuesday, which is said once and at once.
    const [next, after, third] = [7, 8, 9].map((by) => addDays(MONDAY, by)) as [string, string, string]
    await phoneOn(person, next, minutes(200))
    await phoneOn(person, after, { ...minutes(150), until: at(12) })
    await phoneOn(person, third, minutes(10))
    expect(await itemOf(person, habit, after)).toMatchObject({ log: { status: 'missed', auto: true }, counted: { value: 350 } })
    expect(await itemOf(person, habit, third)).toMatchObject({ log: null, counted: { value: 360 } })
    expect(await kept(person)).toEqual([`${sunday} 10`])
  })
})

// ---- what follows a day that is written ---------------------------------------------------------

describe('a day that is written', () => {
  /** Days as the phone itself sends them, through its own route, which settles each day it changed and no other. */
  const phoneSent = (person: Person, ...days: { date: string, until?: number, sessions?: [number, number][] }[]) =>
    read(
      as(person).put('/api/v1/screen', {
        tracker: { id: PHONE, name: 'Telefon' },
        days: days.map(({ date, until = DAY_S, sessions = [] }) => ({ date, until, unlocks: byHour({}), sessions: sessions.map(([from, seconds]) => ({ at: from, seconds })), apps: [] }))
      })
    )

  /** What the rule of a habit counted between two days, read past the first screen: reading that one counts days as well. */
  const counted = async (person: Person, habitId: string, from: string, to: string) =>
    (await countsOf(person)).filter((row) => row.habitId === habitId && row.localDate >= from && row.localDate <= to).map(({ localDate, value, status }) => `${localDate} ${value} ${status}`)

  it('settles the day after it for a rule that reaches back, before anybody reads that day', async () => {
    const person = await createPerson()
    const night = await ruled(person, one({ of: 'screen_minutes', from: 22, to: 6, most: 30 }))
    const quiet = await ruled(person, one({ of: 'screen_minutes', near: 'bedtime', within: 60, most: 5 }))
    // Asleep from 23:30 to 7:30.
    await sendNights(person, [nightOn(DAY)])

    // The phone sends the morning first, and the evening before it afterwards.
    await phoneSent(person, { date: DAY, until: at(12), sessions: [[at(5), 900]] })
    expect(await kept(person)).toEqual([])
    await phoneSent(person, { date: day(-1), sessions: [[at(22, 40), 180]] })
    // Only the evening was written, and the day it ends in was counted with it.
    expect(await counted(person, night, day(-1), day(1))).toEqual([`${DAY} 18 done`])
    expect(await counted(person, quiet, day(-1), day(1))).toEqual([`${DAY} 3 done`])
    expect(await kept(person)).toEqual([`${DAY} 10`, `${DAY} 10`])

    // Forgotten, the evening takes with it what it kept on the day after.
    await read(as(person).delete('/api/v1/screen'))
    expect([await counted(person, night, day(-1), day(1)), await counted(person, quiet, day(-1), day(1))]).toEqual([[], []])
    expect(await kept(person)).toEqual([])
  })

  it('settles the days that follow it in the week for a rule over a week', async () => {
    const person = await createPerson()
    const week = [0, 1, 2, 3, 4, 5, 6].map((by) => addDays(MONDAY, by)) as [string, string, string, string, string, string, string]
    const [monday, tuesday, wednesday, thursday, friday, saturday, sunday] = week
    const habit = await ruled(person, { weekly: true, all: [{ of: 'screen_minutes', most: 300 }] }, { schedule: { type: 'timesPerWeek', times: 1 } })
    const minutes = (date: string, count: number) => ({ date, sessions: [[at(8), count * 60]] as [number, number][] })

    // The whole week at once, forty minutes a day: kept on its Sunday.
    await phoneSent(person, ...week.map((date) => minutes(date, 40)))
    expect(await counted(person, habit, monday, sunday)).toEqual([
      `${monday} 40 null`,
      `${tuesday} 80 null`,
      `${wednesday} 120 null`,
      `${thursday} 160 null`,
      `${friday} 200 null`,
      `${saturday} 240 null`,
      `${sunday} 280 done`
    ])
    expect(await kept(person)).toEqual([`${sunday} 10`])

    // Tuesday is read again with more in it. Only that day is written, and every day after it in
    // the week is counted again: the week went past its limit on Thursday.
    await phoneSent(person, minutes(tuesday, 200))
    expect(await counted(person, habit, monday, sunday)).toEqual([
      `${monday} 40 null`,
      `${tuesday} 240 null`,
      `${wednesday} 280 null`,
      `${thursday} 320 missed`,
      `${friday} 360 null`,
      `${saturday} 400 null`,
      `${sunday} 440 null`
    ])
    expect(await kept(person)).toEqual([])
  })
})

// ---- several conditions, limits, the clock ------------------------------------------------------

describe('what a rule says of a day', () => {
  it('needs every condition to hold', async () => {
    const person = await createPerson()
    const habit = await ruled(person, { weekly: false, all: [{ of: 'workouts', least: 1 }, { of: 'journal', least: 1 }, { of: 'screen_minutes', most: 60 }] })

    await trained(person, DAY)
    // The number of the habit is that of its one condition; with three there is none.
    expect(await itemOf(person, habit)).toMatchObject({ log: null, counted: { value: null, final: false, parts: [{ value: 1, final: true }, { value: 0, final: true }, { value: null, final: false }] } })
    await wrote(person, DAY)
    expect(await itemOf(person, habit)).toMatchObject({ log: null, counted: { parts: [{ value: 1 }, { value: 1 }, { value: null }] } })
    await phoneOn(person, DAY, { sessions: [[at(8), 1800]] })
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'done', value: null, auto: true }, counted: { value: null, final: true, parts: [{ value: 1 }, { value: 1 }, { value: 30 }] } })
    expect(await kept(person)).toEqual([`${DAY} 10`])

    // One of them past its limit, and the day is missed whatever the others say.
    await phoneOn(person, DAY, { sessions: [[at(8), 3660]] })
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'missed', auto: true } })
    expect(await kept(person)).toEqual([])
  })

  it('says "at most" only of a reading that goes to the end, and "past it" at once', async () => {
    const person = await createPerson()
    const habit = await ruled(person, one({ of: 'screen_minutes', most: 120 }))
    // The phone was not read: nothing recorded is not zero.
    expect(await itemOf(person, habit)).toMatchObject({ log: null, counted: null })

    // Half an hour by noon: a number, and nothing to say of the day yet.
    const noon = clock(DAY, '12:00')
    await phoneOn(person, DAY, { until: at(12), sessions: [[at(8), 1800]] }, noon)
    expect(await itemAt(person, habit, DAY, noon)).toMatchObject({ log: null, counted: { value: 30, final: false, parts: [{ value: 30, final: false }] } })
    expect(await kept(person)).toEqual([])

    // Read to its end, an hour and a half: kept.
    await phoneOn(person, DAY, { sessions: [[at(8), 1800], [at(20), 3600]] })
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'done', value: null, auto: true }, counted: { value: 90, final: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`])

    // Read again with more in it: a plain "missed", and the points go.
    await phoneOn(person, DAY, { sessions: [[at(8), 1800], [at(20), 6000]] })
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'missed', value: null, auto: true }, counted: { value: 130, final: true } })
    expect(await kept(person)).toEqual([])

    // Past the limit before the day is over: it cannot come back, so it is said at once.
    const next = clock(day(1), '12:00')
    await phoneOn(person, day(1), { until: at(12), sessions: [[at(6), 7500]] }, next)
    expect(await itemAt(person, habit, day(1), next)).toMatchObject({ log: { status: 'missed', auto: true }, counted: { value: 125, final: false } })
  })

  it('keeps a habit with a limit the same way, with its number', async () => {
    const person = await createPerson()
    const habit = await ruled(person, one({ of: 'screen_minutes' }), amount('limit', 'min', 120))

    const noon = clock(DAY, '12:00')
    await phoneOn(person, DAY, { until: at(12), sessions: [[at(8), 1800]] }, noon)
    expect(await itemAt(person, habit, DAY, noon)).toMatchObject({ log: null, counted: { value: 30, final: false } })
    await phoneOn(person, DAY, { sessions: [[at(8), 1800], [at(20), 3600]] })
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'done', value: 90, auto: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`])
    await phoneOn(person, DAY, { sessions: [[at(8), 1800], [at(20), 6000]] })
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'missed', value: 130, auto: true } })
    expect(await kept(person)).toEqual([])
  })

  it('is asked again when the day is read, because the clock moves too', async () => {
    const person = await createPerson()
    const habit = await ruled(person, one({ of: 'energy_on_target', least: 1 }), { area: 'nutrition' })
    await targets(person, day(-7), 2000)
    await ate(person, DAY, 1900, 80)

    // In the evening of the day itself the energy can still change: nothing is said of it.
    expect(await itemAt(person, habit, DAY, clock(DAY, '20:00'))).toMatchObject({ log: null, counted: null })
    expect(await kept(person)).toEqual([])

    // Nothing is written over night. The morning after, reading that day counts the days before it.
    const morning = clock(day(1), '08:00')
    expect(await itemAt(person, habit, day(1), morning)).toMatchObject({ log: null, counted: null })
    expect(await kept(person)).toEqual([`${DAY} 10`])
    expect(await itemAt(person, habit, DAY, morning)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 1, final: true } })
  })

  it('writes nothing when nothing changed', async () => {
    const person = await createPerson()
    const habit = await ruled(person, one({ of: 'workouts', least: 1 }), { effectiveFrom: day(-1) })
    await trained(person, DAY)
    const before = await countsOf(person)
    expect(before.filter(({ localDate }) => localDate <= DAY)).toMatchObject([{ localDate: day(-1), status: null, value: 0 }, { localDate: DAY, status: 'done', value: 1, parts: [{ value: 1, final: true }] }])

    await settle(person, DAY)
    await itemOf(person, habit)
    expect(await countsOf(person)).toEqual(before)
    expect(await kept(person)).toEqual([`${DAY} 10`])
  })
})

// ---- by hand ------------------------------------------------------------------------------------

describe('a log by hand', () => {
  it('has the last word, and gives the day back to the rule when it is cleared', async () => {
    const person = await createPerson()
    const habit = await ruled(person, one({ of: 'steps' }), amount('quantity', 'kroków', 8000, 4000))
    await walked(person, DAY, 9000)
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'done', value: 9000, auto: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`])

    // The person says otherwise. The log is theirs, and what the rule counted stays beside it.
    await read(as(person).put(`/api/v1/habits/${habit}/logs/${DAY}`, { value: 1000 }))
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'partial', value: 1000, auto: false }, counted: { value: 9000 } })
    expect(await kept(person)).toEqual([])

    // What is recorded afterwards is counted, and changes neither the log nor the points.
    await walked(person, DAY, 12_000)
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'partial', value: 1000, auto: false }, counted: { value: 12_000 } })
    expect(await kept(person)).toEqual([])

    await read(as(person).delete(`/api/v1/habits/${habit}/logs/${DAY}`))
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'done', value: 12_000, auto: true } })
    expect(await kept(person)).toEqual([`${DAY} 10`])
  })

  it('on a day before the first one makes the days since then days of the habit', async () => {
    const person = await createPerson()
    const habit = await ruled(person, one({ of: 'workouts', least: 1 }), { area: 'strength', effectiveFrom: DAY })
    await trained(person, day(-2))
    // Before its first day the habit was not there to be kept.
    expect(await historyOf(person, habit, day(-7))).toEqual([])

    await read(as(person).put(`/api/v1/habits/${habit}/logs/${day(-3)}`, { status: 'done' }))
    expect(await historyOf(person, habit, day(-7))).toEqual([`${day(-3)} done hand`, `${day(-2)} done rule`])
    expect(await kept(person)).toEqual([`${day(-3)} 10`, `${day(-2)} 10`])
  })
})

// ---- saving -------------------------------------------------------------------------------------

describe('saving a habit', () => {
  const workout = one({ of: 'workouts', least: 1 })

  it('counts from the day the change applies to, and a rule that goes takes its counts and points from then on', async () => {
    const person = await createPerson()
    await trained(person, day(-1))
    await trained(person, DAY)
    // A workout done before the habit was there keeps it from the day it began.
    const habit = await ruled(person, workout, { area: 'strength', effectiveFrom: day(-1) })
    expect(await kept(person)).toEqual([`${day(-1)} 10`, `${DAY} 10`])

    await read(as(person).put(`/api/v1/habits/${habit}`, habitWith(null, { area: 'strength', effectiveFrom: DAY })))
    expect(await itemOf(person, habit)).toMatchObject({ habit: { rule: null, auto: null }, log: null, counted: null })
    // The day before was lived under the rule, and stays what it was.
    expect(await itemOf(person, habit, day(-1))).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 1 } })
    expect(await kept(person)).toEqual([`${day(-1)} 10`])
    expect((await countsOf(person)).map(({ localDate }) => localDate)).toEqual([day(-1)])

    await read(as(person).put(`/api/v1/habits/${habit}`, habitWith(workout, { area: 'strength', effectiveFrom: DAY })))
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'done', auto: true } })
    expect(await kept(person)).toEqual([`${day(-1)} 10`, `${DAY} 10`])
  })

  it('counts the days by the target they were lived under', async () => {
    const person = await createPerson()
    const steps = { ...amount('quantity', 'kroków', 8000, 4000), effectiveFrom: day(-1) }
    const habit = await ruled(person, one({ of: 'steps' }), steps)
    await walked(person, day(-1), 6000)
    await walked(person, DAY, 6000)
    expect(await historyOf(person, habit, day(-1))).toEqual([`${day(-1)} minimal rule`, `${DAY} minimal rule`])

    // From today 5000 is enough: yesterday keeps the log it had.
    await read(as(person).put(`/api/v1/habits/${habit}`, habitWith(one({ of: 'steps' }), { ...steps, target: 5000, effectiveFrom: DAY })))
    expect(await historyOf(person, habit, day(-1))).toEqual([`${day(-1)} minimal rule`, `${DAY} done rule`])
  })

  it('does not count a habit in the archive, and counts the days it was away when it comes back', async () => {
    const person = await createPerson()
    const habit = newId()
    // Saved on the mornings of the days themselves, as an app does it.
    const save = (date: string, extra: Record<string, unknown> = {}) => saveHabit(person.id, habit, HabitInputSchema.parse(habitWith(workout, { area: 'strength', effectiveFrom: date, ...extra })), clock(date, '10:00'))

    await save(day(-3))
    await save(day(-2), { archived: true })
    await trained(person, day(-1))
    // Changed while it is there, it is still not counted.
    await save(day(-1), { archived: true, name: 'Trening siłowy' })
    expect(await countsOf(person)).toMatchObject([{ localDate: day(-3), value: 0 }, { localDate: day(-2), value: 0 }])
    expect(await kept(person)).toEqual([])

    await save(DAY)
    expect(await countsOf(person)).toMatchObject([{ localDate: day(-3) }, { localDate: day(-2) }, { localDate: day(-1), status: 'done', value: 1 }, { localDate: DAY, status: null, value: 0, final: false }])
    expect(await historyOf(person, habit, day(-3))).toEqual([`${day(-1)} done rule`])
    expect(await kept(person)).toEqual([`${day(-1)} 10`])
  })
})

// ---- an app from before rules -------------------------------------------------------------------

describe('an app from before rules', () => {
  // It knows `auto` and has never heard of `rule`.
  const { rule: _rule, ...old } = habitWith(null, { area: 'strength', effectiveFrom: DAY })
  const save = (person: Person, id: string, body: Record<string, unknown>) => read<{ name: string, auto: unknown, rule: unknown }>(as(person).put(`/api/v1/habits/${id}`, body))

  it('says what keeps a habit with `auto`, and can switch it off', async () => {
    const person = await createPerson()
    const habit = newId()
    expect(await save(person, habit, { ...old, auto: { type: 'workout' } })).toMatchObject({ auto: { type: 'workout' }, rule: { weekly: false, all: [{ of: 'workouts', least: 1 }] } })
    await trained(person, DAY)
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'done', auto: true }, counted: { value: 1 } })
    expect(await kept(person)).toEqual([`${DAY} 10`])

    // Sent again as it is, nothing changes; another kind of journal entry is another rule.
    expect(await save(person, habit, { ...old, auto: { type: 'workout' } })).toMatchObject({ auto: { type: 'workout' } })
    expect(await kept(person)).toEqual([`${DAY} 10`])

    // Switched off there: the rule goes, with what it counted today and the points of it.
    expect(await save(person, habit, { ...old, auto: null })).toMatchObject({ auto: null, rule: null })
    expect(await itemOf(person, habit)).toMatchObject({ log: null, counted: null })
    expect(await kept(person)).toEqual([])
  })

  it('leaves alone a rule it cannot say', async () => {
    const person = await createPerson()
    const habit = newId()
    const mornings = one({ of: 'workouts', from: 5, to: 12, least: 1 })
    // To the old app this habit is one ticked by hand.
    expect(await save(person, habit, { ...old, rule: mornings })).toMatchObject({ auto: null, rule: mornings })

    // It changes the name and sends back the `auto` it read: the rule stays, and keeps counting.
    expect(await save(person, habit, { ...old, name: 'Poranny trening', auto: null })).toMatchObject({ name: 'Poranny trening', auto: null, rule: mornings })
    await trained(person, DAY, '06:00')
    expect(await itemOf(person, habit)).toMatchObject({ log: { status: 'done', auto: true } })

    // Only when it says something itself does that take the place of the rule.
    expect(await save(person, habit, { ...old, auto: { type: 'journal', kind: null } })).toMatchObject({ auto: { type: 'journal', kind: null }, rule: { weekly: false, all: [{ of: 'journal', least: 1 }] } })
    expect(await itemOf(person, habit)).toMatchObject({ log: null, counted: { value: 0 } })
    expect(await kept(person)).toEqual([])
  })
})

// ---- days lived before days were counted --------------------------------------------------------

describe('the days of a habit that kept itself before days were counted', () => {
  const WORKOUT = { weekly: false, all: [{ of: 'workouts', least: 1 }] }

  /** A habit as the migration leaves it: the rule in every version of its schedule, and nothing counted. */
  async function migrated(person: Person, extra: Partial<typeof habits.$inferInsert> = {}, rule: typeof WORKOUT | null = WORKOUT) {
    const id = newId()
    await db.insert(habits).values({ id, userId: person.id, name: 'Trening', kind: 'boolean', area: 'strength', auto: rule ? { type: 'workout' } : null, startDate: day(-5), ...extra })
    await db.insert(habitSchedules).values([
      { id: newId(), userId: person.id, habitId: id, effectiveFrom: day(-5), schedule: { type: 'daily' }, target: null, minimalTarget: null, rule },
      { id: newId(), userId: person.id, habitId: id, effectiveFrom: day(-2), schedule: { type: 'weekdays', days: [1, 3, 5] }, target: null, minimalTarget: null, rule }
    ])
    return id
  }
  const earned = (person: Person, habitId: string, date: string) => db.insert(activityEvents).values({ id: newId(), userId: person.id, type: 'habit_kept', subject: `${habitId}:${date}`, area: 'strength', xp: 10, localDate: date })
  const countedAt = async (habitId: string) => (await db.select({ countedAt: habits.countedAt }).from(habits).where(eq(habits.id, habitId)))[0]!.countedAt

  it('are counted once, and their points stay exactly what they were', async () => {
    const person = await createPerson()
    await trained(person, day(-6))
    await trained(person, day(-3))
    await trained(person, day(-1))

    const habit = await migrated(person)
    // What the days left behind while they were worked out on every read: the points of a day a
    // workout kept, and a day ticked by hand with its own.
    await earned(person, habit, day(-3))
    await db.insert(habitLogs).values({ habitId: habit, localDate: day(-4), userId: person.id, status: 'done', value: null })
    await earned(person, habit, day(-4))
    const archived = await migrated(person, { archivedAt: new Date('2026-06-01T00:00:00Z') })
    const byHand = await migrated(person, {}, null)
    expect(await historyOf(person, habit, day(-7))).toEqual([`${day(-4)} done hand`])

    await countDaysBeforeCounts()
    // The workout from before its first day is not its own; the others read as they always did.
    expect(await historyOf(person, habit, day(-7))).toEqual([`${day(-4)} done hand`, `${day(-3)} done rule`, `${day(-1)} done rule`])
    expect(await historyOf(person, archived, day(-7))).toEqual([`${day(-3)} done rule`, `${day(-1)} done rule`])
    expect(await historyOf(person, byHand, day(-7))).toEqual([])
    // No points appear for the day that had none, and none are taken.
    expect(await kept(person)).toEqual([`${day(-4)} 10`, `${day(-3)} 10`])
    expect(await Promise.all([habit, archived, byHand].map(countedAt))).toEqual([expect.any(Date), expect.any(Date), expect.any(Date)])

    // Asked again, it has nothing left to do.
    const before = await countsOf(person)
    const marked = await countedAt(habit)
    await countDaysBeforeCounts()
    expect(await countsOf(person)).toEqual(before)
    expect(await countedAt(habit)).toEqual(marked)
    expect(await kept(person)).toEqual([`${day(-4)} 10`, `${day(-3)} 10`])
  })
})

// ---- trying a rule ------------------------------------------------------------------------------

describe('a rule tried before it is saved', () => {
  const tryIt = (person: Person, body: Record<string, unknown>) => as(person).post('/api/v1/habits/try', { kind: 'boolean', target: null, minimalTarget: null, schedule: { type: 'daily' }, date: DAY, ...body })

  it('says what it would have made of the last four weeks, and writes nothing', async () => {
    const person = await createPerson()
    // Twelve days of steps, from 5000 up by 500 a day: the last six reach 8000.
    const steps = Array.from({ length: 12 }, (_, index) => 5000 + index * 500)
    for (const [index, count] of steps.entries()) await walked(person, day(index - 11), count)

    const tried = await read<HabitTry>(tryIt(person, { rule: one({ of: 'steps', least: 8000 }) }))
    expect(tried.days).toHaveLength(28)
    expect(tried.days[0]).toEqual({ date: day(-27), value: null, parts: [{ value: null, final: false }], status: null, known: false })
    expect(tried.days.at(-1)).toEqual({ date: DAY, value: 10_500, parts: [{ value: 10_500, final: true }], status: 'done', known: true })
    expect(tried.days.find(({ date }) => date === day(-11))).toMatchObject({ value: 5000, status: null, known: true })
    expect(tried).toMatchObject({ kept: 6, known: 12, usual: usualOf(steps) })
    expect(tried.usual).not.toBeNull()

    // With several conditions there is no one number to call usual, and a day is known when all of them are.
    const both = await read<HabitTry>(tryIt(person, { rule: { weekly: false, all: [{ of: 'steps', least: 8000 }, { of: 'screen_minutes', most: 60 }] } }))
    expect(both).toMatchObject({ kept: 0, known: 0, usual: null })
    expect(both.days.at(-1)).toMatchObject({ value: null, parts: [{ value: 10_500 }, { value: null }], status: null, known: false })

    // Asking left nothing behind.
    expect(await countsOf(person)).toEqual([])
    expect(await kept(person)).toEqual([])
    expect(await read(as(person).get('/api/v1/habits'))).toEqual({ items: [] })
  })

  it('counts weeks for a rule over a week, and calls nothing usual with too few days', async () => {
    const person = await createPerson()
    // Three workouts in the week of the day asked about, one in the week before.
    for (const date of [MONDAY, addDays(MONDAY, 1), DAY, addDays(MONDAY, -3)]) await trained(person, date)
    const weeks = await read<HabitTry>(tryIt(person, { rule: { weekly: true, all: [{ of: 'workouts', least: 2 }] }, schedule: { type: 'timesPerWeek', times: 1 } }))
    expect(weeks).toMatchObject({ kept: 1, usual: null })
    expect(weeks.days.filter(({ status }) => status !== null)).toEqual([{ date: addDays(MONDAY, 1), value: 2, parts: [{ value: 2, final: false }], status: 'done', known: true }])

    const minutes = await read<HabitTry>(tryIt(person, { kind: 'duration', target: 45, rule: one({ of: 'workout_minutes' }) }))
    expect(minutes).toMatchObject({ kept: 4, known: 28 })
    expect(minutes.usual).toEqual(usualOf([...Array<number>(24).fill(0), 60, 60, 60, 60]))

    const sleep = await read<HabitTry>(tryIt(person, { rule: one({ of: 'sleep_hours', least: 7 }) }))
    expect(sleep).toMatchObject({ kept: 0, known: 0, usual: null })
  })

  it('refuses a rule that makes no sense, and a day that has not begun', async () => {
    const person = await createPerson()
    expect((await tryIt(person, { rule: one({ of: 'heartbeats', least: 1 }) })).status).toBe(422)
    expect((await tryIt(person, { rule: one({ of: 'steps', most: 100 }) })).status).toBe(422)
    expect((await tryIt(person, { rule: { weekly: true, all: [{ of: 'workouts', least: 3 }] } })).status).toBe(422)
    expect((await tryIt(person, { rule: one({ of: 'steps', least: 8000 }), date: '2999-01-01' })).status).toBe(422)
    expect((await tryIt(person, { rule: one({ of: 'steps', least: 8000 }) })).status).toBe(200)
  })
})
