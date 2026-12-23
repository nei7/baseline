import { describe, expect, it } from 'vitest'
import {
  type BodyNight,
  type CalmPiece,
  DEFAULT_SLEEP_NEED_MIN,
  LEAST_HALF_RANGE,
  LEAST_SPREAD,
  PIECE_MIN,
  REGULAR_DAYS,
  REGULAR_MIN_NIGHTS,
  STRESS_MIN_PIECES,
  STRESS_MOST,
  type ScoredNight,
  USUAL_MIN_NIGHTS,
  USUAL_WINDOW_DAYS,
  type UsualCalm,
  addDays,
  alikeOnClock,
  recoveryOf,
  regularity,
  shareBelow,
  sleepScore,
  stressDay,
  stressLevel,
  stressLevels
} from '../src'

const TODAY = '2026-12-18'

/** A night that began at an hour of the evening (23 is 23:00) and lasted so long, with so much of it asleep. */
const night = (date: string, hour: number, spanMin: number, asleepMin: number): ScoredNight => ({ date, startClock: (hour * 60 + 720) % 1440, spanMin, asleepMin })
const usualNight = (daysAgo: number) => night(addDays(TODAY, -daysAgo), 23, 480, 450)

describe('how alike two nights lie on the clock', () => {
  it('is everything for the same hours and less for every minute they differ by', () => {
    expect(alikeOnClock(night(TODAY, 23, 480, 450), usualNight(1))).toBe(1)
    // An hour later at both ends: two hours of the day are night in one and not in the other.
    expect(alikeOnClock(night(TODAY, 0, 480, 450), usualNight(1))).toBeCloseTo(1 - (2 * 120) / 1440, 6)
    // A shorter night inside the other differs only by what it lacks.
    expect(alikeOnClock(night(TODAY, 0, 360, 340), usualNight(1))).toBeCloseTo(1 - (2 * 120) / 1440, 6)
  })

  it('is nothing for nights that agree no more than by chance, and never less', () => {
    expect(alikeOnClock(night(TODAY, 12, 480, 450), night(TODAY, 0, 480, 450))).toBe(0)
    expect(alikeOnClock(night(TODAY, 12, 720, 700), night(TODAY, 0, 720, 700))).toBe(0)
  })

  it('finds a night that began before noon next to one that began after it', () => {
    // 11:20 for two hours and 12:20 for two hours share one of them, across the place the clock is counted from.
    const [late, early] = [{ date: TODAY, startClock: 1400, spanMin: 120, asleepMin: 100 }, { date: TODAY, startClock: 20, spanMin: 120, asleepMin: 100 }]
    expect(alikeOnClock(late, early)).toBeCloseTo(1 - (2 * 120) / 1440, 6)
    expect(alikeOnClock(early, late)).toBeCloseTo(1 - (2 * 120) / 1440, 6)
  })
})

describe('the regularity of a night', () => {
  const its = night(TODAY, 23, 480, 450)

  it('needs three nights of the week before', () => {
    expect(regularity(its, Array.from({ length: REGULAR_MIN_NIGHTS - 1 }, (_, index) => usualNight(index + 1)))).toBeNull()
    expect(regularity(its, Array.from({ length: REGULAR_MIN_NIGHTS }, (_, index) => usualNight(index + 1)))).toBe(1)
  })

  it('looks at no night older than a week, later than the night, or the night itself', () => {
    const others = [usualNight(0), usualNight(-1), usualNight(REGULAR_DAYS + 1), usualNight(REGULAR_DAYS + 2)]
    expect(regularity(its, others)).toBeNull()
    expect(regularity(its, [...others, usualNight(1), usualNight(2), usualNight(REGULAR_DAYS)])).toBe(1)
  })

  it('is the mean of how alike it lies to each of them', () => {
    const before = [usualNight(1), usualNight(2), night(addDays(TODAY, -3), 0, 480, 450)]
    expect(regularity(its, before)).toBeCloseTo((1 + 1 + (1 - 240 / 1440)) / 3, 6)
  })
})

