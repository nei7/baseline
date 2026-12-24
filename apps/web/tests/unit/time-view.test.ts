import { CODING_PROBLEMS, type CodingLink, DAY_S, MAX_TIME_DAYS, type TimeDay, type TimeReport, type TimeTotals, dateRange, hoursOf } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import {
  PROJECT_ROWS,
  ROW_MARKS,
  ROW_TONES,
  SIDE_KINDS,
  TIME_FIGURES,
  TIME_PERIODS,
  TIME_ROWS,
  TODAY_KINDS,
  TREND_KINDS,
  aroundSleepWords,
  clockOf,
  dayFigures,
  dayTicks,
  hourMeans,
  hourTable,
  knownSources,
  periodFrom,
  problemKey,
  rankedBars,
  refusalKey,
  rowName,
  secondsText,
  sideRows,
  sourceHints,
  stretchTable,
  timeAt,
  timeRows,
  todayLines,
  trendBand,
  trendKinds,
  trendLine,
  untilWords,
  weekdayMeans
} from '../../app/utils/time-view'
import pl from '../../i18n/locales/pl.json'

/** Seconds since midnight of an hour written as `HH:MM`. */
const at = (clock: string): number => {
  const [hours, minutes] = clock.split(':').map(Number)
  return hours! * 3600 + minutes! * 60
}
const id = (index: number) => `01940000-0000-7000-8000-${String(index).padStart(12, '0')}`
const none = Array.from({ length: 24 }, () => 0)

/** Forty looks at the phone from 7:10 on, every eighteen minutes, a minute and a half each and every sixth a quarter of an hour. None while the coding was unbroken. */
const FOCUS = [{ at: at('09:10'), seconds: 55 * 60 }, { at: at('13:00'), seconds: 80 * 60 }]
const SESSIONS = Array.from({ length: 60 }, (_, index) => ({ at: at('07:10') + index * 18 * 60, seconds: index % 6 === 0 ? 900 : 90 }))
  .filter(session => !FOCUS.some(block => session.at < block.at + block.seconds && session.at + session.seconds > block.at))
  .slice(0, 40)

/**
 * A Tuesday as the server tells it: asleep from 23:10 to 7:05, a meeting and an errand in the plan,
 * three stretches of coding in two projects, a workout in the evening, and the phone and the steps
 * of the whole day.
 */
function aDay(more: Partial<TimeDay> = {}): TimeDay {
  return {
    date: '2026-12-22',
    sleep: { from: at('23:10') - DAY_S, to: at('07:05'), hours: 7.4 },
    workouts: [{ id: id(1), name: 'Góra A', at: at('17:30'), seconds: 65 * 60 }],
    plan: [
      { id: id(2), title: 'Spotkanie zespołu', event: true, at: at('10:00'), seconds: 30 * 60, done: false },
      { id: id(3), title: 'Odebrać paczkę', event: false, at: at('16:15'), seconds: null, done: true }
    ],
    coding: {
      until: DAY_S,
      seconds: 15_900,
      hours: hoursOf([{ at: at('09:10'), seconds: 5400 }, { at: at('11:00'), seconds: 2700 }, { at: at('13:00'), seconds: 7800 }]),
      spans: [
        { at: at('09:10'), seconds: 5400, project: 'baseline' },
        { at: at('11:00'), seconds: 2700, project: 'notatki' },
        { at: at('13:00'), seconds: 7800, project: 'baseline' }
      ],
      projects: [{ name: 'baseline', seconds: 13_200 }, { name: 'notatki', seconds: 2700 }],
      languages: [{ name: 'TypeScript', seconds: 11_000 }, { name: 'Vue', seconds: 4900 }],
      editors: [{ name: 'VS Code', seconds: 15_900 }],
      categories: [{ name: 'Coding', seconds: 15_900 }]
    },
    screen: {
      until: DAY_S,
      seconds: 9600,
      unlocks: 40,
      hours: hoursOf(SESSIONS),
      unlocksByHour: none.map((_, hour) => SESSIONS.filter(session => Math.floor(session.at / 3600) === hour).length),
      sessions: SESSIONS,
      apps: [
        { id: 'org.mozilla.firefox', name: 'Firefox', seconds: 4200, hours: none },
        { id: 'com.example.chat', name: 'Czat', seconds: 2700, hours: none },
        { id: 'com.example.maps', name: 'Mapy', seconds: 900, hours: none }
      ],
      phones: 1
    },
    steps: none.map((_, hour) => (hour < 7 ? null : hour === 17 ? 2400 : hour === 8 ? 1214 : hour < 22 ? 200 : 0)),
    focus: { seconds: 8100, blocks: FOCUS },
    aroundSleep: { beforeSec: 1320, duringSec: 180, duringTimes: 2, afterSec: 720, putDownMin: 35, pickedUpMin: 5 },
    ...more
  }
}

