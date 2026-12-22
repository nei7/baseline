import { describe, expect, it } from 'vitest'
import { NightsInputSchema, nightsOfWhoop, parseCsv, spreadsheetText } from '../src'

describe('parseCsv', () => {
  it('reads a plain table, whichever way its lines end', () => {
    const rows = [['a', 'b'], ['1', ''], ['2', 'x y']]
    expect(parseCsv('a,b\n1,\n2,x y\n')).toEqual(rows)
    expect(parseCsv('\uFEFFa,b\r\n1,\r\n\r\n2,x y')).toEqual(rows)
    expect(parseCsv('')).toEqual([])
  })

  it('keeps commas, quotes and new lines of a cell in quotes', () => {
    expect(parseCsv('"a, b","say ""hi""","two\nlines",\n"",x\n')).toEqual([['a, b', 'say "hi"', 'two\nlines', ''], ['', 'x']])
  })
})

describe('spreadsheetText', () => {
  it('writes a table the way a Polish spreadsheet reads it', () => {
    expect(spreadsheetText([['Data', 'HRV (ms)'], ['2026-12-18', 64.2], ['2026-12-19', null]])).toBe('\uFEFFData;HRV (ms)\r\n2026-12-18;64,2\r\n2026-12-19;\r\n')
  })

  it('lets no name break the table or pass for a formula', () => {
    expect(spreadsheetText([['Opaska; moja', 'a "b"', '=1+1', '-x', -1]])).toBe('\uFEFF"Opaska; moja";"a ""b""";\'=1+1;\'-x;-1\r\n')
  })
})

// ---- a copy from WHOOP ------------------------------------------------------------------------

const CYCLES = 'Cycle start time,Cycle end time,Cycle timezone,Recovery score %,Resting heart rate (bpm),Heart rate variability (ms),Skin temp (celsius),Blood oxygen %,Day Strain,Energy burned (cal),Max HR (bpm),Average HR (bpm),Sleep onset,Wake onset,Sleep performance %,Respiratory rate (rpm),Asleep duration (min),In bed duration (min),Light sleep duration (min),Deep (SWS) duration (min),REM duration (min),Awake duration (min),Sleep need (min),Sleep debt (min),Sleep efficiency %,Sleep consistency %'
const SLEEPS = 'Cycle start time,Cycle end time,Cycle timezone,Sleep onset,Wake onset,Sleep performance %,Respiratory rate (rpm),Asleep duration (min),In bed duration (min),Light sleep duration (min),Deep (SWS) duration (min),REM duration (min),Awake duration (min),Sleep need (min),Sleep debt (min),Sleep efficiency %,Sleep consistency %,Nap'
const WORKOUTS = 'Cycle start time,Cycle end time,Cycle timezone,Workout start time,Workout end time,Duration (min),Activity name'

type Cells = Record<string, string | number>

const table = (head: string, rows: Cells[]) => [head, ...rows.map((row) => head.split(',').map((column) => row[column] ?? '').join(','))].join('\n')

/** One sleep, from and until a clock on the wall. */
const sleep = (from: string, to: string, rest: Cells = {}): Cells => ({
  'Cycle start time': from,
  'Cycle timezone': 'UTC+02:00',
  'Sleep onset': from,
  'Wake onset': to,
  'Respiratory rate (rpm)': '15.1',
  'Asleep duration (min)': 421,
  'Light sleep duration (min)': 240,
  'Deep (SWS) duration (min)': 88,
  'REM duration (min)': 93,
  Nap: 'false',
  ...rest
})
const measured = { 'Resting heart rate (bpm)': 52, 'Heart rate variability (ms)': 68 }
const night = sleep('2026-07-17 22:48:10', '2026-07-18 06:12:44')

