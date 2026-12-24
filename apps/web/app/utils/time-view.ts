import {
  AFTER_WAKING_MIN,
  type AroundSleep,
  BEFORE_SLEEP_MIN,
  CODING_PROBLEMS,
  type CodingLink,
  DAY_S,
  type DayValue,
  HOUR_S,
  type LocalDate,
  SAME_STRETCH_S,
  type TimeDay,
  type TimeReport,
  type TimeTotals,
  addDays,
  joined,
  toMinutes,
  weeklyMeans
} from '@baseline/shared'
import { unbroken } from './nights'
import { formatDecimal } from './numbers'
import { formatMinutes } from './plan'
import { minuteText } from './signals'

/**
 * How the page „Czas” reads what the server says of a day and of many days: which rows a day has on
 * its axis and where their marks lie, what each adds up to, and which words go with which state.
 * Nothing here is worked out about the person: the server does that (domain/time-use.ts), and this
 * only lays its answer out. No Vue, no DOM and no translated text, so that the phone can have the
 * same rules in Dart: words come back as keys of pl.json with what goes into them.
 */

/** A message of pl.json and what goes into it. `count` chooses the form of a noun, in a message that has several. */
export interface TimeWords {
  key: string
  named: Record<string, string | number>
  count: number | null
}

const words = (key: string, named: Record<string, string | number> = {}, count: number | null = null): TimeWords => ({ key, named, count })

/** `07:05` for 25 500 seconds since midnight, and `24:00` for the end of the day. */
export const clockOf = (second: number): string => minuteText(Math.floor(second / 60))

/** How long something took: `45 s` under a minute, then `12 min` and `1 h 5 min`. */
export function secondsText(seconds: number): string {
  const whole = Math.round(seconds)
  return whole > 0 && whole < 60 ? `${whole} s` : formatMinutes(toMinutes(whole))
}

/** `7 h 55 min` for hours of sleep. */
const hoursText = (hours: number): string => formatMinutes(Math.round(hours * 60))

// ---- one day on the clock ---------------------------------------------------------------------

/**
 * The rows of a day, from the top: what the body did, what was planned, and the phone above the
 * coding it may have broken into, with the focus that was left of it under both. The order also
 * keeps the orange of training apart from the yellow of coding. Side by side those two are hard to
 * tell apart, and now they meet only on a day that has neither a plan nor a phone.
 */
export const TIME_ROWS = ['sleep', 'workouts', 'steps', 'plan', 'screen', 'coding', 'focus'] as const
export type TimeRowKind = (typeof TIME_ROWS)[number]

/** What the marks of a row are filled with: the colour of an area, or a tone of the text for what belongs to none. */
export type TimeTone = 'mind' | 'strength' | 'organisation' | 'neutral'
export const ROW_TONES: Record<TimeRowKind, TimeTone> = { sleep: 'mind', workouts: 'strength', steps: 'strength', plan: 'neutral', screen: 'neutral', coding: 'organisation', focus: 'organisation' }

/** How a row is drawn: stretches that are filled, stretches in outline for what was only meant to be, or a column for each hour. */
export type TimeMark = 'filled' | 'outlined' | 'columns'
export const ROW_MARKS: Record<TimeRowKind, TimeMark> = { sleep: 'filled', workouts: 'filled', steps: 'columns', plan: 'outlined', screen: 'filled', coding: 'filled', focus: 'filled' }

export interface TimeStretch {
  /** Seconds since the midnight of the day. Both ends lie inside it. */
  from: number
  to: number
  /** What it is called itself: a workout, a thing of the plan. null: the name of the row says it all. */
  label: string | null
  /** A thing of the plan that was ticked off. */
  done: boolean
}

/** A thing of the plan that has an hour and no length. */
export interface TimePoint {
  at: number
  label: string
  done: boolean
}

export interface TimeRow {
  kind: TimeRowKind
  /** The project of a row of coding. null in the row of the projects that have none of their own, and in every other row. */
  project: string | null
  stretches: TimeStretch[]
  points: TimePoint[]
  /** A number for each hour, in a row of columns. null: nothing counted it in that hour. */
  hours: (number | null)[]
  /** What the row adds up to, as it is written. null: there is nothing to add up. */
  total: string | null
  /** From when on nothing is known, where the reading stops before the end of the day. */
  unreadFrom: number | null
}

/** A day has a row for each of this many projects. With more of them, those coded in the least share the last one. */
export const PROJECT_ROWS = 4

