import { AIM_RULES, HABIT_SOURCES, type HabitCondition, type HabitKind, type HabitRule, type HabitSource, type HabitSourceName, type HabitTry, MAX_RULE_CONDITIONS, NEAR, NEAR_WITHIN, type RuleProblem, isKept, mostOf, normalRule, sourceOf } from '@baseline/shared'
import { formatDecimal, parseDecimal } from './numbers'

/**
 * The rule of a habit as its form holds it, and the way from there to the rule that is saved and
 * back. The form offers only what the table of sources allows (HABIT_SOURCES), so the one thing a
 * person can get wrong here is a number. The phone has the same in Dart.
 */

/** When a condition counts: all day, between two hours, or next to sleep. */
export type RuleWhen = 'day' | 'hours' | 'bedtime' | 'waking'
export type RuleLimit = 'least' | 'most'

/** One condition in the form. Every field has a value; the source says which of them count. */
export interface ConditionDraft {
  of: HabitSourceName
  limit: RuleLimit
  /** The number as it is typed. */
  amount: string
  when: RuleWhen
  from: number
  to: number
  within: number
  only: string[]
}

/** The rule in the form. `on` false: the habit is ticked by hand, and the rest waits unused. */
export interface RuleDraft {
  on: boolean
  weekly: boolean
  all: ConditionDraft[]
}

/** What is wrong in the form: the name of the field it is said at, and the key of the words with what goes into them. */
export interface FieldProblem {
  name: string
  key: string
  named?: Record<string, string>
}

/** The hours a window begins with: a morning. They are there to be changed. */
const FIRST_HOURS = { from: 6, to: 12 }

/** A number a rule keeps, as text for its field: nothing of it is lost on the way back. */
const numberText = (value: number): string => formatDecimal(value, 6)

export const RULE_SOURCES = Object.keys(HABIT_SOURCES) as HabitSourceName[]

/** The name of the field that holds the number of a condition. */
export const amountField = (index: number): string => `rule.all.${index}.amount`

/** The sources a habit of a kind can be counted by, in the order of the form. */
export function sourcesFor(kind: HabitKind, weekly: boolean): HabitSourceName[] {
  return RULE_SOURCES.filter((name) => {
    const of = HABIT_SOURCES[name]
    if (weekly && !of.weekly) return false
    // A limit is kept by staying under it, which is asked of few things.
    if (kind === 'limit') return of.most
    // A time to reach is counted in time.
    if (kind === 'duration') return of.unit === 'minutes' || of.unit === 'hours'
    // What is so or is not on a day is no amount of one day. Over a week it is a number of days.
    return kind === 'boolean' || of.unit !== 'yes' || weekly
  })
}

/** When a condition of a source can count. Next to sleep is a matter of one day. */
export const whensFor = (of: HabitSource, weekly: boolean): RuleWhen[] => ['day', ...(of.window ? (['hours'] as const) : []), ...(of.near && !weekly ? NEAR : [])]

export const limitsFor = (of: HabitSource): RuleLimit[] => (of.most ? ['least', 'most'] : ['least'])

/** Whether these conditions can be about the sum of a week: each of a source that adds up, and none next to sleep. */
export const canBeWeekly = (all: readonly ConditionDraft[]): boolean => all.every(condition => HABIT_SOURCES[condition.of].weekly && condition.when !== 'bedtime' && condition.when !== 'waking')

/** A condition of a source as the form first shows it. */
export function newCondition(of: HabitSourceName, weekly: boolean): ConditionDraft {
  const source = HABIT_SOURCES[of]
  // A source without a number is so or is not on a day. Over a week it is a number of days, which begins where the aim of days with meals does.
  const start = source.amount?.start ?? (weekly ? (AIM_RULES.food_days.amount?.start ?? 1) : 1)
  // Of the phone people ask less; of everything else, more.
  return { of, limit: source.part === 'screen' ? 'most' : 'least', amount: numberText(start), when: 'day', ...FIRST_HOURS, within: NEAR_WITHIN.start, only: [] }
}

/** A condition moved to another source: it begins again, and keeps its hours where the new source has them too. */
export function withSource(condition: ConditionDraft, of: HabitSourceName, weekly: boolean): ConditionDraft {
  const fresh = newCondition(of, weekly)
  return { ...fresh, when: whensFor(HABIT_SOURCES[of], weekly).includes(condition.when) ? condition.when : 'day', from: condition.from, to: condition.to, within: condition.within }
}

/** The draft with nothing in it that the kind of the habit, or the week, does not go with. A habit with an amount is counted by one condition. */
export function fittedDraft(draft: RuleDraft, kind: HabitKind): RuleDraft {
  const offered = sourcesFor(kind, draft.weekly)
  const all = (kind === 'boolean' ? draft.all : draft.all.slice(0, 1)).map((condition) => {
    const moved = offered.includes(condition.of) ? condition : withSource(condition, offered[0]!, draft.weekly)
    const of = HABIT_SOURCES[moved.of]
    return { ...moved, limit: limitsFor(of).includes(moved.limit) ? moved.limit : 'least', when: whensFor(of, draft.weekly).includes(moved.when) ? moved.when : 'day' }
  })
  return { ...draft, all }
}

