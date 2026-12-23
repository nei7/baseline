/** How days were spent, read back: one day on the clock, and many days as totals next to what is usual for the person. */
import { DAY_S, HOUR_S, MAX_TIME_DAYS, MOST_TIME_NAMES, type TimeDay, type TimeReport, addDays, newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { db } from '../src/db/client'
import { codingDays } from '../src/db/schema'
import { exerciseCatalog } from '../src/training/catalog'
import { type Person, as, createPerson, nightOn, sendNights, validProfile } from './helpers'

const SQUAT = exerciseCatalog().exercises.find((exercise) => exercise.key === 'Barbell_Squat')!.id

// Days that are surely in the past; nothing here depends on the clock. The people live in Warsaw, two hours ahead of UTC. The day is a Wednesday.
const DAY = '2026-06-10'
const day = (by: number) => addDays(DAY, by)

const PHONE = { id: 'baseline.phone.7f', name: 'Telefon' }
const TABLET = { id: 'baseline.phone.a1', name: 'Tablet' }

/** A stretch written with hours and minutes: at(9, 30, 45) begins at 9:30 and lasts 45 minutes. */
const at = (hour: number, minute: number, minutes: number) => ({ at: hour * HOUR_S + minute * 60, seconds: minutes * 60 })
/** Nothing in any hour but those given. */
const hours = <Nothing extends number | null = number>(values: Record<number, number> = {}, nothing = 0 as Nothing) => Array.from({ length: 24 }, (_, hour) => values[hour] ?? nothing)

const read = async <T>(response: Response | Promise<Response>): Promise<T> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
  return (await answer.json()) as T
}

type Stretch = ReturnType<typeof at>
interface Phone {
  until?: number
  unlocks?: Record<number, number>
  apps?: { id: string, name: string, seconds: number[] }[]
}
/** What a phone recorded of a day: when it was unlocked, to the end of the day unless said otherwise. */
const phoneDay = (date: string, sessions: Stretch[], { until = DAY_S, unlocks = {}, apps = [] }: Phone = {}) => ({ date, until, unlocks: hours(unlocks), sessions, apps })
const sendScreen = (person: Person, tracker: typeof PHONE, ...days: ReturnType<typeof phoneDay>[]) => read(as(person).put('/api/v1/screen', { tracker, days }))

interface Coded {
  until?: number
  spans?: [number, number, string][] | null
  projects?: { name: string, seconds: number }[]
  languages?: { name: string, seconds: number }[]
}
/** A day as WakaTime reports it. Written straight into the table: reading WakaTime is another module. */
const coded = (person: Person, date: string, totalS: number, { until = DAY_S, spans = null, projects = [], languages = [] }: Coded = {}) =>
  db.insert(codingDays).values({ userId: person.id, localDate: date, until, totalS, spans, projects, languages, editors: [{ name: 'VS Code', seconds: totalS }], categories: [{ name: 'Coding', seconds: totalS }] })

/** A workout from one moment of a day to another, by UTC, with a set done unless told otherwise. */
const workout = (date: string, from: string, to: string | null, extra: Record<string, unknown> = {}) => ({
  rev: 1,
  date,
  name: 'Nogi',
  startedAt: `${date}T${from}:00.000Z`,
  finishedAt: to === null ? null : `${date}T${to}:00.000Z`,
  programId: null,
  programDayId: null,
  bodyweightKg: null,
  note: null,
  exercises: [{ id: newId(), exerciseId: SQUAT, supersetGroup: null, note: null, prescription: null, sets: [{ id: newId(), type: 'working', weightKg: 60, reps: 8, rir: null, durationSec: null, completedAt: `${date}T${from}:30.000Z` }] }],
  ...extra
})
const train = async (person: Person, body: ReturnType<typeof workout>) => {
  const id = newId()
  await read(as(person).put(`/api/v1/workouts/${id}`, body))
  return id
}

