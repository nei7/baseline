import { describe, expect, it } from 'vitest'
import {
  type Planned,
  PlannerItemInputSchema,
  type Repeat,
  byDayOrder,
  dayPlan,
  earlierTasks,
  endTime,
  inboxTasks,
  nextOccurrence,
  nextRound,
  occurrencesBetween,
  occursOn,
  planBetween
} from '../src'

const rule = (repeat: Partial<Repeat> & Pick<Repeat, 'every'>): Repeat => ({ interval: 1, weekdays: [], until: null, ...repeat })

describe('occursOn', () => {
  it('is the day itself and no other when nothing repeats', () => {
    expect(occursOn('2026-12-16', null, '2026-12-16')).toBe(true)
    expect(occursOn('2026-12-16', null, '2026-12-17')).toBe(false)
  })

  it('never falls before the first day', () => {
    expect(occursOn('2026-12-16', rule({ every: 'day' }), '2026-12-15')).toBe(false)
  })

  it.each([
    ['every day', rule({ every: 'day' }), ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']],
    ['every third day', rule({ every: 'day', interval: 3 }), ['2026-12-16', '2026-12-19', '2026-12-22', '2026-12-25']],
    ['every week on the weekday it started', rule({ every: 'week' }), ['2026-12-16', '2026-12-23', '2026-12-30', '2027-01-06']],
    ['on Mondays and Thursdays', rule({ every: 'week', weekdays: [1, 4] }), ['2026-12-16', '2026-12-17', '2026-12-21', '2026-12-24']],
    ['every other week on Wednesdays and Fridays', rule({ every: 'week', interval: 2, weekdays: [3, 5] }), ['2026-12-16', '2026-12-18', '2026-12-30', '2027-01-01']],
    ['every month on the same day', rule({ every: 'month' }), ['2026-12-16', '2027-01-16', '2027-02-16', '2027-03-16']],
    ['every third month', rule({ every: 'month', interval: 3 }), ['2026-12-16', '2027-03-16', '2027-06-16', '2027-09-16']]
  ])('%s', (_, repeat, expected) => {
    expect(occurrencesBetween('2026-12-16', repeat, '2026-12-01', '2027-12-31').slice(0, 4)).toEqual(expected)
  })

  it('counts the first day even when a weekly rule names other weekdays', () => {
    // 16 December 2026 is a Wednesday; the rule says Mondays.
    const repeat = rule({ every: 'week', weekdays: [1] })
    expect(occurrencesBetween('2026-12-16', repeat, '2026-12-14', '2026-12-28')).toEqual(['2026-12-16', '2026-12-21', '2026-12-28'])
  })

  it('puts the 31st on the last day of a shorter month, leap years included', () => {
    const repeat = rule({ every: 'month' })
    expect(occurrencesBetween('2027-01-31', repeat, '2027-01-01', '2027-05-31')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31'])
    expect(occursOn('2028-01-31', repeat, '2028-02-29')).toBe(true)
    expect(occursOn('2028-01-31', repeat, '2028-02-28')).toBe(false)
  })

  it('keeps to the calendar when the clocks change', () => {
    // The last Sunday of March 2027 has 23 hours in Poland; the days are still the days.
    expect(occurrencesBetween('2027-03-26', rule({ every: 'day' }), '2027-03-27', '2027-03-30')).toEqual(['2027-03-27', '2027-03-28', '2027-03-29', '2027-03-30'])
  })

  it('ends with the last day of the rule', () => {
    const repeat = rule({ every: 'day', until: '2026-12-18' })
    expect(occurrencesBetween('2026-12-16', repeat, '2026-12-01', '2026-12-31')).toEqual(['2026-12-16', '2026-12-17', '2026-12-18'])
    expect(occursOn('2026-12-16', repeat, '2026-12-19')).toBe(false)
  })
})

describe('nextOccurrence', () => {
  it('is the first day after the given one', () => {
    expect(nextOccurrence('2026-12-16', rule({ every: 'week' }), '2026-12-16')).toBe('2026-12-23')
    expect(nextOccurrence('2026-12-16', rule({ every: 'week' }), '2026-12-22')).toBe('2026-12-23')
    expect(nextOccurrence('2026-12-16', rule({ every: 'week' }), '2026-12-23')).toBe('2026-12-30')
  })

  it('is the first day when asked about a day before it', () => {
    expect(nextOccurrence('2026-12-16', rule({ every: 'month' }), '2026-11-01')).toBe('2026-12-16')
  })

  it('finds the longest step there is', () => {
    expect(nextOccurrence('2026-12-16', rule({ every: 'month', interval: 30 }), '2026-12-16')).toBe('2029-06-16')
  })

  it('is nothing once the rule has ended', () => {
    expect(nextOccurrence('2026-12-16', rule({ every: 'day', until: '2026-12-18' }), '2026-12-18')).toBeNull()
  })
})

describe('nextRound', () => {
  const weekly = rule({ every: 'week' })

  it('follows the plan when the task was done on its day or before it', () => {
    expect(nextRound('2026-12-16', weekly, '2026-12-16', '2026-12-16')).toBe('2026-12-23')
    expect(nextRound('2026-12-16', weekly, '2026-12-16', '2026-12-14')).toBe('2026-12-23')
    // The round of the 23rd done two days early is not offered again on the 23rd.
    expect(nextRound('2026-12-16', weekly, '2026-12-23', '2026-12-21')).toBe('2026-12-30')
  })

  it('skips the rounds that passed when the task was done late', () => {
    // Planned for the 16th, done on the 31st: the 23rd and the 30th do not come back.
    expect(nextRound('2026-12-16', weekly, '2026-12-16', '2026-12-31')).toBe('2027-01-06')
    expect(nextRound('2026-12-16', rule({ every: 'day' }), '2026-12-16', '2026-12-20')).toBe('2026-12-21')
  })

  it('keeps the day of the month the task started with, round after round', () => {
    const monthly = rule({ every: 'month' })
    // Started on 31 January; the round of 28 February leads to 31 March, not to 28 March.
    expect(nextRound('2027-01-31', monthly, '2027-01-31', '2027-01-31')).toBe('2027-02-28')
    expect(nextRound('2027-01-31', monthly, '2027-02-28', '2027-02-28')).toBe('2027-03-31')
  })
})

const item = (fields: Partial<Planned> & Pick<Planned, 'id'>): Planned => ({
  kind: 'task',
  date: '2026-12-16',
  time: null,
  priority: 'normal',
  repeat: null,
  doneDate: null,
  createdAt: `2026-12-01T10:00:0${fields.id.length % 10}Z`,
  ...fields
})

describe('the plan of a day', () => {
  it('puts what has an hour first, then open tasks by importance, then what is done', () => {
    const items = [
      item({ id: 'low', priority: 'low' }),
      item({ id: 'done', priority: 'high', doneDate: '2026-12-16' }),
      item({ id: 'evening', time: '18:30' }),
      item({ id: 'high', priority: 'high' }),
      item({ id: 'morning', kind: 'event', time: '08:00' }),
      item({ id: 'normal' })
    ]
    expect(dayPlan(items, '2026-12-16').map((occurrence) => occurrence.item.id)).toEqual(['morning', 'evening', 'high', 'normal', 'low', 'done'])
    expect([...items].sort(byDayOrder).map((one) => one.id)).toEqual(['morning', 'evening', 'high', 'normal', 'low', 'done'])
  })

  it('shows a task on the day it was done, not on the day it was planned for', () => {
    const late = item({ id: 'late', date: '2026-12-14', doneDate: '2026-12-16' })
    const fromInbox = item({ id: 'inbox', date: null, doneDate: '2026-12-16' })
    expect(dayPlan([late, fromInbox], '2026-12-14')).toEqual([])
    expect(dayPlan([late, fromInbox], '2026-12-16').map((occurrence) => occurrence.item.id).sort()).toEqual(['inbox', 'late'])
  })

  it('repeats an event on its later days and marks those as repeated', () => {
    const lesson = item({ id: 'lesson', kind: 'event', time: '17:00', repeat: rule({ every: 'week' }) })
    const days = planBetween([lesson], '2026-12-14', '2026-12-31')
    expect([...days.keys()]).toEqual(['2026-12-16', '2026-12-23', '2026-12-30'])
    expect(days.get('2026-12-16')![0]).toMatchObject({ repeated: false })
    expect(days.get('2026-12-23')![0]).toMatchObject({ repeated: true, date: '2026-12-23' })
  })

  it('does not repeat a task by itself: its next round is a task of its own', () => {
    const chore = item({ id: 'chore', repeat: rule({ every: 'day' }) })
    expect([...planBetween([chore], '2026-12-14', '2026-12-31').keys()]).toEqual(['2026-12-16'])
  })
})

describe('earlierTasks and inboxTasks', () => {
  const items = [
    item({ id: 'today' }),
    item({ id: 'yesterday', date: '2026-12-15' }),
    item({ id: 'last-week', date: '2026-12-09' }),
    item({ id: 'done-earlier', date: '2026-12-10', doneDate: '2026-12-10' }),
    item({ id: 'event-earlier', kind: 'event', date: '2026-12-10' }),
    item({ id: 'someday', date: null, priority: 'low' }),
    item({ id: 'soon', date: null, priority: 'high' })
  ]

  it('finds the open tasks of earlier days, the oldest first', () => {
    expect(earlierTasks(items, '2026-12-16').map((one) => one.id)).toEqual(['last-week', 'yesterday'])
  })

  it('finds the open tasks without a day, the important ones first', () => {
    expect(inboxTasks(items).map((one) => one.id)).toEqual(['soon', 'someday'])
  })
})

describe('endTime', () => {
  it('adds the minutes and wraps past midnight', () => {
    expect(endTime('17:00', 45)).toBe('17:45')
    expect(endTime('09:30', 90)).toBe('11:00')
    expect(endTime('23:30', 60)).toBe('00:30')
  })
})

describe('PlannerItemInputSchema', () => {
  const task = {
    kind: 'task',
    title: 'Zadzwonić do dentysty',
    notes: '',
    date: null,
    time: null,
    durationMin: null,
    priority: 'normal',
    energy: null,
    repeat: null,
    doneDate: null,
    activity: null
  }

  it('takes a task with nothing but a title', () => {
    expect(PlannerItemInputSchema.safeParse(task).success).toBe(true)
  })

  it.each([
    ['an hour without a day', { time: '17:00' }],
    ['repeating without a first day', { repeat: { every: 'day', interval: 1, weekdays: [], until: null } }],
    ['an event without a day', { kind: 'event' }],
    ['an event that is ticked off', { kind: 'event', date: '2026-12-16', doneDate: '2026-12-16' }],
    ['an event that is rated', { kind: 'event', date: '2026-12-16', activity: { expectPleasure: 5, expectMastery: 5, gotPleasure: null, gotMastery: null } }],
    ['an hour that does not exist', { date: '2026-12-16', time: '24:00' }],
    ['weekdays on a rule that is not weekly', { date: '2026-12-16', repeat: { every: 'month', interval: 1, weekdays: [1], until: null } }],
    ['a step longer than thirty', { date: '2026-12-16', repeat: { every: 'day', interval: 31, weekdays: [], until: null } }],
    ['a rating above ten', { activity: { expectPleasure: 11, expectMastery: 5, gotPleasure: null, gotMastery: null } }],
    ['a title of spaces', { title: '   ' }]
  ])('refuses %s', (_, change) => {
    expect(PlannerItemInputSchema.safeParse({ ...task, ...change }).success).toBe(false)
  })
})