function conditionDraft(condition: HabitCondition, weekly: boolean): ConditionDraft {
  const fresh = newCondition(condition.of as HabitSourceName, weekly)
  const amount = condition.most ?? condition.least
  return {
    ...fresh,
    limit: condition.most !== undefined ? 'most' : condition.least !== undefined ? 'least' : fresh.limit,
    amount: amount === undefined ? fresh.amount : numberText(amount),
    when: condition.near !== undefined ? (condition.near as RuleWhen) : condition.from !== undefined ? 'hours' : 'day',
    from: condition.from ?? fresh.from,
    to: condition.to ?? fresh.to,
    within: condition.within ?? fresh.within,
    only: [...(condition.only ?? [])]
  }
}

/**
 * The form of a rule that this version of the app can read (readsRule). Without a rule the habit
 * is ticked by hand, and a first condition waits for the moment that changes.
 */
export function draftOf(rule: HabitRule | null, kind: HabitKind): RuleDraft {
  if (rule === null) return { on: false, weekly: false, all: [newCondition(sourcesFor(kind, false)[0]!, false)] }
  return { on: true, weekly: rule.weekly, all: rule.all.map(condition => conditionDraft(condition, rule.weekly)) }
}

/**
 * The rule the form stands for, written the way a saved one is, and the numbers in it that are no
 * numbers. A yes/no habit says how much in each condition; a habit with an amount has one
 * condition without it, because its target is the threshold.
 */
export function readDraft(draft: RuleDraft, kind: HabitKind): { rule: HabitRule | null, problems: FieldProblem[] } {
  if (!draft.on) return { rule: null, problems: [] }
  const problems: FieldProblem[] = []
  const all = (kind === 'boolean' ? draft.all.slice(0, MAX_RULE_CONDITIONS) : draft.all.slice(0, 1)).map((from, index) => {
    const of = HABIT_SOURCES[from.of]
    const condition: HabitCondition = { of: from.of }
    if (from.when === 'hours') Object.assign(condition, { from: from.from, to: from.to })
    // Next to sleep the phone is counted as a whole, not app by app.
    if (from.when === 'bedtime' || from.when === 'waking') Object.assign(condition, { near: from.when, within: from.within })
    else if (of.only !== null && from.only.length > 0) condition.only = from.only
    if (kind === 'boolean') {
      // What is so or is not on a day is asked for once.
      const amount = of.unit === 'yes' && !draft.weekly ? 1 : parseDecimal(from.amount)
      if (amount === null || Number.isNaN(amount)) problems.push({ name: amountField(index), key: 'habits.rule.problems.number' })
      else condition[from.limit] = amount
    }
    return condition
  })
  return { rule: normalRule({ weekly: draft.weekly, all }), problems }
}

/**
 * Where the form says what `ruleProblem` found, and in which words. A number too big or too small
 * is said at its field. Anything else the form never offers, so it gets one sentence under the rule.
 */
export function fieldProblem(problem: RuleProblem, rule: HabitRule): FieldProblem {
  const [, , index, field] = problem.path.split('.')
  const of = sourceOf(rule.all[Number(index)]?.of ?? '')
  if (of === null || (field !== 'least' && field !== 'most')) return { name: 'rule', key: 'habits.rule.problems.other' }
  return { name: amountField(Number(index)), key: of.unit === 'yes' ? 'habits.rule.problems.days' : `habits.rule.problems.${field}`, named: { max: formatDecimal(mostOf(of, rule.weekly)) } }
}

/** A day of the preview as it is drawn. */
export interface TryBar {
  date: string
  /** Every condition had something to go by. */
  known: boolean
  kept: boolean
  /** How high the bar stands, from 0 to 1. */
  share: number
}

/** With several conditions a day has no one number: kept, its bar goes to the top, and otherwise this high. */
const NOT_KEPT_SHARE = 0.4

/**
 * The days a rule was tried on, as bars, and how high the line of what is asked lies among them.
 * `asked` is the threshold of a rule with one condition, which always fits under the top; null
 * with several conditions, or when there is no number to draw a line at.
 */
export function tryChart(days: HabitTry['days'], asked: number | null): { bars: TryBar[], line: number | null } {
  const top = Math.max(asked ?? 0, ...days.map(day => day.value ?? 0))
  const bars = days.map((day) => {
    const kept = isKept(day.status ?? undefined)
    const share = day.value !== null ? (top > 0 ? day.value / top : 0) : day.known ? (kept ? 1 : NOT_KEPT_SHARE) : 0
    return { date: day.date, known: day.known, kept, share }
  })
  return { bars, line: asked === null || top <= 0 ? null : asked / top }
}