describe('the score of a night', () => {
  const week = Array.from({ length: 5 }, (_, index) => usualNight(index + 1))

  it('is mostly how much of the sleep needed there was', () => {
    // 450 of 480 minutes, nearly all of the night asleep, at the usual hours.
    expect(sleepScore(night(TODAY, 23, 480, 450), week, DEFAULT_SLEEP_NEED_MIN)).toEqual({ score: 96, band: 'high', hours: 94, regular: 100, steady: 100 })
    expect(sleepScore(night(TODAY, 23, 320, 300), week, DEFAULT_SLEEP_NEED_MIN)).toMatchObject({ hours: 63, band: 'mid' })
    // More than needed is not more than all of it.
    expect(sleepScore(night(TODAY, 23, 540, 520), week, DEFAULT_SLEEP_NEED_MIN)).toMatchObject({ score: 99, hours: 100 })
  })

  it('is measured against what the person means to sleep', () => {
    const its = night(TODAY, 23, 450, 420)
    expect(sleepScore(its, week, 7 * 60).hours).toBe(100)
    expect(sleepScore(its, week, 9 * 60).hours).toBe(78)
    expect(sleepScore(its, week, 0)).toMatchObject({ hours: 0 })
  })

  it('is made of the other two parts while nothing can be said of regularity', () => {
    const alone = sleepScore(night(TODAY, 23, 480, 450), [], DEFAULT_SLEEP_NEED_MIN)
    expect(alone).toEqual({ score: 95, band: 'high', hours: 94, regular: null, steady: 100 })
    expect(sleepScore(night(TODAY, 23, 320, 300), [], DEFAULT_SLEEP_NEED_MIN)).toMatchObject({ score: 69, band: 'low' })
  })

  it('counts a night broken by waking for less', () => {
    const steady = (spanMin: number, asleepMin: number) => sleepScore(night(TODAY, 23, spanMin, asleepMin), week, DEFAULT_SLEEP_NEED_MIN).steady
    expect([steady(400, 300), steady(400, 330), steady(400, 360), steady(400, 400)]).toEqual([0, 50, 100, 100])
    expect(steady(0, 0)).toBe(0)
  })
})

describe('the share of a normal spread below a value', () => {
  it('is a half in the middle and the same on both sides of it', () => {
    expect(shareBelow(0)).toBeCloseTo(0.5, 6)
    expect(shareBelow(1)).toBeCloseTo(0.8413, 4)
    expect(shareBelow(1.96)).toBeCloseTo(0.975, 4)
    expect(shareBelow(-1.96)).toBeCloseTo(0.025, 4)
    expect(shareBelow(-8) + shareBelow(8)).toBeCloseTo(1, 6)
  })
})

describe('recovery', () => {
  const body = (daysAgo: number, hrvMs: number | null, restingHr: number | null, line = 'strap'): BodyNight => ({ date: addDays(TODAY, -daysAgo), line, hrvMs, restingHr })
  const same = (count: number, line = 'strap') => Array.from({ length: count }, (_, index) => body(index + 1, 50, 55, line))

  it('is the middle for a night like the others, and the score of its sleep moves it', () => {
    expect(recoveryOf(body(0, 50, 55), same(USUAL_MIN_NIGHTS), 50)).toEqual({ recovery: { score: 50, band: 'mid', hrv: 50, resting: 50, sleep: 50 }, missing: [], nights: USUAL_MIN_NIGHTS })
    expect(recoveryOf(body(0, 50, 55), same(USUAL_MIN_NIGHTS), 90).recovery).toMatchObject({ score: 60, sleep: 90 })
  })

  it('rises with more variability and with a lower resting pulse than usual', () => {
    // Nights all alike have the least spread there is: one of it up is the place of 84 in 100.
    const more = recoveryOf(body(0, 50 * Math.exp(LEAST_SPREAD.hrv), 55), same(12), 50).recovery!
    expect(more).toMatchObject({ hrv: 84, resting: 50, score: 67, band: 'high' })
    const slower = recoveryOf(body(0, 50, 55 - LEAST_SPREAD.resting), same(12), 50).recovery!
    expect(slower).toMatchObject({ hrv: 50, resting: 84 })
    const quicker = recoveryOf(body(0, 50, 55 + LEAST_SPREAD.resting), same(12), 50).recovery!
    expect(quicker).toMatchObject({ hrv: 50, resting: 16 })
    expect(recoveryOf(body(0, 20, 70), same(12), 30).recovery).toMatchObject({ hrv: 0, resting: 0, band: 'low' })
    expect(recoveryOf(body(0, 120, 40), same(12), 95).recovery).toMatchObject({ hrv: 100, resting: 100, band: 'high' })
  })

  it('goes by the spread of the person, on the logarithm of the variability', () => {
    const past = Array.from({ length: 10 }, (_, index) => body(index + 1, index % 2 ? 40 : 60, index % 2 ? 58 : 52))
    // Five nights at 40 and five at 60: the logarithms spread by 0.2137, and 60 lies 0.95 of that above their mean.
    expect(recoveryOf(body(0, 60, 55), past, 50).recovery).toMatchObject({ hrv: 83, resting: 50 })
    expect(recoveryOf(body(0, 40, 55), past, 50).recovery).toMatchObject({ hrv: 17 })
  })

  it('says what is missing and gives no number then', () => {
    expect(recoveryOf(body(0, null, 55), same(12), 80)).toEqual({ recovery: null, missing: ['hrv'], nights: 12 })
    expect(recoveryOf(body(0, 50, null), same(12), 80)).toEqual({ recovery: null, missing: ['resting'], nights: 12 })
    expect(recoveryOf(body(0, 50, 55), same(USUAL_MIN_NIGHTS - 1), 80)).toEqual({ recovery: null, missing: ['nights'], nights: USUAL_MIN_NIGHTS - 1 })
    expect(recoveryOf(body(0, null, null), [], 80)).toEqual({ recovery: null, missing: ['hrv', 'resting', 'nights'], nights: 0 })
  })

  it('compares only with the four weeks before on the same line of trackers', () => {
    expect(recoveryOf(body(0, 50, 55), same(20, 'watch'), 80)).toMatchObject({ recovery: null, nights: 0 })
    const old = Array.from({ length: 20 }, (_, index) => body(USUAL_WINDOW_DAYS + 1 + index, 50, 55))
    expect(recoveryOf(body(0, 50, 55), [...old, body(0, 50, 55), body(-1, 50, 55)], 80)).toMatchObject({ recovery: null, nights: 0 })
    // A night with one number counts for that one only.
    const halves = [...same(9), body(10, 50, null), body(11, null, 55)]
    expect(recoveryOf(body(0, 50, 55), halves, 50).recovery).toMatchObject({ score: 50 })
    expect(recoveryOf(body(0, 50, 55), [...same(9), body(10, 50, null)], 50)).toMatchObject({ recovery: null, missing: ['nights'], nights: 9 })
  })
})