/** The part of a stretch that lies in the day. What reaches out of it, a night or a late workout, is cut at midnight. */
function within(from: number, to: number, label: string | null = null, done = false): TimeStretch[] {
  const [start, end] = [Math.max(0, from), Math.min(DAY_S, to)]
  return end > start ? [{ from: start, to: end, label, done }] : []
}

const row = (kind: TimeRowKind, more: Partial<TimeRow>): TimeRow => ({ kind, project: null, stretches: [], points: [], hours: [], total: null, unreadFrom: null, ...more })
const unread = (until: number): number | null => (until < DAY_S ? until : null)
const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0)

function sleepRow(day: TimeDay, next: TimeDay | null): TimeRow[] {
  const own = day.sleep ? within(day.sleep.from, day.sleep.to) : []
  // A night belongs to the day it ends in, so the one that began on this evening is in the day after.
  const coming = next?.sleep && next.date === addDays(day.date, 1) && next.sleep.from < 0 ? within(DAY_S + next.sleep.from, DAY_S + Math.min(0, next.sleep.to)) : []
  const stretches = [...own, ...coming]
  return stretches.length === 0 ? [] : [row('sleep', { stretches, total: day.sleep ? hoursText(day.sleep.hours) : null })]
}

function workoutsRow(day: TimeDay): TimeRow[] {
  const stretches = day.workouts.flatMap(({ name, at, seconds }) => within(at, at + seconds, name))
  return stretches.length === 0 ? [] : [row('workouts', { stretches, total: secondsText(sum(day.workouts.map(({ seconds }) => seconds))) })]
}

function stepsRow(day: TimeDay): TimeRow[] {
  const total = sum((day.steps ?? []).map(steps => steps ?? 0))
  return day.steps === null || total === 0 ? [] : [row('steps', { hours: day.steps, total: formatDecimal(total, 0) })]
}

function planRow(day: TimeDay): TimeRow[] {
  const stretches = day.plan.flatMap(({ title, at, seconds, done }) => (seconds ? within(at, at + seconds, title, done) : []))
  const points = day.plan.flatMap(({ title, at, seconds, done }) => (seconds ? [] : [{ at, label: title, done }]))
  return stretches.length + points.length === 0 ? [] : [row('plan', { stretches, points })]
}

function screenRow(day: TimeDay): TimeRow[] {
  const screen = day.screen
  if (!screen || screen.sessions.length === 0) return []
  return [row('screen', { stretches: screen.sessions.flatMap(({ at, seconds }) => within(at, at + seconds)), total: secondsText(screen.seconds), unreadFrom: unread(screen.until) })]
}

function codingRows(day: TimeDay): TimeRow[] {
  const coding = day.coding
  if (!coding?.spans) return []
  const told = new Map(coding.projects.map(({ name, seconds }) => [name, seconds]))
  const spans = new Map<string, { at: number, seconds: number }[]>()
  for (const { project, at, seconds } of coding.spans) spans.set(project, [...(spans.get(project) ?? []), { at, seconds }])
  // The most coded in first. A project has the seconds WakaTime gives it for the day, which the list under the chart shows too.
  const projects = [...spans]
    .map(([name, stretches]) => ({ name, stretches, seconds: told.get(name) ?? sum(stretches.map(({ seconds }) => seconds)) }))
    .sort((a, b) => b.seconds - a.seconds)
  const own = projects.length > PROJECT_ROWS ? projects.slice(0, PROJECT_ROWS - 1) : projects
  const others = projects.slice(own.length)
  const of = (project: string | null, group: typeof projects): TimeRow =>
    row('coding', {
      project,
      // The editor reports a file at a time, so what stops for a moment is still one stretch.
      stretches: joined(group.flatMap(({ stretches }) => stretches), SAME_STRETCH_S).flatMap(({ at, seconds }) => within(at, at + seconds)),
      total: secondsText(sum(group.map(({ seconds }) => seconds))),
      unreadFrom: unread(coding.until)
    })
  return [...own.map(project => of(project.name, [project])), ...(others.length > 0 ? [of(null, others)] : [])].filter(({ stretches }) => stretches.length > 0)
}

