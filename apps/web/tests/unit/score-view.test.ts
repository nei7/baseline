import { type Aim, LOAD_SOURCES, type LoadDay, STRAIN_SOURCES } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { SCORE_MOST, SCORE_TICKS, aimAmountText, aimLine, bandColor, bedtimeAmount, hoursText, scoreText, sourcesOnce, steppedAmount, strainBars } from '../../app/utils/score-view'
import { SCORE_KINDS } from '../../app/utils/scores'

describe('a score on the screen', () => {
  it('is whole for the night and the recovery, and always has one decimal place for the load and the stress', () => {
    expect([scoreText('sleep', 91), scoreText('recovery', 61), scoreText('strain', 14.2), scoreText('strain', 7), scoreText('stress', 1.2), scoreText('stress', 0)]).toEqual(['91', '61', '14,2', '7,0', '1,2', '0,0'])
  })

  it('has an axis from zero to the most it can be', () => {
    for (const kind of SCORE_KINDS) expect([SCORE_TICKS[kind][0], SCORE_TICKS[kind].at(-1)], kind).toEqual([0, SCORE_MOST[kind]])
    expect([SCORE_MOST.sleep, SCORE_MOST.recovery, SCORE_MOST.strain, SCORE_MOST.stress]).toEqual([100, 100, 21, 3])
  })

  it('takes the colour of its band from the ramp of its kind, where one word is a band of both', () => {
    expect([bandColor('sleep', 'high'), bandColor('strain', 'high'), bandColor('stress', 'low'), bandColor('strain', 'veryHigh')]).toEqual(['var(--level-high)', 'var(--zone-vigorous)', 'var(--level-low)', 'var(--zone-near-max)'])
  })
})

describe('the days of a chart of load on its scale', () => {
  const day = (date: string, load: number | null, strain: number | null, more: Partial<LoadDay> = {}): LoadDay => ({ date, load, strain, strainBand: strain === null ? null : strain >= 14 ? 'high' : strain >= 10 ? 'moderate' : 'light', zoneMin: null, measuredMin: 720, whole: true, ...more })

  it('have a bar where there is a number, at the place of the day, with the sum it is from', () => {
    const days = [day('2026-11-23', 50, 8.1), day('2026-11-24', 40, 6.8), day('2026-11-30', null, null), day('2026-12-01', 0, 0, { whole: false, measuredMin: 90 }), day('2026-12-23', 144, 14.9), day('2026-12-24', 10, 2)]
    expect(strainBars(days, '2026-11-24', '2026-12-23')).toEqual([
      { date: '2026-11-24', index: 0, strain: 6.8, band: 'light', load: 40, measuredMin: 720, whole: true },
      { date: '2026-12-01', index: 7, strain: 0, band: 'light', load: 0, measuredMin: 90, whole: false },
      { date: '2026-12-23', index: 29, strain: 14.9, band: 'high', load: 144, measuredMin: 720, whole: true }
    ])
  })
})

describe('the number of an aim', () => {
  it('is written as hours of sleep, as an hour of the day, or plainly', () => {
    expect([hoursText(7.5), hoursText(8), hoursText(7.2)]).toEqual(['7 h 30 min', '8 h', '7 h 12 min'])
    expect([aimAmountText('sleep_hours', 7.25), aimAmountText('bedtime', 23 * 60 + 15), aimAmountText('steps', 8000), aimAmountText('workouts', 3)]).toEqual(['7 h 15 min', '23:15', '8000', '3'])
  })

  it('goes up and down by the step of its kind, and stops at its ends', () => {
    expect([steppedAmount('sleep_hours', 8, -1), steppedAmount('sleep_hours', 7.75, 1), steppedAmount('sleep_hours', 4, -1), steppedAmount('sleep_hours', 12, 1)]).toEqual([7.75, 8, 4, 12])
    expect([steppedAmount('steps', 8000, 1), steppedAmount('steps', 1000, -1), steppedAmount('steps', 50_000, 1)]).toEqual([8500, 1000, 50_000])
    expect([steppedAmount('workouts', 3, 1), steppedAmount('food_days', 7, 1), steppedAmount('workouts', 1, -1)]).toEqual([4, 7, 1])
    // These two have no number of their own.
    expect(steppedAmount('protein', 5, 1)).toBe(5)
  })

  it('is read from an hour as minutes since midnight, on the step of five', () => {
    expect([bedtimeAmount('23:00'), bedtimeAmount('00:30'), bedtimeAmount('22:43'), bedtimeAmount('23:58'), bedtimeAmount('7:05:00')]).toEqual([1380, 30, 1365, 1435, 425])
    expect([bedtimeAmount(''), bedtimeAmount('24:00'), bedtimeAmount('12:75'), bedtimeAmount('late')]).toEqual([null, null, null, null])
  })
})