const emptyDay = (date = '2026-12-22'): TimeDay => ({ date, sleep: null, workouts: [], plan: [], coding: null, screen: null, steps: null, focus: null, aroundSleep: null })
const rowOf = (day: TimeDay, kind: string, next: TimeDay | null = null) => timeRows(day, next).find(row => row.kind === kind) ?? null
const stretch = (from: string, to: string, label: string | null = null, done = false) => ({ from: at(from), to: to === '24:00' ? DAY_S : at(to), label, done })

describe('how time is written', () => {
  it('is an hour of the clock, with the end of the day as 24:00', () => {
    expect([clockOf(0), clockOf(25_500), clockOf(25_559), clockOf(83_400), clockOf(DAY_S)]).toEqual(['00:00', '07:05', '07:05', '23:10', '24:00'])
  })

  it('is seconds under a minute, and minutes and hours from there', () => {
    expect([secondsText(0), secondsText(20), secondsText(59.6), secondsText(60), secondsText(90), secondsText(1320), secondsText(9600), secondsText(11_532.4)]).toEqual(['0 min', '20 s', '1 min', '1 min', '2 min', '22 min', '2 h 40 min', '3 h 12 min'])
  })
})

describe('the rows of a day', () => {
  it('are in one order, a row for each project, and each has its tone and its kind of mark', () => {
    const rows = timeRows(aDay())
    expect(rows.map(({ kind, project }) => [kind, project])).toEqual([['sleep', null], ['workouts', null], ['steps', null], ['plan', null], ['screen', null], ['coding', 'baseline'], ['coding', 'notatki'], ['focus', null]])
    const order = rows.map(({ kind }) => TIME_ROWS.indexOf(kind))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(TIME_ROWS.map(kind => [ROW_TONES[kind], ROW_MARKS[kind]])).toEqual([['mind', 'filled'], ['strength', 'filled'], ['strength', 'columns'], ['neutral', 'outlined'], ['neutral', 'filled'], ['organisation', 'filled'], ['organisation', 'filled']])
  })

  it('leave out what the day has nothing of', () => {
    expect(timeRows(emptyDay())).toEqual([])
    expect(timeRows(aDay({ workouts: [], plan: [], steps: null })).map(({ kind }) => kind)).toEqual(['sleep', 'screen', 'coding', 'coding', 'focus'])
    // Steps that nothing counted, or that add up to none, a phone that was never unlocked, and focus without a block.
    const still = aDay({ steps: none.map(() => null), screen: { ...aDay().screen!, sessions: [] }, focus: { seconds: 0, blocks: [] } })
    expect(timeRows(still).map(({ kind }) => kind)).toEqual(['sleep', 'workouts', 'plan', 'coding', 'coding'])
    expect(rowOf(aDay({ steps: none }), 'steps')).toBeNull()
  })

  it('show the night from midnight to the morning, and add up to the hours asleep', () => {
    expect(rowOf(aDay(), 'sleep')).toMatchObject({ stretches: [stretch('00:00', '07:05')], total: '7 h 24 min', unreadFrom: null })
    // Asleep after midnight: the whole night lies in its day.
    expect(rowOf(aDay({ sleep: { from: at('00:40'), to: at('08:10'), hours: 7.1 } }), 'sleep')?.stretches).toEqual([stretch('00:40', '08:10')])
  })

  it('show in the evening the beginning of the night that ends on the next day', () => {
    const next = aDay({ date: '2026-12-23', sleep: { from: at('23:20') - DAY_S, to: at('06:50'), hours: 7.1 } })
    expect(rowOf(aDay(), 'sleep', next)).toMatchObject({ stretches: [stretch('00:00', '07:05'), stretch('23:20', '24:00')], total: '7 h 24 min' })
    // A day without a night of its own still has the evening, and nothing to add up.
    expect(rowOf(emptyDay(), 'sleep', next)).toMatchObject({ stretches: [stretch('23:20', '24:00')], total: null })
    // The next night began after midnight, or the other day is not the one after.
    expect(rowOf(emptyDay(), 'sleep', { ...next, sleep: { from: at('00:30'), to: at('07:00'), hours: 6.2 } })).toBeNull()
    expect(rowOf(emptyDay(), 'sleep', { ...next, date: '2026-12-24' })).toBeNull()
  })

  it('name each workout, cut it at midnight, and add up the whole of it', () => {
    expect(rowOf(aDay(), 'workouts')).toMatchObject({ stretches: [stretch('17:30', '18:35', 'Góra A')], total: '1 h 5 min' })
    const late = aDay({ workouts: [{ id: id(1), name: 'Nogi', at: at('23:30'), seconds: 3600 }] })
    expect(rowOf(late, 'workouts')).toMatchObject({ stretches: [stretch('23:30', '24:00', 'Nogi')], total: '1 h' })
  })

  it('have the steps hour by hour, and their sum', () => {
    const steps = rowOf(aDay(), 'steps')
    expect(steps?.hours).toEqual(aDay().steps)
    expect(steps?.total).toBe('6214')
  })

  it('have what was planned with a length as a stretch and without one as a point', () => {
    expect(rowOf(aDay(), 'plan')).toMatchObject({ stretches: [stretch('10:00', '10:30', 'Spotkanie zespołu')], points: [{ at: at('16:15'), label: 'Odebrać paczkę', done: true }], total: null })
  })

  it('have every look at the phone, and say from when on it was not read', () => {
    const screen = rowOf(aDay(), 'screen')
    expect(screen?.stretches).toHaveLength(40)
    expect(screen).toMatchObject({ total: '2 h 40 min', unreadFrom: null })
    expect(screen?.stretches[0]).toEqual(stretch('07:10', '07:25'))
    const half = aDay({ screen: { ...aDay().screen!, until: at('14:00') } })
    expect(rowOf(half, 'screen')?.unreadFrom).toBe(at('14:00'))
  })

  it('have the coding of each project with the seconds WakaTime gives it, most first', () => {
    const [first, second] = timeRows(aDay()).filter(row => row.kind === 'coding')
    expect(first).toMatchObject({ project: 'baseline', stretches: [stretch('09:10', '10:40'), stretch('13:00', '15:10')], total: '3 h 40 min', unreadFrom: null })
    expect(second).toMatchObject({ project: 'notatki', stretches: [stretch('11:00', '11:45')], total: '45 min' })
  })

  it('make one stretch of coding that stopped for a moment', () => {
    const coding = { ...aDay().coding!, spans: [{ at: at('09:00'), seconds: 600, project: 'baseline' }, { at: at('09:11'), seconds: 600, project: 'baseline' }, { at: at('09:30'), seconds: 600, project: 'baseline' }] }
    expect(rowOf(aDay({ coding }), 'coding')?.stretches).toEqual([stretch('09:00', '09:21'), stretch('09:30', '09:40')])
  })

  it('give a row to four projects, and with more put the least coded in together', () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f']
    const coding = (count: number) => ({
      ...aDay().coding!,
      spans: names.slice(0, count).map((project, index) => ({ at: at('08:00') + index * 3600, seconds: 600 * (index + 1), project })),
      projects: names.slice(0, count).map((name, index) => ({ name, seconds: 600 * (index + 1) }))
    })
    const projects = (count: number) => timeRows(aDay({ coding: coding(count) })).filter(row => row.kind === 'coding').map(({ project, total }) => [project, total])
    expect(PROJECT_ROWS).toBe(4)
    expect(projects(4)).toEqual([['d', '40 min'], ['c', '30 min'], ['b', '20 min'], ['a', '10 min']])
    expect(projects(6)).toEqual([['f', '1 h'], ['e', '50 min'], ['d', '40 min'], [null, '1 h']])
  })

  it('have no coding when only the total of the day is known', () => {
    expect(timeRows(aDay({ coding: { ...aDay().coding!, hours: null, spans: null }, focus: null })).map(({ kind }) => kind)).toEqual(['sleep', 'workouts', 'steps', 'plan', 'screen'])
  })

  it('have the focus, known as far as both the phone and the editor were read', () => {
    expect(rowOf(aDay(), 'focus')).toMatchObject({ stretches: [stretch('09:10', '10:05'), stretch('13:00', '14:20')], total: '2 h 15 min', unreadFrom: null })
    const half = aDay({ screen: { ...aDay().screen!, until: at('14:00') }, coding: { ...aDay().coding!, until: at('15:30') } })
    expect(rowOf(half, 'focus')?.unreadFrom).toBe(at('14:00'))
    expect(rowOf(half, 'coding')?.unreadFrom).toBe(at('15:30'))
  })

  it('are called by what they are, and a row of coding by its project', () => {
    expect(timeRows(aDay()).map(row => rowName(row))).toEqual([
      { key: 'time.rows.sleep', named: {}, count: null },
      { key: 'time.rows.workouts', named: {}, count: null },
      { key: 'time.rows.steps', named: {}, count: null },
      { key: 'time.rows.plan', named: {}, count: null },
      { key: 'time.rows.screen', named: {}, count: null },
      { key: 'time.rows.project', named: { name: 'baseline' }, count: null },
      { key: 'time.rows.project', named: { name: 'notatki' }, count: null },
      { key: 'time.rows.focus', named: {}, count: null }
    ])
    expect(rowName({ kind: 'coding', project: null })).toEqual({ key: 'time.rows.otherProjects', named: {}, count: null })
  })
})

