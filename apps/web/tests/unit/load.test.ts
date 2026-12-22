import type { LoadDay } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { LOAD_DAYS, amountText, loadBars, loadFrom, zoneColor, zoneParts } from '../../app/utils/load'

const day = (date: string, load: number | null, more: Partial<LoadDay> = {}): LoadDay => ({ date, load, zoneMin: null, measuredMin: 720, whole: true, ...more })

describe('the zones of effort', () => {
  it('keep their order, from the lightest, also where one has no minutes', () => {
    const parts = zoneParts({ nearMax: 5, light: 15, vigorous: 0, moderate: 30 })
    expect(parts.map(({ zone, minutes }) => [zone, minutes])).toEqual([['light', 15], ['moderate', 30], ['vigorous', 0], ['nearMax', 5]])
    expect(parts.map(({ share }) => share)).toEqual([0.3, 0.6, 0, 0.1])
  })

  it('have no shares when no time was spent in any', () => {
    expect(zoneParts({ light: 0, moderate: 0, vigorous: 0, nearMax: 0 }).map(({ share }) => share)).toEqual([0, 0, 0, 0])
  })

  it('each have the colour of their step of the ramp', () => {
    expect((['light', 'moderate', 'vigorous', 'nearMax'] as const).map(zoneColor)).toEqual(['var(--zone-light)', 'var(--zone-moderate)', 'var(--zone-vigorous)', 'var(--zone-near-max)'])
  })
})

describe('a load on the screen', () => {
  it('is a whole number from ten on, and has one decimal place below', () => {
    expect([0, 0.4, 7.5, 9.94, 9.96, 10, 53.7, 144.6].map(amountText)).toEqual(['0', '0,4', '7,5', '9,9', '10', '10', '54', '145'])
  })
})

describe('the days of a chart of load', () => {
  it('are those that end on the chosen one', () => {
    expect(loadFrom('2026-12-22')).toBe('2026-11-23')
    expect(LOAD_DAYS).toBe(30)
  })

  it('have a bar where there is a number, at the place of the day', () => {
    const days = [day('2026-11-22', 50), day('2026-11-23', 40), day('2026-11-30', null), day('2026-12-01', 0, { whole: false, measuredMin: 90 }), day('2026-12-22', 80.5), day('2026-12-23', 10)]
    expect(loadBars(days, '2026-11-23', '2026-12-22')).toEqual([
      { date: '2026-11-23', index: 0, load: 40, measuredMin: 720, whole: true },
      { date: '2026-12-01', index: 8, load: 0, measuredMin: 90, whole: false },
      { date: '2026-12-22', index: 29, load: 80.5, measuredMin: 720, whole: true }
    ])
  })
})