describe('nightsOfWhoop', () => {
  it('puts a night together from both tables', () => {
    const found = nightsOfWhoop([table(WORKOUTS, [{ 'Activity name': 'Walking' }]), table(SLEEPS, [night]), table(CYCLES, [{ ...night, ...measured }])])!
    expect(found).toEqual({
      nights: [
        {
          date: '2026-07-18',
          startedAt: '2026-07-17T22:48:10+02:00',
          endedAt: '2026-07-18T06:12:44+02:00',
          asleepMin: 421,
          deepMin: 88,
          remMin: 93,
          lightMin: 240,
          restingHr: 52,
          hrvMs: 68,
          breathsPerMin: 15.1,
          // The file says how long each stage was, and not when.
          stages: null
        }
      ],
      naps: 0,
      unreadable: 0
    })
    // Whichever table comes first, and with the other one missing.
    expect(nightsOfWhoop([table(CYCLES, [{ ...night, ...measured }]), table(SLEEPS, [night])])).toEqual(found)
    expect(nightsOfWhoop([table(CYCLES, [{ ...night, ...measured }])])).toEqual(found)
    expect(nightsOfWhoop([table(SLEEPS, [night])])!.nights[0]).toEqual({ ...found.nights[0], restingHr: null, hrvMs: null })
  })

  it('makes what the server takes', () => {
    const { nights } = nightsOfWhoop([table(SLEEPS, [night, sleep('2026-01-03 23:10:00', '2026-01-04 07:02:31', { 'Cycle timezone': 'UTC+01:00' }), sleep('2026-01-02 23:10:00', '2026-01-03 07:02:31', { 'Cycle timezone': 'UTC' })])])!
    expect(nights.map(({ date, endedAt }) => [date, endedAt])).toEqual([
      ['2026-01-03', '2026-01-03T07:02:31Z'],
      ['2026-01-04', '2026-01-04T07:02:31+01:00'],
      ['2026-07-18', '2026-07-18T06:12:44+02:00']
    ])
    expect(NightsInputSchema.safeParse({ nights, complete: { from: nights[0]!.date, to: nights.at(-1)!.date } }).success).toBe(true)
  })

  it('leaves out naps and takes the longest sleep of a day', () => {
    const found = nightsOfWhoop([
      table(SLEEPS, [
        // A nap by its length, whatever WHOOP calls it.
        sleep('2026-07-18 14:00:00', '2026-07-18 16:59:59', { Nap: 'false', 'Asleep duration (min)': 170 }),
        // Two nights end on the same day: one broken off early, and one slept through until noon.
        sleep('2026-07-19 00:10:00', '2026-07-19 03:40:00', { 'Asleep duration (min)': 200 }),
        sleep('2026-07-19 06:10:00', '2026-07-19 12:00:00', { 'Asleep duration (min)': 330, Nap: 'true' }),
        night
      ])
    ])!
    expect(found.nights.map(({ date, asleepMin }) => [date, asleepMin])).toEqual([
      ['2026-07-18', 421],
      ['2026-07-19', 330]
    ])
    expect([found.naps, found.unreadable]).toEqual([2, 0])
  })

  it('says nothing of what it cannot read', () => {
    const found = nightsOfWhoop([
      table(SLEEPS, [
        night,
        // Off the scale and not a number: the night stays, without them.
        sleep('2026-07-18 22:48:10', '2026-07-19 06:12:44', { 'Respiratory rate (rpm)': 99, 'REM duration (min)': '--' }),
        // No moment, a clock of nobody knows where, and more sleep than the night is long: no night.
        sleep('yesterday', '2026-07-20 06:12:44'),
        sleep('2026-07-23 22:48:10', '2026-07-24 06:12:44', { 'Cycle timezone': '' }),
        sleep('2026-07-20 22:48:10', '2026-07-21 06:12:44', { 'Asleep duration (min)': 900 }),
        // The strap was in a drawer.
        { 'Cycle start time': '2026-07-22 06:00:00', 'Cycle timezone': 'UTC+02:00' }
      ])
    ])!
    expect(found.nights.map(({ date, remMin, breathsPerMin }) => [date, remMin, breathsPerMin])).toEqual([
      ['2026-07-18', 93, 15.1],
      ['2026-07-19', null, null]
    ])
    expect([found.naps, found.unreadable]).toEqual([0, 3])
  })

  it('knows a file that is not about sleep', () => {
    expect(nightsOfWhoop([])).toBeNull()
    expect(nightsOfWhoop([table(WORKOUTS, [{ 'Activity name': 'Walking' }]), 'a,b\n1,2'])).toBeNull()
    expect(nightsOfWhoop([table(SLEEPS, [])])).toEqual({ nights: [], naps: 0, unreadable: 0 })
  })
})