describe('the level of stress', () => {
  const usual: UsualCalm = { beats: { low: 58, high: 70 }, hrv: { low: 35, high: 80 }, mid: { beats: 64, hrv: 55 } }
  const calm = (beats: number, hrv: number, line = 'strap'): CalmPiece => ({ line, beats, hrv })

  it('is 1 in the middle of what is usual and 2 at the edge of both', () => {
    expect(stressLevel(calm(64, 55), usual)).toBe(1)
    expect(stressLevel(calm(70, 35), usual)).toBe(2)
    // One of the two alone moves it half as far.
    expect(stressLevel(calm(70, 55), usual)).toBe(1.5)
    expect(stressLevel(calm(64, 35), usual)).toBe(1.5)
  })

  it('goes from nothing to three and no further', () => {
    expect(stressLevel(calm(58, 75), usual)).toBe(0)
    expect(stressLevel(calm(50, 120), usual)).toBe(0)
    expect(stressLevel(calm(90, 10), usual)).toBe(STRESS_MOST)
  })

  it('is above 2 wherever the pulse is above and the variability below the usual range', () => {
    expect(stressLevel(calm(71, 34), usual)).toBeGreaterThan(2)
  })

  it('does not make much of a beat when the usual range is very narrow', () => {
    const narrow: UsualCalm = { beats: { low: 63, high: 65 }, hrv: { low: 54, high: 56 }, mid: { beats: 64, hrv: 55 } }
    expect(stressLevel(calm(64 + LEAST_HALF_RANGE.beats, 55 - LEAST_HALF_RANGE.hrv), narrow)).toBe(2)
    expect(stressLevel(calm(65, 54), narrow)).toBe(1.3)
  })

  it('is there only for a calm piece of a line with something usual', () => {
    const levels = stressLevels([null, calm(64, 55), calm(70, 35, 'watch'), calm(70, 35)], (line) => (line === 'strap' ? usual : null))
    expect(levels).toEqual([null, 1, null, 2])
  })
})

describe('the stress of a day', () => {
  const levels = (...found: number[]) => [null, ...found, null]

  it('needs an hour of pieces with a level', () => {
    expect(stressDay(levels(...Array.from({ length: STRESS_MIN_PIECES - 1 }, () => 1)))).toBeNull()
    expect(stressDay([])).toBeNull()
  })

  it('is their mean, and the minutes in each band', () => {
    const day = stressDay(levels(0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1.5, 1.5, 1.5, 1.5, 2.5, 2.5))
    expect(day).toEqual({ average: 1.2, band: 'mid', lowMin: 6 * PIECE_MIN, midMin: 4 * PIECE_MIN, highMin: 2 * PIECE_MIN, measuredMin: 12 * PIECE_MIN })
    expect(stressDay(Array.from({ length: 12 }, () => 0.4))).toMatchObject({ average: 0.4, band: 'low' })
    expect(stressDay(Array.from({ length: 12 }, () => 2))).toMatchObject({ average: 2, band: 'high', highMin: 60 })
    // The edges belong to the band above.
    expect(stressDay(Array.from({ length: 12 }, () => 1))).toMatchObject({ band: 'mid', midMin: 60, lowMin: 0 })
  })
})
