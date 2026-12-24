import { type Habit, type HabitCondition, type HabitCounted, type HabitSource, type HabitTry, NEAR, type RuleUnit, type TodayHabit, findJournalTemplate, isAtMost, overMidnight, sourceOf } from '@baseline/shared'
import { formatDecimal } from './numbers'
import { formatMinutes } from './plan'

/**
 * A rule of a habit, and what it counted, in words. Nothing here is Polish: every function gives
 * back the key of a text in pl.json with what goes into it, and the screen asks `t()`. The phone
 * has the same in Dart and has to come to the same keys.
 */

/** A text of pl.json: its key, what goes into it (other such texts among it), and the number that picks its form. */
export interface Words {
  key: string
  named?: Record<string, string | Words>
  count?: number
}

type Translate = (key: string, named?: Record<string, unknown>, plural?: number) => string

/** The words as a sentence: what goes into a text is said first. */
export function wordsText(words: Words, t: Translate): string {
  const named = Object.fromEntries(Object.entries(words.named ?? {}).map(([name, value]) => [name, typeof value === 'string' ? value : wordsText(value, t)]))
  return words.count === undefined ? t(words.key, named) : t(words.key, named, words.count)
}

/** The habit as far as its rule needs it: an amount has its threshold in the target. */
type Ruled = Pick<Habit, 'kind' | 'target' | 'rule'>

/** The names of apps by their ids. An app nobody has named here is said by its id. */
type AppNames = Readonly<Record<string, string>>

/** As many names are said in full; the rest is counted. */
const NAMES_SAID = 3

const hourText = (hour: number): string => `${hour}:00`

/** Minutes as `45 min`, `1 h`, `1 h 30 min`. A fraction of a minute, which only a threshold can have, is said as it is. */
const minutesText = (minutes: number): string => (Number.isInteger(minutes) ? formatMinutes(minutes) : `${formatDecimal(minutes)} min`)

/** A number in the unit of its source, as it is written next to another: `2 h`, `7 h 30 min`, `100 g`, `8000`. */
export function ruleAmountText(unit: RuleUnit, value: number): string {
  if (unit === 'minutes') return minutesText(value)
  if (unit === 'hours') return minutesText(Math.round(value * 60))
  if (unit === 'grams') return `${formatDecimal(value)} g`
  return formatDecimal(value)
}

/**
 * An end of the range the number of a day mostly lay in. It falls between the numbers of two days,
 * so it is said as roughly as a day is counted: whole, and sleep to the minute.
 */
export const ruleUsualText = (unit: RuleUnit, value: number): string => ruleAmountText(unit, unit === 'hours' ? value : Math.round(value))

/**
 * What a source is counted in, as the end of a key under habits.rule.units. A thing counted in
 * times has its own name there ("treningi"), and what is so or is not on a day adds up to days.
 */
export const ruleUnitOf = (name: string, of: HabitSource): string => (of.unit === 'times' ? name : of.unit === 'yes' ? 'days' : of.unit)

/** How much a condition asks for: its own threshold, or for a habit with an amount the target of the habit. */
function askedOf(habit: Ruled, condition: HabitCondition): { limit: 'least' | 'most', amount: number } | null {
  if (habit.kind === 'boolean') {
    if (condition.most !== undefined) return { limit: 'most', amount: condition.most }
    return condition.least === undefined ? null : { limit: 'least', amount: condition.least }
  }
  return habit.target === null ? null : { limit: habit.kind === 'limit' ? 'most' : 'least', amount: habit.target }
}

/** A condition this version of the app can read: a source it knows, next to sleep on a side it knows. */
const isKnown = (condition: HabitCondition): boolean => sourceOf(condition.of) !== null && (condition.near === undefined || (NEAR as readonly string[]).includes(condition.near))

/** Whether this version of the app can read every condition of a rule. One it cannot read is shown as it is and never changed here. */
export const readsRule = (rule: { all: readonly HabitCondition[] }): boolean => rule.all.every(isKnown)

/** What is counted, with the apps, projects or kinds of entries it is narrowed to. */
function subjectOf(condition: HabitCondition, of: HabitSource, apps: AppNames): Words {
  const what: Words = { key: `habits.rule.subjects.${condition.of}` }
  if (condition.only === undefined || condition.only.length === 0) return what
  const all = condition.only.map(id => (of.only === 'journal' ? (findJournalTemplate(id)?.name.pl ?? id) : of.only === 'apps' ? (apps[id] ?? id) : id))
  const said = all.slice(0, NAMES_SAID).join(', ')
  const more = all.length - NAMES_SAID
  return { key: 'habits.rule.words.only', named: { what, names: more > 0 ? { key: 'habits.rule.words.andMore', named: { names: said, n: String(more) } } : said } }
}

