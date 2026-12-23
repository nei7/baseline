/**
 * A habit kept by a rule: conditions over what the rest of the app records, so that nothing is
 * ticked twice. "At most 2 hours of the phone", "coding for an hour before noon", "three workouts
 * in a week", "no phone in the hour before sleep".
 *
 * A rule has one to three conditions and all of them have to hold. Each counts one source,
 * optionally only between two hours of the day, only some apps or projects, or only next to sleep.
 * What the person logs by hand for a day always has the last word.
 *
 * This file says what a rule may look like (the table of sources and `ruleProblem`), and how it
 * stands to the three things a habit could be kept by before rules existed (`auto`). The app has
 * it again in Dart, for the form. What a rule counts on a day is in rule-counts.ts, and only the
 * server works that out.
 *
 * Bounds that are decisions, not gaps:
 *  - energy is a source only as "within the target of the food diary" (the band of the aims):
 *    there is no "at most so many kilocalories", because the app never rewards eating less;
 *  - no source is a score of the body (recovery, stress, a sleep score) and none is a body weight.
 */
import { JOURNAL_KINDS, type JournalKind } from '../content/journal-templates'
import type { HabitAuto, HabitCondition, HabitKind, HabitRule, HabitSchedule } from '../schemas/habits'

/** The most conditions in one rule. */
export const MAX_RULE_CONDITIONS = 3

/** The most apps, projects or kinds of entries one condition can name. */
export const MAX_RULE_ONLY = 30

/** Next to sleep: the minutes before falling asleep, or the minutes after waking up. */
export const NEAR = ['bedtime', 'waking'] as const
export type Near = (typeof NEAR)[number]

/** How many minutes next to sleep a condition can look at, and what the form begins with. */
export const NEAR_WITHIN = { min: 5, max: 180, step: 5, start: 60 } as const

/**
 * times    how many (workouts, entries, unlocks)
 * minutes  whole minutes
 * hours    hours, with a fraction
 * steps    steps
 * grams    grams
 * yes      it is so on a day or it is not; over a week, on how many days
 */
export type RuleUnit = 'times' | 'minutes' | 'hours' | 'steps' | 'grams' | 'yes'

/** The part of the app a source is recorded in. */
export type RulePart = 'training' | 'sleep' | 'journal' | 'steps' | 'screen' | 'coding' | 'food'

export interface HabitSource {
  part: RulePart
  unit: RuleUnit
  /** Two hours of the day can be named: only what lies between them counts. */
  window: boolean
  /** What `only` picks among. null: there is nothing to pick. */
  only: 'apps' | 'projects' | 'journal' | null
  /** It can be counted next to sleep instead of between hours. */
  near: boolean
  /** It adds up from Monday to Sunday. */
  weekly: boolean
  /** "At most" can be asked of it. Where it cannot, less of it is never the point. */
  most: boolean
  /** What the number may be for one day, the step of the form and what it begins with. null: the source has no number. */
  amount: { min: number, max: number, step: number, start: number } | null
}

const source = (part: RulePart, unit: RuleUnit, amount: HabitSource['amount'], more: Partial<Pick<HabitSource, 'window' | 'only' | 'near' | 'weekly' | 'most'>> = {}): HabitSource => ({
  part,
  unit,
  window: false,
  only: null,
  near: false,
  weekly: true,
  most: false,
  amount,
  ...more
})

/** Everything a rule can count, in the order of the form. */
export const HABIT_SOURCES = {
  /** Workouts finished with at least one set done. With hours: those that began between them. */
  workouts: source('training', 'times', { min: 1, max: 5, step: 1, start: 1 }, { window: true }),
  /** Minutes from the beginning of such a workout to its end. */
  workout_minutes: source('training', 'minutes', { min: 5, max: 600, step: 5, start: 45 }, { window: true }),
  /** Hours asleep: what the check-in says, or else the night that counts. */
  sleep_hours: source('sleep', 'hours', { min: 1, max: 14, step: 0.25, start: 7 }, { weekly: false }),
  /** Journal entries written that day; `only` names their kinds. */
  journal: source('journal', 'times', { min: 1, max: 10, step: 1, start: 1 }, { only: 'journal' }),
  steps: source('steps', 'steps', { min: 500, max: 60_000, step: 500, start: 8000 }, { window: true }),
  /** Minutes the phone was unlocked; with `only`, minutes in those apps. */
  screen_minutes: source('screen', 'minutes', { min: 0, max: 1440, step: 5, start: 120 }, { window: true, only: 'apps', near: true, most: true }),
  /** How many times the phone was unlocked. */
  unlocks: source('screen', 'times', { min: 0, max: 1000, step: 5, start: 60 }, { window: true, most: true }),
  /** Minutes of coding the editor reported; `only` names projects. */
  coding_minutes: source('coding', 'minutes', { min: 0, max: 1440, step: 5, start: 120 }, { window: true, only: 'projects', most: true }),
  /** Minutes of coding the phone did not break into (focusBlocks). Needs both the editor and the phone. */
  focus_minutes: source('coding', 'minutes', { min: 5, max: 1440, step: 5, start: 60 }, { window: true }),
  /** Grams of protein in the food diary. */
  protein: source('food', 'grams', { min: 10, max: 400, step: 5, start: 100 }, { weekly: false }),
  /** The energy of the day is within the band around the target of the food diary. Said once the day is over. */
  energy_on_target: source('food', 'yes', null),
  /** Something is in the food diary. */
  food_logged: source('food', 'yes', null)
} as const satisfies Record<string, HabitSource>
export type HabitSourceName = keyof typeof HABIT_SOURCES

