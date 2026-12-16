import type { Repeat } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { formatMinutes, monthGrid, repeatText, shiftMonth, timeRange } from '../../app/utils/plan'

describe('monthGrid', () => {
  it('shows whole weeks from Monday, with the days around the month', () => {
    const december = monthGrid('2026-12-16')
    // 1 December 2026 is a Tuesday, the 31st a Thursday.
    expect(december).toHaveLength(5)
    expect(december[0]).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect(december.at(-1)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'])
  })

  it('has as many weeks as the month touches', () => {
    // February 2027 starts on a Monday and has exactly four weeks; August 2026 starts on a Saturday and touches six.
    expect(monthGrid('2027-02-10')).toHaveLength(4)
    expect(monthGrid('2026-08-01')).toHaveLength(6)
    expect(monthGrid('2026-08-01')[0]![5]).toBe('2026-08-01')
  })

  it('knows a leap year', () => {
    expect(monthGrid('2028-02-01').flat()).toContain('2028-02-29')
    expect(monthGrid('2027-02-01').flat()).not.toContain('2027-02-29')
  })
})

describe('shiftMonth', () => {
  it('goes to the first day of the month before or after, across the year', () => {
    expect(shiftMonth('2026-12-16', 1)).toBe('2027-01-01')
    expect(shiftMonth('2027-01-01', -1)).toBe('2026-12-01')
    expect(shiftMonth('2026-12-01', -12)).toBe('2025-12-01')
    expect(shiftMonth('2026-05-31', 1)).toBe('2026-06-01')
  })
})

describe('timeRange', () => {
  it('says when something starts and, with a length, when it ends', () => {
    expect(timeRange({ time: '17:00', durationMin: 45 })).toBe('17:00–17:45')
    expect(timeRange({ time: '17:00', durationMin: null })).toBe('17:00')
    expect(timeRange({ time: null, durationMin: 45 })).toBeNull()
  })
})

describe('formatMinutes', () => {
  it('uses hours once there is one', () => {
    expect(formatMinutes(45)).toBe('45 min')
    expect(formatMinutes(60)).toBe('1 h')
    expect(formatMinutes(90)).toBe('1 h 30 min')
  })
})

describe('repeatText', () => {
  // Stands in for the translations: the key and the number are what matters here.
  const t = (key: string, named?: Record<string, unknown>) => `${key}(${String(named?.n)})`
  const rule = (repeat: Partial<Repeat> & Pick<Repeat, 'every'>): Repeat => ({ interval: 1, weekdays: [], until: null, ...repeat })

  it('names the rule', () => {
    expect(repeatText(rule({ every: 'day', interval: 3 }), t)).toBe('plan.repeat.day(3)')
    expect(repeatText(rule({ every: 'month' }), t)).toBe('plan.repeat.month(1)')
  })

  it('adds the weekdays of a weekly rule, Monday first', () => {
    expect(repeatText(rule({ every: 'week', weekdays: [5, 1] }), t)).toBe('plan.repeat.week(1): pon., pt.')
    expect(repeatText(rule({ every: 'week' }), t)).toBe('plan.repeat.week(1)')
  })
})
