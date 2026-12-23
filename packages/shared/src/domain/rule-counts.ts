/**
 * What a rule of a habit counts on a day, and what the day gets for it. See habit-rules.ts for
 * what a rule is.
 *
 * Only the server works this out, when something a rule counts is written, and keeps the answer
 * (`habit_counts`). There is no version in Dart: the app shows what the server counted.
 *
 * Three things hold everywhere here:
 *  - nothing recorded is not the same as nothing done. A day without a reading of the phone has no
 *    minutes of the phone, not zero of them, and no "at most" is kept by it;
 *  - "at most" is said only when the reading goes to the end of what it is about (`final`). Until
 *    then the day has a number and no verdict. Past the limit is said at once: it cannot come back;
 *  - a rule over a week adds up from Monday, and the one day that gets the log is the day the sum
 *    got there. With "at most" that can only be the Sunday.
 */
import type { HabitCondition, HabitKind, HabitLogStatus, HabitRule } from '../schemas/habits'
import { ENERGY_WITHIN } from './aims'
import { type HabitSourceName, sourceOf } from './habit-rules'
import { DAY_S, HOUR_S, type SleepSpan, type Stretch, focusBlocks, joined, phoneBetween, secondsIn, toMinutes } from './time-use'

/** What the phones of a person recorded of a day. */
export interface ScreenUse {
  /** How far into the day the reading goes, in seconds: DAY_S for a day that is over. */
  until: number
  /** When the phone was unlocked. Of all the phones, one after another: two in use at once count twice. */
  sessions: readonly Stretch[]
  /** How many times it was unlocked in each hour. */
  unlocks: readonly number[]
  /** Seconds in each app, hour by hour. */
  apps: readonly { id: string, seconds: readonly number[] }[]
}

/** What the editor reported of a day. */
export interface CodingUse {
  until: number
  seconds: number
  /** When it was, project by project. null: the hours of a day cannot be read, only its total. */
  spans: readonly (Stretch & { project: string })[] | null
  projects: readonly { name: string, seconds: number }[]
}

/** What is recorded for a day, as far as rules care. */
export interface RuleDay {
  /** How far into the day the clock of the person is, in seconds: DAY_S once it is over. */
  passed: number
  /** Workouts finished with at least one set done: when each began and how long it took. */
  workouts: readonly Stretch[]
  /** Hours asleep: of the check-in, or else of the night that counts. null: neither. */
  sleepHours: number | null
  /** The night that counts, on the clock of this day. null: none was measured. */
  night: SleepSpan | null
  /** The kinds of the journal entries written that day. */
  journalKinds: readonly string[]
  /** Steps in each hour. null: nothing counted them that day. */
  steps: readonly (number | null)[] | null
  screen: ScreenUse | null
  coding: CodingUse | null
  /** What the food diary of the day adds up to. null: nothing is in it. */
  eaten: { kcal: number, proteinG: number } | null
  /** The target of the food diary on that day. null: none is set. */
  target: { kcal: number, proteinG: number } | null
}

/** A day that is over and has nothing. */
export const NO_RULE_DAY: RuleDay = { passed: DAY_S, workouts: [], sleepHours: null, night: null, journalKinds: [], steps: null, screen: null, coding: null, eaten: null, target: null }

export interface Counted {
  /** In the unit of the source. null: nothing to go by. */
  value: number | null
  /** The number will not change any more: "at most" can be said of it. */
  final: boolean
}

const UNKNOWN: Counted = { value: null, final: false }

/** A piece of a day, in seconds since its midnight. */
interface Span {
  from: number
  to: number
}

/** No hours named: everything that belongs to the day, also what reaches out of it. */
const WHOLE: Span = { from: -Infinity, to: Infinity }

/** The pieces of the day before and of the day itself that a condition counts in. */
function spansOf(condition: HabitCondition): { before: Span | null, day: Span } {
  const { from, to } = condition
  if (from === undefined || to === undefined) return { before: null, day: WHOLE }
  if (from < to) return { before: null, day: { from: from * HOUR_S, to: to * HOUR_S } }
  return { before: { from: from * HOUR_S, to: DAY_S }, day: { from: 0, to: to * HOUR_S } }
}

/** Whether a reading that goes `until` so far covers the piece. */
const reaches = (until: number, span: Span): boolean => until >= Math.min(span.to, DAY_S)