export const sourceOf = (name: string): HabitSource | null => (Object.hasOwn(HABIT_SOURCES, name) ? HABIT_SOURCES[name as HabitSourceName] : null)

/** The highest number a condition of a source can ask for: of one day, or of the seven of a week. */
export function mostOf(of: HabitSource, weekly: boolean): number {
  const days = weekly ? 7 : 1
  return of.amount === null ? days : of.amount.max * days
}

export interface RuleProblem {
  path: string
  message: string
}

/** Why a rule makes no sense for a habit, or null when it does. */
export function ruleProblem(habit: { kind: HabitKind, rule?: HabitRule | null, schedule: HabitSchedule, minimalTarget: number | null }): RuleProblem | null {
  const { rule } = habit
  if (rule === null || rule === undefined) return null
  const counted = habit.kind !== 'boolean'
  if (counted && rule.all.length !== 1) return { path: 'rule.all', message: 'A habit with an amount is counted by one condition' }

  for (const [index, condition] of rule.all.entries()) {
    const at = `rule.all.${index}`
    const of = sourceOf(condition.of)
    if (of === null) return { path: `${at}.of`, message: 'There is no such source' }
    if (rule.weekly && !of.weekly) return { path: `${at}.of`, message: 'This source does not add up over a week' }
    if (of.unit === 'yes' && counted && !rule.weekly) return { path: `${at}.of`, message: 'This source has nothing to count in one day' }

    if ((condition.from === undefined) !== (condition.to === undefined)) return { path: `${at}.from`, message: 'Hours come in pairs: from and to' }
    if (condition.from !== undefined) {
      if (!of.window) return { path: `${at}.from`, message: 'This source has no hours of the day' }
      if (condition.from === condition.to) return { path: `${at}.to`, message: 'The hours are the same' }
    }

    if (condition.only !== undefined) {
      if (of.only === null) return { path: `${at}.only`, message: 'This source has nothing to pick among' }
      if (new Set(condition.only).size !== condition.only.length) return { path: `${at}.only`, message: 'The same thing twice' }
      if (of.only === 'journal' && condition.only.some((kind) => !(JOURNAL_KINDS as readonly string[]).includes(kind))) return { path: `${at}.only`, message: 'Not a kind of journal entry' }
    }

    if ((condition.near === undefined) !== (condition.within === undefined)) return { path: `${at}.near`, message: 'Next to sleep needs both which side and how many minutes' }
    if (condition.near !== undefined && condition.within !== undefined) {
      if (!of.near) return { path: `${at}.near`, message: 'This source is not counted next to sleep' }
      if (!(NEAR as readonly string[]).includes(condition.near)) return { path: `${at}.near`, message: 'Before sleep or after waking' }
      if (condition.within < NEAR_WITHIN.min || condition.within > NEAR_WITHIN.max) return { path: `${at}.within`, message: 'Too few or too many minutes' }
      if (condition.from !== undefined || condition.only !== undefined) return { path: `${at}.near`, message: 'Next to sleep goes without hours and without a choice of apps' }
      if (rule.weekly) return { path: `${at}.near`, message: 'Next to sleep is a rule of one day' }
    }

    const given = [condition.least, condition.most].filter((limit) => limit !== undefined)
    if (counted) {
      // The number of the habit is its target, kept with the day it came into force.
      if (given.length > 0) return { path: `${at}.least`, message: 'A habit with an amount has its target as the threshold' }
      if (habit.kind === 'limit' && !of.most) return { path: `${at}.of`, message: 'At most is not asked of this source' }
      continue
    }
    if (given.length !== 1) return { path: `${at}.least`, message: 'A condition says at least or at most, one of the two' }
    const top = mostOf(of, rule.weekly)
    if (condition.most !== undefined) {
      if (!of.most) return { path: `${at}.most`, message: 'At most is not asked of this source' }
      if (condition.most > top) return { path: `${at}.most`, message: 'More than there can be' }
    }
    if (condition.least !== undefined) {
      if (condition.least <= 0) return { path: `${at}.least`, message: 'At least nothing is always so' }
      if (condition.least > top) return { path: `${at}.least`, message: 'More than there can be' }
      if (of.unit === 'yes' && !Number.isInteger(condition.least)) return { path: `${at}.least`, message: 'A number of days' }
    }
  }

  if (rule.weekly) {
    // The week is kept once, on the day its sum got there.
    if (habit.schedule.type !== 'timesPerWeek' || habit.schedule.times !== 1) return { path: 'schedule', message: 'A rule over a week is kept once a week' }
    if (habit.minimalTarget !== null) return { path: 'minimalTarget', message: 'A rule over a week has no minimal target' }
  }
  return null
}

