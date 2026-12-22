import { describe, expect, it } from 'vitest'
import {
  MAX_STAGES,
  NightDetailSchema,
  type NightInput,
  NightInputSchema,
  NightSchema,
  type NightsInput,
  NightsInputSchema,
  TrackerInputSchema,
  USUAL_MIN_NIGHTS,
  USUAL_WINDOW_DAYS,
  WEEKS_FROM_DAYS,
  WEEK_MIN_NIGHTS,
  addDays,
  keptByFacts,
  nightLines,
  sleepHoursOf,
  usualRange,
  weeklyMeans
} from '../src'

const TODAY = '2026-12-18'
const LAST = { date: TODAY, tracker: 'edge' }

describe('sleepHoursOf', () => {
  it('gives hours with one decimal place', () => {
    expect([0, 3, 60, 437, 450, 480].map((asleepMin) => sleepHoursOf({ asleepMin }))).toEqual([0, 0.1, 1, 7.3, 7.5, 8])
  })

  it('keeps a habit of sleeping at least as long as the screen says', () => {
    // 6 h 57 min is shown as 7 h.
    expect(sleepHoursOf({ asleepMin: 417 })).toBe(7)
    expect(keptByFacts({ type: 'sleep', hours: 7 }, { workouts: 0, journalKinds: [], sleepHours: sleepHoursOf({ asleepMin: 417 }) })).toBe(true)
    expect(keptByFacts({ type: 'sleep', hours: 7 }, { workouts: 0, journalKinds: [], sleepHours: sleepHoursOf({ asleepMin: 416 }) })).toBe(false)
  })
})

describe('usualRange', () => {
  /** One night for each value, the last of them yesterday. */
  const nights = (values: (number | null)[], tracker = 'edge') => values.map((value, index) => ({ date: addDays(TODAY, index - values.length), tracker, value }))

  it('says nothing about few nights', () => {
    expect(usualRange([], LAST)).toBeNull()
    expect(usualRange(nights(Array.from({ length: USUAL_MIN_NIGHTS - 1 }, () => 60)), LAST)).toBeNull()
    expect(usualRange(nights(Array.from({ length: USUAL_MIN_NIGHTS }, () => 60)), LAST)).toEqual({ low: 60, high: 60 })
  })

  it('leaves out the odd night at each end', () => {
    const values = [420, 430, 440, 450, 460, 470, 480, 490, 500, 510, 60]
    const range = usualRange(nights(values), LAST)!
    expect(range.low).toBe(420)
    expect(range.high).toBe(500)
    // Out of order, the answer is the same.
    expect(usualRange(nights([...values].reverse()), LAST)).toEqual(range)
  })

  it('does not count the night it is about, nor what came after', () => {
    const before = nights(Array.from({ length: 12 }, () => 50))
    expect(usualRange([...before, { ...LAST, value: 500 }, { ...LAST, date: addDays(TODAY, 1), value: 900 }], LAST)).toEqual({ low: 50, high: 50 })
  })

  it('does not mix what two devices measured', () => {
    const before = nights(Array.from({ length: 20 }, (_, index) => (index < 10 ? 90 : 50)))
    expect(usualRange(before, LAST)).toEqual({ low: 50, high: 90 })
    const changed = [...nights(Array.from({ length: 20 }, () => 90), 'another').slice(0, 10), ...before.slice(10)]
    expect(usualRange(changed, LAST)).toEqual({ low: 50, high: 50 })
    // Just after the change there is nothing to compare with yet.
    expect(usualRange(changed.slice(0, -1), LAST)).toBeNull()
    expect(usualRange(changed, { ...LAST, tracker: 'another' })).toEqual({ low: 90, high: 90 })
  })

  it('looks back four weeks and no further', () => {
    const recent = nights(Array.from({ length: USUAL_WINDOW_DAYS }, () => 50))
    const older = { ...LAST, date: addDays(TODAY, -USUAL_WINDOW_DAYS - 1), value: 900 }
    expect(recent[0]!.date).toBe(addDays(TODAY, -USUAL_WINDOW_DAYS))
    expect(usualRange([older, ...recent], LAST)).toEqual({ low: 50, high: 50 })
    // Nights before the window do not make up for the missing ones either.
    expect(usualRange([older, ...recent.slice(-USUAL_MIN_NIGHTS + 1)], LAST)).toBeNull()
  })

  it('skips nights without the value', () => {
    expect(usualRange(nights([...Array.from({ length: USUAL_MIN_NIGHTS - 1 }, () => 40), null, null]), LAST)).toBeNull()
    expect(usualRange(nights([null, ...Array.from({ length: USUAL_MIN_NIGHTS }, () => 40), null]), LAST)).toEqual({ low: 40, high: 40 })
  })
})