function focusRow(day: TimeDay): TimeRow[] {
  const focus = day.focus
  if (!focus || focus.blocks.length === 0) return []
  // Whether coding went on unbroken is known only as far as both the phone and the editor were read.
  const until = Math.min(day.screen?.until ?? DAY_S, day.coding?.until ?? DAY_S)
  return [row('focus', { stretches: focus.blocks.flatMap(({ at, seconds }) => within(at, at + seconds)), total: secondsText(focus.seconds), unreadFrom: unread(until) })]
}

/**
 * The rows of a day on its axis, in the order of TIME_ROWS. A row with nothing to show is left out.
 * `next` is the day after, when it is known: its night began on the evening of this one.
 */
export function timeRows(day: TimeDay, next: TimeDay | null = null): TimeRow[] {
  return [...sleepRow(day, next), ...workoutsRow(day), ...stepsRow(day), ...planRow(day), ...screenRow(day), ...codingRows(day), ...focusRow(day)]
}

/** What a row is called. */
export function rowName({ kind, project }: Pick<TimeRow, 'kind' | 'project'>): TimeWords {
  if (kind !== 'coding') return words(`time.rows.${kind}`)
  return project === null ? words('time.rows.otherProjects') : words('time.rows.project', { name: project })
}

/** The whole hours the axis names: every one, or every second, third, fourth, sixth or twelfth, whichever gives no more than `most`. Both ends are always among them. */
export function dayTicks(most: number): number[] {
  const every = [1, 2, 3, 4, 6, 12].find(step => 24 / step + 1 <= most) ?? 24
  return Array.from({ length: 24 / every + 1 }, (_, index) => index * every)
}

// ---- one moment of it, and the same as tables -------------------------------------------------

export interface TimeReadoutLine {
  /** Which of the rows it is about, by its place among them. */
  row: number
  label: string | null
  done: boolean
  /** From when to when it was, the hour of a thing without a length, or the hour that was counted. */
  span: string
  /** What was counted in that hour: the time on the phone, or the steps. null for a stretch. */
  amount: string | null
  /** How many times the phone was unlocked in that hour. null in every other row. */
  unlocks: number | null
}

const spanOf = (from: number, to: number): string => `${clockOf(from)}–${clockOf(to)}`

/**
 * What a day has at one moment. Of a row of stretches it is what lies over that moment, or else the
 * nearest thing no further from it than `reach` seconds: a finger is wider than a minute of the
 * axis. The phone and the steps are told by the hour: a look at the phone is too short to point at.
 */
export function timeAt(rows: readonly TimeRow[], day: TimeDay, second: number, reach = 0): TimeReadoutLine[] {
  const hour = Math.min(23, Math.max(0, Math.floor(second / HOUR_S)))
  const counted = spanOf(hour * HOUR_S, (hour + 1) * HOUR_S)
  return rows.flatMap((found, index): TimeReadoutLine[] => {
    const line = (more: Partial<TimeReadoutLine>): TimeReadoutLine => ({ row: index, label: null, done: false, span: counted, amount: null, unlocks: null, ...more })
    if (found.kind === 'steps') {
      const steps = found.hours[hour] ?? 0
      return steps > 0 ? [line({ amount: formatDecimal(steps, 0) })] : []
    }
    if (found.kind === 'screen') {
      const [seconds, unlocks] = [day.screen?.hours[hour] ?? 0, day.screen?.unlocksByHour[hour] ?? 0]
      return seconds + unlocks > 0 ? [line({ amount: secondsText(seconds), unlocks })] : []
    }
    const things = [
      ...found.stretches.map(({ from, to, label, done }) => ({ away: Math.max(from - second, second - to, 0), label, done, span: spanOf(from, to) })),
      ...found.points.map(({ at, label, done }) => ({ away: Math.abs(at - second), label, done, span: clockOf(at) }))
    ]
    const over = things.filter(({ away }) => away === 0)
    const nearest = things.reduce<(typeof things)[number] | null>((best, thing) => (thing.away <= reach && (best === null || thing.away < best.away) ? thing : best), null)
    return (over.length > 0 ? over : nearest ? [nearest] : []).map(({ label, done, span }) => line({ label, done, span }))
  })
}

export interface TimeTableRow {
  row: number
  label: string | null
  done: boolean
  span: string
  /** How long it took. null for a thing without a length. */
  length: string | null
}

/**
 * Every stretch of the day in the order of the clock, for a table. Without the phone and the steps:
 * the phone has too many short ones to read, and both are in the table of hours.
 */