/** When it is counted. null: a night, which is one a day anyway. */
function whenOf(condition: HabitCondition, of: HabitSource, weekly: boolean): Words | null {
  if (condition.near !== undefined && condition.within !== undefined) {
    const side = condition.near === 'waking' ? 'waking' : 'bedtime'
    return condition.within === 60 ? { key: `habits.rule.when.${side}Hour` } : { key: `habits.rule.when.${side}`, named: { time: minutesText(condition.within) } }
  }
  if (condition.from !== undefined && condition.to !== undefined) return { key: weekly ? 'habits.rule.when.hoursWeek' : 'habits.rule.when.hours', named: { from: hourText(condition.from), to: hourText(condition.to) } }
  if (weekly) return { key: 'habits.rule.when.week' }
  return of.part === 'sleep' ? null : { key: 'habits.rule.when.day' }
}

/** A number with the thing it counts, where that reads better than a bare number: "3 treningi", "1 wpis", "5 dni". */
function amountOf(name: string, of: HabitSource, value: number): string | Words {
  if (of.unit !== 'times' && of.unit !== 'yes') return ruleAmountText(of.unit, value)
  return { key: `habits.rule.amounts.${ruleUnitOf(name, of)}`, named: { n: formatDecimal(value) }, count: value }
}

function conditionWords(habit: Ruled, condition: HabitCondition, weekly: boolean, apps: AppNames): Words {
  const of = sourceOf(condition.of)
  if (of === null || !isKnown(condition)) return { key: 'habits.rule.words.unknown' }
  const what = subjectOf(condition, of, apps)
  // What is so or is not on a day has no number to say.
  if (of.unit === 'yes' && !weekly) return what
  const asked = askedOf(habit, condition)
  if (asked === null) {
    // An amount is asked up to its target, also before the target is typed. A yes/no condition without its number says only what it counts.
    return habit.kind === 'boolean' ? what : { key: 'habits.rule.words.toTarget', named: { what, limit: { key: `habits.rule.limits.${habit.kind === 'limit' ? 'most' : 'least'}` } } }
  }
  const amount = amountOf(condition.of, of, asked.amount)
  const when = whenOf(condition, of, weekly)
  // A number of workouts says by itself that it is the least: "3 treningi w tygodniu".
  if (condition.of === 'workouts' && asked.limit === 'least' && when !== null) return { key: 'habits.rule.words.count', named: { amount, when } }
  const limit: Words = { key: `habits.rule.limits.${asked.limit}` }
  return when === null ? { key: 'habits.rule.words.asked', named: { what, limit, amount } } : { key: 'habits.rule.words.askedWhen', named: { what, limit, amount, when } }
}

/**
 * The rule of a habit, a sentence for each condition: „Telefon: najwyżej 2 h dziennie”,
 * „Kodowanie: co najmniej 1 h między 6:00 a 12:00”, „3 treningi w tygodniu”. A condition of a later
 * version of the app is said to be one, and nothing more. No rule, no words.
 */
export function ruleWords(habit: Ruled, apps: AppNames = {}): Words[] {
  const { rule } = habit
  if (rule === null) return []
  return rule.all.map(condition => conditionWords(habit, condition, rule.weekly, apps))
}

/**
 * The one number a rule asks for, when it has one condition with a number: where the line of a
 * chart goes. null with several conditions, and for what is so or is not on a day.
 */
export function ruleThreshold(habit: Ruled): { limit: 'least' | 'most', amount: number, unit: RuleUnit } | null {
  const { rule } = habit
  const condition = rule?.all.length === 1 ? rule.all[0]! : null
  const of = condition === null ? null : sourceOf(condition.of)
  if (rule === null || condition === null || of === null || (of.unit === 'yes' && !rule.weekly)) return null
  const asked = askedOf(habit, condition)
  return asked === null ? null : { ...asked, unit: of.unit }
}

/**
 * What a condition has nothing to go by without, as the end of a key: its part of the app, or
 * more exactly where the part does not say it. Of a day that is still going the energy is not
 * said yet; of one that is over it is missing only without a target.
 */