const night: NightInput = {
  date: TODAY,
  startedAt: '2026-12-17T22:10:00.000Z',
  endedAt: '2026-12-18T05:40:00.000Z',
  asleepMin: 420,
  deepMin: 80,
  remMin: 95,
  lightMin: 245,
  restingHr: 52,
  hrvMs: 64.2,
  breathsPerMin: 14.1,
  stages: null
}

describe('weeklyMeans', () => {
  it('gives the mean of each week that has enough nights, on its Monday', () => {
    // 14 December 2026 is a Monday.
    const days = [
      { date: '2026-12-16', value: 9 },
      { date: '2026-12-14', value: 6 },
      { date: '2026-12-20', value: 6 },
      ...Array.from({ length: WEEK_MIN_NIGHTS - 1 }, (_, index) => ({ date: `2026-12-2${1 + index}`, value: 1 })),
      { date: '2026-12-13', value: 8 },
      { date: '2026-12-08', value: 8 },
      { date: '2026-12-07', value: 8 }
    ]
    expect(weeklyMeans(days)).toEqual([
      { date: '2026-12-07', value: 8 },
      { date: '2026-12-14', value: 7 }
    ])
    expect(weeklyMeans([])).toEqual([])
  })
})

describe('nightLines', () => {
  const FIRST = '2026-06-01'
  /** A night every `step` days, from the day `from` after the first. */
  const every = (tracker: string, step: number, from: number, to: number, value: number | null = 60) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, index) => ({ date: addDays(FIRST, from + index * step), tracker, value }))

  it('draws every tracker on its own', () => {
    const { weekly, lines } = nightLines([...every('strap', 1, 0, 2), ...every('watch', 1, 3, 4, 50), ...every('strap', 1, 5, 5, 61), ...every('phone', 1, 6, 8, null)])
    expect(weekly).toBe(false)
    expect(lines.map(({ tracker, points }) => [tracker, points.map(({ value }) => value)])).toEqual([
      ['strap', [60, 60, 60, 61]],
      ['watch', [50, 50]]
    ])
    expect(nightLines([])).toEqual({ weekly: false, lines: [] })
  })

  it('shows weeks when there are more days than can be told apart', () => {
    expect(nightLines(every('strap', 1, 0, WEEKS_FROM_DAYS)).weekly).toBe(false)
    const { weekly, lines } = nightLines(every('strap', 1, 0, WEEKS_FROM_DAYS + 1))
    expect(weekly).toBe(true)
    // 1 June 2026 is a Monday, and the three days after the last whole week are just enough for another one.
    expect(lines).toEqual([{ tracker: 'strap', points: every('strap', 7, 0, 119).map(({ date, value }) => ({ date, value })) }])
  })

  it('leaves out a tracker without a single whole week, unless there is nothing but such', () => {
    const long = every('strap', 1, 0, 200)
    expect(nightLines([...long, ...every('watch', 30, 201, 290)]).lines.map(({ tracker }) => tracker)).toEqual(['strap'])
    const rare = every('strap', 7, 0, 210)
    expect(nightLines(rare)).toEqual({ weekly: false, lines: [{ tracker: 'strap', points: rare.map(({ date, value }) => ({ date, value })) }] })
  })
})