describe('the hours named under the axis of a day', () => {
  it('are as many as there is room for, with both ends among them', () => {
    expect(dayTicks(30)).toHaveLength(25)
    expect(dayTicks(13)).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24])
    expect(dayTicks(9)).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24])
    expect(dayTicks(7)).toEqual([0, 4, 8, 12, 16, 20, 24])
    expect(dayTicks(5)).toEqual([0, 6, 12, 18, 24])
    expect(dayTicks(3)).toEqual([0, 12, 24])
    expect([dayTicks(2), dayTicks(0)]).toEqual([[0, 24], [0, 24]])
  })
})

describe('one moment of a day', () => {
  const day = aDay()
  const rows = timeRows(day)
  const said = (clock: string, reach = 0) => timeAt(rows, day, at(clock), reach).map(({ row, label, done, span, amount, unlocks }) => [rows[row]!.kind, label, done, span, amount, unlocks])

  it('has what lies over it, and what the phone and the steps counted in its hour', () => {
    expect(said('10:10')).toEqual([
      ['steps', null, false, '10:00–11:00', '200', null],
      ['plan', 'Spotkanie zespołu', false, '10:00–10:30', null, null],
      ['screen', null, false, '10:00–11:00', '17 min', 3],
      ['coding', null, false, '09:10–10:40', null, null]
    ])
    expect(said('03:00')).toEqual([['sleep', null, false, '00:00–07:05', null, null]])
    expect(said('17:45')).toEqual([['workouts', 'Góra A', false, '17:30–18:35', null, null], ['steps', null, false, '17:00–18:00', '2400', null], ['screen', null, false, '17:00–18:00', '7 min', 4]])
  })

  it('says nothing of an hour in which the phone lay still and no step was counted', () => {
    // No look at the phone between nine and ten, and no step before seven.
    expect(said('09:30')).toEqual([['steps', null, false, '09:00–10:00', '200', null], ['coding', null, false, '09:10–10:40', null, null], ['focus', null, false, '09:10–10:05', null, null]])
    expect(said('06:30')).toEqual([['sleep', null, false, '00:00–07:05', null, null]])
  })

  it('takes the nearest thing within reach where nothing lies over it', () => {
    const plan = (clock: string, reach: number) => said(clock, reach).filter(([kind]) => kind === 'plan')
    expect(plan('16:00', 600)).toEqual([])
    expect(plan('16:00', 900)).toEqual([['plan', 'Odebrać paczkę', true, '16:15', null, null]])
    // Between the meeting and the errand, with a reach that covers both: the meeting is nearer.
    expect(plan('12:00', 6 * 3600)).toEqual([['plan', 'Spotkanie zespołu', false, '10:00–10:30', null, null]])
    // What lies over the moment is never replaced by something near it.
    expect(said('10:39', 3600).filter(([kind]) => kind === 'coding')).toEqual([['coding', null, false, '09:10–10:40', null, null], ['coding', null, false, '11:00–11:45', null, null]])
  })

  it('reads the last hour at the very end of the day', () => {
    expect(timeAt(rows, day, DAY_S, 0)).toEqual([])
    expect(timeAt(timeRows(aDay({ steps: none.map(() => 10) })), day, DAY_S, 0).map(({ span }) => span)).toEqual(['23:00–24:00'])
  })
})

