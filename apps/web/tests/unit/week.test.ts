import { type PeriodFacts, WEEK_AREAS, type WeekFacts, areasOf, countedTo, weekAt } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { type WeekPart, byDay, hoursRange, minutesRange, weekNumbers, weekText } from '../../app/utils/week'

/** A Wednesday. Its week runs from Monday the 21st to Sunday the 27th of December 2026. */
const TODAY = '2026-12-23'
const MONDAY = '2026-12-21'

const nothing: WeekFacts = {
  from: MONDAY,
  to: TODAY,
  over: false,
  habits: null,
  tasks: null,
  training: null,
  weight: null,
  nutrition: null,
  sleep: null,
  steps: null,
  mood: null,
  journal: null,
  before: null
}

const earlier: PeriodFacts = {
  from: '2026-12-14',
  to: '2026-12-20',
  habits: { kept: 9, expected: 14 },
  tasks: { done: 4, open: 2 },
  training: { workouts: 2, sets: 31, volumeKg: 5210 },
  weight: { trendKg: 74.8, perWeekKg: -0.2 },
  nutrition: { days: 6, kcal: 2240, proteinG: 118, targetKcal: 2300, targetProteinG: 130 },
  mood: { checkins: 5, mood: 3.4, energy: 3, stress: 2.6, sleepHours: 6.9 },
  journal: { entries: 2 },
  sleep: { nights: 7, hours: 7.1, usual: { low: 6.4, high: 7.9 } },
  steps: { days: 7, perDay: 7421 }
}

const full: WeekFacts = {
  ...nothing,
  habits: { kept: 5, expected: 6, each: [{ id: '0199c5a0-0000-7000-8000-000000000001', name: 'Rozciąganie', area: 'mind', kept: 3, expected: 3, days: ['done', 'minimal', 'open'] }] },
  tasks: { done: 3, open: 1 },
  training: { workouts: 1, sets: 14, volumeKg: 2480, muscles: [{ muscle: 'quadriceps', sets: 6 }], records: 2, sessions: [{ date: '2026-12-22', name: 'Dzień A', sets: 14, volumeKg: 2480 }] },
  weight: { trendKg: 74.5, perWeekKg: -0.31 },
  nutrition: { days: [{ date: MONDAY, kcal: 2100, proteinG: 120 }, { date: TODAY, kcal: 2350, proteinG: 131 }], kcal: 2225, proteinG: 126, targetKcal: 2300, targetProteinG: 130 },
  sleep: { nights: [{ date: MONDAY, hours: 7.4 }, { date: '2026-12-22', hours: 6.2 }], hours: 6.8, usual: { low: 6.5, high: 8 } },
  steps: { days: [{ date: MONDAY, steps: 8432 }], perDay: 8432 },
  mood: { days: [{ date: MONDAY, mood: 4, energy: 3, stress: 2 }], mood: 4, energy: 3, stress: 2, sleepHours: 7.5 },
  journal: { entries: 1 },
  before: earlier
}

/** A number is tied to its unit with a space no line breaks at; here it is written as a plain one. */
const plain = (text: string) => text.replace(/\u00A0/g, ' ')
const numbersOf = (facts: WeekFacts, area: WeekPart) =>
  Object.fromEntries(weekNumbers(facts, area).map(({ key, value, aside, before }) => [key, { value: plain(value), aside: aside && { ...aside, value: plain(aside.value) }, before: before && plain(before) }]))

describe('the week of an address', () => {
  it('is the week the day belongs to, whichever day that is', () => {
    expect(weekAt('2026-12-14', TODAY)).toBe('2026-12-14')
    expect(weekAt('2026-12-17', TODAY)).toBe('2026-12-14')
    expect(weekAt('2026-12-20', TODAY)).toBe('2026-12-14')
    // Across the turn of a year.
    expect(weekAt('2027-01-01', '2027-01-20')).toBe('2026-12-28')
  })

  it('is the week that is going on for today, for what is no day, and for a week that has not begun', () => {
    expect(weekAt(TODAY, TODAY)).toBe(MONDAY)
    expect(weekAt('2026-12-27', TODAY)).toBe(MONDAY)
    expect(weekAt('2026-12-28', TODAY)).toBe(MONDAY)
    expect(weekAt('2026-02-31', TODAY)).toBe(MONDAY)
    expect(weekAt('now', TODAY)).toBe(MONDAY)
    expect(weekAt(undefined, TODAY)).toBe(MONDAY)
    expect(weekAt(['2026-12-14'], TODAY)).toBe(MONDAY)
  })
})

describe('the day a review is asked up to', () => {
  it('is today while the week goes on, never a day that has not come', () => {
    expect(countedTo(MONDAY, TODAY)).toBe(TODAY)
    expect(countedTo(MONDAY, MONDAY)).toBe(MONDAY)
    expect(countedTo(MONDAY, '2026-12-27')).toBe('2026-12-27')
  })

  it('is the Sunday of a week that is over', () => {
    expect(countedTo('2026-12-14', TODAY)).toBe('2026-12-20')
    expect(countedTo(MONDAY, '2026-12-28')).toBe('2026-12-27')
  })
})

