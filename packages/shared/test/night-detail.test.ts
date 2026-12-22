import { describe, expect, it } from 'vitest'
import { AWAKENING_MIN, STAGE_SEC, USUAL_MIN_NIGHTS, addDays, asleepShareOf, awakeMinOf, awakenings, clockMinutes, stageRuns, usualRange } from '../src'

/** A timeline from its stretches, each a letter and its minutes. */
const timeline = (...stretches: [string, number][]) => stretches.map(([stage, minutes]) => stage.repeat((minutes * 60) / STAGE_SEC)).join('')

describe('stageRuns', () => {
  it('makes one stretch of the same stage in a row', () => {
    expect(stageRuns('aalllld-r')).toEqual([
      { stage: 'a', from: 0, to: 2 },
      { stage: 'l', from: 2, to: 6 },
      { stage: 'd', from: 6, to: 7 },
      { stage: '-', from: 7, to: 8 },
      { stage: 'r', from: 8, to: 9 }
    ])
  })

  it('has nothing for no timeline, and one stretch for a night of one stage', () => {
    expect(stageRuns('')).toEqual([])
    expect(stageRuns('s'.repeat(960))).toEqual([{ stage: 's', from: 0, to: 960 }])
  })
})

describe('awakenings', () => {
  it('counts being awake for five minutes or longer between sleep and sleep', () => {
    expect(awakenings(timeline(['l', 60], ['a', AWAKENING_MIN], ['d', 60], ['a', 12], ['r', 30]))).toBe(2)
    expect(awakenings(timeline(['l', 60], ['a', AWAKENING_MIN - 0.5], ['d', 60], ['a', 1], ['r', 30]))).toBe(0)
  })

  it('leaves out lying awake before the first sleep and after the last', () => {
    expect(awakenings(timeline(['a', 20], ['l', 200], ['a', 20]))).toBe(0)
    // Whatever is missing around it.
    expect(awakenings(timeline(['a', 20], ['-', 5], ['a', 20], ['l', 200], ['a', 20], ['-', 5]))).toBe(0)
    expect(awakenings(timeline(['-', 5], ['s', 20], ['-', 5], ['a', 20], ['-', 5], ['s', 200], ['-', 5]))).toBe(1)
  })

  it('finds none in a night of one stage, nor in no timeline', () => {
    for (const stages of ['', 'a'.repeat(100), 's'.repeat(100), '-'.repeat(100)]) expect(awakenings(stages), stages.slice(0, 1)).toBe(0)
  })
})

describe('awakeMinOf and asleepShareOf', () => {
  const night = (asleepMin: number, endedAt = '2026-12-18T05:40:00.000Z') => ({ startedAt: '2026-12-17T22:10:00.000Z', endedAt, asleepMin })

  it('say how much of the time between falling asleep and waking up was sleep', () => {
    expect(awakeMinOf(night(420))).toBe(30)
    expect(asleepShareOf(night(420))).toBeCloseTo(420 / 450)
    expect([awakeMinOf(night(450)), asleepShareOf(night(450))]).toEqual([0, 1])
    expect([awakeMinOf(night(0)), asleepShareOf(night(0))]).toEqual([450, 0])
  })

  it('never find more sleep than there was time for', () => {
    // 449 minutes and 20 seconds, of which a tracker may call 450 sleep.
    const rounded = night(450, '2026-12-18T05:39:20.000Z')
    expect([awakeMinOf(rounded), asleepShareOf(rounded)]).toEqual([0, 1])
    // Ten seconds are no night, and still nothing to divide by.
    expect(asleepShareOf(night(0, '2026-12-17T22:10:10.000Z'))).toBe(0)
  })

  it('go by the moments, whatever clock they are written on', () => {
    expect(awakeMinOf({ startedAt: '2026-12-18T00:10:00+02:00', endedAt: '2026-12-18T05:40:00Z', asleepMin: 400 })).toBe(50)
  })
})

describe('clockMinutes', () => {
  const at = (moment: string, timeZone = 'Europe/Warsaw') => clockMinutes(new Date(moment), timeZone)

  it('counts the clock of the person from noon', () => {
    // In December Warsaw is an hour ahead of UTC: 12:00, 23:30, 0:30, 7:00 and the last minute before noon.
    expect(['2026-12-17T11:00:00Z', '2026-12-17T22:30:00Z', '2026-12-17T23:30:00Z', '2026-12-18T06:00:00Z', '2026-12-18T10:59:59Z'].map((moment) => at(moment))).toEqual([0, 690, 750, 1140, 1439])
    expect([at('2026-12-17T23:30:00Z', 'America/New_York'), at('2026-12-17T23:30:00Z', 'Asia/Kolkata')]).toEqual([390, 1020])
  })

  it('keeps the evenings around midnight together, so that a usual range can be told', () => {
    // Asleep at 23:40 and at 0:20 by turns.
    const nights = Array.from({ length: USUAL_MIN_NIGHTS }, (_, index) => {
      const evening = addDays('2026-12-17', -index)
      return { date: addDays(evening, 1), tracker: 'strap', value: at(`${evening}T${index % 2 ? '22:40' : '23:20'}:00Z`) }
    })
    expect(usualRange(nights, { date: '2026-12-19', tracker: 'strap' })).toEqual({ low: 700, high: 740 })
  })

  it('reads the clock as it stood in the nights it is changed in Warsaw', () => {
    // On 29 March 2026 the clocks go from 2:00 to 3:00 at 1:00 UTC, and on 25 October from 3:00 back to 2:00.
    expect([at('2026-03-29T00:59:00Z'), at('2026-03-29T01:00:00Z')]).toEqual([839, 900])
    expect([at('2026-10-25T00:30:00Z'), at('2026-10-25T01:30:00Z')]).toEqual([870, 870])
    // Asleep at 23:30 and up at 7:00, through each of them.
    expect([at('2026-03-28T22:30:00Z'), at('2026-03-29T05:00:00Z')]).toEqual([690, 1140])
    expect([at('2026-10-24T21:30:00Z'), at('2026-10-25T06:00:00Z')]).toEqual([690, 1140])
  })
})