describe('a day as tables', () => {
  it('lists every stretch by the clock, without the phone and the steps', () => {
    const rows = timeRows(aDay())
    expect(stretchTable(rows).map(({ row, label, done, span, length }) => [rows[row]!.kind, label, done, span, length])).toEqual([
      ['sleep', null, false, '00:00–07:05', '7 h 5 min'],
      ['coding', null, false, '09:10–10:40', '1 h 30 min'],
      ['focus', null, false, '09:10–10:05', '55 min'],
      ['plan', 'Spotkanie zespołu', false, '10:00–10:30', '30 min'],
      ['coding', null, false, '11:00–11:45', '45 min'],
      ['coding', null, false, '13:00–15:10', '2 h 10 min'],
      ['focus', null, false, '13:00–14:20', '1 h 20 min'],
      ['plan', 'Odebrać paczkę', true, '16:15', null],
      ['workouts', 'Góra A', false, '17:30–18:35', '1 h 5 min']
    ])
  })

  it('tells the phone and the steps by the hour, only where there is any', () => {
    const table = hourTable(aDay())
    expect(table[0]).toEqual({ span: '07:00–08:00', screen: '18 min', unlocks: 3, steps: '200' })
    expect(table.find(({ span }) => span === '09:00–10:00')).toEqual({ span: '09:00–10:00', screen: '0 min', unlocks: 0, steps: '200' })
    expect(table.at(-1)?.span).toBe('21:00–22:00')
    expect(hourTable(aDay({ screen: null })).every(({ screen, unlocks }) => screen === null && unlocks === null)).toBe(true)
    expect(hourTable(emptyDay())).toEqual([])
  })
})