/** The sum of the hours that lie in the piece. Hours are whole, and so are the hours of a condition. */
function hoursIn(values: readonly (number | null)[], span: Span): number {
  let total = 0
  for (let hour = 0; hour < 24; hour++) {
    if (hour * HOUR_S >= span.from && (hour + 1) * HOUR_S <= span.to) total += values[hour] ?? 0
  }
  return total
}

/** What a source has in one piece of one day. Minutes are still seconds here: they are rounded once, at the end. */
function inSpan(condition: HabitCondition, day: RuleDay, span: Span): Counted {
  const { only } = condition
  switch (condition.of as HabitSourceName) {
    case 'workouts':
      return { value: span === WHOLE ? day.workouts.length : day.workouts.filter((workout) => workout.at >= span.from && workout.at < span.to).length, final: reaches(day.passed, span) }
    case 'workout_minutes':
      return { value: secondsIn(day.workouts, span.from, span.to), final: reaches(day.passed, span) }
    case 'sleep_hours':
      return { value: day.sleepHours, final: day.sleepHours !== null }
    case 'journal':
      return { value: (only ? day.journalKinds.filter((kind) => only.includes(kind)) : day.journalKinds).length, final: reaches(day.passed, span) }
    case 'steps':
      return day.steps === null ? UNKNOWN : { value: hoursIn(day.steps, span), final: reaches(day.passed, span) }
    case 'screen_minutes': {
      if (day.screen === null) return UNKNOWN
      const seconds = only ? day.screen.apps.filter((app) => only.includes(app.id)).reduce((sum, app) => sum + hoursIn(app.seconds, span), 0) : secondsIn(day.screen.sessions, span.from, span.to)
      return { value: seconds, final: reaches(day.screen.until, span) }
    }
    case 'unlocks':
      return day.screen === null ? UNKNOWN : { value: hoursIn(day.screen.unlocks, span), final: reaches(day.screen.until, span) }
    case 'coding_minutes': {
      const { coding } = day
      if (coding === null) return UNKNOWN
      const final = reaches(coding.until, span)
      if (span === WHOLE) return { value: only ? coding.projects.filter((project) => only.includes(project.name)).reduce((sum, project) => sum + project.seconds, 0) : coding.seconds, final }
      if (coding.spans === null) return UNKNOWN
      // Two projects open at once are one stretch of coding, not two.
      return { value: secondsIn(joined(only ? coding.spans.filter((stretch) => only.includes(stretch.project)) : coding.spans), span.from, span.to), final }
    }
    case 'focus_minutes': {
      if (day.coding === null || day.coding.spans === null || day.screen === null) return UNKNOWN
      const until = Math.min(day.coding.until, day.screen.until)
      return { value: secondsIn(focusBlocks(day.coding.spans, day.screen.sessions, until), span.from, span.to), final: reaches(until, span) }
    }
    case 'protein':
      return day.eaten === null ? UNKNOWN : { value: Math.round(day.eaten.proteinG), final: day.passed >= DAY_S }
    case 'energy_on_target': {
      // Said only of a day that is over: one that is still going can only come nearer. Below the band is not within it: eating less is never rewarded.
      if (day.passed < DAY_S || day.target === null || day.target.kcal <= 0) return UNKNOWN
      const kcal = day.eaten?.kcal ?? 0
      return { value: kcal >= day.target.kcal * ENERGY_WITHIN.from && kcal <= day.target.kcal * ENERGY_WITHIN.to ? 1 : 0, final: true }
    }
    case 'food_logged':
      return { value: day.eaten === null ? 0 : 1, final: day.passed >= DAY_S }
    default:
      // A source of a later version of the app.
      return UNKNOWN
  }
}

/** What one condition counts on a day, in the unit of its source. `before` is the day before it: a window over midnight and the evening before a night reach into it. */
export function countOf(condition: HabitCondition, day: RuleDay, before: RuleDay | null): Counted {
  const minutes = sourceOf(condition.of)?.unit === 'minutes'
  const shown = (counted: Counted): Counted => (counted.value === null || !minutes ? counted : { value: toMinutes(counted.value), final: counted.final })

  if (condition.near !== undefined && condition.within !== undefined) {
    if (condition.of !== 'screen_minutes' || day.night === null) return UNKNOWN
    const { from, to } = day.night
    const span = condition.near === 'bedtime' ? { from: from - condition.within * 60, to: from } : condition.near === 'waking' ? { from: to, to: to + condition.within * 60 } : null
    const time = span === null ? null : phoneBetween(span.from, span.to, day.screen, before?.screen ?? null)
    return time === null ? UNKNOWN : shown({ value: time.seconds, final: time.final })
  }

  const spans = spansOf(condition)
  const today = inSpan(condition, day, spans.day)
  if (spans.before === null) return shown(today)
  // The evening before is part of what is asked about: without it the whole is not known.
  const evening = before === null ? UNKNOWN : inSpan(condition, before, spans.before)
  if (today.value === null || evening.value === null) return UNKNOWN
  return shown({ value: today.value + evening.value, final: today.final && evening.final })
}

