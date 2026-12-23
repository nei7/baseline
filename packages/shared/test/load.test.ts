import { describe, expect, it } from 'vitest'
import {
  BEFORE_DAYS,
  BEFORE_MIN_DAYS,
  type LoadBasis,
  type PastLoad,
  PIECES,
  RECENT_DAYS,
  RECENT_MIN_DAYS,
  RESTING_MIN_NIGHTS,
  RESTING_WINDOW_DAYS,
  STRAIN_BANDS,
  STRAIN_FROM,
  STRAIN_MOST,
  USUAL_MIN_NIGHTS,
  USUAL_WINDOW_DAYS,
  WHOLE_DAY_MIN,
  addDays,
  dayLoad,
  highestPulse,
  loadBasis,
  loadOf,
  recentLoad,
  reserveShare,
  restingPulse,
  strainBand,
  strainOf,
  usualLoad,
  workoutEffort,
  zoneOf
} from '../src'

const TODAY = '2026-06-10'

/** A reserve of a hundred beats: a pulse of 120 is 0.70 of it. */
const MAN: LoadBasis = { resting: 50, highest: 150, highestFrom: 'own', sex: 'male' }
const WOMAN: LoadBasis = { ...MAN, sex: 'female' }
const at = (share: number) => 50 + Math.round(share * 100)

const pieces = (values: Record<number, number | null>, rest: number | null = null) => Array.from({ length: PIECES }, (_, piece) => (piece in values ? values[piece]! : rest))
/** As many pieces at one pulse, from one on. */
const span = (from: number, count: number, beats: number) => Object.fromEntries(Array.from({ length: count }, (_, index) => [from + index, beats]))
const day = (beats: (number | null)[], extra: { workouts?: Map<number, (number | null)[]>, night?: Set<number> } = {}) => ({ beats, workouts: extra.workouts ?? new Map<number, (number | null)[]>(), night: extra.night ?? new Set<number>() })
const NO_ZONE = { light: 0, moderate: 0, vigorous: 0, nearMax: 0 }
const tenth = (value: number) => Math.round(value * 10) / 10

describe('the share of the reserve', () => {
  it('is how far the pulse is from the resting one to the highest', () => {
    expect([50, 75, 120, 150].map((beats) => reserveShare(beats, MAN))).toEqual([0, 0.25, 0.7, 1])
  })

  it('is never below nothing nor above the whole of it', () => {
    expect([30, 49, 151, 200].map((beats) => reserveShare(beats, MAN))).toEqual([0, 0, 1, 1])
    // Without a reserve there is nothing to have a share of.
    expect([reserveShare(120, { resting: 90, highest: 90 }), reserveShare(120, { resting: 100, highest: 90 })]).toEqual([0, 0])
  })
})

describe('the zones', () => {
  it('begin at three, four, six and nine tenths of the reserve', () => {
    expect([0, 0.2999, 0.3, 0.3999, 0.4, 0.5999, 0.6, 0.8999, 0.9, 1].map(zoneOf)).toEqual([null, null, 'light', 'light', 'moderate', 'moderate', 'vigorous', 'vigorous', 'nearMax', 'nearMax'])
    expect([79, 80, 89, 90, 109, 110, 139, 140].map((beats) => zoneOf(reserveShare(beats, MAN)))).toEqual([null, 'light', 'light', 'moderate', 'moderate', 'vigorous', 'vigorous', 'nearMax'])
  })

  it('count the minutes of a day, each piece in one', () => {
    const counted = dayLoad(day(pieces({ ...span(100, 3, at(0.35)), ...span(110, 2, at(0.5)), ...span(120, 4, at(0.75)), 130: at(0.95) }, at(0.1))), MAN)!
    expect(counted.effort!.zoneMin).toEqual({ light: 15, moderate: 10, vigorous: 20, nearMax: 5 })
  })
})