describe('the numbers of a day', () => {
  const usual: TimeReport['usual'] = { screenSec: { low: 7200, high: 12_600 }, unlocks: { low: 31.4, high: 58.6 }, codingSec: { low: 9000, high: 9010 }, focusSec: null }

  it('stand next to what is usual, where that is known', () => {
    expect(dayFigures(aDay(), usual)).toEqual([
      { kind: 'screen', text: '2 h 40 min', usual: '2\u00A0h – 3\u00A0h\u00A030\u00A0min' },
      { kind: 'unlocks', text: '40', usual: '31–59' },
      { kind: 'coding', text: '4 h 25 min', usual: '2\u00A0h\u00A030\u00A0min' },
      { kind: 'focus', text: '2 h 15 min', usual: null }
    ])
    expect(dayFigures(aDay(), null).map(({ usual }) => usual)).toEqual([null, null, null, null])
  })

  it('are only those the day has', () => {
    expect(dayFigures(aDay({ coding: null, focus: null }), usual).map(({ kind }) => kind)).toEqual(['screen', 'unlocks'])
    expect(dayFigures(aDay({ screen: null, focus: null }), usual).map(({ kind }) => kind)).toEqual(['coding'])
    expect(dayFigures(emptyDay(), usual)).toEqual([])
  })

  it('say how far a reading goes that stops before the end of the day', () => {
    expect(untilWords(DAY_S, true)).toBeNull()
    expect(untilWords(at('14:02'), true)).toEqual({ key: 'time.until.soFar', named: { time: '14:02' }, count: null })
    expect(untilWords(at('14:00'), false)).toEqual({ key: 'time.until.partial', named: { time: '14:00' }, count: null })
  })

  it('are two on the first screen, the phone and coding, each with how far it was read', () => {
    expect(todayLines(aDay())).toEqual([{ kind: 'screen', text: '2 h 40 min', asOf: null }, { kind: 'coding', text: '4 h 25 min', asOf: null }])
    const soFar = aDay({ screen: { ...aDay().screen!, seconds: 4140, until: at('14:02') }, coding: { ...aDay().coding!, seconds: 8040, until: at('13:00') } })
    expect(todayLines(soFar)).toEqual([{ kind: 'screen', text: '1 h 9 min', asOf: '14:02' }, { kind: 'coding', text: '2 h 14 min', asOf: '13:00' }])
    expect(todayLines(aDay({ screen: null }))).toEqual([{ kind: 'coding', text: '4 h 25 min', asOf: null }])
  })

  it('are none on the first screen for a day without the phone and without coding, and for one that is not known', () => {
    expect(todayLines(aDay({ screen: null, coding: null, focus: null }))).toEqual([])
    expect(todayLines(emptyDay())).toEqual([])
    expect(todayLines(null)).toEqual([])
  })

  it('tell the phone around the night from the evening to the morning', () => {
    expect(aroundSleepWords(aDay().aroundSleep)).toEqual([
      { key: 'time.around.before', named: { span: '1 h', time: '22 min' }, count: null },
      { key: 'time.around.putDown', named: { time: '35 min' }, count: null },
      { key: 'time.around.during', named: { time: '3 min', n: 2 }, count: 2 },
      { key: 'time.around.pickedUp', named: { time: '5 min' }, count: null },
      { key: 'time.around.after', named: { span: '30 min', time: '12 min' }, count: null }
    ])
  })

  it('have words of their own for a phone that was in the hand, was not touched in the night, or was taken up at once', () => {
    const keys = (more: Partial<NonNullable<TimeDay['aroundSleep']>>) => aroundSleepWords({ ...aDay().aroundSleep!, ...more }).map(({ key }) => key)
    expect(keys({ putDownMin: 0, duringSec: 0, duringTimes: 0, pickedUpMin: 0 })).toEqual(['time.around.before', 'time.around.putDownNone', 'time.around.duringNone', 'time.around.pickedUpNone', 'time.around.after'])
    // Unlocked before falling asleep and still on after it: time in the night, and no unlock in it.
    expect(aroundSleepWords({ ...aDay().aroundSleep!, duringSec: 40, duringTimes: 0 })[2]).toEqual({ key: 'time.around.during', named: { time: '40 s', n: 0 }, count: 0 })
  })

  it('leave out of the night what is not known', () => {
    expect(aroundSleepWords(null)).toEqual([])
    expect(aroundSleepWords({ beforeSec: null, duringSec: null, duringTimes: null, afterSec: null, putDownMin: null, pickedUpMin: null })).toEqual([])
    expect(aroundSleepWords({ beforeSec: null, duringSec: 0, duringTimes: 0, afterSec: 0, putDownMin: null, pickedUpMin: null }).map(({ key }) => key)).toEqual(['time.around.duringNone', 'time.around.after'])
  })

  it('rank what the time went on from the most to the least, each as a part of the longest', () => {
    expect(rankedBars(aDay().coding!.languages)).toEqual([{ name: 'TypeScript', seconds: 11_000, text: '3 h 3 min', share: 1 }, { name: 'Vue', seconds: 4900, text: '1 h 22 min', share: 4900 / 11_000 }])
    const apps = [{ id: 'a', name: 'Mapy', seconds: 900, days: 3 }, { id: 'b', name: 'Zegar', seconds: 0, days: 1 }, { id: 'c', name: 'Czat', seconds: 2700, days: 9 }]
    expect(rankedBars(apps).map(({ name, days, share }) => [name, days, share])).toEqual([['Czat', 9, 1], ['Mapy', 3, 1 / 3]])
    // The list that was given stays as it was.
    expect(apps.map(({ name }) => name)).toEqual(['Mapy', 'Zegar', 'Czat'])
    expect(rankedBars([])).toEqual([])
  })
})