export interface RuleHabit {
  kind: HabitKind
  /** The target and the minimal target in force on the day. */
  target: number | null
  minimalTarget: number | null
  rule: HabitRule
}

export interface RuleStanding {
  /** What each condition counted, in the order of the rule. Over a week: the sum from Monday. */
  parts: Counted[]
  /** The number of the habit: what its one condition counted. null with several conditions, or with nothing to go by. */
  value: number | null
  final: boolean
  /** What the day gets. null: nothing to say of it, or not yet. */
  status: HabitLogStatus | null
}

/** What the conditions count as of the last of the days: of that day, or for a rule over a week of all of them together. */
function partsOf(rule: HabitRule, days: readonly RuleDay[], before: RuleDay | null): Counted[] {
  return rule.all.map((condition) => {
    const each = days.map((day, index) => countOf(condition, day, index === 0 ? before : days[index - 1]!))
    if (!rule.weekly) return each[each.length - 1] ?? UNKNOWN
    const known = each.flatMap((counted) => (counted.value === null ? [] : [counted.value]))
    // A week is known once all seven of its days are.
    return { value: known.length === 0 ? null : known.reduce((sum, value) => sum + value, 0), final: days.length === 7 && each.every((counted) => counted.final) }
  })
}

interface Verdict {
  /** The rule holds. */
  held: boolean
  /** It cannot hold any more: past a limit. */
  broken: boolean
  /** The smaller version holds. */
  minimal: boolean
  /** There is something, short of both. */
  some: boolean
}

function verdictOf(habit: RuleHabit, parts: readonly Counted[]): Verdict {
  if (habit.kind === 'boolean') {
    const held = habit.rule.all.every((condition, index) => {
      const { value, final } = parts[index] ?? UNKNOWN
      if (value === null) return false
      return condition.most !== undefined ? final && value <= condition.most : condition.least !== undefined && value >= condition.least
    })
    const broken = habit.rule.all.some((condition, index) => {
      const value = parts[index]?.value ?? null
      return condition.most !== undefined && value !== null && value > condition.most
    })
    return { held, broken, minimal: false, some: false }
  }
  const { value, final } = parts[0] ?? UNKNOWN
  const { target, minimalTarget } = habit
  if (value === null || target === null) return { held: false, broken: false, minimal: false, some: false }
  if (habit.kind === 'limit') return { held: final && value <= target, broken: value > target, minimal: false, some: false }
  return { held: value >= target, broken: false, minimal: minimalTarget !== null && value >= minimalTarget, some: value > 0 }
}

/**
 * Where a habit kept by a rule stands on a day. `days` are the days the rule looks at, in order,
 * the last of them the day itself: that day alone, or for a rule over a week the days from its
 * Monday on. `before` is the day before the first of them, when there is anything on it.
 */
export function ruleStanding(habit: RuleHabit, days: readonly RuleDay[], before: RuleDay | null): RuleStanding {
  const parts = partsOf(habit.rule, days, before)
  const now = verdictOf(habit, parts)
  let status: HabitLogStatus | null = null
  if (habit.rule.weekly) {
    // Only the day the week got there has the log: the days after it would say the same thing again.
    const earlier = days.length > 1 ? verdictOf(habit, partsOf(habit.rule, days.slice(0, -1), before)) : null
    if (now.held && !earlier?.held) status = 'done'
    else if (now.broken && !earlier?.broken) status = 'missed'
  } else if (now.held) status = 'done'
  else if (now.broken) status = 'missed'
  else if (now.minimal) status = 'minimal'
  else if (now.some) status = 'partial'
  return { parts, value: habit.rule.all.length === 1 ? (parts[0]?.value ?? null) : null, final: parts.every((counted) => counted.final), status }
}