export function stretchTable(rows: readonly TimeRow[]): TimeTableRow[] {
  return rows
    .flatMap((found, index) => {
      if (found.kind === 'screen' || found.kind === 'steps') return []
      return [
        ...found.stretches.map(({ from, to, label, done }) => ({ at: from, row: index, label, done, span: spanOf(from, to), length: secondsText(to - from) })),
        ...found.points.map(({ at, label, done }) => ({ at, row: index, label, done, span: clockOf(at), length: null }))
      ]
    })
    .sort((a, b) => a.at - b.at || a.row - b.row)
    .map(({ row, label, done, span, length }) => ({ row, label, done, span, length }))
}

export interface TimeHourRow {
  span: string
  /** The time on the phone in that hour, and how many times it was unlocked. null: no phone was read that day. */
  screen: string | null
  unlocks: number | null
  /** null: nothing counted the steps of that hour. */
  steps: string | null
}

/** What was counted by the hour: the phone and the steps. Only the hours that have any of it. */
export function hourTable(day: TimeDay): TimeHourRow[] {
  return Array.from({ length: 24 }, (_, hour) => hour).flatMap((hour) => {
    const [seconds, unlocks, steps] = [day.screen?.hours[hour] ?? null, day.screen?.unlocksByHour[hour] ?? null, day.steps?.[hour] ?? null]
    if ((seconds ?? 0) + (unlocks ?? 0) + (steps ?? 0) === 0) return []
    return [{ span: spanOf(hour * HOUR_S, (hour + 1) * HOUR_S), screen: seconds === null ? null : secondsText(seconds), unlocks, steps: steps === null ? null : formatDecimal(steps, 0) }]
  })
}

// ---- the numbers of a day ---------------------------------------------------------------------

interface Range {
  low: number
  high: number
}

/** `2 h 40 min – 4 h 10 min` and `35–60`. One value when both ends read the same, and a line breaks at the dash only. */
function rangeText(range: Range, write: (value: number) => string, dash: string): string {
  const [low, high] = [unbroken(write(range.low)), unbroken(write(range.high))]
  return low === high ? low : `${low}${dash}${high}`
}

/** What is said of a day in numbers, in this order: two of the phone, two of coding. */
export const TIME_FIGURES = ['screen', 'unlocks', 'coding', 'focus'] as const
export type TimeFigureKind = (typeof TIME_FIGURES)[number]

export interface TimeFigure {
  kind: TimeFigureKind
  text: string
  /** Between which values it mostly lay on the days before. null: too few days to say, or not asked yet. */
  usual: string | null
}

/**
 * The numbers of a day that has them, each next to what is usual for the person. Focus is there only
 * when it is known: without both the phone and the hours of coding there is nothing to say of it.
 */
export function dayFigures(day: TimeDay, usual: TimeReport['usual'] | null): TimeFigure[] {
  const lengths = (range: Range | null | undefined) => (range ? rangeText(range, secondsText, ' – ') : null)
  const counts = (range: Range | null | undefined) => (range ? rangeText(range, value => formatDecimal(value, 0), '–') : null)
  const { screen, coding, focus } = day
  return [
    ...(screen ? [{ kind: 'screen' as const, text: secondsText(screen.seconds), usual: lengths(usual?.screenSec) }, { kind: 'unlocks' as const, text: `${screen.unlocks}`, usual: counts(usual?.unlocks) }] : []),
    ...(coding ? [{ kind: 'coding' as const, text: secondsText(coding.seconds), usual: lengths(usual?.codingSec) }] : []),
    ...(focus ? [{ kind: 'focus' as const, text: secondsText(focus.seconds), usual: lengths(usual?.focusSec) }] : [])
  ]
}

/**
 * What to say of a reading that stops before the end of its day. Today that is how far the day has
 * come; on another day it is a part that nobody read. null: the whole day was read.
 */
export const untilWords = (until: number, today: boolean): TimeWords | null => (until >= DAY_S ? null : words(today ? 'time.until.soFar' : 'time.until.partial', { time: clockOf(until) }))

/** What the first screen says of today, in this order. */
export const TODAY_KINDS = ['screen', 'coding'] as const

export interface TodayLine {
  kind: (typeof TODAY_KINDS)[number]
  /** How much of it there is. */
  text: string
  /** The hour the reading goes to, while it stops before the end of the day. null: the day was read to its end. */
  asOf: string | null
}

