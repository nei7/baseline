/** Nights measured by straps and watches: what a tracker sends, what is kept of it, and which night counts. */
import { ACTIVITY_RULES, MAX_NIGHTS_AT_ONCE, MAX_STAGES, type NightDetail, type NightInput, type NightsSaved, PIECES, PIECE_MIN, type TrackerKey, addDays, newId } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { endpointId, endpoints, needsSession } from '../src/endpoints'
import { EDGE, type Person, app, as, createPerson, nightOn, nightsOf, sendNights, trackersOf, validProfile } from './helpers'

// Days that are surely in the past; nothing here depends on the clock.
const DAY = '2026-06-10'
const day = (by: number) => addDays(DAY, by)

const WATCH = { id: 'com.example.watch', name: 'Zegarek' }

const bare: Partial<NightInput> = { deepMin: null, remMin: null, lightMin: null, restingHr: null, hrvMs: null, breathsPerMin: null }

const saved = async (response: Response | Promise<Response>): Promise<NightsSaved> => {
  const answer = await response
  if (answer.status !== 200) throw new Error(`${answer.status} ${await answer.text()}`)
  return (await answer.json()) as NightsSaved
}

describe('nights', () => {
  it('are kept as they came and read back in order of day', async () => {
    const person = await createPerson()
    const { date, startedAt, endedAt, asleepMin } = nightOn(day(1))
    // The times alone are enough: not everything measures the rest.
    expect(await saved(sendNights(person, [{ date, startedAt, endedAt, asleepMin }, nightOn(DAY)]))).toEqual({ saved: 2, removed: 0 })

    const listed = await nightsOf(person, DAY, day(1))
    expect(listed).toMatchObject([nightOn(DAY), nightOn(day(1), bare)])
    expect(listed.map((night) => night.tracker)).toEqual([EDGE.id, EDGE.id])
    expect((await nightsOf(person, day(1))).map((night) => night.date)).toEqual([day(1)])
  })

  it('sent again change nothing, so a tracker has nothing to remember', async () => {
    const person = await createPerson()
    const nights = [nightOn(day(-1)), nightOn(DAY)]
    await sendNights(person, nights)
    const before = await nightsOf(person, day(-1), DAY)
    const [heard] = await trackersOf(person)
    expect(await saved(sendNights(person, nights, { complete: { from: day(-1), to: DAY } }))).toEqual({ saved: 0, removed: 0 })
    expect(await nightsOf(person, day(-1), DAY)).toEqual(before)
    // That it was heard of is worth knowing even when there was nothing new.
    expect(Date.parse((await trackersOf(person))[0]!.syncedAt!)).toBeGreaterThan(Date.parse(heard!.syncedAt!))
  })

  it('are replaced when the tracker works one out again', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(day(-1)), nightOn(DAY)])
    expect(await saved(sendNights(person, [nightOn(day(-1)), nightOn(DAY, { asleepMin: 440, remMin: null })]))).toEqual({ saved: 1, removed: 0 })
    expect(await nightsOf(person, day(-1), DAY)).toMatchObject([nightOn(day(-1)), nightOn(DAY, { asleepMin: 440, remMin: null })])
  })

  it('keep a number that is left out later', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(DAY)])
    const without = { restingHr: null, hrvMs: null, breathsPerMin: null }
    expect(await saved(sendNights(person, [nightOn(DAY, without)]))).toEqual({ saved: 0, removed: 0 })
    expect(await saved(sendNights(person, [nightOn(DAY, { ...without, asleepMin: 440, hrvMs: 70 })]))).toEqual({ saved: 1, removed: 0 })
    expect(await nightsOf(person, DAY)).toMatchObject([nightOn(DAY, { asleepMin: 440, hrvMs: 70 })])
  })

  it('go when the tracker says which days it knows all about and leaves them out', async () => {
    const person = await createPerson()
    await sendNights(person, [-3, -2, -1, 0].map((by) => nightOn(day(by))))
    await sendNights(person, [nightOn(day(-1))], { tracker: WATCH })
    // Without saying so, what is missing means nothing.
    expect(await saved(sendNights(person, [nightOn(DAY)]))).toEqual({ saved: 0, removed: 0 })
    expect(await saved(sendNights(person, [nightOn(DAY)], { complete: { from: day(-2), to: DAY } }))).toEqual({ saved: 0, removed: 2 })
    // The day before those stays, and so does the night of the other tracker.
    expect((await nightsOf(person, day(-5), DAY)).map((night) => [night.date, night.tracker])).toEqual([
      [day(-3), EDGE.id],
      [day(-1), WATCH.id],
      [DAY, EDGE.id]
    ])
    expect(await saved(sendNights(person, [], { complete: { from: day(-9), to: DAY } }))).toEqual({ saved: 0, removed: 2 })
    expect(await trackersOf(person)).toMatchObject([
      { id: EDGE.id, nights: 0, lastNight: null },
      { id: WATCH.id, nights: 1, lastNight: day(-1) }
    ])
  })

  it('reject what cannot be a night, all of them or none', async () => {
    const person = await createPerson()
    const problems = async (nights: unknown[], extra = {}) => {
      const response = await sendNights(person, nights, extra)
      const body = (await response.json()) as { issues?: { path: string }[] }
      return [response.status, body.issues?.map((issue) => issue.path)]
    }
    expect(await problems([nightOn(DAY), nightOn(day(1), { asleepMin: 700 })])).toEqual([422, ['nights.1.asleepMin']])
    expect(await problems([nightOn(DAY, { hrvMs: 900 })])).toEqual([422, ['nights.0.hrvMs']])
    expect(await problems([nightOn(DAY), nightOn(DAY)])).toEqual([422, ['nights.1.date']])
    expect(await problems([nightOn(DAY)], { complete: { from: day(1), to: day(2) } })).toEqual([422, ['nights.0.date']])
    expect((await problems([{ ...nightOn(DAY), date: '2026-02-30' }]))[0]).toBe(422)
    // Nobody has slept through a night that has not come yet.
    const ahead = addDays(new Date().toISOString().slice(0, 10), 2)
    expect(await problems([nightOn(DAY), nightOn(ahead)])).toEqual([422, ['nights.1.date']])
    // A person has more than one tracker; a night has to come from one of them.
    expect(await problems([nightOn(DAY)], { tracker: null })).toEqual([422, ['tracker']])
    expect((await as(person).get(`/api/v1/nights?from=${DAY}&to=${day(-1)}`)).status).toBe(422)
    expect(await nightsOf(person, day(-30), ahead)).toEqual([])
    expect(await trackersOf(person)).toEqual([])
  })

  it('go into the export of the account, without what opens the way for more', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(DAY)])
    await as(person).post('/api/v1/trackers', { id: newId(), name: 'Skrypt' })
    const { tables } = (await (await as(person).get('/api/v1/me/export')).json()) as { tables: Record<string, Record<string, unknown>[]> }
    expect(tables.nights).toMatchObject([{ localDate: DAY, trackerId: EDGE.id, hrvMs: 64.2 }])
    expect(tables.trackers!.map((tracker) => tracker.name)).toEqual([EDGE.name, 'Skrypt'])
    expect(tables.trackers!.some((tracker) => 'keyHash' in tracker)).toBe(false)
  })

  it('can be saved as a table for a spreadsheet, those of every tracker', async () => {
    const person = await createPerson()
    const { date, startedAt, endedAt, asleepMin } = nightOn(day(-1))
    await sendNights(person, [nightOn(DAY), { date, startedAt, endedAt, asleepMin }])
    await sendNights(person, [nightOn(DAY, { ...bare, asleepMin: 402 })], { tracker: { ...WATCH, name: 'Zegarek; stary' } })

    const response = await as(person).get('/api/v1/nights/export')
    expect([response.status, response.headers.get('content-type'), response.headers.get('cache-control')]).toEqual([200, 'text/csv; charset=utf-8', 'no-store'])
    expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="baseline-noce-\d{4}-\d\d-\d\d\.csv"$/)
    // `text()` would take the mark at the beginning away.
    const [head, ...rows] = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await response.arrayBuffer()).split('\r\n')
    expect(head).toBe('\uFEFFDzień;Urządzenie;Zaśnięcie;Pobudka;Sen (min);Sen głęboki (min);Sen REM (min);Sen lekki (min);Tętno spoczynkowe (/min);HRV (ms);Oddechy (/min)')
    expect(rows).toEqual([
      '2026-06-09;OpenStrap Edge;2026-06-08 23:30;2026-06-09 07:30;431;;;;;;',
      '2026-06-10;OpenStrap Edge;2026-06-09 23:30;2026-06-10 07:30;431;82;97;252;52;64,2;14,1',
      '2026-06-10;"Zegarek; stary";2026-06-09 23:30;2026-06-10 07:30;402;;;;;;',
      ''
    ])

    // The clock is that of the person, wherever the server stands.
    await as(person).put('/api/v1/me/profile', { ...validProfile, timeZone: 'America/New_York' })
    expect(await (await as(person).get('/api/v1/nights/export')).text()).toContain('2026-06-10;OpenStrap Edge;2026-06-09 17:30;2026-06-10 01:30;')
  })

  it('of a whole year come in at once', async () => {
    const person = await createPerson()
    const habit = { name: 'Siedem godzin snu', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: { type: 'daily' }, templateId: null, auto: { type: 'sleep', hours: 7 }, effectiveFrom: day(-1) }
    expect((await as(person).put(`/api/v1/habits/${newId()}`, habit)).status).toBe(200)
    const year = Array.from({ length: MAX_NIGHTS_AT_ONCE }, (_, index) => nightOn(day(-index)))
    expect(await saved(sendNights(person, year, { complete: { from: day(1 - MAX_NIGHTS_AT_ONCE), to: DAY } }))).toEqual({ saved: MAX_NIGHTS_AT_ONCE, removed: 0 })
    expect(await nightsOf(person, day(-400), DAY)).toHaveLength(MAX_NIGHTS_AT_ONCE)
    // Nights from before the habit earn nothing: the two days since it began do.
    const { progress } = (await (await as(person).get(`/api/v1/today?date=${DAY}`)).json()) as { progress: { overall: { xp: number } } }
    expect(progress.overall.xp).toBe(2 * ACTIVITY_RULES.habit_kept.xp)
  })
})

