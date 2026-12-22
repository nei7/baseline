import { type Night, STAGE_SEC, type Tracker, WEEKS_FROM_DAYS, addDays } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { BARS_DAYS, clockAxis, hourMarks, hoursAxis, hoursBars, lineOf, meanPulse, stageColumns, stageMinutes, stageRows } from '../../app/utils/night-charts'

const TODAY = '2026-12-18'

/** A night that ended on a day: asleep at 22:40 and up at 6:10 in Warsaw, unless told otherwise. */
const nightOn = (date: string, measured: Partial<Night> = {}): Night => ({
  date,
  tracker: 'strap',
  startedAt: `${addDays(date, -1)}T21:40:00.000Z`,
  endedAt: `${date}T05:10:00.000Z`,
  asleepMin: 431,
  deepMin: 82,
  remMin: 97,
  lightMin: 252,
  restingHr: null,
  hrvMs: null,
  breathsPerMin: null,
  updatedAt: `${date}T06:00:00.000Z`,
  ...measured
})

/** A timeline from its stretches, each a letter and its minutes. */
const timeline = (...stretches: [string, number][]) => stretches.map(([stage, minutes]) => stage.repeat((minutes * 60) / STAGE_SEC)).join('')

describe('the rows of a timeline', () => {
  const rows = (stages: string) => stageRows(stages).map(({ letter, name }) => `${letter} ${name}`)

  it('run from awake down to deep sleep, whichever of the stages the night had', () => {
    expect(rows(timeline(['l', 30], ['d', 40], ['a', 3], ['r', 20]))).toEqual(['a awake', 'r rem', 'l light', 'd deep'])
    expect(rows(timeline(['l', 30], ['-', 5], ['l', 30]))).toEqual(['a awake', 'r rem', 'l light', 'd deep'])
  })

  it('are two for a tracker that only tells sleep from being awake', () => {
    expect(rows(timeline(['s', 200], ['a', 10], ['s', 200]))).toEqual(['a awake', 's asleep'])
    expect(rows(timeline(['s', 200]))).toEqual(['a awake', 's asleep'])
  })

  it('keep sleep without a stage apart from the stages, in a colour that is none of theirs', () => {
    const mixed = stageRows(timeline(['s', 60], ['l', 30], ['d', 40]))
    expect(mixed.map(({ name }) => name)).toEqual(['awake', 'asleep', 'rem', 'light', 'deep'])
    expect(new Set(mixed.map(({ color }) => color)).size).toBe(5)
    // By itself it is the sleep of the night, and has the colour of its commonest stage.
    expect(stageRows('ss').map(({ color }) => color)).toEqual(['var(--stage-awake)', 'var(--stage-light)'])
  })
})

describe('the minutes of the stages', () => {
  it('have being awake among them, from the time between falling asleep and waking up', () => {
    expect(stageMinutes(nightOn(TODAY))).toEqual({ awake: 19, rem: 97, light: 252, deep: 82 })
  })

  it('are not told when the tracker left one of the stages out', () => {
    expect(stageMinutes(nightOn(TODAY, { remMin: null }))).toBeNull()
    expect(stageMinutes(nightOn(TODAY, { deepMin: null, remMin: null, lightMin: null }))).toBeNull()
  })
})

describe('the mean pulse of a night', () => {
  it('is that of the pieces it was measured in', () => {
    expect(meanPulse([52, null, 55, 56, null])).toBe(54)
    expect(meanPulse([51, 52])).toBe(52)
    expect([meanPulse([]), meanPulse([null, null])]).toEqual([null, null])
  })
})

describe('the hours under a night', () => {
  const at = (moment: string) => Date.parse(moment)
  const marks = (start: string, end: string, most: number, timeZone = 'Europe/Warsaw') => hourMarks(at(start), at(end), timeZone, most).map(mark => new Date(mark).toISOString().slice(11, 16))

  it('are whole hours of the clock of the person', () => {
    // 22:40 to 6:10 in Warsaw, an hour ahead of UTC.
    expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 10)).toEqual(['22:00', '23:00', '00:00', '01:00', '02:00', '03:00', '04:00', '05:00'])
    // Kathmandu is five hours and three quarters ahead.
    expect(marks('2026-12-17T17:00:00Z', '2026-12-17T19:00:00Z', 10, 'Asia/Kathmandu')).toEqual(['17:15', '18:15'])
  })

  it('are every second, third or fourth one when there is no room for all', () => {
    expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 5)).toEqual(['23:00', '01:00', '03:00', '05:00'])
    expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 3)).toEqual(['23:00', '02:00', '05:00'])
    expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 2)).toEqual(['23:00', '03:00'])
    expect(marks('2026-12-17T21:40:00Z', '2026-12-18T05:10:00Z', 0)).toEqual(['23:00'])
  })

  it('follow the clock through the night it is put forward', () => {
    // On 29 March 2026 the clocks in Warsaw go from 2:00 to 3:00 at 1:00 UTC: there is no 2:00 that night.
    expect(marks('2026-03-28T22:30:00Z', '2026-03-29T04:30:00Z', 10)).toEqual(['23:00', '00:00', '01:00', '02:00', '03:00', '04:00'])
    // Every second hour of the clock: midnight, four and six.
    expect(marks('2026-03-28T22:30:00Z', '2026-03-29T04:30:00Z', 3)).toEqual(['23:00', '02:00', '04:00'])
  })
})