const planned = (extra: Record<string, unknown>) => ({ kind: 'task', title: 'Raport', notes: '', date: DAY, time: null, durationMin: null, priority: 'normal', energy: null, repeat: null, doneDate: null, activity: null, ...extra })
const plan = async (person: Person, extra: Record<string, unknown>) => {
  const id = newId()
  await read(as(person).put(`/api/v1/planner/items/${id}`, planned(extra)))
  return id
}

const dayOf = (person: Person, date = DAY) => read<TimeDay>(as(person).get(`/api/v1/time/${date}`))
const reportOf = (person: Person, from: string, to: string) => read<TimeReport>(as(person).get(`/api/v1/time?from=${from}&to=${to}`))

const FIREFOX = 'org.mozilla.firefox'
const MAIL = 'com.example.mail'

describe('one day on the clock', () => {
  it('has the night, the workouts, the plan, coding, the phone and the steps on one axis', async () => {
    const person = await createPerson()
    // Asleep from 23:30 the evening before to 7:30.
    await sendNights(person, [nightOn(DAY)])

    // From 12:30 to 13:40. One still going, one with no set done and one removed are not workouts of the day.
    const trained = await train(person, workout(DAY, '10:30', '11:40'))
    await train(person, workout(DAY, '14:00', null))
    await train(person, workout(DAY, '15:00', '15:30', { exercises: [] }))
    await as(person).delete(`/api/v1/workouts/${await train(person, workout(DAY, '16:00', '16:30'))}`)

    const report = await plan(person, { time: '09:00', durationMin: 30, doneDate: DAY })
    const dentist = await plan(person, { kind: 'event', title: 'Dentysta', time: '15:30' })
    // Every week from the Wednesday before: the same event falls on this day too.
    const english = await plan(person, { kind: 'event', title: 'Angielski', date: day(-7), time: '20:00', durationMin: 60, repeat: { every: 'week', interval: 1, weekdays: [], until: null } })
    // Planned for the day before and done on this one: the plan has it on the day it was done.
    const late = await plan(person, { title: 'Pranie', date: day(-1), time: '21:15', doneDate: DAY })
    await plan(person, { title: 'Zakupy' })
    await plan(person, { title: 'Jutro', date: day(1), time: '10:00' })

    await coded(person, DAY, 9000, {
      // Two projects open at once from 9:30 to 10:00.
      spans: [[9 * HOUR_S, 3600, 'baseline'], [9 * HOUR_S + 1800, 2700, 'notes'], [14 * HOUR_S, 1800, 'baseline']],
      projects: [{ name: 'notes', seconds: 2700 }, { name: 'baseline', seconds: 5400 }],
      languages: [{ name: 'TypeScript', seconds: 8000 }, { name: 'Markdown', seconds: 1000 }]
    })

    await sendScreen(person, PHONE, phoneDay(day(-1), [at(22, 50, 25)], { unlocks: { 22: 1 }, apps: [{ id: FIREFOX, name: 'Firefox', seconds: hours({ 22: 600, 23: 800 }) }] }))
    await sendScreen(
      person,
      PHONE,
      phoneDay(DAY, [at(3, 0, 2), at(7, 40, 10), at(9, 20, 5), at(13, 50, 3)], {
        unlocks: { 3: 1, 7: 1, 9: 1, 13: 1 },
        apps: [{ id: MAIL, name: 'Poczta', seconds: hours({ 13: 150 }) }, { id: FIREFOX, name: 'Firefox', seconds: hours({ 7: 500, 9: 200 }) }]
      })
    )
    // The tablet was in the other hand from 9:22 to 9:28.
    await sendScreen(person, TABLET, phoneDay(DAY, [at(9, 22, 6)], { unlocks: { 9: 1 }, apps: [{ id: FIREFOX, name: 'Firefox', seconds: hours({ 9: 300 }) }] }))
    await read(as(person).put('/api/v1/steps', { tracker: PHONE, days: [{ date: DAY, steps: hours({ 8: 900, 12: 300 }, null), wornMin: hours({}, null) }] }))

    expect(await dayOf(person)).toEqual({
      date: DAY,
      sleep: { from: -1800, to: 7 * HOUR_S + 1800, hours: 7.2 },
      workouts: [{ id: trained, name: 'Nogi', at: 12 * HOUR_S + 1800, seconds: 70 * 60 }],
      plan: [
        { id: report, title: 'Raport', event: false, at: 9 * HOUR_S, seconds: 1800, done: true },
        { id: dentist, title: 'Dentysta', event: true, at: 15 * HOUR_S + 1800, seconds: null, done: false },
        { id: english, title: 'Angielski', event: true, at: 20 * HOUR_S, seconds: 3600, done: false },
        { id: late, title: 'Pranie', event: false, at: 21 * HOUR_S + 900, seconds: null, done: true }
      ],
      coding: {
        until: DAY_S,
        // As WakaTime counts it. The hours are those of the clock: 9:00 to 10:15 is 75 minutes, whatever was open in them.
        seconds: 9000,
        hours: hours({ 9: 3600, 10: 900, 14: 1800 }),
        spans: [{ at: 9 * HOUR_S, seconds: 3600, project: 'baseline' }, { at: 9 * HOUR_S + 1800, seconds: 2700, project: 'notes' }, { at: 14 * HOUR_S, seconds: 1800, project: 'baseline' }],
        projects: [{ name: 'baseline', seconds: 5400 }, { name: 'notes', seconds: 2700 }],
        languages: [{ name: 'TypeScript', seconds: 8000 }, { name: 'Markdown', seconds: 1000 }],
        editors: [{ name: 'VS Code', seconds: 9000 }],
        categories: [{ name: 'Coding', seconds: 9000 }]
      },
      screen: {
        until: DAY_S,
        // The two screens add up, and what they did at once is one stretch on the clock.
        seconds: 20 * 60 + 6 * 60,
        unlocks: 5,
        hours: hours({ 3: 120, 7: 600, 9: 660, 13: 180 }),
        unlocksByHour: hours({ 3: 1, 7: 1, 9: 2, 13: 1 }),
        sessions: [at(3, 0, 2), at(7, 40, 10), at(9, 20, 8), at(13, 50, 3)],
        apps: [
          { id: FIREFOX, name: 'Firefox', seconds: 1000, hours: hours({ 7: 500, 9: 500 }) },
          { id: MAIL, name: 'Poczta', seconds: 150, hours: hours({ 13: 150 }) }
        ],
        phones: 2
      },
      steps: hours({ 8: 900, 12: 300 }, null),
      // Coding from 9:00 to 10:15 with a screen in the hand from 9:20 to 9:28: twenty minutes before it are too short.
      focus: { seconds: 47 * 60 + 30 * 60, blocks: [at(9, 28, 47), at(14, 0, 30)] },
      // Put down at 23:15, a look at 3:00, and picked up at 7:40.
      aroundSleep: { beforeSec: 25 * 60, duringSec: 120, duringTimes: 1, afterSec: 600, putDownMin: 15, pickedUpMin: 10 }
    })
  })

  it('is answered the same way with nothing in it', async () => {
    const person = await createPerson()
    expect(await dayOf(person)).toEqual({ date: DAY, sleep: null, workouts: [], plan: [], coding: null, screen: null, steps: null, focus: null, aroundSleep: null })
    expect((await as(person).get('/api/v1/time/2026-02-30')).status).toBe(422)
    expect((await as(null).get(`/api/v1/time/${DAY}`)).status).toBe(401)
  })

  it('lies on the clock of the person', async () => {
    const person = await createPerson()
    await read(as(person).put('/api/v1/me/profile', { ...validProfile, timeZone: 'America/New_York' }))
    await sendNights(person, [nightOn(DAY)])
    await train(person, workout(DAY, '10:30', '11:40'))
    // Four hours behind UTC: asleep from 17:30 the evening before to 1:30, and training from 6:30.
    expect(await dayOf(person)).toMatchObject({ sleep: { from: -6.5 * HOUR_S, to: 1.5 * HOUR_S, hours: 7.2 }, workouts: [{ at: 6.5 * HOUR_S, seconds: 70 * 60 }] })
  })

  it('knows focus only with the phone and the hours of coding, and as far as both were read', async () => {
    const person = await createPerson()
    // A token that may not read the hours of a day gives a total and nothing on the clock.
    await coded(person, DAY, 3000, { projects: [{ name: 'baseline', seconds: 3000 }] })
    await sendScreen(person, PHONE, phoneDay(DAY, []))
    expect(await dayOf(person)).toMatchObject({ coding: { seconds: 3000, hours: null, spans: null }, screen: { seconds: 0, sessions: [], phones: 1 }, focus: null })

    // Coding from 9:00 to 10:00, read at noon. The phone was read at 9:40: what came after is not known to be unbroken.
    await coded(person, day(1), 3600, { until: 12 * HOUR_S, spans: [[9 * HOUR_S, 3600, 'baseline']] })
    expect((await dayOf(person, day(1))).focus).toBeNull()
    await sendScreen(person, PHONE, phoneDay(day(1), [], { until: 9 * HOUR_S + 1200 }))
    expect((await dayOf(person, day(1))).focus).toEqual({ seconds: 0, blocks: [] })
    await sendScreen(person, PHONE, phoneDay(day(1), [], { until: 9 * HOUR_S + 2400 }))
    expect((await dayOf(person, day(1))).focus).toEqual({ seconds: 2400, blocks: [at(9, 0, 40)] })
  })

  it('says of the phone around sleep only what was read', async () => {
    const person = await createPerson()
    const morning = phoneDay(DAY, [at(7, 40, 10)], { until: 9 * HOUR_S })
    // A phone and no night.
    await sendScreen(person, PHONE, morning)
    expect((await dayOf(person)).aroundSleep).toBeNull()
    // The night without the evening before it: what the phone did then was not read, and that is not nothing.
    await sendNights(person, [nightOn(DAY)])
    expect((await dayOf(person)).aroundSleep).toEqual({ beforeSec: null, duringSec: null, duringTimes: null, afterSec: 600, putDownMin: null, pickedUpMin: 10 })
    // The evening read up to ten: neither the hour before sleep nor the night is all there.
    await sendScreen(person, PHONE, phoneDay(day(-1), [at(21, 0, 30)], { until: 22 * HOUR_S }))
    expect((await dayOf(person)).aroundSleep).toEqual({ beforeSec: null, duringSec: null, duringTimes: null, afterSec: 600, putDownMin: null, pickedUpMin: 10 })
    await sendScreen(person, PHONE, phoneDay(day(-1), [at(21, 0, 30)]))
    expect((await dayOf(person)).aroundSleep).toEqual({ beforeSec: 0, duringSec: 0, duringTimes: 0, afterSec: 600, putDownMin: 120, pickedUpMin: 10 })

    // A night and no phone.
    const other = await createPerson()
    await sendNights(other, [nightOn(DAY)])
    expect(await dayOf(other)).toMatchObject({ sleep: { hours: 7.2 }, screen: null, aroundSleep: null })
  })
})