describe('one night', () => {
  // The eight hours of a night are 960 half minutes.
  const STAGES = `${'a'.repeat(10)}${'l'.repeat(500)}${'d'.repeat(200)}${'r'.repeat(240)}${'a'.repeat(10)}`
  const STRAP = { id: 'baseline.strap.5AB', name: 'WHOOP 5.0' }

  const closely = async (person: Person, date = DAY): Promise<NightDetail> => {
    const response = await as(person).get(`/api/v1/nights/${date}`)
    if (response.status !== 200) throw new Error(`${response.status} ${await response.text()}`)
    return (await response.json()) as NightDetail
  }
  /** Nothing but the values given, by their place. */
  const only = (length: number, values: Record<number, number>) => Array.from({ length }, (_, index) => values[index] ?? null)
  const heartDay = (date: string, beats: Record<number, number>, hrv: Record<number, number> = {}) => ({ date, beats: only(PIECES, beats), stillBeats: only(PIECES, {}), hrv: only(PIECES, hrv) })
  const sendHeart = async (person: Person, tracker: typeof STRAP, ...days: ReturnType<typeof heartDay>[]) => expect((await as(person).put('/api/v1/heart', { tracker, days })).status).toBe(200)

  it('keeps its timeline as it came, and loses it when the night comes without one', async () => {
    const person = await createPerson()
    const night = nightOn(DAY, { stages: STAGES })
    expect(await saved(sendNights(person, [night]))).toEqual({ saved: 1, removed: 0 })
    expect(await saved(sendNights(person, [night]))).toEqual({ saved: 0, removed: 0 })
    expect(await closely(person)).toEqual({ night: (await nightsOf(person, DAY))[0], stages: STAGES, heart: null })
    expect(await saved(sendNights(person, [nightOn(DAY, { stages: STAGES.replace('d', 'r') })]))).toEqual({ saved: 1, removed: 0 })

    // It is counted from the beginning of the night: left out, the old one is not kept the way a pulse is.
    expect(await saved(sendNights(person, [nightOn(DAY)]))).toEqual({ saved: 1, removed: 0 })
    expect(await closely(person)).toMatchObject({ night: nightOn(DAY), stages: null })
    expect(await saved(sendNights(person, [nightOn(DAY, { stages: null })]))).toEqual({ saved: 0, removed: 0 })
  })

  it('is listed without its timeline: the list is asked for a year at once', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(DAY, { stages: STAGES })])
    const [listed] = await nightsOf(person, DAY)
    expect(listed).toMatchObject(nightOn(DAY))
    expect(listed).not.toHaveProperty('stages')
  })

  it('has no timeline of other letters, or longer than itself', async () => {
    const person = await createPerson()
    const problems = async (stages: string, extra: Partial<NightInput> = {}) => {
      const response = await sendNights(person, [nightOn(DAY, { stages, ...extra })])
      const body = (await response.json()) as { issues?: { path: string }[] }
      return [response.status, [...new Set(body.issues?.map((issue) => issue.path))]]
    }
    for (const stages of ['', 'lldx', 'LLD', 'l d']) expect(await problems(stages), stages).toEqual([422, ['nights.0.stages']])
    expect(await problems('l'.repeat(961))).toEqual([422, ['nights.0.stages']])
    // A whole day is the longest night there is, and its timeline the longest too.
    const whole = { startedAt: `${day(-1)}T05:30:00.000Z` }
    expect(await problems('l'.repeat(MAX_STAGES + 1), whole)).toEqual([422, ['nights.0.stages']])
    expect(await nightsOf(person, DAY)).toEqual([])
    expect((await problems('l'.repeat(MAX_STAGES), whole))[0]).toBe(200)
  })

  it('is the one that counts on its day, and there has to be one', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(DAY, { stages: STAGES })])
    await sendNights(person, [nightOn(DAY, { asleepMin: 300, stages: 's'.repeat(900) })], { tracker: WATCH })
    expect(await closely(person)).toMatchObject({ night: { tracker: EDGE.id, asleepMin: 431 }, stages: STAGES })
    await as(person).put('/api/v1/trackers/main', { id: WATCH.id })
    expect(await closely(person)).toMatchObject({ night: { tracker: WATCH.id, asleepMin: 300 }, stages: 's'.repeat(900) })

    const missing = await as(person).get(`/api/v1/nights/${day(1)}`)
    expect([missing.status, await missing.json()]).toMatchObject([404, { code: 'not_found' }])
    expect((await as(person).get('/api/v1/nights/yesterday')).status).toBe(422)
    // The table for a spreadsheet lives next door, and is not taken for a day.
    expect((await as(person).get('/api/v1/nights/export')).headers.get('content-type')).toBe('text/csv; charset=utf-8')
  })

  it('comes with the pulse from falling asleep to waking up, each piece from one tracker', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(DAY)])
    expect((await closely(person)).heart).toBeNull()
    // In Warsaw the night began at 23:30, in piece 282 of the evening, and ended at 7:30, where piece 90 of the morning begins.
    await sendHeart(person, STRAP, heartDay(day(-1), { 281: 80, 282: 62, 287: 58 }, { 282: 40, 287: 45 }), heartDay(DAY, { 0: 55, 1: 54, 89: 60, 90: 75 }, { 0: 50, 89: 48 }))
    await sendHeart(person, WATCH, heartDay(day(-1), { 282: 99, 283: 70 }, { 282: 9, 283: 30, 287: 9 }), heartDay(DAY, { 1: 99, 2: 66 }, { 0: 9, 1: 9, 2: 33 }))
    const { night, heart } = await closely(person)
    expect(heart).toEqual({
      startedAt: night.startedAt,
      everyMin: PIECE_MIN,
      beats: only(96, { 0: 62, 1: 70, 5: 58, 6: 55, 7: 54, 8: 66, 95: 60 }),
      // That of the tracker whose pulse counts in the piece, or none: never what another one measured.
      hrv: only(96, { 0: 40, 1: 30, 5: 45, 6: 50, 8: 33, 95: 48 })
    })

    // The main tracker for the pulse goes first, whichever of them measured the night.
    await as(person).put('/api/v1/trackers/main', { id: WATCH.id, signal: 'heart' })
    const chosen = await closely(person)
    expect(chosen.night.tracker).toBe(EDGE.id)
    expect([0, 1, 7, 8].map((piece) => [chosen.heart!.beats[piece], chosen.heart!.hrv[piece]])).toEqual([[99, 9], [70, 30], [99, 9], [66, 33]])
  })

  it('begins its pulse where a piece of the day does', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(DAY, { startedAt: `${day(-1)}T21:33:20.000Z`, endedAt: `${DAY}T05:26:40.000Z` })])
    await sendHeart(person, STRAP, heartDay(day(-1), { 281: 80, 282: 62 }), heartDay(DAY, { 89: 60, 90: 75 }))
    expect((await closely(person)).heart).toMatchObject({ startedAt: `${day(-1)}T21:30:00.000Z`, beats: only(96, { 0: 62, 95: 60 }) })
  })

  it('follows real time through the nights the clocks are changed in', async () => {
    const person = await createPerson()
    // On 29 March 2026 two o'clock in Warsaw became three: from 23:30 to 7:00 it was six and a half hours.
    await sendNights(person, [nightOn('2026-03-29', { startedAt: '2026-03-28T22:30:00.000Z', endedAt: '2026-03-29T05:00:00.000Z', asleepMin: 380 })])
    await sendHeart(person, STRAP, heartDay('2026-03-29', { 23: 50, 24: 99, 36: 52, 83: 54, 84: 99 }))
    expect((await closely(person, '2026-03-29')).heart!.beats).toEqual(only(78, { 29: 50, 30: 52, 77: 54 }))

    // On 26 October 2025 three o'clock became two again, and the hour between them came twice. A day keeps it once.
    await sendNights(person, [nightOn('2025-10-26', { startedAt: '2025-10-25T21:30:00.000Z', endedAt: '2025-10-26T06:00:00.000Z' })])
    await sendHeart(person, STRAP, heartDay('2025-10-26', { 24: 50, 35: 51, 36: 52 }))
    expect((await closely(person, '2025-10-26')).heart!.beats).toEqual(only(102, { 30: 50, 41: 51, 42: 50, 53: 51, 54: 52 }))
  })
})