/** The time on the phone and the time coding of a day, each with how far it was read. Empty for a day that has neither, and for one that is not known. */
export function todayLines(day: TimeDay | null): TodayLine[] {
  return TODAY_KINDS.flatMap((kind) => {
    const reading = day?.[kind]
    return reading ? [{ kind, text: secondsText(reading.seconds), asOf: reading.until < DAY_S ? clockOf(reading.until) : null }] : []
  })
}

/**
 * The phone around the night, one line for each thing that is known, from the evening to the
 * morning. Facts only: nothing here says how it should be. A phone that was in the hand, or was
 * taken up at once, has words of its own instead of a nought.
 */
export function aroundSleepWords(around: AroundSleep | null): TimeWords[] {
  if (!around) return []
  const { beforeSec, duringSec, duringTimes, afterSec, putDownMin, pickedUpMin } = around
  const during = duringSec === null ? [] : duringSec === 0 && !duringTimes ? [words('time.around.duringNone')] : [words('time.around.during', { time: secondsText(duringSec), n: duringTimes ?? 0 }, duringTimes ?? 0)]
  return [
    ...(beforeSec === null ? [] : [words('time.around.before', { span: formatMinutes(BEFORE_SLEEP_MIN), time: secondsText(beforeSec) })]),
    ...(putDownMin === null ? [] : [putDownMin === 0 ? words('time.around.putDownNone') : words('time.around.putDown', { time: formatMinutes(putDownMin) })]),
    ...during,
    ...(pickedUpMin === null ? [] : [pickedUpMin === 0 ? words('time.around.pickedUpNone') : words('time.around.pickedUp', { time: formatMinutes(pickedUpMin) })]),
    ...(afterSec === null ? [] : [words('time.around.after', { span: formatMinutes(AFTER_WAKING_MIN), time: secondsText(afterSec) })])
  ]
}

/** Named amounts of time from the most to the least, each with its part of the longest one: the length of its bar. */
export function rankedBars<T extends { name: string, seconds: number }>(items: readonly T[]): (T & { text: string, share: number })[] {
  const sorted = items.filter(({ seconds }) => seconds > 0).sort((a, b) => b.seconds - a.seconds)
  const most = sorted[0]?.seconds ?? 0
  return sorted.map(item => ({ ...item, text: secondsText(item.seconds), share: item.seconds / most }))
}

// ---- many days --------------------------------------------------------------------------------

/** How far back many days are looked at, today included: a month day by day, or twelve weeks, a point for each. */
export const TIME_PERIODS = { month: 30, quarter: 84 } as const
export type TimePeriod = keyof typeof TIME_PERIODS

/** The first of the days of a look back that ends on `to`. */
export const periodFrom = (to: LocalDate, period: TimePeriod): LocalDate => addDays(to, 1 - TIME_PERIODS[period])

/** What has a line over many days. */
export const TREND_KINDS = ['screen', 'coding', 'focus'] as const
export type TrendKind = (typeof TREND_KINDS)[number]

const trendValue = (day: TimeTotals, kind: TrendKind): number | null => (kind === 'screen' ? day.screenSec : kind === 'coding' ? day.codingSec : day.focusSec)

/** Which of them the days of a report have anything of, in their order. */
export const trendKinds = (days: readonly TimeTotals[]): TrendKind[] => TREND_KINDS.filter(kind => days.some(day => trendValue(day, kind) !== null))

/**
 * The days that count on a chart: those that are over and were read to their end. A day still going
 * on, or one the phone was read on only till noon, would pass for a day with little in it. The
 * totals of a day say how far the phone was read and not how far the editor was, so of coding every
 * day before today counts: WakaTime is read again after a day has ended.
 */
function wholeDays(days: readonly TimeTotals[], kind: TrendKind, today: LocalDate): DayValue[] {
  return days.flatMap((day) => {
    const value = trendValue(day, kind)
    const whole = day.date < today && (kind === 'coding' || day.screenWhole)
    return value === null || !whole ? [] : [{ date: day.date, value: value / HOUR_S }]
  })
}

export interface TrendLine {
  /** Each point is the mean of the week that begins on its day, and not one day. */
  weekly: boolean
  /** In hours, oldest first. */
  points: DayValue[]
}

/**
 * One number of the days of a report as a line, in hours. With `weeks` it is the mean of each week
 * that has enough days to have one; where hardly any week has, the days are few enough to be shown
 * one by one.
 */