describe('NightInput', () => {
  const problems = (change: Partial<NightInput>) => NightInputSchema.safeParse({ ...night, ...change }).error?.issues.map((issue) => issue.path.join('.')) ?? []

  it('accepts a night with everything, and one with the times alone', () => {
    expect(problems({})).toEqual([])
    const { date, startedAt, endedAt, asleepMin } = night
    expect(NightInputSchema.parse({ date, startedAt, endedAt, asleepMin })).toEqual({
      ...night,
      deepMin: null,
      remMin: null,
      lightMin: null,
      restingHr: null,
      hrvMs: null,
      breathsPerMin: null
    })
  })

  it('needs an end after the start, at most a day later', () => {
    expect(problems({ endedAt: night.startedAt, asleepMin: 0 })).toEqual(['endedAt'])
    expect(problems({ endedAt: '2026-12-17T20:00:00.000Z' })).toEqual(['endedAt'])
    expect(problems({ endedAt: '2026-12-18T22:10:00.000Z' })).toEqual([])
    expect(problems({ endedAt: '2026-12-18T22:11:00.000Z' })).toEqual(['endedAt'])
  })

  it('cannot have more sleep than the night is long', () => {
    expect(problems({ asleepMin: 450 })).toEqual([])
    expect(problems({ asleepMin: 451 })).toEqual(['asleepMin'])
  })

  it('does not take what a wrist cannot measure', () => {
    expect(problems({ restingHr: 0 })).toEqual(['restingHr'])
    expect(problems({ hrvMs: 900 })).toEqual(['hrvMs'])
    expect(problems({ breathsPerMin: 90 })).toEqual(['breathsPerMin'])
  })

  it('belongs to the day it ended on, by any clock on Earth', () => {
    expect(problems({ date: addDays(TODAY, -1) })).toEqual([])
    expect(problems({ date: addDays(TODAY, 1) })).toEqual([])
    expect(problems({ date: addDays(TODAY, -2) })).toEqual(['date'])
    expect(problems({ date: addDays(TODAY, 2) })).toEqual(['date'])
    // Noon on Kiritimati, where it is already the 19th, and half past one in the morning of a day that begins at three.
    expect(problems({ startedAt: '2026-12-19T04:00:00+14:00', endedAt: '2026-12-19T12:00:00+14:00', date: '2026-12-19' })).toEqual([])
    expect(problems({ startedAt: '2026-12-17T19:00:00-11:00', endedAt: '2026-12-18T01:30:00-11:00', asleepMin: 300, date: '2026-12-17' })).toEqual([])
  })

  it('may say what every half a minute was, for no longer than it lasted', () => {
    // Seven and a half hours are 900 half minutes.
    expect(problems({ stages: `${'a'.repeat(20)}${'l'.repeat(400)}${'d'.repeat(200)}${'r'.repeat(200)}${'s'.repeat(60)}${'-'.repeat(20)}` })).toEqual([])
    expect(problems({ stages: 'l' })).toEqual([])
    expect(problems({ stages: 'l'.repeat(901) })).toEqual(['stages'])
    // The last half minute may have begun and not ended.
    expect(problems({ endedAt: '2026-12-18T05:40:01.000Z', stages: 'l'.repeat(901) })).toEqual([])
    expect(problems({ endedAt: '2026-12-18T05:40:01.000Z', stages: 'l'.repeat(902) })).toEqual(['stages'])
    for (const stages of ['', 'L', 'lx', 'l l', 'w']) expect(problems({ stages }), stages).toEqual(['stages'])
    // A whole day of them is the most there can be.
    const whole = { endedAt: '2026-12-18T22:10:00.000Z' }
    expect(problems({ ...whole, stages: '-'.repeat(MAX_STAGES) })).toEqual([])
    expect(problems({ ...whole, stages: '-'.repeat(MAX_STAGES + 1) })).toContain('stages')
  })

  it('is listed without its timeline, which only the answer about one night has', () => {
    expect(Object.keys(NightSchema.shape)).not.toContain('stages')
    expect(Object.keys(NightDetailSchema.shape)).toEqual(['night', 'stages', 'heart'])
  })
})

describe('NightsInput', () => {
  const problems = (input: Partial<NightsInput>) => NightsInputSchema.safeParse({ nights: [night], ...input }).error?.issues.map((issue) => issue.path.join('.')) ?? []
  const on = (date: string): NightInput => ({ ...night, date })

  it('needs nothing but the nights', () => {
    expect(NightsInputSchema.parse({ nights: [night] })).toEqual({ tracker: null, complete: null, nights: [night] })
    expect(problems({ nights: [] })).toEqual([])
  })

  it('has one night a day', () => {
    expect(problems({ nights: [on(TODAY), on(addDays(TODAY, -1))] })).toEqual([])
    expect(problems({ nights: [on(TODAY), on(addDays(TODAY, -1)), on(TODAY)] })).toEqual(['nights.2.date'])
  })

  it('is complete only for days it can be complete for', () => {
    expect(problems({ complete: { from: TODAY, to: TODAY } })).toEqual([])
    expect(problems({ complete: { from: addDays(TODAY, 1), to: TODAY }, nights: [] })).toEqual(['complete.to'])
    expect(problems({ complete: { from: addDays(TODAY, -9), to: addDays(TODAY, -1) } })).toEqual(['nights.0.date'])
  })
})

describe('TrackerInput', () => {
  it('is named by a package or a UUID, and never by what would change an address', () => {
    const accepted = (id: string) => TrackerInputSchema.safeParse({ id, name: 'Opaska' }).success
    expect(['wtf.openstrap.openstrap_edge', '0193c1d2-0000-7000-8000-000000000000', 'com.example.Watch2'].filter(accepted)).toHaveLength(3)
    expect(['', ' ', '..', '.a', 'a/b', 'a?b', 'a b', 'ą', 'a'.repeat(201)].filter(accepted)).toEqual([])
  })
})
