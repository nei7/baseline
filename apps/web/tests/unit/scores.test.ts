import type { Aim, Recovery, ScoreDay, SleepScore } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { SCORE_DAYS, SCORE_KINDS, activeAims, aimShare, dayClockText, levelBars, levelColor, ringShare, scoreBars, scoresFrom, strainColor, stressBand, stressParts } from '../../app/utils/scores'

const night = (score: number, band: SleepScore['band']): SleepScore => ({ score, band, hours: 90, regular: null, steady: 99, asleepMin: 431, needMin: 480, needFrom: 'default', tracker: 'strap' })
const recovery = (score: number, band: Recovery['band']): Recovery => ({ score, band, hrv: 50, resting: 50, sleep: 93, hrvMs: 64.2, restingHr: 52, usualHrv: { low: 58, high: 71 }, usualResting: { low: 50, high: 55 }, nights: 12 })
const day = (date: string, more: Partial<ScoreDay> = {}): ScoreDay => ({ date, sleep: null, recovery: null, recoveryMissing: [], recoveryNights: 0, strain: null, stress: null, ...more })

describe('the colours of the bands', () => {
  it('are three steps of one ramp for a score, and the ramp of the zones for the load', () => {
    expect((['low', 'mid', 'high'] as const).map(levelColor)).toEqual(['var(--level-low)', 'var(--level-mid)', 'var(--level-high)'])
    expect((['light', 'moderate', 'high', 'veryHigh'] as const).map(strainColor)).toEqual(['var(--zone-light)', 'var(--zone-moderate)', 'var(--zone-vigorous)', 'var(--zone-near-max)'])
  })
})

describe('a ring', () => {
  it('is filled by the share of the most its number is, and never past its ends', () => {
    expect([ringShare(61, 100), ringShare(7.35, 21), ringShare(0, 100), ringShare(120, 100), ringShare(-3, 100)]).toEqual([0.61, 0.35, 0, 1, 0])
  })

  it('is empty for a number that is not there', () => {
    expect([ringShare(null, 100), ringShare(12, 0)]).toEqual([0, 0])
  })
})

describe('the hour of an aim', () => {
  it('is written from the minutes since midnight, round the clock', () => {
    expect([0, 5, 690, 1380, 1435, 1440, 1500, -30].map(dayClockText)).toEqual(['00:00', '00:05', '11:30', '23:00', '23:55', '00:00', '01:00', '23:30'])
  })
})

describe('the stress of a day', () => {
  it('is divided by level from the lowest, each with its share of the time that has one', () => {
    expect(stressParts({ lowMin: 200, midMin: 250, highMin: 50 })).toEqual([
      { band: 'low', minutes: 200, share: 0.4 },
      { band: 'mid', minutes: 250, share: 0.5 },
      { band: 'high', minutes: 50, share: 0.1 }
    ])
    expect(stressParts({ lowMin: 0, midMin: 0, highMin: 0 }).map(({ share }) => share)).toEqual([0, 0, 0])
  })

  it('has its bands begin at 1 and at 2', () => {
    expect([0, 0.9, 1, 1.9, 2, 3].map(stressBand)).toEqual(['low', 'low', 'mid', 'mid', 'high', 'high'])
  })

  it('has a bar only where a piece has a level: the rest is a gap', () => {
    expect(levelBars([null, 0, null, 1.6, 2.4, null])).toEqual([
      { piece: 1, level: 0, band: 'low' },
      { piece: 3, level: 1.6, band: 'mid' },
      { piece: 4, level: 2.4, band: 'high' }
    ])
    expect(levelBars([null, null])).toEqual([])
  })
})

describe('the days of a row of bars', () => {
  it('are those that end on the chosen one', () => {
    expect(scoresFrom('2026-12-23')).toBe('2026-11-24')
    expect(SCORE_DAYS).toBe(30)
  })

  const days = [
    day('2026-11-23', { sleep: night(70, 'mid') }),
    day('2026-11-24', { sleep: night(91, 'high'), recovery: recovery(61, 'mid'), strain: { value: 7.3, band: 'light', whole: true }, stress: { average: 1.2, band: 'mid', lowMin: 195, midMin: 215, highMin: 60, measuredMin: 470 } }),
    day('2026-12-01', { sleep: night(64, 'low'), recoveryMissing: ['nights'], recoveryNights: 4 }),
    day('2026-12-10', { strain: { value: 14.2, band: 'high', whole: false } }),
    day('2026-12-23', { sleep: night(100, 'high'), recovery: recovery(23, 'low') }),
    day('2026-12-24', { sleep: night(80, 'mid') })
  ]

  it('have a bar where the day has that score, at the place of the day', () => {
    expect(scoreBars(days, 'sleep', '2026-11-24', '2026-12-23')).toEqual([
      { date: '2026-11-24', index: 0, value: 91, band: 'high' },
      { date: '2026-12-01', index: 7, value: 64, band: 'low' },
      { date: '2026-12-23', index: 29, value: 100, band: 'high' }
    ])
    expect(scoreBars(days, 'recovery', '2026-11-24', '2026-12-23').map(({ date, value }) => [date, value])).toEqual([['2026-11-24', 61], ['2026-12-23', 23]])
    expect(scoreBars(days, 'strain', '2026-11-24', '2026-12-23')).toEqual([
      { date: '2026-11-24', index: 0, value: 7.3, band: 'light' },
      { date: '2026-12-10', index: 16, value: 14.2, band: 'high' }
    ])
    expect(scoreBars(days, 'stress', '2026-11-24', '2026-12-23')).toEqual([{ date: '2026-11-24', index: 0, value: 1.2, band: 'mid' }])
  })

  it('are of four kinds', () => {
    expect(SCORE_KINDS).toEqual(['sleep', 'recovery', 'strain', 'stress'])
  })
})

describe('the bar of an aim', () => {
  const aim = (kind: Aim['kind'], value: number | null, target: number | null) => ({ kind, value, target })

  it('is as far as the aim is, and full once it is met', () => {
    expect([aimShare(aim('steps', 6000, 8000)), aimShare(aim('steps', 9000, 8000)), aimShare(aim('workouts', 0, 3))]).toEqual([0.75, 1, 0])
  })

  it('is left out where it would say nothing', () => {
    // The hour of going to sleep is met or not, and the others have nothing recorded or nothing to measure against.
    expect([aimShare(aim('bedtime', 690, 660)), aimShare(aim('steps', null, 8000)), aimShare(aim('protein', 110, null)), aimShare(aim('protein', 110, 0))]).toEqual([null, null, null, null])
  })

  it('is drawn only for the aims a person has set', () => {
    expect(activeAims([{ kind: 'steps', active: true }, { kind: 'energy', active: false }, { kind: 'workouts', active: true }]).map(({ kind }) => kind)).toEqual(['steps', 'workouts'])
  })
})
