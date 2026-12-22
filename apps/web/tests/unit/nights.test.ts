import { MAX_NIGHTS_AT_ONCE, type Night, type NightInput, NightsInputSchema, type Tracker, addDays } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { NIGHT_METRICS, clockText, inPieces, nightText, nightValue, usualOf, usualText, valuesOf, yearSaid } from '../../app/utils/nights'

const night: Night = {
  date: '2026-12-18',
  tracker: 'wtf.openstrap.openstrap_edge',
  startedAt: '2026-12-17T21:40:00.000Z',
  endedAt: '2026-12-18T05:10:00.000Z',
  asleepMin: 431,
  deepMin: 82,
  remMin: 97,
  lightMin: 252,
  restingHr: 52.4,
  hrvMs: 64.2,
  breathsPerMin: 14.06,
  updatedAt: '2026-12-18T06:00:00.000Z'
}

// A space between a number and its unit, except in a rate: "64 ms", "52/min".
describe('a night in words', () => {
  it('gives every number its unit', () => {
    expect(NIGHT_METRICS.map(metric => nightText(metric, nightValue(night, metric)!))).toEqual(['7 h 11 min', '64 ms', '52/min', '14,1/min'])
  })

  it('says nothing for what was not measured', () => {
    expect(nightValue({ ...night, hrvMs: null }, 'hrv')).toBeNull()
  })

  it('compares a night with those the same tracker measured before it', () => {
    const before = Array.from({ length: 12 }, (_, index): Night => ({ ...night, date: `2026-12-${String(17 - index).padStart(2, '0')}`, ...(index < 10 ? { hrvMs: 60 } : { hrvMs: 90, tracker: 'another' }) }))
    const strap: Tracker = { id: night.tracker, name: 'Opaska', hasKey: false, nights: 11, lastNight: night.date, syncedAt: null, main: true, joinedTo: null }
    const another: Tracker = { ...strap, id: 'another', main: false }
    expect(usualOf([night, ...before], night, 'hrv', [strap, another])).toEqual({ low: 60, high: 60 })
    expect(usualOf([night, ...before.slice(1)], night, 'hrv', [strap, another])).toBeNull()
    // Joined together they are one, whichever of them measured the night.
    const joined = [strap, { ...another, joinedTo: strap.id }]
    expect(usualOf([night, ...before.slice(1)], night, 'hrv', joined)).toEqual({ low: 60, high: 90 })
    expect(usualOf([night, ...before.slice(1)], { ...night, tracker: 'another' }, 'hrv', joined)).toEqual({ low: 60, high: 90 })
  })

  it('names a range once when both ends read the same', () => {
    // The spaces inside a length of time and before a unit are the kind a line does not break at.
    expect(usualText('asleep', { low: 400.4, high: 485 })).toBe('6\u00A0h\u00A040\u00A0min – 8\u00A0h\u00A05\u00A0min')
    expect(usualText('hrv', { low: 57.6, high: 71.2 })).toBe('58–71\u00A0ms')
    expect(usualText('breaths', { low: 13.8, high: 14.5 })).toBe('13,8–14,5/min')
    expect(usualText('restingHr', { low: 51.8, high: 52.3 })).toBe('52/min')
  })

  it('says the year of a night only when it is not this one', () => {
    expect([yearSaid('2026-01-01', '2026-12-18'), yearSaid('2025-12-31', '2026-12-18')]).toEqual([undefined, 'numeric'])
  })

  it('says when the night began and ended on the clock of the person, and how much of it was sleep', () => {
    // In December Warsaw is an hour ahead of UTC: asleep at 22:40 and up at 6:10, seven and a half hours later.
    const said = (['fellAsleep', 'wokeUp', 'awake', 'share', 'deep', 'rem', 'light'] as const).map(number => nightText(number, nightValue(night, number, 'Europe/Warsaw')!))
    expect(said).toEqual(['22:40', '06:10', '19 min', '96%', '1 h 22 min', '1 h 37 min', '4 h 12 min'])
    expect(nightText('fellAsleep', nightValue(night, 'fellAsleep', 'America/New_York')!)).toBe('16:40')
    expect(nightValue({ ...night, deepMin: null }, 'deep')).toBeNull()
  })

  it('writes an hour of the clock from the minutes since noon, around midnight too', () => {
    expect([0, 690, 719.6, 720, 750, 1140, 1439].map(clockText)).toEqual(['12:00', '23:30', '00:00', '00:00', '00:30', '07:00', '11:59'])
  })

  it('names what is usual for an hour, a share and a length the way each is written', () => {
    expect(usualText('fellAsleep', { low: 690.4, high: 745 })).toBe('23:30–00:25')
    expect(usualText('wokeUp', { low: 1139.6, high: 1140.2 })).toBe('07:00')
    expect(usualText('share', { low: 0.884, high: 0.931 })).toBe('88–93%')
    expect(usualText('share', { low: 0.931, high: 0.934 })).toBe('93%')
    expect(usualText('awake', { low: 18.2, high: 61 })).toBe('18\u00A0min – 1\u00A0h\u00A01\u00A0min')
    expect(usualText('deep', { low: 70, high: 70.3 })).toBe('1\u00A0h\u00A010\u00A0min')
  })

  it('hands the rules for many nights one number of each, under the tracker it is shown under', () => {
    const strap: Tracker = { id: night.tracker, name: 'Opaska', hasKey: false, nights: 1, lastNight: night.date, syncedAt: null, main: true, measures: ['sleep'], mainFor: ['sleep'], joinedTo: null }
    const old: Tracker = { ...strap, id: 'old', main: false, mainFor: [], joinedTo: strap.id }
    const nights = [{ ...night, date: '2026-12-17', tracker: 'old' }, night]
    expect(valuesOf(nights, 'awake', [strap, old])).toEqual([{ date: '2026-12-17', tracker: night.tracker, value: 19 }, { date: '2026-12-18', tracker: night.tracker, value: 19 }])
    expect(valuesOf(nights, 'wokeUp', [strap], 'Europe/Warsaw').map(({ tracker, value }) => [tracker, value])).toEqual([['old', 1090], [night.tracker, 1090]])
  })
})