describe('many days', () => {
  const TODAY = '2026-12-23'
  const totals = (date: string, more: Partial<TimeTotals> = {}): TimeTotals => ({ date, screenSec: 10_800, unlocks: 40, screenWhole: true, codingSec: 14_400, focusSec: 5400, workouts: 0, workoutSec: 0, sleepHours: 7.4, steps: 6000, ...more })
  const report = (more: Partial<TimeReport> = {}): TimeReport => ({
    from: '2026-11-24',
    to: TODAY,
    days: [],
    usual: { screenSec: { low: 7200, high: 12_600 }, unlocks: null, codingSec: null, focusSec: { low: 1800, high: 9000 } },
    apps: [],
    projects: [],
    languages: [],
    screenByHour: null,
    codingByHour: null,
    screenByWeekday: [null, null, null, null, null, null, null],
    codingByWeekday: [null, null, null, null, null, null, null],
    training: { screenSec: null, codingSec: null, focusSec: null, sleepHours: null },
    ...more
  })

  it('are a month or twelve weeks that end today, and no more than the server gives at once', () => {
    expect([periodFrom(TODAY, 'month'), periodFrom(TODAY, 'quarter')]).toEqual(['2026-11-24', '2026-10-01'])
    expect(dateRange(periodFrom(TODAY, 'month'), TODAY)).toHaveLength(30)
    expect(dateRange(periodFrom(TODAY, 'quarter'), TODAY)).toHaveLength(12 * 7)
    expect(Math.max(...Object.values(TIME_PERIODS))).toBeLessThanOrEqual(MAX_TIME_DAYS)
  })

  it('have a line for what any of them has', () => {
    expect(trendKinds([totals('2026-12-20'), totals('2026-12-21')])).toEqual(['screen', 'coding', 'focus'])
    expect(trendKinds([totals('2026-12-20', { codingSec: null, focusSec: null })])).toEqual(['screen'])
    expect(trendKinds([totals('2026-12-20', { screenSec: null, unlocks: null, focusSec: null }), totals('2026-12-21', { screenSec: null, codingSec: null, focusSec: null })])).toEqual(['coding'])
    expect(trendKinds([])).toEqual([])
  })

  it('count in hours, and only days that are over and were read to their end', () => {
    const days = [totals('2026-12-20'), totals('2026-12-21', { screenWhole: false, screenSec: 3600 }), totals('2026-12-22', { screenSec: 9000, codingSec: null, focusSec: null }), totals(TODAY, { screenWhole: false, screenSec: 1800, codingSec: 3600, focusSec: 1800 })]
    expect(trendLine(days, 'screen', TODAY, false)).toEqual({ weekly: false, points: [{ date: '2026-12-20', value: 3 }, { date: '2026-12-22', value: 2.5 }] })
    // The editor does not say how far a day was read, so a day counts once it is over.
    expect(trendLine(days, 'coding', TODAY, false).points).toEqual([{ date: '2026-12-20', value: 4 }, { date: '2026-12-21', value: 4 }])
    // Focus needs the phone, so it goes by its reading too.
    expect(trendLine(days, 'focus', TODAY, false).points).toEqual([{ date: '2026-12-20', value: 1.5 }])
  })

  it('are the means of weeks when asked for, where at least two weeks have one', () => {
    // Two weeks from a Monday, with an hour more of the phone in the second.
    const days = Array.from({ length: 14 }, (_, index) => totals(`2026-12-${String(7 + index).padStart(2, '0')}`, { screenSec: index < 7 ? 7200 : 10_800 }))
    expect(trendLine(days, 'screen', TODAY, true)).toEqual({ weekly: true, points: [{ date: '2026-12-07', value: 2 }, { date: '2026-12-14', value: 3 }] })
    expect(trendLine(days, 'screen', TODAY, false).points).toHaveLength(14)
    // One week with a mean and two days of another: days are shown one by one.
    expect(trendLine(days.slice(0, 9), 'screen', TODAY, true)).toMatchObject({ weekly: false, points: { length: 9 } })
  })

  it('have what is usual in hours as well', () => {
    expect([trendBand(report().usual, 'screen'), trendBand(report().usual, 'coding'), trendBand(report().usual, 'focus')]).toEqual([{ low: 2, high: 3.5 }, null, { low: 0.5, high: 2.5 }])
  })

  it('have the mean of each hour in minutes, and none for focus', () => {
    const told = report({ screenByHour: none.map((_, hour) => hour * 30), codingByHour: none.map((_, hour) => (hour === 10 ? 2400 : 0)) })
    expect(hourMeans(told, 'screen')?.slice(0, 3)).toEqual([0, 0.5, 1])
    expect(hourMeans(told, 'coding')?.[10]).toBe(40)
    expect([hourMeans(told, 'focus'), hourMeans(report(), 'screen')]).toEqual([null, null])
  })

  it('have the mean of each weekday in hours, where any is known', () => {
    const told = report({ screenByWeekday: [7200, 9000, null, 10_800, 7200, 14_400, 12_600] })
    expect(weekdayMeans(told, 'screen')).toEqual([2, 2.5, null, 3, 2, 4, 3.5])
    expect([weekdayMeans(told, 'coding'), weekdayMeans(told, 'focus')]).toEqual([null, null])
  })

  it('put the days with a workout next to those without, for what has enough of both', () => {
    const training: TimeReport['training'] = {
      screenSec: { trained: { days: 9, mean: 8100 }, rest: { days: 17, mean: 10_260 } },
      codingSec: null,
      focusSec: { trained: { days: 6, mean: 4500 }, rest: { days: 12, mean: 40 } },
      sleepHours: { trained: { days: 8, mean: 7.6 }, rest: { days: 15, mean: 7.25 } }
    }
    expect(sideRows(training)).toEqual([
      { kind: 'screen', trained: { text: '2 h 15 min', days: 9 }, rest: { text: '2 h 51 min', days: 17 } },
      { kind: 'focus', trained: { text: '1 h 15 min', days: 6 }, rest: { text: '40 s', days: 12 } },
      { kind: 'sleep', trained: { text: '7 h 36 min', days: 8 }, rest: { text: '7 h 15 min', days: 15 } }
    ])
    expect(sideRows(report().training)).toEqual([])
  })
})