describe('the load', () => {
  it('weighs a minute by the share of the reserve, more steeply for men', () => {
    expect(loadOf(30, 0.7, 'male')).toBeCloseTo(80.52, 2)
    expect(loadOf(60, 0.45, 'male')).toBeCloseTo(64.06, 2)
    expect(loadOf(30, 0.7, 'female')).toBeCloseTo(67.59, 2)
    expect(dayLoad(day(pieces(span(100, 6, at(0.7)))), MAN)!.effort!.load).toBe(80.5)
    expect(dayLoad(day(pieces(span(100, 12, at(0.45)))), MAN)!.effort!.load).toBe(64.1)
    expect(dayLoad(day(pieces(span(100, 6, at(0.7)))), WOMAN)!.effort!.load).toBe(67.6)
  })

  it('is that of men when the sex is not known', () => {
    expect(loadOf(30, 0.7, null)).toBe(loadOf(30, 0.7, 'male'))
  })

  it('takes nothing from light effort, which still has its minutes', () => {
    expect(dayLoad(day(pieces({}, at(0.39))), MAN)!.effort).toEqual({ load: 0, zoneMin: { ...NO_ZONE, light: 24 * 60 } })
    expect([loadOf(60, 0.39, 'male'), loadOf(60, 0.2, 'female')]).toEqual([0, 0])
    expect(loadOf(1, 0.4, 'male')).toBeGreaterThan(0)
  })

  it('adds up through a day, and a day at a desk has none', () => {
    const quiet = pieces(span(96, 144, at(0.1)))
    expect(dayLoad(day(quiet), MAN)!.effort).toEqual({ load: 0, zoneMin: NO_ZONE })
    expect(dayLoad(day(pieces({ ...span(96, 144, at(0.1)), ...span(100, 6, at(0.7)), ...span(200, 12, at(0.45)) })), MAN)!.effort!.load).toBe(144.6)
  })

  it('of a workout is worked out from its own pulse', () => {
    // Five minutes at 0.70, a gap in the measurement, and a minute of rest.
    const beats = [...Array.from({ length: 60 }, () => at(0.7)), null, null, ...Array.from({ length: 12 }, () => at(0.2))]
    expect(workoutEffort(beats, MAN)).toEqual({ load: 13.4, zoneMin: { ...NO_ZONE, vigorous: 5 } })
    expect(workoutEffort([], MAN)).toEqual({ load: 0, zoneMin: NO_ZONE })
  })
})

describe('a workout within a day', () => {
  const samples = (count: number, beats: number) => Array.from({ length: 60 }, (_, index) => (index < count ? beats : null))

  it('replaces the mean of the pieces it measured at least half of, and of no other', () => {
    const beats = pieces({ 100: at(0.95), 101: at(0.1), 102: at(0.1) })
    const workouts = new Map([[100, samples(60, at(0.7))], [101, samples(29, at(0.7))], [102, samples(30, at(0.7))]])
    // Seven and a half minutes of the workout count, and the mean of the first piece does not count as well.
    expect(dayLoad(day(beats, { workouts }), MAN)).toEqual({ effort: { load: 20.1, zoneMin: { ...NO_ZONE, vigorous: 7.5 } }, measuredMin: 12.5, whole: false })
    expect(dayLoad(day(beats), MAN)).toEqual({ effort: { load: 29.4, zoneMin: { ...NO_ZONE, nearMax: 5 } }, measuredMin: 15, whole: false })
  })

  it('counts where the day has no pulse of its own', () => {
    expect(dayLoad(day(pieces({}), { workouts: new Map([[100, samples(60, at(0.7))], [101, samples(10, at(0.7))]]) }), MAN)).toEqual({ effort: { load: 13.4, zoneMin: { ...NO_ZONE, vigorous: 5 } }, measuredMin: 5, whole: false })
  })
})

describe('what the load is worked out from', () => {
  /** One night for each value, the last of them on the day itself. */
  const nights = (values: (number | null)[]) => values.map((restingHr, index) => ({ date: addDays(TODAY, index + 1 - values.length), restingHr }))

  it('is the median resting pulse of the nights, once there are three', () => {
    expect(restingPulse(nights([48, 56, null, 50]), TODAY)).toBe(50)
    expect(restingPulse(nights([48, 50, 52, 56]), TODAY)).toBe(51)
    expect(restingPulse(nights(Array.from({ length: RESTING_MIN_NIGHTS - 1 }, () => 50)), TODAY)).toBeNull()
    expect(restingPulse(nights([48, null, null, 50]), TODAY)).toBeNull()
  })

  it('takes the nights of four weeks up to the day and none after it', () => {
    const old = { date: addDays(TODAY, -RESTING_WINDOW_DAYS), restingHr: 90 }
    const first = { date: addDays(TODAY, 1 - RESTING_WINDOW_DAYS), restingHr: 40 }
    const next = { date: addDays(TODAY, 1), restingHr: 90 }
    expect(restingPulse([old, first, ...nights([50, 60]), next], TODAY)).toBe(50)
    expect(restingPulse([old, ...nights([50, 60]), next], TODAY)).toBeNull()
  })

  it('is the highest pulse the person gave, or else one from their age on that day', () => {
    const born = { maxHeartRate: null, birthDate: '1986-06-11' }
    expect(highestPulse(born, TODAY)).toEqual({ highest: 186, highestFrom: 'age' })
    expect(highestPulse(born, addDays(TODAY, 1))).toEqual({ highest: 185, highestFrom: 'age' })
    expect(highestPulse({ ...born, maxHeartRate: 172 }, TODAY)).toEqual({ highest: 172, highestFrom: 'own' })
    expect(highestPulse({ maxHeartRate: null, birthDate: null }, TODAY)).toBeNull()
  })

  it('says what is missing', () => {
    const person = { sex: null, birthDate: '1986-06-11', maxHeartRate: null }
    const nobody = { sex: 'female', birthDate: null, maxHeartRate: null } as const
    expect(loadBasis(person, nights([48, 50, 56]), TODAY)).toEqual({ basis: { resting: 50, highest: 186, highestFrom: 'age', sex: null }, missing: [] })
    expect(loadBasis(person, nights([48, 50]), TODAY)).toEqual({ basis: null, missing: ['resting'] })
    expect(loadBasis(nobody, nights([48, 50, 56]), TODAY)).toEqual({ basis: null, missing: ['highest'] })
    expect(loadBasis(nobody, [], TODAY)).toEqual({ basis: null, missing: ['resting', 'highest'] })
  })

  it('leaves a day without it with what was measured and no number', () => {
    expect(dayLoad(day(pieces(span(100, 6, at(0.7)))), null)).toEqual({ effort: null, measuredMin: 30, whole: false })
  })
})