describe('trackers', () => {
  it('appear with their first nights, and go by the name their app has now', async () => {
    const person = await createPerson()
    expect(await trackersOf(person)).toEqual([])
    await sendNights(person, [nightOn(day(-1)), nightOn(DAY)], { tracker: { ...EDGE, name: 'Edge' } })
    await sendNights(person, [])
    const [tracker, ...others] = await trackersOf(person)
    expect(tracker).toEqual({ ...EDGE, hasKey: false, nights: 2, lastNight: DAY, syncedAt: expect.any(String), main: true, measures: ['sleep'], mainFor: ['sleep'], joinedTo: null })
    expect(others).toEqual([])
  })

  it('have one night a day between them: that of the main one, or of whoever has one', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(day(-1)), nightOn(DAY)])
    await sendNights(person, [nightOn(DAY, { asleepMin: 300 }), nightOn(day(1), { asleepMin: 300 })], { tracker: WATCH })
    const counted = async () => (await nightsOf(person, day(-2), day(2))).map((night) => [night.date, night.tracker])
    // The one that was here first counts until the person says otherwise.
    expect(await counted()).toEqual([
      [day(-1), EDGE.id],
      [DAY, EDGE.id],
      [day(1), WATCH.id]
    ])

    const chosen = await as(person).put('/api/v1/trackers/main', { id: WATCH.id })
    expect(chosen.status).toBe(200)
    expect(await chosen.json()).toMatchObject({ items: [{ id: WATCH.id, main: true }, { id: EDGE.id, main: false }] })
    expect(await counted()).toEqual([
      [day(-1), EDGE.id],
      [DAY, WATCH.id],
      [day(1), WATCH.id]
    ])
    // New nights do not change the choice.
    await sendNights(person, [nightOn(day(2))])
    expect((await trackersOf(person)).map((tracker) => tracker.id)).toEqual([WATCH.id, EDGE.id])

    // Removed, also twice, it takes its nights along and the other one is the main one again.
    for (let time = 0; time < 2; time++) {
      const removed = await as(person).delete(`/api/v1/trackers/${WATCH.id}`)
      expect([removed.status, await removed.json()]).toEqual([200, { id: WATCH.id }])
    }
    expect(await counted()).toEqual([
      [day(-1), EDGE.id],
      [DAY, EDGE.id],
      [day(2), EDGE.id]
    ])
    expect(await trackersOf(person)).toMatchObject([{ id: EDGE.id, main: true }])
    expect((await as(person).put('/api/v1/trackers/main', { id: WATCH.id })).status).toBe(404)
  })
})