describe('what is not there yet', () => {
  const totals = (more: Partial<TimeTotals>): TimeTotals => ({ date: '2026-12-20', screenSec: null, unlocks: null, screenWhole: false, codingSec: null, focusSec: null, workouts: 1, workoutSec: 3600, sleepHours: 7, steps: null, ...more })
  const link = (more: Partial<CodingLink> = {}): CodingLink => ({ linked: false, hours: true, problem: null, lastAt: null, days: 0, firstDay: null, lastDay: null, ...more })

  it('is known from the days of a report and from the day on the screen', () => {
    expect(knownSources([totals({})], null)).toEqual({ screen: false, coding: false })
    expect(knownSources([totals({}), totals({ screenSec: 0 })], emptyDay())).toEqual({ screen: true, coding: false })
    expect(knownSources([totals({ codingSec: 60 })], null)).toEqual({ screen: false, coding: true })
    expect(knownSources([], aDay())).toEqual({ screen: true, coding: true })
  })

  it('is told with how to begin: the switch in the phone, and the link with WakaTime', () => {
    expect(sourceHints({ screen: false, coding: false }, link())).toEqual({ screen: 'time.hints.screen', coding: 'time.hints.coding' })
    expect(sourceHints({ screen: true, coding: false }, link())).toEqual({ screen: null, coding: 'time.hints.coding' })
    expect(sourceHints({ screen: false, coding: true }, link({ linked: true }))).toEqual({ screen: 'time.hints.screen', coding: null })
    expect(sourceHints({ screen: true, coding: true }, link())).toEqual({ screen: null, coding: null })
  })

  it('says of a link without a day that its days are still to come', () => {
    expect(sourceHints({ screen: true, coding: false }, link({ linked: true }))).toEqual({ screen: null, coding: 'time.hints.codingLater' })
  })

  it('says nothing of WakaTime while the link is not known, nor to somebody who has days of it from before', () => {
    expect(sourceHints({ screen: false, coding: false }, null)).toEqual({ screen: 'time.hints.screen', coding: null })
    expect(sourceHints({ screen: true, coding: false }, link({ linked: true, days: 40, firstDay: '2026-09-01', lastDay: '2026-10-10' })).coding).toBeNull()
    expect(sourceHints({ screen: true, coding: false }, link({ days: 12, firstDay: '2026-09-01', lastDay: '2026-09-12' })).coding).toBeNull()
  })

  it('has words for every reason WakaTime could not be read, and for one it does not know', () => {
    expect(CODING_PROBLEMS.map(problemKey)).toEqual(['coding.problems.token', 'coding.problems.rights', 'coding.problems.busy', 'coding.problems.unreachable'])
    expect([problemKey('quota'), problemKey(''), problemKey(null)]).toEqual(['coding.problems.other', 'coding.problems.other', null])
  })

  it('has other words for the same reasons when they are about a token that was just pasted', () => {
    expect(CODING_PROBLEMS.map(refusalKey)).toEqual(['coding.refused.token', 'coding.refused.rights', 'coding.refused.busy', 'coding.refused.unreachable'])
    expect([refusalKey('quota'), refusalKey(''), refusalKey(null)]).toEqual(['coding.refused.other', 'coding.refused.other', null])
  })
})