describe('a whole day', () => {
  const WHOLE = WHOLE_DAY_MIN / 5

  it('has ten hours of pulse outside the night', () => {
    expect(dayLoad(day(pieces(span(96, WHOLE, 60))), MAN)).toMatchObject({ measuredMin: 600, whole: true })
    expect(dayLoad(day(pieces(span(96, WHOLE - 1, 60))), MAN)).toMatchObject({ measuredMin: 595, whole: false })
    // Worn day and night, with a night of fifteen hours: nine hours awake are left.
    const night = new Set(Array.from({ length: 180 }, (_, piece) => piece))
    expect(dayLoad(day(pieces({}, 60), { night }), MAN)).toMatchObject({ measuredMin: 540, whole: false })
  })

  it('or a part of one, which keeps its number as it is', () => {
    const part = dayLoad(day(pieces(span(100, 6, at(0.7)))), MAN)!
    expect(part).toEqual({ effort: { load: 80.5, zoneMin: { ...NO_ZONE, vigorous: 30 } }, measuredMin: 30, whole: false })
    // What the pulse did in the night counts like any other.
    expect(dayLoad(day(pieces(span(100, 6, at(0.7))), { night: new Set([100, 101]) }), MAN)).toEqual({ ...part, measuredMin: 20 })
  })

  it('is no day at all when nothing was measured', () => {
    expect([dayLoad(day(pieces({})), MAN), dayLoad(day(pieces({})), null)]).toEqual([null, null])
  })
})

describe('the usual load', () => {
  const ABOUT = { date: TODAY, line: 'strap' }
  /** One whole day for each load, the last of them yesterday. */
  const past = (loads: (number | null)[], extra: Partial<PastLoad> = {}): PastLoad[] => loads.map((load, index) => ({ date: addDays(TODAY, index - loads.length), line: 'strap', load, whole: true, ...extra }))
  const tens = (count: number) => Array.from({ length: count }, (_, index) => index * 10)

  it('needs ten whole days', () => {
    expect(usualLoad(past(tens(USUAL_MIN_NIGHTS - 1)), ABOUT)).toEqual({ usual: null, days: USUAL_MIN_NIGHTS - 1 })
    expect(usualLoad(past(tens(USUAL_MIN_NIGHTS)), ABOUT)).toEqual({ usual: { low: 9, high: 81 }, days: USUAL_MIN_NIGHTS })
    expect(usualLoad([...past(tens(USUAL_MIN_NIGHTS - 1)), ...past([500, 600], { whole: false }), ...past([null])], ABOUT)).toEqual({ usual: null, days: USUAL_MIN_NIGHTS - 1 })
  })

  it('is of the same line of trackers', () => {
    expect(usualLoad(past(tens(20), { line: 'watch' }), ABOUT)).toEqual({ usual: null, days: 0 })
    expect(usualLoad(past(tens(20), { line: null }), { date: TODAY, line: null })).toEqual({ usual: null, days: 0 })
    expect(usualLoad([...past(tens(12)), ...past([900, 900, 900], { line: 'watch' })], ABOUT)).toMatchObject({ usual: { high: 99 }, days: 12 })
  })

  it('is of the four weeks before the day, without the day itself', () => {
    const all = [...past(Array.from({ length: 60 }, () => 40)), { ...ABOUT, load: 900, whole: true }, { date: addDays(TODAY, -USUAL_WINDOW_DAYS - 1), line: 'strap', load: 900, whole: true }]
    expect(usualLoad(all, ABOUT)).toEqual({ usual: { low: 40, high: 40 }, days: USUAL_WINDOW_DAYS })
  })
})

