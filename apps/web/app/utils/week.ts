import { type LocalDate, type WeekArea, type WeekFacts, addDays, dateRange } from '@baseline/shared'
import { formatDecimal } from './numbers'
import { formatMinutes } from './plan'

/**
 * A part of the page of a week: the areas of a review, and the phone with coding. Those two are no
 * area, because the areas are a closed list an older app reads.
 */
export type WeekPart = WeekArea | 'time'

/** `14–20 grudnia`, `30 listopada – 6 grudnia`. The year is said when the week does not end in this one; one that lies across two years names both by itself. */
export function weekText(monday: LocalDate, today: LocalDate, locale = 'pl-PL'): string {
  const sunday = addDays(monday, 6)
  const noon = (date: LocalDate) => new Date(`${date}T12:00:00Z`)
  const year = sunday.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric'
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year, timeZone: 'UTC' }).formatRange(noon(monday), noon(sunday))
}

/** A value for each of the seven days from the Monday on; null for a day without one. */
export function byDay<Row extends { date: LocalDate }>(monday: LocalDate, rows: readonly Row[], value: (row: Row) => number | null): (number | null)[] {
  return dateRange(monday, addDays(monday, 6)).map((date) => {
    const row = rows.find(other => other.date === date)
    return row ? value(row) : null
  })
}

/** A number of a week as the page shows it. All of it is counted by the app. */
export interface WeekNumber {
  /** Which number it is: the page has a name for each. */
  key: string
  value: string
  /** What it is set against: the person's own target, what is usual for them, or how fast it changes. */
  aside: { kind: 'target' | 'usual' | 'rate', value: string } | null
  /** The same number of the week before; null when that week had none. */
  before: string | null
}

/** Between a number and its unit, so that a line never ends with the number and begins with the unit. */
const TIE = '\u00A0'

const whole = (value: number): string => formatDecimal(value, 0)
const withUnit = (unit: string, digits = 0) => (value: number): string => `${formatDecimal(value, digits)}${TIE}${unit}`
const kcal = withUnit('kcal')
const grams = withUnit('g')
const kilograms = withUnit('kg', 1)
const hours = withUnit('h', 1)
const ofFive = (value: number): string => `${formatDecimal(value, 1)}${TIE}/${TIE}5`
/** A change with its sign, and a real minus. */
const signed = (value: number, digits: number): string => `${value > 0 ? '+' : value < 0 ? '−' : ''}${formatDecimal(Math.abs(value), digits)}`

/** `1 h 30 min`, with no place for a line to break in it. */
const minutes = (value: number): string => formatMinutes(value).replaceAll(' ', TIE)

/** `45 min – 1 h 25 min`; one value when both ends read the same. A line may break at the dash and nowhere else. */
export function minutesRange({ low, high }: { low: number, high: number }): string {
  const [from, to] = [minutes(low), minutes(high)]
  return from === to ? from : `${from} – ${to}`
}

/** `6,5–8 h`; one value when both ends read the same. */
export function hoursRange({ low, high }: { low: number, high: number }): string {
  const [from, to] = [formatDecimal(low, 1), formatDecimal(high, 1)]
  return from === to ? `${from}${TIE}h` : `${from}–${to}${TIE}h`
}

/**
 * The numbers of one part of a week, each next to the same number of the week before where that
 * week has it. Nothing here compares or grades: two numbers stand side by side, and that is all.
 */
export function weekNumbers(facts: WeekFacts, area: WeekPart): WeekNumber[] {
  const { before } = facts
  const list: WeekNumber[] = []
  const add = <Value>(key: string, value: Value | null | undefined, text: (value: Value) => string, earlier?: Value | null, aside: WeekNumber['aside'] = null) => {
    if (value === null || value === undefined) return
    list.push({ key, value: text(value), aside, before: earlier === null || earlier === undefined ? null : text(earlier) })
  }
  const target = (value: number | null, text: (value: number) => string): WeekNumber['aside'] => (value === null ? null : { kind: 'target', value: text(value) })

  if (area === 'habits') {
    // A week in which nothing was expected of any habit has no share to show.
    const share = (habits: { kept: number, expected: number } | null | undefined) => (habits && habits.expected > 0 ? `${habits.kept}${TIE}/${TIE}${habits.expected}` : null)
    add('habits', share(facts.habits), text => text, share(before?.habits))
  } else if (area === 'plan') {
    add('tasksDone', facts.tasks?.done, whole, before?.tasks?.done)
    add('tasksOpen', facts.tasks?.open, whole, before?.tasks?.open)
  } else if (area === 'training') {
    add('workouts', facts.training?.workouts, whole, before?.training?.workouts)
    add('sets', facts.training?.sets, whole, before?.training?.sets)
    add('volume', facts.training?.volumeKg, withUnit('kg'), before?.training?.volumeKg)
    // No records is not a number worth a place: a week is not measured by them.
    if (facts.training && facts.training.records > 0) add('records', facts.training.records, whole)
  } else if (area === 'nutrition') {
    const food = facts.nutrition
    add('foodDays', food?.days.length, whole, before?.nutrition?.days)
    add('kcal', food?.kcal, kcal, before?.nutrition?.kcal, target(food?.targetKcal ?? null, kcal))
    add('protein', food?.proteinG, grams, before?.nutrition?.proteinG, target(food?.targetProteinG ?? null, grams))
    const rate = facts.weight?.perWeekKg ?? null
    add('weight', facts.weight?.trendKg, kilograms, before?.weight?.trendKg, rate === null ? null : { kind: 'rate', value: `${signed(rate, 2)}${TIE}kg` })
  } else if (area === 'sleep') {
    const usual = facts.sleep?.usual ?? null
    add('sleepHours', facts.sleep?.hours, hours, before?.sleep?.hours, usual && { kind: 'usual', value: hoursRange(usual) })
    add('nights', facts.sleep?.nights.length, whole, before?.sleep?.nights)
  } else if (area === 'movement') {
    add('steps', facts.steps?.perDay, whole, before?.steps?.perDay)
    add('stepDays', facts.steps?.days.length, whole, before?.steps?.days)
  } else if (area === 'time') {
    // A review from before the app knew of the phone and coding has no such part.
    const { screen, coding } = facts.time ?? { screen: null, coding: null }
    const usual = (range: { low: number, high: number } | null | undefined): WeekNumber['aside'] => (range ? { kind: 'usual', value: minutesRange(range) } : null)
    add('screenPerDay', screen?.perDayMin, minutes, screen?.beforePerDayMin, usual(screen?.usual))
    add('unlocksPerDay', screen?.unlocksPerDay, whole)
    add('screenDays', screen?.days, whole)
    add('codingPerDay', coding?.perDayMin, minutes, coding?.beforePerDayMin, usual(coding?.usual))
    add('codingTotal', coding?.minutes, minutes)
    add('focus', coding?.focusMin, minutes)
    add('codingDays', coding?.days, whole)
  } else {
    add('mood', facts.mood?.mood, ofFive, before?.mood?.mood)
    add('energy', facts.mood?.energy, ofFive, before?.mood?.energy)
    add('tension', facts.mood?.stress, ofFive, before?.mood?.stress)
    add('typedSleep', facts.mood?.sleepHours, hours, before?.mood?.sleepHours)
    add('checkins', facts.mood?.days.length, whole, before?.mood?.checkins)
    add('journal', facts.journal?.entries, whole, before?.journal?.entries)
  }
  return list
}