describe('where an aim stands, in words', () => {
  const aim = (kind: Aim['kind'], more: Partial<Aim> = {}): Pick<Aim, 'kind' | 'period' | 'amount' | 'value' | 'target'> => ({ kind, period: kind === 'workouts' || kind === 'food_days' ? 'week' : 'day', amount: null, value: null, target: null, ...more })

  it('is how far it is next to what it is measured against', () => {
    expect(aimLine(aim('steps', { amount: 8000, value: 6214, target: 8000 }))).toEqual({ key: 'plain', value: '6214', target: '8000' })
    expect(aimLine(aim('sleep_hours', { amount: 7.5, value: 7.2, target: 7.5 }))).toEqual({ key: 'plain', value: '7 h 12 min', target: '7 h 30 min' })
    expect(aimLine(aim('workouts', { amount: 3, value: 2, target: 3 }))).toEqual({ key: 'week', value: '2', target: '3' })
    expect(aimLine(aim('food_days', { amount: 5, value: 0, target: 5 }))).toEqual({ key: 'week', value: '0', target: '5' })
    expect(aimLine(aim('protein', { value: 110.4, target: 140 }))).toEqual({ key: 'grams', value: '110', target: '140' })
    expect(aimLine(aim('energy', { value: 1903.6, target: 2000 }))).toEqual({ key: 'kcal', value: '1904', target: '2000' })
  })

  it('tells the hour of going to sleep by the clock: the night from noon, the aim from midnight', () => {
    // Asleep at 23:10, with an aim of 23:00. 23:10 is 670 minutes after noon.
    expect(aimLine(aim('bedtime', { amount: 1380, value: 670, target: 660 }))).toEqual({ key: 'bedtime', value: '23:10', target: '23:00' })
    // An aim after midnight, and a night that began after it.
    expect(aimLine(aim('bedtime', { amount: 30, value: 765, target: 750 }))).toEqual({ key: 'bedtime', value: '00:45', target: '00:30' })
    expect(aimLine(aim('bedtime', { amount: 1380, target: 660 }))).toEqual({ key: 'targetBedtime', target: '23:00' })
  })

  it('is the aim alone while nothing is recorded yet', () => {
    expect(aimLine(aim('steps', { amount: 8000, target: 8000 }))).toEqual({ key: 'target', target: '8000' })
    expect(aimLine(aim('sleep_hours', { amount: 8, target: 8 }))).toEqual({ key: 'target', target: '8 h' })
    expect(aimLine(aim('protein', { target: 140 }))).toEqual({ key: 'target', target: '140 g' })
    expect(aimLine(aim('energy', { target: 2000 }))).toEqual({ key: 'target', target: '2000 kcal' })
  })

  it('asks for a target of the food diary where the aim goes by one and there is none', () => {
    expect(aimLine(aim('protein', { value: 90 }))).toEqual({ key: 'noTarget' })
    expect(aimLine(aim('energy'))).toEqual({ key: 'noTarget' })
  })

  it('says nothing of an aim that was never given a number', () => {
    expect([aimLine(aim('steps')), aimLine(aim('bedtime'))]).toEqual([null, null])
  })
})

describe('lists of sources put together', () => {
  it('have each source once, in the order they first come in', () => {
    const all = sourcesOnce(LOAD_SOURCES, STRAIN_SOURCES)
    expect(new Set(all.map(({ url }) => url)).size).toBe(all.length)
    expect(all.slice(0, LOAD_SOURCES.length)).toEqual([...LOAD_SOURCES])
    // Banister and Zhang are in both, and the two that are new come after.
    expect(all).toHaveLength(LOAD_SOURCES.length + 2)
  })
})
