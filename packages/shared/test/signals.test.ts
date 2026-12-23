import { describe, expect, it } from 'vitest'
import {
  type CalmPiece,
  HOURS,
  PIECES,
  USUAL_MIN_NIGHTS,
  addDays,
  arousedStretches,
  calmPieces,
  countedHeart,
  countedSteps,
  filledIn,
  heartSummary,
  mergedSteps,
  usualCalm
} from '../src'

const hours = (values: Record<number, number | null>, rest: number | null = null) => Array.from({ length: HOURS }, (_, hour) => (hour in values ? values[hour]! : rest))
const pieces = (values: Record<number, number | null>, rest: number | null = null) => Array.from({ length: PIECES }, (_, piece) => (piece in values ? values[piece]! : rest))

describe('countedSteps', () => {
  const strap = (steps: Record<number, number>, worn: Record<number, number>) => ({ tracker: 'strap', steps: hours(steps), wornMin: hours(worn) })
  const phone = (steps: Record<number, number>) => ({ tracker: 'phone', steps: hours(steps), wornMin: hours({}) })

  it('never adds up what two devices counted', () => {
    const day = countedSteps([strap({ 8: 900, 9: 400 }, { 8: 60, 9: 60 }), phone({ 8: 1000, 9: 350 })])!
    expect(day.total).toBe(1300)
    expect(day.trackers.slice(7, 11)).toEqual([null, 'strap', 'strap', null])
    // In the other order the other one counts.
    expect(countedSteps([phone({ 8: 1000, 9: 350 }), strap({ 8: 900, 9: 400 }, { 8: 60, 9: 60 })])!.total).toBe(1350)
  })

  it('lets the next one fill in for a strap that was off, and for a phone left at home', () => {
    const off = countedSteps([strap({ 8: 900, 9: 12 }, { 8: 60, 9: 10 }), phone({ 8: 1000, 9: 350 })])!
    expect([off.total, off.trackers[9]]).toEqual([1250, 'phone'])
    const left = countedSteps([phone({ 8: 1000 }), strap({ 8: 900, 9: 400 }, { 8: 60, 9: 60 })])!
    expect([left.total, left.trackers[9]]).toEqual([1400, 'strap'])
  })

  it('takes the most where nobody saw half of the hour', () => {
    const ring = { tracker: 'ring', steps: hours({ 9: 80 }), wornMin: hours({ 9: 20 }) }
    const day = countedSteps([strap({ 9: 12 }, { 9: 10 }), ring])!
    expect([day.total, day.trackers[9]]).toEqual([80, 'ring'])
  })

  it('tells a day without a step from a day nobody counted', () => {
    expect(countedSteps([strap({ 3: 0 }, { 3: 60 })])!.total).toBe(0)
    expect([countedSteps([]), countedSteps([phone({})])]).toEqual([null, null])
  })
})

describe('mergedSteps', () => {
  it('keeps the hours a later look did not see, or saw less of', () => {
    const known = { steps: hours({ 8: 900, 9: 400, 10: 50 }), wornMin: hours({ 8: 60, 9: 60, 10: 5 }) }
    const merged = mergedSteps(known, { steps: hours({ 9: 100, 10: 700 }), wornMin: hours({ 9: 15, 10: 60 }) })
    expect([merged.steps.slice(8, 11), merged.wornMin.slice(8, 11)]).toEqual([[900, 400, 700], [60, 60, 60]])
  })

  it('replaces what a device that cannot tell whether it is worn says anew', () => {
    const merged = mergedSteps({ steps: hours({ 8: 900 }), wornMin: hours({}) }, { steps: hours({ 8: 850 }), wornMin: hours({}) })
    expect(merged.steps[8]).toBe(850)
  })
})