describe('the nights of a file', () => {
  const on = (date: string): NightInput => {
    const { tracker: _, updatedAt: __, ...measured } = night
    return { ...measured, date, startedAt: `${addDays(date, -1)}T21:40:00.000Z`, endedAt: `${date}T05:10:00.000Z`, stages: null }
  }

  it('go in pieces the server takes, and each night in one of them', () => {
    // Every other day, so that there are days without a night where two pieces meet.
    const nights = Array.from({ length: 2 * MAX_NIGHTS_AT_ONCE + 1 }, (_, index) => on(addDays('2022-01-01', 2 * index)))
    const pieces = inPieces(nights)
    expect(pieces.map(piece => piece.nights.length)).toEqual([MAX_NIGHTS_AT_ONCE, MAX_NIGHTS_AT_ONCE, 1])
    expect(pieces.flatMap(piece => piece.nights)).toEqual(nights)
    expect(pieces.filter(piece => !NightsInputSchema.safeParse(piece).success)).toEqual([])
  })

  it('answer for every day from the first to the last, and for none twice', () => {
    const nights = Array.from({ length: MAX_NIGHTS_AT_ONCE + 5 }, (_, index) => on(addDays('2022-01-01', 2 * index)))
    const spans = inPieces(nights).map(piece => piece.complete)
    expect([spans[0]!.from, spans.at(-1)!.to]).toEqual([nights[0]!.date, nights.at(-1)!.date])
    expect(spans[1]!.from).toBe(addDays(spans[0]!.to, 1))
    expect(inPieces([])).toEqual([])
  })
})