describe('the last days next to the weeks before them', () => {
  const ABOUT = { date: TODAY, line: 'strap' }
  /** One whole day for each load, the last of them as many days before the day itself. */
  const upTo = (loads: (number | null)[], ago = 0, extra: Partial<PastLoad> = {}): PastLoad[] => loads.map((load, index) => ({ date: addDays(TODAY, index + 1 - loads.length - ago), line: 'strap', load, whole: true, ...extra }))
  const same = (count: number, load: number) => Array.from({ length: count }, () => load)

  it('are means of their whole days, and no sums', () => {
    expect(recentLoad(upTo([10, 20, 30, 40, 50, 60, 70]), ABOUT).recent).toEqual({ load: 40, strain: 3.9, days: 7 })
    // A day that was not measured makes the week no quieter.
    expect(recentLoad([...upTo([10, 20, 30]), ...upTo([50, 60, 70], 4)], ABOUT).recent).toEqual({ load: 40, strain: 3.9, days: 6 })
    expect(recentLoad(upTo([10, 10, 10, 10, 11]), ABOUT).recent).toEqual({ load: 10.2, strain: 1.1, days: 5 })
  })

  it('need five whole days of the seven, and ten of the twenty-one', () => {
    expect(recentLoad(upTo(same(RECENT_MIN_DAYS - 1, 40)), ABOUT)).toEqual({ recent: null, before: null })
    expect(recentLoad(upTo(same(RECENT_MIN_DAYS, 40)), ABOUT)).toEqual({ recent: { load: 40, strain: 4, days: RECENT_MIN_DAYS }, before: null })
    expect(recentLoad(upTo(same(BEFORE_MIN_DAYS - 1, 60), RECENT_DAYS), ABOUT)).toEqual({ recent: null, before: null })
    expect(recentLoad(upTo(same(BEFORE_MIN_DAYS, 60), RECENT_DAYS), ABOUT)).toEqual({ recent: null, before: { load: 60, strain: 5.7, days: BEFORE_MIN_DAYS } })
  })

  it('leave out a day measured for less, one without a number and one of another line', () => {
    const others = [...upTo([900], 0, { whole: false }), ...upTo([null], 1), ...upTo([900], 2, { line: 'watch' })]
    expect(recentLoad([...others, ...upTo(same(4, 40), 3)], ABOUT).recent).toBeNull()
    expect(recentLoad([...others, ...upTo(same(4, 40), 3), ...upTo([900, 900], 8, { whole: false }), ...upTo(same(BEFORE_MIN_DAYS, 60), 10)], ABOUT)).toEqual({ recent: null, before: { load: 60, strain: 5.7, days: BEFORE_MIN_DAYS } })
    expect(recentLoad(upTo(same(7, 40), 0, { line: null }), { date: TODAY, line: null }).recent).toBeNull()
  })

  it('are the seven days that end on the day, and the three weeks before those', () => {
    const all = upTo([900, ...same(BEFORE_DAYS, 60), ...same(RECENT_DAYS, 40), 900], -1)
    expect(recentLoad(all, ABOUT)).toEqual({ recent: { load: 40, strain: 4, days: RECENT_DAYS }, before: { load: 60, strain: 5.7, days: BEFORE_DAYS } })
    // A day later, each lets one day go and takes the next.
    expect(recentLoad(all, { ...ABOUT, date: addDays(TODAY, 1) })).toMatchObject({ recent: { load: tenth(40 + 860 / 7), days: RECENT_DAYS }, before: { load: tenth(60 - 20 / 21), days: BEFORE_DAYS } })
  })
})

describe('the load on its scale', () => {
  it('reads 12 for an hour at seven tenths of the reserve', () => {
    expect(strainOf(loadOf(60, 0.7, 'male'))).toBe(12)
  })

  it('begins at nothing, rises ever more slowly and never passes the top', () => {
    const scale = [0, 50, 100, 200, 400, 800, 100_000].map((load) => strainOf(load))
    expect(scale[0]).toBe(0)
    expect(scale.at(-1)).toBe(STRAIN_MOST)
    for (let index = 1; index < scale.length; index++) expect(scale[index]!).toBeGreaterThanOrEqual(scale[index - 1]!)
    // Twice the load is never twice the number.
    expect(strainOf(400)).toBeLessThan(2 * strainOf(200))
    expect(strainOf(200) - strainOf(100)).toBeLessThan(strainOf(100) - strainOf(0))
    expect(strainOf(-5)).toBe(0)
  })

  it('has no place for a load that could not be worked out', () => {
    expect(strainOf(null)).toBeNull()
  })

  it('has a word for every part of it', () => {
    expect([0, 9.9, 10, 13.9, 14, 17.9, 18, 21].map(strainBand)).toEqual(['light', 'light', 'moderate', 'moderate', 'high', 'high', 'veryHigh', 'veryHigh'])
    expect(STRAIN_BANDS.map((band) => strainBand(STRAIN_FROM[band]))).toEqual([...STRAIN_BANDS])
  })
})