describe('the pulse', () => {
  it('of a day is taken piece by piece from the first that has it', () => {
    const day = countedHeart([{ tracker: 'a', beats: pieces({ 0: 60, 2: 70 }) }, { tracker: 'b', beats: pieces({ 0: 99, 1: 65 }) }])
    expect([day.beats.slice(0, 4), day.trackers.slice(0, 4)]).toEqual([[60, 65, 70, null], ['a', 'b', 'a', null]])
    expect(day.beats).toHaveLength(PIECES)
  })

  it('is filled in with what comes later, and not wiped out', () => {
    expect(filledIn([60, null, 70], [null, 65, 71, 80])).toEqual([60, 65, 71, 80])
  })

  it('has a mean and a highest only when there is any', () => {
    expect([heartSummary([60, null, 91]), heartSummary([null])]).toEqual([{ average: 76, highest: 91 }, null])
  })
})

describe('being stirred up', () => {
  const TODAY = '2026-12-18'
  const lines = (line = 'strap') => Array.from({ length: PIECES }, () => line)
  const calm = (beats: number, hrv: number, line = 'strap'): CalmPiece => ({ line, beats, hrv })
  const usual = { beats: { low: 58, high: 70 }, hrv: { low: 35, high: 80 }, mid: { beats: 64, hrv: 55 } }
  const stretchesOf = (day: (CalmPiece | null)[]) => arousedStretches(day, (line) => (line === 'strap' ? usual : null))

  it('is looked for only after a while of sitting still, awake and not after a workout', () => {
    const day = { lines: lines(), stillBeats: pieces({ 100: 80, 101: 81, 102: 82, 103: 83, 104: 84 }), hrv: pieces({}, 20), left: new Set<number>() }
    const found = (extra: Partial<typeof day> = {}) => calmPieces({ ...day, ...extra }).flatMap((piece, index) => (piece ? [index] : []))
    expect(found()).toEqual([102, 103, 104])
    expect(found({ left: new Set([103]) })).toEqual([102, 104])
    expect(found({ hrv: pieces({ 102: 20 }) })).toEqual([102])
    // A watch that does not tell when the arm is still says nothing about it.
    expect(found({ stillBeats: pieces({}) })).toEqual([])
  })

  it('takes both a quicker pulse and less variability, for ten minutes', () => {
    const day = pieces({}).map((): CalmPiece | null => null)
    day.splice(10, 3, calm(75, 30), calm(76, 30), calm(77, 30))
    day.splice(20, 1, calm(90, 10))
    day.splice(30, 2, calm(75, 60), calm(75, 60))
    day.splice(40, 2, calm(65, 20), calm(65, 20))
    day.splice(PIECES - 2, 2, calm(75, 30), calm(75, 30))
    expect(stretchesOf(day)).toEqual([{ from: 10, to: 13 }, { from: PIECES - 2, to: PIECES }])
    expect(stretchesOf(day.map((piece) => piece && { ...piece, line: 'watch' }))).toEqual([])
  })

  it('is told from the last four weeks of the same device, once there are enough of them', () => {
    const past = (count: number, line = 'strap') => Array.from({ length: count }, (_, index) => ({ date: addDays(TODAY, -1 - index), pieces: [calm(60, 50, line), calm(64, 40, line), null] }))
    const about = { date: TODAY, line: 'strap' }
    expect(usualCalm(past(USUAL_MIN_NIGHTS - 1), about)).toEqual({ usual: null, days: USUAL_MIN_NIGHTS - 1 })
    expect(usualCalm(past(USUAL_MIN_NIGHTS), about).usual).toEqual({ beats: { low: 60, high: 64 }, hrv: { low: 40, high: 50 }, mid: { beats: 62, hrv: 45 } })
    expect(usualCalm(past(20, 'watch'), about)).toEqual({ usual: null, days: 0 })
    // Neither the day itself nor what is older than the window.
    expect(usualCalm([...past(60), { date: TODAY, pieces: [calm(200, 1)] }], about)).toMatchObject({ days: 28, usual: { beats: { high: 64 } } })
  })
})
