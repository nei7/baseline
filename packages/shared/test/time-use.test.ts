import { describe, expect, it } from 'vitest'
import {
  DAY_S,
  FOCUS_MIN,
  GLANCE_S,
  HOUR_S,
  type PhoneDay,
  SIDE_MIN_DAYS,
  type Stretch,
  USUAL_TIME_MIN_DAYS,
  aroundSleep,
  between,
  focusBlocks,
  hoursOf,
  joined,
  meanByWeekday,
  meanHours,
  phoneBetween,
  secondsIn,
  toMinutes,
  usualOf,
  withAndWithout,
  without
} from '../src/domain/time-use'

/** A stretch written with hours and minutes: at(9, 30, 45) begins at 9:30 and lasts 45 minutes. */
const at = (hour: number, minute: number, minutes: number): Stretch => ({ at: hour * HOUR_S + minute * 60, seconds: minutes * 60 })

describe('stretches', () => {
  it('counts only what lies between two moments', () => {
    const day = [at(8, 30, 60), at(12, 0, 30)]
    expect(secondsIn(day, 9 * HOUR_S, 13 * HOUR_S)).toBe(60 * 60)
    expect(secondsIn(day, 0, DAY_S)).toBe(90 * 60)
    expect(secondsIn(day, 10 * HOUR_S, 11 * HOUR_S)).toBe(0)
  })

  it('joins what touches, overlaps or lies within the gap, in order', () => {
    expect(joined([at(10, 0, 30), at(9, 0, 30), at(9, 30, 30)])).toEqual([at(9, 0, 90)])
    expect(joined([at(9, 0, 10), at(9, 12, 10)])).toHaveLength(2)
    expect(joined([at(9, 0, 10), at(9, 12, 10)], 120)).toEqual([at(9, 0, 22)])
    expect(joined([at(9, 0, 60), at(9, 10, 5)])).toEqual([at(9, 0, 60)])
  })

  it('leaves the stretches it was given as they were', () => {
    const given = [at(10, 0, 30), at(9, 0, 60)]
    joined(given)
    expect(given).toEqual([at(10, 0, 30), at(9, 0, 60)])
  })

  it('cuts stretches to a piece of the day and keeps what else they carry', () => {
    expect(between([{ ...at(8, 30, 60), project: 'a' }], 9 * HOUR_S, 10 * HOUR_S)).toEqual([{ ...at(9, 0, 30), project: 'a' }])
    expect(between([at(8, 0, 30)], 9 * HOUR_S, 10 * HOUR_S)).toEqual([])
  })

  it('cuts others out of them', () => {
    expect(without([at(9, 0, 60)], [at(9, 20, 10)])).toEqual([at(9, 0, 20), at(9, 30, 30)])
    expect(without([at(9, 0, 60)], [at(8, 0, 120)])).toEqual([])
    expect(without([at(9, 0, 60)], [at(8, 30, 60)])).toEqual([at(9, 30, 30)])
    expect(without([at(9, 0, 60)], [])).toEqual([at(9, 0, 60)])
  })

  it('spreads them over the hours of the day', () => {
    const hours = hoursOf([at(8, 30, 60), at(23, 50, 10)])
    expect(hours).toHaveLength(24)
    expect(hours[8]).toBe(30 * 60)
    expect(hours[9]).toBe(30 * 60)
    expect(hours[23]).toBe(10 * 60)
    expect(hours.reduce((sum, value) => sum + value, 0)).toBe(70 * 60)
  })

  it('rounds seconds to whole minutes', () => {
    expect(toMinutes(89)).toBe(1)
    expect(toMinutes(90)).toBe(2)
    expect(toMinutes(0)).toBe(0)
  })
})

describe('focusBlocks', () => {
  it('is coding of at least 25 minutes that the phone did not break into', () => {
    expect(focusBlocks([at(9, 0, 60)], [])).toEqual([at(9, 0, 60)])
    expect(focusBlocks([at(9, 0, FOCUS_MIN - 1)], [])).toEqual([])
  })

  it('is broken by the phone, and what is left counts only when long enough', () => {
    // 9:00-10:00 with the phone 9:30-9:35: half an hour before, 25 minutes after.
    expect(focusBlocks([at(9, 0, 60)], [at(9, 30, 5)])).toEqual([at(9, 0, 30), at(9, 35, 25)])
    // The phone at 9:10 leaves ten minutes before it, which is not focus.
    expect(focusBlocks([at(9, 0, 60)], [at(9, 10, 5)])).toEqual([at(9, 15, 45)])
  })

  it('is not broken by a glance', () => {
    const glance = { at: 9 * HOUR_S + 600, seconds: GLANCE_S }
    expect(focusBlocks([at(9, 0, 60)], [glance])).toEqual([at(9, 0, 60)])
    expect(focusBlocks([at(9, 0, 60)], [{ ...glance, seconds: GLANCE_S + 1 }])).toHaveLength(1)
  })

  it('takes files and projects worked on in turn as one stretch', () => {
    expect(focusBlocks([at(9, 0, 15), at(9, 16, 15)], [])).toEqual([at(9, 0, 31)])
    // A break of ten minutes makes two, and neither is long enough.
    expect(focusBlocks([at(9, 0, 15), at(9, 25, 15)], [])).toEqual([])
  })

  it('says nothing of what lies past the readings', () => {
    expect(focusBlocks([at(9, 0, 60)], [], 9 * HOUR_S + 20 * 60)).toEqual([])
    expect(focusBlocks([at(9, 0, 60)], [], 9 * HOUR_S + 40 * 60)).toEqual([at(9, 0, 40)])
  })
})