describe('many days', () => {
  // A Monday and the Sunday after the next one.
  const FROM = '2026-06-01'
  const TO = '2026-06-14'
  const on = (by: number) => addDays(FROM, by)

  it('gives the totals of each day that has anything', async () => {
    const person = await createPerson()
    // Monday: the phone from 10:00 to 11:00, and coding from 9:00 to 10:30 that it broke into.
    await sendScreen(person, PHONE, phoneDay(on(0), [at(10, 0, 60)], { unlocks: { 10: 3 } }))
    await coded(person, on(0), 5400, { spans: [[9 * HOUR_S, 5400, 'baseline']] })
    // Tuesday: a night of 7.2 hours, and a check-in that says 6.5: what the person wrote comes first.
    await sendNights(person, [nightOn(on(1)), nightOn(on(2))])
    await read(as(person).put(`/api/v1/checkins/${on(1)}`, { mood: 3, energy: null, stress: null, sleepHours: 6.5, sleepQuality: null, tags: [], note: null }))
    // Wednesday: the night, two workouts of an hour and of half an hour, and steps.
    await train(person, workout(on(2), '15:00', '16:00'))
    await train(person, workout(on(2), '18:00', '18:30'))
    await train(person, workout(on(2), '19:00', '19:30', { exercises: [] }))
    await read(as(person).put('/api/v1/steps', { tracker: PHONE, days: [{ date: on(2), steps: hours({ 8: 900, 12: 300 }, null), wornMin: hours({}, null) }] }))
    // Friday: the phone read at noon, and a day of coding without its hours.
    await sendScreen(person, PHONE, phoneDay(on(4), [at(8, 0, 30)], { until: 12 * HOUR_S, unlocks: { 8: 1 } }))
    await coded(person, on(4), 3000)

    const nothing = { screenSec: null, unlocks: null, screenWhole: false, codingSec: null, focusSec: null, workouts: 0, workoutSec: 0, sleepHours: null, steps: null }
    const report = await reportOf(person, FROM, TO)
    expect(report).toMatchObject({ from: FROM, to: TO })
    // Thursday has nothing and is not there.
    expect(report.days).toEqual([
      { ...nothing, date: on(0), screenSec: 3600, unlocks: 3, screenWhole: true, codingSec: 5400, focusSec: 3600 },
      { ...nothing, date: on(1), sleepHours: 6.5 },
      { ...nothing, date: on(2), workouts: 2, workoutSec: 5400, sleepHours: 7.2, steps: 1200 },
      { ...nothing, date: on(4), screenSec: 1800, unlocks: 1, codingSec: 3000 }
    ])
    // The days before the first one asked for are not among them.
    expect((await reportOf(person, on(2), on(3))).days.map(({ date }) => date)).toEqual([on(2)])
  })

  it('says what is usual from ten days read to their end, of the four weeks before the last day', async () => {
    const person = await createPerson()
    const usualOf = async () => (await reportOf(person, day(-2), DAY)).usual
    // The ten days before the last one: more of the phone each day, and coding before the phone is picked up at ten.
    const before = Array.from({ length: 10 }, (_, index) => ({ date: day(index - 10), minutes: (index + 1) * 10 }))
    for (const { date, minutes } of before) await coded(person, date, minutes * 30, { spans: [[6 * HOUR_S, 1800 + minutes * 60, 'baseline']] })
    const whole = before.map(({ date, minutes }) => phoneDay(date, [at(10, 0, minutes)], { unlocks: { 10: minutes / 10 } }))
    // The first of them was last read at noon.
    await sendScreen(person, PHONE, { ...whole[0]!, until: 12 * HOUR_S }, ...whole.slice(1))
    // The last day itself is what the range is compared with, and is not in it.
    await sendScreen(person, PHONE, phoneDay(DAY, [at(10, 0, 600)], { unlocks: { 10: 500 } }))
    await coded(person, DAY, 30_000, { spans: [[6 * HOUR_S, 12_000, 'baseline']] })

    const nine = await usualOf()
    expect(nine).toMatchObject({ screenSec: null, unlocks: null, focusSec: null })
    // Coding was read to the end of all ten.
    expect(nine.codingSec?.low).toBeCloseTo(570)
    expect(nine.codingSec?.high).toBeCloseTo(2730)

    await sendScreen(person, PHONE, whole[0]!)
    const ten = await usualOf()
    // Eight in ten of the days lie between them: from 10 to 100 minutes, that is 19 and 91.
    expect([ten.screenSec?.low, ten.screenSec?.high]).toEqual([expect.closeTo(19 * 60), expect.closeTo(91 * 60)])
    expect([ten.unlocks?.low, ten.unlocks?.high]).toEqual([expect.closeTo(1.9), expect.closeTo(9.1)])
    expect([ten.focusSec?.low, ten.focusSec?.high]).toEqual([expect.closeTo(49 * 60), expect.closeTo(121 * 60)])
    // A day five weeks back is not one of the four weeks before.
    expect((await reportOf(person, day(-2), day(30))).usual).toEqual({ screenSec: null, unlocks: null, codingSec: null, focusSec: null })
  })

  it('names the apps, projects and languages most used', async () => {
    const person = await createPerson()
    const others = Array.from({ length: MOST_TIME_NAMES + 1 }, (_, index) => ({ id: `com.example.app${index}`, name: `Aplikacja ${index}`, seconds: hours({ 9: index + 1 }) }))
    await sendScreen(person, PHONE, phoneDay(on(0), [at(8, 0, 40)], { apps: [{ id: FIREFOX, name: 'Firefox', seconds: hours({ 8: 2000 }) }, { id: MAIL, name: 'Poczta', seconds: hours({ 8: 300 }) }] }))
    // Renamed since, and read only up to noon: what was in front counts all the same.
    await sendScreen(person, PHONE, phoneDay(on(1), [at(9, 0, 30)], { until: 12 * HOUR_S, apps: [{ id: FIREFOX, name: 'Firefox Nightly', seconds: hours({ 9: 1000 }) }, ...others] }))
    await sendScreen(person, TABLET, phoneDay(on(1), [at(9, 0, 5)], { apps: [{ id: MAIL, name: 'Poczta', seconds: hours({ 9: 200 }) }] }))
    await coded(person, on(0), 3600, { projects: [{ name: 'baseline', seconds: 3000 }, { name: 'notes', seconds: 600 }], languages: [{ name: 'Dart', seconds: 600 }, { name: 'TypeScript', seconds: 3000 }] })
    await coded(person, on(1), 3000, { projects: [{ name: 'blog', seconds: 2000 }, { name: 'baseline', seconds: 1000 }, { name: 'empty', seconds: 0 }], languages: [{ name: 'TypeScript', seconds: 2500 }, { name: 'Dart', seconds: 500 }] })

    const { apps, projects, languages } = await reportOf(person, FROM, TO)
    expect(apps).toHaveLength(MOST_TIME_NAMES)
    expect(apps.slice(0, 4)).toEqual([
      { id: FIREFOX, name: 'Firefox Nightly', seconds: 3000, days: 2 },
      { id: MAIL, name: 'Poczta', seconds: 500, days: 2 },
      { id: `com.example.app${MOST_TIME_NAMES}`, name: `Aplikacja ${MOST_TIME_NAMES}`, seconds: MOST_TIME_NAMES + 1, days: 1 },
      { id: `com.example.app${MOST_TIME_NAMES - 1}`, name: `Aplikacja ${MOST_TIME_NAMES - 1}`, seconds: MOST_TIME_NAMES, days: 1 }
    ])
    expect(projects).toEqual([{ name: 'baseline', seconds: 4000 }, { name: 'blog', seconds: 2000 }, { name: 'notes', seconds: 600 }])
    expect(languages).toEqual([{ name: 'TypeScript', seconds: 5500 }, { name: 'Dart', seconds: 1100 }])
    // Only of the days asked for.
    expect(await reportOf(person, on(2), TO)).toMatchObject({ apps: [], projects: [], languages: [] })
  })

  it('takes the mean of each hour and of each weekday over the days read to their end', async () => {
    const person = await createPerson()
    const none = Array<null>(7).fill(null)
    expect(await reportOf(person, FROM, TO)).toMatchObject({ days: [], screenByHour: null, codingByHour: null, screenByWeekday: none, codingByWeekday: none })

    // Two Mondays of the phone, and a Tuesday read only up to noon.
    await sendScreen(person, PHONE, phoneDay(on(0), [at(8, 30, 60)]), phoneDay(on(7), [at(9, 0, 30)]), phoneDay(on(1), [at(9, 0, 120)], { until: 12 * HOUR_S }))
    // A Monday of coding with two projects open at once, a Wednesday without its hours, and a Thursday read at three.
    await coded(person, on(0), 7200, { spans: [[10 * HOUR_S, 3600, 'baseline'], [10 * HOUR_S + 1800, 3600, 'notes']] })
    await coded(person, on(2), 1000)
    await coded(person, on(3), 9000, { until: 15 * HOUR_S, spans: [[8 * HOUR_S, 9000, 'baseline']] })

    const report = await reportOf(person, FROM, TO)
    expect(report.screenByHour).toEqual(hours({ 8: 900, 9: 1800 }))
    expect(report.screenByWeekday).toEqual([2700, null, null, null, null, null, null])
    // An hour and a half on the clock, though WakaTime counts two hours of work.
    expect(report.codingByHour).toEqual(hours({ 10: 3600, 11: 1800 }))
    expect(report.codingByWeekday).toEqual([7200, null, 1000, null, null, null, null])
    // The days that are not in a mean are still days with a total.
    expect(report.days.map(({ date, screenSec, screenWhole, codingSec }) => [date, screenSec, screenWhole, codingSec])).toEqual([
      [on(0), 3600, true, 7200],
      [on(1), 7200, false, null],
      [on(2), null, false, 1000],
      [on(3), null, false, 9000],
      [on(7), 1800, true, null]
    ])
  })

  it('puts the days with a workout next to the days without, from five of each', async () => {
    const person = await createPerson()
    const trained = (index: number) => index % 2 === 0
    const ten = Array.from({ length: 10 }, (_, index) => index)
    // Half an hour of the phone and eight hours of sleep on the days with a workout, an hour and seven hours on the others.
    await sendScreen(person, PHONE, ...ten.map((index) => phoneDay(on(index), [at(10, 0, trained(index) ? 30 : 60)])))
    await sendNights(person, ten.map((index) => nightOn(on(index), { asleepMin: trained(index) ? 480 : 420 })))
    const workouts: string[] = []
    for (const index of ten.filter(trained)) workouts.push(await train(person, workout(on(index), '15:00', '16:00')))
    // One with no set done makes no day a day with a workout.
    await train(person, workout(on(1), '15:00', '16:00', { exercises: [] }))

    const { training } = await reportOf(person, FROM, TO)
    expect(training).toEqual({
      screenSec: { trained: { days: 5, mean: 1800 }, rest: { days: 5, mean: 3600 } },
      // Nothing was read from WakaTime.
      codingSec: null,
      focusSec: null,
      sleepHours: { trained: { days: 5, mean: 8 }, rest: { days: 5, mean: 7 } }
    })

    // Four days are too few to be put next to anything.
    await as(person).delete(`/api/v1/workouts/${workouts[0]}`)
    expect((await reportOf(person, FROM, TO)).training).toEqual({ screenSec: null, codingSec: null, focusSec: null, sleepHours: null })
  })

  it('refuses a range that is the wrong way round or too long', async () => {
    const person = await createPerson()
    const status = async (from: string, to: string) => (await as(person).get(`/api/v1/time?from=${from}&to=${to}`)).status
    expect(await status(DAY, day(-1))).toBe(422)
    expect(await status(day(-MAX_TIME_DAYS), DAY)).toBe(422)
    expect(await status(day(1 - MAX_TIME_DAYS), DAY)).toBe(200)
    expect(await status(DAY, DAY)).toBe(200)
    expect((await as(person).get(`/api/v1/time?from=${DAY}`)).status).toBe(422)
    expect((await as(null).get(`/api/v1/time?from=${DAY}&to=${DAY}`)).status).toBe(401)
  })
})
