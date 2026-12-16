import { describe, expect, it } from 'vitest'
import { addDays, weeklyRate, weightTrend } from '../src'

describe('weightTrend', () => {
  it('starts at the first weighing and then moves a tenth of the way each day', () => {
    const points = weightTrend([
      { date: '2026-12-01', value: 80 },
      { date: '2026-12-02', value: 81 },
      { date: '2026-12-03', value: 79 }
    ])
    expect(points.map((point) => point.trend)).toEqual([80, 80.1, expect.closeTo(79.99, 5)])
  })

  it('puts the weighings in order of day', () => {
    const points = weightTrend([
      { date: '2026-12-03', value: 79 },
      { date: '2026-12-01', value: 80 }
    ])
    expect(points.map((point) => point.date)).toEqual(['2026-12-01', '2026-12-03'])
  })

  it('trusts a weighing after a gap more than one after a day', () => {
    const daily = weightTrend([
      { date: '2026-12-01', value: 80 },
      { date: '2026-12-02', value: 78 }
    ])
    const afterAMonth = weightTrend([
      { date: '2026-12-01', value: 80 },
      { date: '2026-12-31', value: 78 }
    ])
    expect(daily[1]!.trend).toBeCloseTo(79.8, 5)
    // 1 - 0.9^30 of the way: nearly all of it.
    expect(afterAMonth[1]!.trend).toBeCloseTo(78.0848, 3)
  })

  it('smooths a noisy series around a steady weight', () => {
    const noise = [0.8, -0.6, 0.4, -0.9, 0.7, -0.3, 0.5, -0.8, 0.6, -0.4]
    const points = weightTrend(noise.map((delta, index) => ({ date: addDays('2026-12-01', index), value: 80 + delta })))
    for (const point of points.slice(1)) expect(Math.abs(point.trend - 80)).toBeLessThan(0.8)
    const spread = (values: number[]) => Math.max(...values) - Math.min(...values)
    expect(spread(points.map((point) => point.trend))).toBeLessThan(spread(points.map((point) => point.value)) / 2)
  })

  it('has nothing for no weighings', () => {
    expect(weightTrend([])).toEqual([])
  })
})

describe('weeklyRate', () => {
  it('is the change of the trend per week', () => {
    // A trend that falls by exactly 0.1 a day.
    const points = Array.from({ length: 22 }, (_, index) => ({ date: addDays('2026-12-01', index), value: 0, trend: 80 - index * 0.1 }))
    const rate = weeklyRate(points, '2026-12-22')
    expect(rate?.perWeek).toBeCloseTo(-0.7, 5)
    expect(rate?.days).toBe(21)
  })

  it('looks only at the last weeks', () => {
    const old = { date: '2026-06-01', value: 0, trend: 95 }
    const points = [old, { date: '2026-12-01', value: 0, trend: 80 }, { date: '2026-12-15', value: 0, trend: 81 }]
    const rate = weeklyRate(points, '2026-12-16')
    expect(rate?.perWeek).toBeCloseTo(0.5, 5)
    // Said with the rate, so nobody reads two weeks of data as a month.
    expect(rate?.days).toBe(14)
  })

  it('says nothing when the weighings are less than a week apart', () => {
    expect(weeklyRate([], '2026-12-16')).toBeNull()
    expect(weeklyRate([{ date: '2026-12-15', value: 80, trend: 80 }], '2026-12-16')).toBeNull()
    const close = [
      { date: '2026-12-12', value: 80, trend: 80 },
      { date: '2026-12-16', value: 79, trend: 79.9 }
    ]
    expect(weeklyRate(close, '2026-12-16')).toBeNull()
  })
})