/** A rule always written the same way, so that two saves of it compare equal. */
export function normalRule(rule: HabitRule): HabitRule {
  return {
    weekly: rule.weekly,
    all: rule.all.map((condition) => ({
      of: condition.of,
      ...(condition.from !== undefined && condition.to !== undefined ? { from: condition.from, to: condition.to } : {}),
      ...(condition.only !== undefined ? { only: [...new Set(condition.only)].sort() } : {}),
      ...(condition.near !== undefined && condition.within !== undefined ? { near: condition.near, within: condition.within } : {}),
      ...(condition.least !== undefined ? { least: condition.least } : {}),
      ...(condition.most !== undefined ? { most: condition.most } : {})
    }))
  }
}

export const sameRule = (a: HabitRule | null | undefined, b: HabitRule | null | undefined): boolean => JSON.stringify(a ? normalRule(a) : null) === JSON.stringify(b ? normalRule(b) : null)

/** What a habit was kept by before rules existed, as a rule. */
export function ruleOfAuto(auto: HabitAuto | null | undefined): HabitRule | null {
  if (auto === null || auto === undefined) return null
  if (auto.type === 'workout') return { weekly: false, all: [{ of: 'workouts', least: 1 }] }
  if (auto.type === 'sleep') return { weekly: false, all: [{ of: 'sleep_hours', least: auto.hours }] }
  return { weekly: false, all: [auto.kind === null ? { of: 'journal', least: 1 } : { of: 'journal', only: [auto.kind], least: 1 }] }
}

/**
 * A rule as an app from before rules understands it, or null when it cannot: only a yes/no habit
 * with one of the three conditions that existed then. Such an app shows the habit as ticked by hand.
 */
export function autoOfRule(kind: HabitKind, rule: HabitRule | null | undefined): HabitAuto | null {
  if (!rule || kind !== 'boolean' || rule.weekly || rule.all.length !== 1) return null
  const condition = rule.all[0]!
  if (condition.from !== undefined || condition.to !== undefined || condition.near !== undefined || condition.within !== undefined || condition.most !== undefined) return null
  if (condition.of === 'workouts' && condition.only === undefined && condition.least === 1) return { type: 'workout' }
  if (condition.of === 'sleep_hours' && condition.only === undefined && condition.least !== undefined && condition.least >= 1 && condition.least <= 14) return { type: 'sleep', hours: condition.least }
  if (condition.of === 'journal' && condition.least === 1) {
    if (condition.only === undefined) return { type: 'journal', kind: null }
    const [kind] = condition.only
    if (condition.only.length === 1 && (JOURNAL_KINDS as readonly string[]).includes(kind!)) return { type: 'journal', kind: kind as JournalKind }
  }
  return null
}

/**
 * Whether a rule asks for at most so much. Such a habit is not done by doing something, so it
 * never waits to be ticked off and gets no reminder with a button.
 */
export function isAtMost(habit: { kind?: HabitKind, rule?: HabitRule | null }): boolean {
  if (habit.rule === null || habit.rule === undefined) return false
  return habit.kind === 'limit' || habit.rule.all.some((condition) => condition.most !== undefined)
}

/** Whether a condition counts between hours that go over midnight. It belongs to the day it ends in, like a night. */
export const overMidnight = (condition: HabitCondition): boolean => condition.from !== undefined && condition.to !== undefined && condition.from > condition.to

/** Whether what a rule counts on a day depends on the day before it: a window over midnight, or the evening before a night. */
export const looksBack = (rule: HabitRule): boolean => rule.all.some((condition) => overMidnight(condition) || condition.near === 'bedtime')
