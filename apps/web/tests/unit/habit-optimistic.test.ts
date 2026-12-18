import type { TodayHabit } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { stepFor, withLocalLog } from '~/utils/habit-optimistic'

const DAY = '2026-12-16'
const NOW = new Date('2026-12-16T10:00:00Z')

function item(overrides: Partial<TodayHabit['habit']> = {}, stats: Partial<TodayHabit['stats']> = {}): TodayHabit {
  return {
    habit: {
      id: '0193c1d2-0000-7000-8000-000000000001',
      name: 'Woda',
      kind: 'quantity',
      area: 'nutrition',
      unit: 'l',
      target: 2,
      minimalTarget: 1,
      cue: null,
      minimalLabel: null,
      schedule: { type: 'daily' },
      templateId: null,
      auto: null,
      time: null,
      startDate: '2026-12-01',
      position: 0,
      archivedAt: null,
      createdAt: '2026-12-01T08:00:00.000Z',
      ...overrides
    },
    due: true,
    log: null,
    stats: { consistency: 0.5, kept: 5, expected: 10, streak: 3, streakUnit: 'days', keptThisWeek: 1, ...stats }
  }
}

describe('withLocalLog', () => {
  it('shows the log the server will store', () => {
    const logged = withLocalLog(item(), DAY, { value: 2.5 }, NOW)
    expect(logged.log).toEqual({ habitId: '0193c1d2-0000-7000-8000-000000000001', date: DAY, status: 'done', value: 2.5, auto: false, updatedAt: '2026-12-16T10:00:00.000Z' })
  })

  it('counts a newly kept day into the numbers of a daily habit', () => {
    const logged = withLocalLog(item(), DAY, { status: 'done' }, NOW)
    expect(logged.stats).toMatchObject({ kept: 6, expected: 11, streak: 4, keptThisWeek: 2 })
    expect(logged.stats.consistency).toBeCloseTo(6 / 11)
  })

  it('counts the minimal version the same', () => {
    expect(withLocalLog(item(), DAY, { value: 1 }, NOW).stats).toMatchObject({ kept: 6, streak: 4 })
  })

  it('leaves the numbers alone while the day is not kept yet', () => {
    const partial = withLocalLog(item(), DAY, { value: 0.5 }, NOW)
    expect(partial.log?.status).toBe('partial')
    expect(partial.stats).toMatchObject({ kept: 5, expected: 10, streak: 3 })
    expect(withLocalLog(item(), DAY, { status: 'skipped' }, NOW).stats).toMatchObject({ kept: 5, expected: 10, streak: 3 })
  })

  it('does not count the same day twice when the amount grows', () => {
    const once = withLocalLog(item(), DAY, { value: 1 }, NOW)
    const twice = withLocalLog(once, DAY, { value: 2 }, NOW)
    expect(twice.log?.status).toBe('done')
    expect(twice.stats).toMatchObject({ kept: 6, expected: 11, streak: 4 })
  })

  it('takes the day back out when the log is cleared or drops below the minimum', () => {
    const kept = withLocalLog(item(), DAY, { status: 'done' }, NOW)
    expect(withLocalLog(kept, DAY, null, NOW)).toMatchObject({ log: null, stats: { kept: 5, expected: 10, streak: 3, keptThisWeek: 1, consistency: 0.5 } })
    expect(withLocalLog(kept, DAY, { value: 0.2 }, NOW).stats).toMatchObject({ kept: 5, expected: 10, streak: 3 })
  })

  it('goes back to "nothing to grade yet" when the only kept day is cleared', () => {
    const fresh = item({}, { consistency: null, kept: 0, expected: 0, streak: 0, keptThisWeek: 0 })
    const kept = withLocalLog(fresh, DAY, { status: 'done' }, NOW)
    expect(kept.stats).toMatchObject({ consistency: 1, kept: 1, expected: 1, streak: 1 })
    expect(withLocalLog(kept, DAY, null, NOW).stats).toMatchObject({ consistency: null, kept: 0, expected: 0, streak: 0 })
  })

  describe('for a times-per-week habit', () => {
    const weekly = (keptThisWeek: number, streak = 2) =>
      item({ kind: 'boolean', unit: null, target: null, minimalTarget: null, schedule: { type: 'timesPerWeek', times: 3 } }, { streakUnit: 'weeks', keptThisWeek, streak, kept: 6 + keptThisWeek, expected: 6 + keptThisWeek, consistency: 1 })

    it('adds a day towards the week', () => {
      expect(withLocalLog(weekly(1), DAY, { status: 'done' }, NOW).stats).toMatchObject({ keptThisWeek: 2, kept: 8, expected: 8, streak: 2 })
    })

    it('extends the run when the week reaches its target', () => {
      expect(withLocalLog(weekly(2), DAY, { status: 'done' }, NOW).stats).toMatchObject({ keptThisWeek: 3, kept: 9, streak: 3 })
    })

    it('changes nothing but the count for days beyond the target', () => {
      const beyond = { ...weekly(3), stats: { ...weekly(3).stats, kept: 9, expected: 9 } }
      expect(withLocalLog(beyond, DAY, { status: 'done' }, NOW).stats).toMatchObject({ keptThisWeek: 4, kept: 9, expected: 9, streak: 2 })
    })
  })
})

describe('stepFor', () => {
  it('picks a step that fits the size of the target', () => {
    expect(stepFor('quantity', 2)).toBe(0.5)
    expect(stepFor('quantity', 5)).toBe(1)
    expect(stepFor('duration', 20)).toBe(5)
    expect(stepFor('quantity', 100)).toBe(10)
    expect(stepFor('quantity', 8000)).toBe(250)
    expect(stepFor('limit', 2)).toBe(1)
  })
})