describe('the phone next to sleep', () => {
  const evening: PhoneDay = { until: DAY_S, sessions: [at(22, 0, 30), at(23, 20, 20)] }
  const morning: PhoneDay = { until: 9 * HOUR_S, sessions: [at(3, 0, 2), at(7, 10, 15)] }
  // Asleep from 23:45 the evening before to 7:00.
  const night = { from: -15 * 60, to: 7 * HOUR_S }

  it('takes what lies before midnight from the day before', () => {
    expect(phoneBetween(-HOUR_S, HOUR_S, morning, evening)).toEqual({ seconds: 20 * 60, final: true })
    expect(phoneBetween(-HOUR_S, 0, null, evening)).toEqual({ seconds: 20 * 60, final: true })
    expect(phoneBetween(0, 8 * HOUR_S, morning, null)).toEqual({ seconds: 17 * 60, final: true })
  })

  it('knows nothing of a day that was not read', () => {
    expect(phoneBetween(-HOUR_S, HOUR_S, morning, null)).toBeNull()
    expect(phoneBetween(-HOUR_S, HOUR_S, null, evening)).toBeNull()
  })

  it('is not final while the reading does not go that far', () => {
    expect(phoneBetween(8 * HOUR_S, 10 * HOUR_S, morning, null)).toEqual({ seconds: 0, final: false })
    expect(phoneBetween(-HOUR_S, 0, null, { until: 23 * HOUR_S + 1800, sessions: evening.sessions })?.final).toBe(false)
  })

  it('says what the phone did before, in and after a night', () => {
    expect(aroundSleep(night, morning, evening)).toEqual({
      // 22:45-23:45 holds 23:20-23:40.
      beforeSec: 20 * 60,
      duringSec: 2 * 60,
      duringTimes: 1,
      // 7:00-7:30 holds 7:10-7:25.
      afterSec: 15 * 60,
      // Put down at 23:40, asleep at 23:45.
      putDownMin: 5,
      pickedUpMin: 10
    })
  })

  it('says the phone was in the hand when sleep began with it unlocked', () => {
    const inHand: PhoneDay = { until: DAY_S, sessions: [at(23, 30, 20)] }
    expect(aroundSleep(night, morning, inHand).putDownMin).toBe(0)
  })

  it('leaves out what it has no reading of', () => {
    expect(aroundSleep(night, morning, null)).toMatchObject({ beforeSec: null, duringSec: null, duringTimes: null, afterSec: 15 * 60, putDownMin: null, pickedUpMin: 10 })
    expect(aroundSleep(night, null, evening)).toMatchObject({ beforeSec: 20 * 60, duringSec: null, afterSec: null, putDownMin: 5, pickedUpMin: null })
  })

  it('says nothing of a time the reading does not go to the end of', () => {
    // Read at eight in the evening: the hour before sleep was not seen, and that is not an hour without the phone.
    const early: PhoneDay = { until: 20 * HOUR_S, sessions: [at(19, 0, 30)] }
    expect(aroundSleep(night, morning, early)).toEqual({ beforeSec: null, duringSec: null, duringTimes: null, afterSec: 15 * 60, putDownMin: null, pickedUpMin: 10 })
    // Ten minutes after waking up, the half hour after it is not over.
    const justUp: PhoneDay = { until: 7 * HOUR_S + 600, sessions: [at(3, 0, 2), at(7, 5, 5)] }
    expect(aroundSleep(night, justUp, evening)).toEqual({ beforeSec: 20 * 60, duringSec: 2 * 60, duringTimes: 1, afterSec: null, putDownMin: 5, pickedUpMin: 5 })
  })

  it('does not say when the phone was picked up before it was', () => {
    const quiet: PhoneDay = { until: 8 * HOUR_S, sessions: [] }
    expect(aroundSleep(night, quiet, evening).pickedUpMin).toBeNull()
  })
})

describe('many days', () => {
  it('says what is usual only from enough days', () => {
    expect(usualOf(Array.from({ length: USUAL_TIME_MIN_DAYS - 1 }, (_, index) => index))).toBeNull()
    const range = usualOf(Array.from({ length: 11 }, (_, index) => index * 10))
    expect(range).toEqual({ low: 10, high: 90 })
  })

  it('takes the mean of each hour and of each weekday', () => {
    expect(meanHours([])).toBeNull()
    const hours = meanHours([Array.from({ length: 24 }, () => 60), Array.from({ length: 24 }, () => 120)])
    expect(hours?.[0]).toBe(90)
    // 2026-12-14 is a Monday.
    const weekdays = meanByWeekday([
      { date: '2026-12-14', value: 10 },
      { date: '2026-12-21', value: 30 },
      { date: '2026-12-15', value: null },
      { date: '2026-12-20', value: 7 }
    ])
    expect(weekdays).toEqual([20, null, null, null, null, null, 7])
  })

  it('puts two kinds of days side by side only when each has enough', () => {
    const days = (trained: number, rest: number) => [...Array.from({ length: trained }, () => ({ is: true, value: 100 })), ...Array.from({ length: rest }, () => ({ is: false, value: 200 }))]
    expect(withAndWithout(days(SIDE_MIN_DAYS - 1, 20))).toBeNull()
    expect(withAndWithout(days(SIDE_MIN_DAYS, SIDE_MIN_DAYS))).toEqual({ with: { days: 5, mean: 100 }, without: { days: 5, mean: 200 } })
    // A day without a value is on neither side.
    expect(withAndWithout([...days(5, 4), { is: false, value: null }])).toBeNull()
  })
})