describe('the words these rules name', () => {
  type Messages = { [key: string]: string | Messages }
  const message = (key: string): unknown => key.split('.').reduce<string | Messages | undefined>((found, part) => (typeof found === 'object' ? found[part] : undefined), pl)

  it('are all messages of pl.json', () => {
    const around = [
      ...aroundSleepWords(aDay().aroundSleep),
      ...aroundSleepWords({ beforeSec: 0, duringSec: 0, duringTimes: 0, afterSec: 0, putDownMin: 0, pickedUpMin: 0 })
    ]
    const keys = [
      ...TIME_ROWS.flatMap(kind => (kind === 'coding' ? [rowName({ kind, project: 'x' }), rowName({ kind, project: null })] : [rowName({ kind, project: null })])).map(({ key }) => key),
      untilWords(0, true)!.key,
      untilWords(0, false)!.key,
      ...around.map(({ key }) => key),
      ...Object.values(sourceHints({ screen: false, coding: false }, { linked: false, hours: true, problem: null, lastAt: null, days: 0, firstDay: null, lastDay: null })).flatMap(key => key ?? []),
      ...Object.values(sourceHints({ screen: true, coding: false }, { linked: true, hours: true, problem: null, lastAt: null, days: 0, firstDay: null, lastDay: null })).flatMap(key => key ?? []),
      ...[...CODING_PROBLEMS, 'other'].flatMap(problem => [problemKey(problem)!, refusalKey(problem)!])
    ]
    expect(new Set(keys).size).toBe(8 + 2 + 8 + 3 + 5 + 5)
    for (const key of keys) expect(typeof message(key), key).toBe('string')
  })

  it('are there for every kind the screens write out by its name', () => {
    const keys = [
      ...TIME_FIGURES.map(kind => `time.figures.${kind}`),
      ...TREND_KINDS.flatMap(kind => [`time.kinds.${kind}`, `time.trends.names.${kind}`]),
      ...SIDE_KINDS.map(kind => `time.training.kinds.${kind}`),
      ...Object.keys(TIME_PERIODS).map(period => `time.periods.${period}`),
      ...TODAY_KINDS.map(kind => `time.today.${kind}`)
    ]
    for (const key of keys) expect(typeof message(key), key).toBe('string')
  })

  it('have a form for one, for a few and for many where they count something', () => {
    expect(String(message('time.around.during')).split(' | ')).toHaveLength(3)
  })
})
