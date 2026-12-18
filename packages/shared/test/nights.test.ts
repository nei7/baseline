import { describe, expect, it } from 'vitest'
import { type NightInput, NightInputSchema, USUAL_MIN_NIGHTS, USUAL_WINDOW_DAYS, addDays, keptByFacts, sleepHoursOf, usualRange } from '../src'

const TODAY = '2026-12-18'
const LAST = { date: TODAY, source: 'edge' }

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
  const nights = (values: (number | null)[], source = 'edge') => values.map((value, index) => ({ date: addDays(TODAY, index - values.length), source, value }))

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
    expect(usualRange(changed, { ...LAST, source: 'another' })).toEqual({ low: 90, high: 90 })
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

describe('NightInput', () => {
  const night: NightInput = {
    startedAt: '2026-12-17T22:10:00.000Z',
    endedAt: '2026-12-18T05:40:00.000Z',
    asleepMin: 420,
    deepMin: 80,
    remMin: 95,
    lightMin: 245,
    restingHr: 52,
    hrvMs: 64.2,
    breathsPerMin: 14.1,
    source: 'wtf.openstrap.openstrap_edge'
  }
  const problems = (change: Partial<NightInput>) => NightInputSchema.safeParse({ ...night, ...change }).error?.issues.map((issue) => issue.path.join('.')) ?? []

  it('accepts a night with everything, and one with the times alone', () => {
    expect(problems({})).toEqual([])
    expect(problems({ deepMin: null, remMin: null, lightMin: null, restingHr: null, hrvMs: null, breathsPerMin: null })).toEqual([])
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
})