function lackOf(condition: HabitCondition, of: HabitSource, past: boolean): string {
  if (condition.near !== undefined) return 'near'
  if (condition.of === 'focus_minutes') return 'focus'
  if (condition.of === 'energy_on_target') return past ? 'target' : 'energy'
  return of.part
}

/**
 * What the rule counted so far next to what it asks for, a line for each condition: „1 h 20 min z
 * najwyżej 2 h”, „2 z 3 w tym tygodniu”. With several conditions each line begins with what it
 * counts. Nothing recorded is said as that, never as a zero. A condition of a later version of
 * the app has no line. `past`: the day is not today, so "this week" would be wrong.
 */
export function countedWords(habit: Ruled, counted: Pick<HabitCounted, 'parts'> | null | undefined, past = false): Words[] {
  const { rule } = habit
  if (rule === null || !counted) return []
  const several = rule.all.length > 1
  return rule.all.flatMap((condition, index) => {
    const of = sourceOf(condition.of)
    const part = counted.parts[index]
    if (of === null || !isKnown(condition) || part === undefined) return []
    let line: Words
    if (part.value === null) {
      line = { key: `habits.rule.nothing.${lackOf(condition, of, past)}` }
    } else if (of.unit === 'yes' && !rule.weekly) {
      line = { key: part.value >= 1 ? 'habits.rule.counted.yes' : part.final ? 'habits.rule.counted.no' : 'habits.rule.counted.notYet' }
    } else {
      const asked = askedOf(habit, condition)
      if (asked === null) return []
      const amount = ruleAmountText(of.unit, asked.amount)
      // A bare number at the end says what it is a number of.
      const named = of.unit === 'steps' ? 'steps' : of.unit === 'yes' ? 'days' : null
      line = { key: `habits.rule.counted.${asked.limit}`, named: { value: ruleAmountText(of.unit, part.value), asked: named === null ? amount : { key: `habits.rule.counted.${named}`, named: { n: amount }, count: asked.amount } } }
      if (rule.weekly) line = { key: past ? 'habits.rule.counted.weekThen' : 'habits.rule.counted.week', named: { line } }
    }
    return [several ? { key: 'habits.rule.counted.named', named: { what: { key: `habits.rule.subjects.${condition.of}` }, line } } : line]
  })
}

/**
 * What the row of today says of a rule. The server keeps no count of a day on which no condition
 * had anything to go by, and then each condition says what it is missing: a row that said nothing
 * would look like a habit nobody counts.
 */
export function todayWords(habit: Ruled, counted: Pick<HabitCounted, 'parts'> | null): Words[] {
  if (habit.rule === null) return []
  return countedWords(habit, counted ?? { parts: habit.rule.all.map(() => ({ value: null, final: false })) })
}

/**
 * Whether the rule is still on its way to a verdict today: it has a number, the number can change,
 * and the day is neither kept nor past a limit. Only then do the row and the page say that the
 * count goes on.
 */
export function stillCounting(item: Pick<TodayHabit, 'counted' | 'log'>): boolean {
  const { counted, log } = item
  if (counted === null || counted.final || !counted.parts.some(part => part.value !== null)) return false
  return log === null || log.status === 'partial'
}

/**
 * What has to be recorded before a rule can be tried on days already lived, as the ends of keys
 * under habits.rule.preview.needs, each once: for the conditions that had nothing to go by on any
 * of the days.
 */
export function ruleNeeds(rule: { all: readonly HabitCondition[] }, days: HabitTry['days']): string[] {
  return [
    ...new Set(
      rule.all.flatMap((condition, index) => {
        const of = sourceOf(condition.of)
        if (of === null || !isKnown(condition) || days.some(day => (day.parts[index]?.value ?? null) !== null)) return []
        return [lackOf(condition, of, true)]
      })
    )
  ]
}

/** What has to be said next to a rule so that it is not misread, as the ends of keys under habits.rule.notes, in the order they are said. */
export function ruleNotes(habit: Pick<Habit, 'kind' | 'rule'>): ('weekly' | 'overMidnight' | 'bedtime' | 'atMost')[] {
  const { rule } = habit
  if (rule === null) return []
  return [
    ...(rule.weekly ? (['weekly'] as const) : []),
    ...(rule.all.some(overMidnight) ? (['overMidnight'] as const) : []),
    ...(rule.all.some(condition => condition.near === 'bedtime') ? (['bedtime'] as const) : []),
    ...(isAtMost(habit) ? (['atMost'] as const) : [])
  ]
}