describe('the dates of a week in words', () => {
  /** Which kind of space stands around the dash is the browser's own business. */
  const words = (monday: string, today: string) => weekText(monday, today).replace(/\s/g, ' ')

  it('says the month once when the week stays in it', () => {
    expect(words('2026-12-14', TODAY)).toBe('14–20 grudnia')
  })

  it('names both months when the week lies across two', () => {
    expect(words('2026-11-30', TODAY)).toBe('30 listopada – 6 grudnia')
  })

  it('says the year when the week does not end in this one, or lies across two', () => {
    expect(words('2025-12-15', TODAY)).toMatch(/^15–21 grudnia 2025/)
    expect(words('2026-12-28', TODAY)).toMatch(/^28 grudnia 2026 – 3 stycznia 2027/)
    expect(words('2026-12-28', '2027-01-05')).toMatch(/^28 grudnia 2026 – 3 stycznia 2027/)
  })
})

describe('the parts of a week', () => {
  it('are those that have numbers, in the order of the page', () => {
    expect(areasOf(nothing)).toEqual([])
    expect(areasOf(full)).toEqual([...WEEK_AREAS])
    expect(areasOf({ ...nothing, steps: full.steps, tasks: full.tasks })).toEqual(['plan', 'movement'])
  })

  it('count the weight to food and the journal to mood, as the server does for the paragraphs', () => {
    expect(areasOf({ ...nothing, weight: full.weight })).toEqual(['nutrition'])
    expect(areasOf({ ...nothing, journal: full.journal })).toEqual(['mood'])
  })
})

describe('a value for each day of a week', () => {
  it('has seven places from the Monday on, empty where nothing was recorded', () => {
    expect(byDay(MONDAY, full.sleep!.nights, night => night.hours)).toEqual([7.4, 6.2, null, null, null, null, null])
    expect(byDay(MONDAY, full.nutrition!.days, day => day.kcal)).toEqual([2100, null, 2350, null, null, null, null])
    expect(byDay(MONDAY, [], () => 1)).toEqual([null, null, null, null, null, null, null])
  })

  it('leaves out a day of another week', () => {
    expect(byDay(MONDAY, [{ date: '2026-12-20', steps: 5 }, { date: '2026-12-27', steps: 9 }], day => day.steps)).toEqual([null, null, null, null, null, null, 9])
  })
})

describe('the numbers of a part', () => {
  it('stand next to the same number of the week before', () => {
    expect(numbersOf(full, 'habits')).toEqual({ habits: { value: '5 / 6', aside: null, before: '9 / 14' } })
    expect(numbersOf(full, 'plan')).toEqual({ tasksDone: { value: '3', aside: null, before: '4' }, tasksOpen: { value: '1', aside: null, before: '2' } })
    expect(numbersOf(full, 'movement')).toEqual({ steps: { value: '8432', aside: null, before: '7421' }, stepDays: { value: '1', aside: null, before: '7' } })
    expect(numbersOf(full, 'training')).toEqual({
      workouts: { value: '1', aside: null, before: '2' },
      sets: { value: '14', aside: null, before: '31' },
      volume: { value: '2480 kg', aside: null, before: '5210 kg' },
      records: { value: '2', aside: null, before: null }
    })
  })

  it('set food against the person\'s own target and the weight against its pace', () => {
    expect(numbersOf(full, 'nutrition')).toEqual({
      foodDays: { value: '2', aside: null, before: '6' },
      kcal: { value: '2225 kcal', aside: { kind: 'target', value: '2300 kcal' }, before: '2240 kcal' },
      protein: { value: '126 g', aside: { kind: 'target', value: '130 g' }, before: '118 g' },
      weight: { value: '74,5 kg', aside: { kind: 'rate', value: '−0,31 kg' }, before: '74,8 kg' }
    })
    const noTargets = { ...full, nutrition: { ...full.nutrition!, targetKcal: null, targetProteinG: null }, weight: { trendKg: 74.5, perWeekKg: null } }
    expect(weekNumbers(noTargets, 'nutrition').map(number => number.aside)).toEqual([null, null, null, null])
    expect(numbersOf({ ...full, weight: { trendKg: 75, perWeekKg: 0.2 } }, 'nutrition').weight).toEqual({ value: '75 kg', aside: { kind: 'rate', value: '+0,2 kg' }, before: '74,8 kg' })
  })

  it('show sleep as hours next to what is usual for the person, and nothing else', () => {
    expect(numbersOf(full, 'sleep')).toEqual({
      sleepHours: { value: '6,8 h', aside: { kind: 'usual', value: '6,5–8 h' }, before: '7,1 h' },
      nights: { value: '2', aside: null, before: '7' }
    })
    expect(numbersOf({ ...full, sleep: { ...full.sleep!, usual: null } }, 'sleep').sleepHours?.aside).toBeNull()
    expect(plain(hoursRange({ low: 7, high: 7 }))).toBe('7 h')
  })

  it('never part a number from its unit at the end of a line', () => {
    const texts = WEEK_AREAS.flatMap(area => weekNumbers(full, area)).flatMap(({ value, aside, before }) => [value, aside?.value, before])
    for (const text of texts) expect(text ?? '', text ?? '').not.toContain(' ')
  })

  it('give what the person said of themselves in a check-in as their own number', () => {
    expect(numbersOf(full, 'mood')).toEqual({
      mood: { value: '4 / 5', aside: null, before: '3,4 / 5' },
      energy: { value: '3 / 5', aside: null, before: '3 / 5' },
      tension: { value: '2 / 5', aside: null, before: '2,6 / 5' },
      typedSleep: { value: '7,5 h', aside: null, before: '6,9 h' },
      checkins: { value: '1', aside: null, before: '5' },
      journal: { value: '1', aside: null, before: '2' }
    })
  })

  it('leave out what was not answered, and the week before when it had nothing', () => {
    const quiet = { ...full, mood: { ...full.mood!, energy: null, stress: null, sleepHours: null }, journal: null, before: null }
    expect(numbersOf(quiet, 'mood')).toEqual({ mood: { value: '4 / 5', aside: null, before: null }, checkins: { value: '1', aside: null, before: null } })
    expect(weekNumbers({ ...full, before: { ...earlier, tasks: null } }, 'plan').map(number => number.before)).toEqual([null, null])
  })

  it('have no share of habits in a week nothing was expected in, and no place for a week without records', () => {
    expect(weekNumbers({ ...full, habits: { kept: 0, expected: 0, each: [] } }, 'habits')).toEqual([])
    expect(numbersOf({ ...full, before: { ...earlier, habits: { kept: 0, expected: 0 } } }, 'habits').habits?.before).toBeNull()
    expect(numbersOf({ ...full, training: { ...full.training!, records: 0 } }, 'training').records).toBeUndefined()
  })

  it('are none for a part without numbers', () => {
    for (const area of WEEK_AREAS) expect(weekNumbers(nothing, area), area).toEqual([])
  })
})

