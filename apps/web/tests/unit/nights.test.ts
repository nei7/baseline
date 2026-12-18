import type { Night } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { NIGHT_METRICS, nightText, nightValue, usualOf, usualText } from '../../app/utils/nights'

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
    expect(usualOf([night, ...before], night, 'hrv')).toEqual({ low: 60, high: 60 })
    expect(usualOf([night, ...before.slice(1)], night, 'hrv')).toBeNull()
  })

  it('names a range once when both ends read the same', () => {
    // The spaces inside a length of time and before a unit are the kind a line does not break at.
    expect(usualText('asleep', { low: 400.4, high: 485 })).toBe('6\u00A0h\u00A040\u00A0min – 8\u00A0h\u00A05\u00A0min')
    expect(usualText('hrv', { low: 57.6, high: 71.2 })).toBe('58–71\u00A0ms')
    expect(usualText('breaths', { low: 13.8, high: 14.5 })).toBe('13,8–14,5/min')
    expect(usualText('restingHr', { low: 51.8, high: 52.3 })).toBe('52/min')
  })
})