describe('the nights of one line', () => {
  const strap: Tracker = { id: 'strap', name: 'Opaska', hasKey: false, nights: 0, lastNight: null, syncedAt: null, main: true, measures: ['sleep'], mainFor: ['sleep'], joinedTo: null }
  const trackers = [strap, { ...strap, id: 'old', main: false, mainFor: [], joinedTo: 'strap' }, { ...strap, id: 'watch', main: false, mainFor: [] }]
  const nights = [nightOn(addDays(TODAY, -2), { tracker: 'old' }), nightOn(addDays(TODAY, -1), { tracker: 'watch' }), nightOn(TODAY)]

  it('are those of a tracker and of the ones joined to it, and of no other', () => {
    expect(lineOf(nights, trackers, 'strap').map(({ tracker }) => tracker)).toEqual(['old', 'strap'])
    expect(lineOf(nights, trackers, 'old').map(({ tracker }) => tracker)).toEqual(['old', 'strap'])
    expect(lineOf(nights, trackers, 'watch').map(({ tracker }) => tracker)).toEqual(['watch'])
  })
})

describe('the stages of many nights', () => {
  /** A night on each of the days, counted back from today, the oldest first. */
  const back = (days: number[], measured: Partial<Night> = {}) => days.map(ago => nightOn(addDays(TODAY, -ago), measured)).reverse()
  const range = (from: number, count: number, step = 1) => Array.from({ length: count }, (_, index) => from + index * step)

  it('are single nights of the thirty days that end on a day', () => {
    const { weekly, columns } = stageColumns(back([0, 1, BARS_DAYS - 1, BARS_DAYS, 50]), TODAY)
    expect(weekly).toBe(false)
    expect(columns.map(({ date }) => date)).toEqual([addDays(TODAY, 1 - BARS_DAYS), addDays(TODAY, -1), TODAY])
    expect(columns[0]!.minutes).toEqual({ awake: 19, rem: 97, light: 252, deep: 82 })
    // Looked at from an older night, the days are the thirty before it, and what came after is left out.
    expect(stageColumns(back([0, 1, BARS_DAYS, 50]), addDays(TODAY, -1)).columns.map(({ date }) => date)).toEqual([addDays(TODAY, -BARS_DAYS), addDays(TODAY, -1)])
  })

  it('leave out the nights whose stages were not told', () => {
    const nights = [...back([2], { deepMin: null }), ...back([1], { deepMin: null, remMin: null, lightMin: null }), ...back([0])]
    expect(stageColumns(nights, TODAY).columns.map(({ date }) => date)).toEqual([TODAY])
    expect(stageColumns([], TODAY)).toEqual({ weekly: false, columns: [] })
  })

  it('are the means of weeks when the nights go back further than single ones can be told apart', () => {
    // A night on every day of twenty weeks: 82 minutes of deep sleep on the days of the last week, and 60 before.
    const nights = [...back(range(7, 133), { deepMin: 60 }), ...back(range(0, 7))]
    const { weekly, columns } = stageColumns(nights, TODAY)
    expect(weekly).toBe(true)
    // 18 December 2026 is a Friday: the last week has five nights, and the week before it two of the last seven.
    expect(columns.at(-1)).toEqual({ date: '2026-12-14', minutes: { awake: 19, rem: 97, light: 252, deep: 82 } })
    expect(columns.at(-2)!.minutes.deep).toBeCloseTo((5 * 60 + 2 * 82) / 7)
    expect(columns.length).toBeGreaterThan(18)
    // The same span with a night a month has no week worth a mean.
    expect(stageColumns(back(range(0, 6, 30)), TODAY)).toEqual({ weekly: false, columns: stageColumns(back([0]), TODAY).columns })
    expect(stageColumns(back([0, WEEKS_FROM_DAYS]), TODAY).weekly).toBe(false)
  })
})

describe('the hours of many nights', () => {
  it('are counted from noon on the clock of the person, so that an evening and the morning after it lie in one piece', () => {
    const nights = [nightOn(addDays(TODAY, -BARS_DAYS)), nightOn(addDays(TODAY, -1), { startedAt: '2026-12-16T23:20:00.000Z' }), nightOn(TODAY)]
    expect(hoursBars(nights, TODAY, 'Europe/Warsaw')).toEqual([{ date: '2026-12-17', from: 740, to: 1090 }, { date: TODAY, from: 640, to: 1090 }])
  })

  it('go on past the next noon for somebody who sleeps through it', () => {
    const late = nightOn(TODAY, { startedAt: '2026-12-18T03:00:00.000Z', endedAt: '2026-12-18T12:30:00.000Z' })
    expect(hoursBars([late], TODAY, 'Europe/Warsaw')).toEqual([{ date: TODAY, from: 960, to: 1530 }])
  })
})

describe('the axes of the bars', () => {
  it('have whole hours of the clock at both ends and between them', () => {
    // From 22:40 to 7:20: every second hour, from 22:00 to 8:00.
    expect(clockAxis(640, 1160)).toEqual({ domain: [600, 1200], ticks: [600, 720, 840, 960, 1080, 1200] })
    // Three hours of evenings and mornings by the hour.
    expect(clockAxis(690, 870).ticks).toEqual([660, 720, 780, 840, 900])
    expect(clockAxis(700, 700).domain).toEqual([660, 720])
  })

  it('count the hours of sleep from nothing in whole steps', () => {
    expect(hoursAxis(7.6)).toEqual({ domain: [0, 8], ticks: [0, 2, 4, 6, 8] })
    expect(hoursAxis(4.2).ticks).toEqual([0, 1, 2, 3, 4, 5])
    expect(hoursAxis(11).ticks).toEqual([0, 4, 8, 12])
    expect(hoursAxis(0).domain).toEqual([0, 1])
  })
})