describe('trackers joined together', () => {
  const FILE = { id: 'whoop.export', name: 'WHOOP (z pliku)' }
  const join = (person: Person, id: string, to: string | null) => as(person).put(`/api/v1/trackers/${id}/joined`, { to })
  const listed = async (person: Person) => (await trackersOf(person)).map(({ id, joinedTo, main }) => [id, joinedTo, main])

  it('go as one, and each night stays that of the one which measured it', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(DAY)])
    await sendNights(person, [nightOn(DAY), nightOn(day(1))], { tracker: WATCH })
    await sendNights(person, [nightOn(day(-1)), nightOn(DAY), nightOn(day(1))], { tracker: FILE })
    const counted = async () => (await nightsOf(person, day(-2), day(2))).map((night) => night.tracker)
    expect(await counted()).toEqual([FILE.id, EDGE.id, WATCH.id])

    // Twice is the same as once. The file now comes right after the strap, before the watch.
    for (let time = 0; time < 2; time++) {
      const joined = await join(person, FILE.id, EDGE.id)
      expect(joined.status).toBe(200)
      expect(((await joined.json()) as { items: { id: string }[] }).items.map((tracker) => tracker.id)).toEqual([EDGE.id, FILE.id, WATCH.id])
    }
    expect(await listed(person)).toEqual([[EDGE.id, null, true], [FILE.id, EDGE.id, false], [WATCH.id, null, false]])
    expect(await counted()).toEqual([FILE.id, EDGE.id, FILE.id])

    // The same file taken in once more does not take them apart.
    await sendNights(person, [nightOn(day(-1))], { tracker: FILE })
    expect(await listed(person)).toEqual([[EDGE.id, null, true], [FILE.id, EDGE.id, false], [WATCH.id, null, false]])

    for (let time = 0; time < 2; time++) expect((await join(person, FILE.id, null)).status).toBe(200)
    expect(await listed(person)).toEqual([[EDGE.id, null, true], [WATCH.id, null, false], [FILE.id, null, false]])
    expect(await counted()).toEqual([FILE.id, EDGE.id, WATCH.id])
  })

  it('all stand under one, whichever of them is named', async () => {
    const person = await createPerson()
    for (const tracker of [EDGE, WATCH, FILE]) await sendNights(person, [nightOn(DAY)], { tracker })
    await join(person, FILE.id, WATCH.id)
    // What was joined to the watch goes along with it.
    await join(person, WATCH.id, EDGE.id)
    const together = [[EDGE.id, null, true], [WATCH.id, EDGE.id, false], [FILE.id, EDGE.id, false]]
    expect(await listed(person)).toEqual(together)
    // To one of those joined is to the same place, and the one in front cannot go under its own.
    await join(person, FILE.id, WATCH.id)
    await join(person, EDGE.id, FILE.id)
    expect(await listed(person)).toEqual(together)
    // Choosing one of them chooses them all.
    await join(person, EDGE.id, null)
    await sendNights(person, [nightOn(DAY)], { tracker: { id: 'com.example.ring', name: 'Pierścień' } })
    await as(person).put('/api/v1/trackers/main', { id: 'com.example.ring' })
    expect((await as(person).put('/api/v1/trackers/main', { id: FILE.id })).status).toBe(200)
    expect(await listed(person)).toEqual([...together, ['com.example.ring', null, false]])
  })

  it('stay when the one they are joined to is removed', async () => {
    const person = await createPerson()
    for (const tracker of [EDGE, FILE]) await sendNights(person, [nightOn(DAY)], { tracker })
    await join(person, FILE.id, EDGE.id)
    expect((await as(person).delete(`/api/v1/trackers/${EDGE.id}`)).status).toBe(200)
    expect(await listed(person)).toEqual([[FILE.id, null, true]])
    expect((await nightsOf(person, DAY)).map((night) => night.tracker)).toEqual([FILE.id])
  })

  it('have to be there, and to be two', async () => {
    const person = await createPerson()
    await sendNights(person, [nightOn(DAY)])
    expect((await join(person, EDGE.id, FILE.id)).status).toBe(404)
    expect((await join(person, FILE.id, EDGE.id)).status).toBe(404)
    expect((await join(person, FILE.id, null)).status).toBe(404)
    expect((await join(person, EDGE.id, EDGE.id)).status).toBe(422)
  })
})