describe('the phone and coding of a week', () => {
  const time: NonNullable<WeekFacts['time']> = {
    days: [
      { date: MONDAY, screenMin: 60, unlocks: 10, codingMin: 120, focusMin: 120 },
      { date: '2026-12-22', screenMin: 100, unlocks: 20, codingMin: 60, focusMin: 60 }
    ],
    screen: { days: 2, perDayMin: 80, unlocksPerDay: 15, usual: { low: 45, high: 85 }, beforePerDayMin: 75, apps: [{ name: 'Firefox', minutes: 80 }] },
    coding: { days: 2, minutes: 180, perDayMin: 90, usual: null, beforePerDayMin: null, projects: [{ name: 'baseline', minutes: 150 }], focusMin: 180 }
  }

  it('are minutes next to what is usual for the person and to the week before, and nothing else', () => {
    expect(numbersOf({ ...nothing, time }, 'time')).toEqual({
      screenPerDay: { value: '1 h 20 min', aside: { kind: 'usual', value: '45 min – 1 h 25 min' }, before: '1 h 15 min' },
      unlocksPerDay: { value: '15', aside: null, before: null },
      screenDays: { value: '2', aside: null, before: null },
      codingPerDay: { value: '1 h 30 min', aside: null, before: null },
      codingTotal: { value: '3 h', aside: null, before: null },
      focus: { value: '3 h', aside: null, before: null },
      codingDays: { value: '2', aside: null, before: null }
    })
  })

  it('have the numbers of the half that was read, and none in a review from before them', () => {
    expect(Object.keys(numbersOf({ ...nothing, time: { ...time, coding: null } }, 'time'))).toEqual(['screenPerDay', 'unlocksPerDay', 'screenDays'])
    // Without the phone nobody knows which coding it broke into.
    expect(Object.keys(numbersOf({ ...nothing, time: { ...time, screen: null, coding: { ...time.coding!, focusMin: null } } }, 'time'))).toEqual(['codingPerDay', 'codingTotal', 'codingDays'])
    expect(weekNumbers(nothing, 'time')).toEqual([])
    expect(weekNumbers({ ...nothing, time: null }, 'time')).toEqual([])
  })

  it('are no area of a review: the page shows them after the areas by itself', () => {
    expect(areasOf({ ...nothing, time })).toEqual([])
    expect(areasOf({ ...full, time })).toEqual([...WEEK_AREAS])
  })

  it('break a line only at the dash of a range', () => {
    expect(minutesRange({ low: 45, high: 85 })).toBe('45\u00A0min – 1\u00A0h\u00A025\u00A0min')
    expect(minutesRange({ low: 60, high: 60 })).toBe('1\u00A0h')
    const texts = weekNumbers({ ...nothing, time }, 'time').flatMap(({ value, before }) => [value, before])
    for (const text of texts) expect(text ?? '', text ?? '').not.toContain(' ')
  })
})
