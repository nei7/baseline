/**
 * The rule of a habit in words a model reads: what the app counts, between which hours, and how
 * much of it keeps the habit. The form of a habit says the same to the person in Polish, with
 * words of its own: these are never shown to anybody.
 */
import { type Habit, type HabitCondition, type HabitSourceName, overMidnight, sourceOf } from '@baseline/shared'

/** What a source counts, said so that a number can follow. */
const COUNTED: Record<HabitSourceName, string> = {
  workouts: 'finished workouts',
  workout_minutes: 'minutes of workouts',
  sleep_hours: 'hours of sleep',
  journal: 'journal entries',
  steps: 'steps',
  screen_minutes: 'minutes the phone was unlocked',
  unlocks: 'times the phone was unlocked',
  coding_minutes: 'minutes of coding',
  focus_minutes: 'minutes of coding the phone did not break into',
  protein: 'grams of protein in the food diary',
  energy_on_target: 'days with the energy eaten within the target of the food diary',
  food_logged: 'days with something in the food diary'
}

/** A source that is so on a day or is not, said for one day. */
const IS_SO: Partial<Record<HabitSourceName, string>> = {
  energy_on_target: 'the energy eaten is within the target of the food diary',
  food_logged: 'something is in the food diary'
}

export interface RuleNames {
  /** What the person sees under the icon of an app, by the id the phone has for it. null: the phone is not shared, so no app is named. */
  apps: ReadonlyMap<string, string> | null
  /** Projects are named only when coding is shared. */
  projects: boolean
}

const hour = (value: number): string => `${String(value).padStart(2, '0')}:00`
const quoted = (names: readonly string[]): string => names.map((name) => `"${name}"`).join(', ')
const chosen = (count: number, what: string): string => `${count} chosen ${what}${count === 1 ? '' : 's'}`

/** Which apps, projects or kinds of entries a condition is about. Names are said only where their part is shared; otherwise how many there are. */
function onlyWords(only: readonly string[], among: 'apps' | 'projects' | 'journal' | null, names: RuleNames): string {
  if (among === 'journal') return `only entries of the kinds ${quoted(only)}`
  if (among === 'projects') return names.projects ? `only in the projects ${quoted(only)}` : `only in ${chosen(only.length, 'project')}`
  const shown = only.flatMap((id) => names.apps?.get(id) ?? [])
  if (shown.length === 0) return `only in ${chosen(only.length, 'app')}`
  const more = only.length - shown.length
  return `only in the apps ${quoted(shown)}${more > 0 ? ` and ${more} more` : ''}`
}

function conditionWords(condition: HabitCondition, weekly: boolean, names: RuleNames): string {
  const of = sourceOf(condition.of)
  const isSo = weekly ? undefined : IS_SO[condition.of as HabitSourceName]
  if (isSo) return isSo
  return [
    COUNTED[condition.of as HabitSourceName] ?? condition.of,
    condition.from !== undefined && condition.to !== undefined ? `between ${hour(condition.from)} and ${hour(condition.to)}${overMidnight(condition) ? ' over midnight, counted on the day it ends in' : ''}` : null,
    condition.near !== undefined && condition.within !== undefined ? `in the ${condition.within} minutes ${condition.near === 'bedtime' ? 'before falling asleep' : 'after waking up'}` : null,
    condition.only !== undefined ? onlyWords(condition.only, of?.only ?? null, names) : null,
    condition.most !== undefined ? `at most ${condition.most}` : condition.least !== undefined ? `at least ${condition.least}` : null
  ]
    .filter((part) => part !== null)
    .join(', ')
}

/**
 * What keeps a habit by itself, in a sentence; null for a habit ticked by hand. A habit with an
 * amount is counted by one condition and its target is the threshold: at most for a limit, at
 * least for the others.
 */
export function ruleWords({ kind, target, rule }: Pick<Habit, 'kind' | 'target' | 'rule'>, names: RuleNames): string | null {
  if (rule === null) return null
  const threshold = kind === 'boolean' || target === null ? {} : kind === 'limit' ? { most: target } : { least: target }
  const conditions = rule.all.map((condition) => conditionWords({ ...condition, ...threshold }, rule.weekly, names))
  return `${rule.weekly ? 'From Monday to Sunday together' : 'On a day'}: ${conditions.join('; and ')}.`
}

/** The ids of the apps the rules of some habits name. */
export const appsNamed = (habits: readonly Pick<Habit, 'rule'>[]): string[] => [
  ...new Set(habits.flatMap(({ rule }) => rule?.all.flatMap((condition) => (sourceOf(condition.of)?.only === 'apps' ? (condition.only ?? []) : [])) ?? []))
]