export function trendLine(days: readonly TimeTotals[], kind: TrendKind, today: LocalDate, weeks: boolean): TrendLine {
  const points = wholeDays(days, kind, today)
  const means = weeks ? weeklyMeans(points) : []
  return means.length >= 2 ? { weekly: true, points: means } : { weekly: false, points }
}

/** What is usual for the person in one of those numbers, in hours. null: too few days to say. */
export function trendBand(usual: TimeReport['usual'], kind: TrendKind): Range | null {
  const range = kind === 'screen' ? usual.screenSec : kind === 'coding' ? usual.codingSec : usual.focusSec
  return range ? { low: range.low / HOUR_S, high: range.high / HOUR_S } : null
}

/** The mean of each hour of the day, in minutes. null: the report has none, as of focus, which is not told by the hour. */
export function hourMeans(report: TimeReport, kind: TrendKind): number[] | null {
  const hours = kind === 'screen' ? report.screenByHour : kind === 'coding' ? report.codingByHour : null
  return hours ? hours.map(seconds => seconds / 60) : null
}

/** The mean of each weekday, Monday first, in hours. null without a single one. */
export function weekdayMeans(report: TimeReport, kind: TrendKind): (number | null)[] | null {
  const days = kind === 'screen' ? report.screenByWeekday : kind === 'coding' ? report.codingByWeekday : []
  return days.some(seconds => seconds !== null) ? days.map(seconds => (seconds === null ? null : seconds / HOUR_S)) : null
}

/** What is put side by side on the days with a workout and on those without, in this order. */
export const SIDE_KINDS = ['screen', 'coding', 'focus', 'sleep'] as const
export type SideKind = (typeof SIDE_KINDS)[number]

export interface SideRow {
  kind: SideKind
  /** The mean of the days with a workout, and how many of them there were. */
  trained: { text: string, days: number }
  /** The same of the days without one. */
  rest: { text: string, days: number }
}

/** The numbers that have enough days on both sides. It says that two things went together, never that one made the other. */
export function sideRows(training: TimeReport['training']): SideRow[] {
  return SIDE_KINDS.flatMap((kind) => {
    const sides = kind === 'sleep' ? training.sleepHours : kind === 'screen' ? training.screenSec : kind === 'coding' ? training.codingSec : training.focusSec
    const write = kind === 'sleep' ? hoursText : secondsText
    return sides ? [{ kind, trained: { text: write(sides.trained.mean), days: sides.trained.days }, rest: { text: write(sides.rest.mean), days: sides.rest.days } }] : []
  })
}

// ---- what is not there yet --------------------------------------------------------------------

export interface TimeSources {
  screen: boolean
  coding: boolean
}

/** Whether the person has anything of the phone and of coding: on the days of a report, or on the day on the screen. */
export function knownSources(days: readonly TimeTotals[], day: TimeDay | null): TimeSources {
  return { screen: Boolean(day?.screen) || days.some(({ screenSec }) => screenSec !== null), coding: Boolean(day?.coding) || days.some(({ codingSec }) => codingSec !== null) }
}

/** The message to say of each source that has sent nothing. null: there is nothing to say of it. */
export interface TimeHints {
  screen: string | null
  coding: string | null
}

/**
 * What to say of a source that has sent nothing: how the phone starts, and where WakaTime is linked.
 * Somebody who linked it and has no day yet is told that the days are still to come. Nothing is said
 * of WakaTime while the link is not known, nor to somebody who has days of it from before.
 */
export function sourceHints(known: TimeSources, link: CodingLink | null): TimeHints {
  return {
    screen: known.screen ? null : 'time.hints.screen',
    coding: known.coding || !link || link.days > 0 ? null : link.linked ? 'time.hints.codingLater' : 'time.hints.coding'
  }
}

const isKnown = (problem: string): boolean => (CODING_PROBLEMS as readonly string[]).includes(problem)

/** Why WakaTime could not be read with the token that is kept, in words. A reason this app does not know yet is still said, as something that went wrong. */
export function problemKey(problem: string | null): string | null {
  if (problem === null) return null
  return isKnown(problem) ? `coding.problems.${problem}` : 'coding.problems.other'
}

/**
 * Why a token that was just pasted was not kept, in words. The reasons are the same, but they are
 * said of that token and not of the link: the server keeps trying with a token it has, and with
 * one it did not take the person has to.
 */
export function refusalKey(problem: string | null): string | null {
  if (problem === null) return null
  return isKnown(problem) ? `coding.refused.${problem}` : 'coding.refused.other'
}