describe('the key of a tracker', () => {
  const add = async (person: Person, name = 'Skrypt'): Promise<TrackerKey> => (await (await as(person).post('/api/v1/trackers', { id: newId(), name })).json()) as TrackerKey
  /** As a script would: with the key and nothing else. */
  const withKey = (key: string, nights: unknown[], extra = {}) => as(null).put('/api/v1/nights', { nights, ...extra }, { Authorization: `Bearer ${key}` })

  it('sends the nights of its tracker, without a session', async () => {
    const person = await createPerson()
    const { tracker, key } = await add(person)
    expect(tracker).toEqual({ id: tracker.id, name: 'Skrypt', hasKey: true, nights: 0, lastNight: null, syncedAt: null, main: true, measures: [], mainFor: ['sleep'], joinedTo: null })
    expect(key).toMatch(/^baseline_[A-Za-z0-9_-]{43}$/)

    expect(await saved(withKey(key, [nightOn(DAY), nightOn(day(1))]))).toEqual({ saved: 2, removed: 0 })
    expect(await saved(withKey(key, [nightOn(DAY)], { complete: { from: DAY, to: day(1) } }))).toEqual({ saved: 0, removed: 1 })
    expect((await nightsOf(person, DAY, day(1))).map((night) => [night.date, night.tracker])).toEqual([[DAY, tracker.id]])
    expect(await trackersOf(person)).toMatchObject([{ nights: 1, lastNight: DAY, syncedAt: expect.any(String) }])

    // It speaks for itself only.
    const other = await withKey(key, [nightOn(DAY)], { tracker: EDGE })
    expect([other.status, await other.json()]).toMatchObject([422, { issues: [{ path: 'tracker' }] }])
    expect(await trackersOf(person)).toHaveLength(1)
  })

  it('opens nothing else', async () => {
    const person = await createPerson()
    const { key } = await add(person)
    await withKey(key, [nightOn(DAY)])
    const opened: string[] = []
    for (const endpoint of endpoints.filter(needsSession)) {
      const path = endpoint.route.path.replace(/\{[^}]+\}/g, '0193c1d2-0000-7000-8000-000000000000')
      const response = await app.request(path, { method: endpoint.route.method.toUpperCase(), headers: { Authorization: `Bearer ${key}` } })
      if (response.status !== 401) opened.push(endpointId(endpoint))
    }
    expect(opened).toEqual(['syncNights'])
    // Not even the night it sent itself.
    expect((await as(null).get(`/api/v1/nights/${DAY}`, { Authorization: `Bearer ${key}` })).status).toBe(401)
    expect((await as(person).get(`/api/v1/nights/${DAY}`)).status).toBe(200)
  })

  it('is told once, can be replaced, and goes away with its tracker', async () => {
    const person = await createPerson()
    const { tracker, key } = await add(person)
    await withKey(key, [nightOn(DAY)])
    // Added again, the tracker stays what it was: the first key works and no second one is given.
    expect((await as(person).post('/api/v1/trackers', { id: tracker.id, name: 'Inna' })).status).toBe(409)
    expect((await withKey(key, [])).status).toBe(200)

    const renewed = (await (await as(person).post(`/api/v1/trackers/${tracker.id}/key`)).json()) as TrackerKey
    expect(renewed.tracker).toMatchObject({ id: tracker.id, name: 'Skrypt', nights: 1 })
    const refused = await withKey(key, [nightOn(day(1))])
    expect([refused.status, await refused.json()]).toMatchObject([401, { code: 'unauthorized' }])
    expect(await saved(withKey(renewed.key, [nightOn(day(1))]))).toEqual({ saved: 1, removed: 0 })

    await as(person).delete(`/api/v1/trackers/${tracker.id}`)
    expect((await withKey(renewed.key, [nightOn(DAY)])).status).toBe(401)
    expect((await as(person).post(`/api/v1/trackers/${tracker.id}/key`)).status).toBe(404)
    expect(await nightsOf(person, DAY, day(1))).toEqual([])
    expect((await withKey('baseline_made-up', [nightOn(DAY)])).status).toBe(401)
  })
})
