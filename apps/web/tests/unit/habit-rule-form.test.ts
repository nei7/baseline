import { HABIT_RULE_PRESETS, HABIT_SOURCES, type HabitKind, type HabitRule, type HabitSchedule, type HabitTry, normalRule, ruleOfAuto, ruleProblem } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { type ConditionDraft, RULE_SOURCES, amountField, canBeWeekly, draftOf, fieldProblem, fittedDraft, limitsFor, newCondition, readDraft, sourcesFor, tryChart, whensFor, withSource } from '~/utils/habit-rule-form'

const KINDS: HabitKind[] = ['boolean', 'quantity', 'duration', 'limit']
const DAILY: HabitSchedule = { type: 'daily' }
const ONCE: HabitSchedule = { type: 'timesPerWeek', times: 1 }

/** What the form would save for a draft, as the rules of a habit see it. */
const problemOf = (kind: HabitKind, rule: HabitRule) => ruleProblem({ kind, rule, schedule: rule.weekly ? ONCE : DAILY, minimalTarget: null })

describe('the sources the form offers', () => {
  it('are all of them for a yes/no habit, and for a week those that add up', () => {
    expect(sourcesFor('boolean', false)).toEqual(RULE_SOURCES)
    expect(sourcesFor('boolean', true)).toEqual(RULE_SOURCES.filter(name => name !== 'sleep_hours' && name !== 'protein'))
  })

  it('are those with a number of a day for an amount, with time for a time, and those asked "at most" for a limit', () => {
    expect(sourcesFor('quantity', false)).toEqual(RULE_SOURCES.filter(name => HABIT_SOURCES[name].unit !== 'yes'))
    expect(sourcesFor('quantity', true)).toContain('food_logged')
    expect(sourcesFor('duration', false)).toEqual(['workout_minutes', 'sleep_hours', 'screen_minutes', 'coding_minutes', 'focus_minutes'])
    expect(sourcesFor('limit', false)).toEqual(['screen_minutes', 'unlocks', 'coding_minutes'])
  })

  it('make a rule that can be saved, whichever is picked first', () => {
    for (const kind of KINDS) {
      for (const weekly of [false, true]) {
        for (const name of sourcesFor(kind, weekly)) {
          const { rule, problems } = readDraft({ on: true, weekly, all: [newCondition(name, weekly)] }, kind)
          expect(problems, `${kind} ${name}`).toEqual([])
          expect(problemOf(kind, rule!), `${kind} ${name} ${weekly}`).toBeNull()
        }
      }
    }
  })

  it('offer hours, sleep and "at most" only where the source has them', () => {
    expect(whensFor(HABIT_SOURCES.screen_minutes, false)).toEqual(['day', 'hours', 'bedtime', 'waking'])
    expect(whensFor(HABIT_SOURCES.screen_minutes, true)).toEqual(['day', 'hours'])
    expect(whensFor(HABIT_SOURCES.steps, false)).toEqual(['day', 'hours'])
    expect(whensFor(HABIT_SOURCES.sleep_hours, false)).toEqual(['day'])
    expect(limitsFor(HABIT_SOURCES.unlocks)).toEqual(['least', 'most'])
    expect(limitsFor(HABIT_SOURCES.steps)).toEqual(['least'])
  })

  it('every shape of a condition the form can make is one the rules allow', () => {
    for (const name of RULE_SOURCES) {
      const of = HABIT_SOURCES[name]
      for (const weekly of of.weekly ? [false, true] : [false]) {
        for (const when of whensFor(of, weekly)) {
          for (const limit of limitsFor(of)) {
            const condition: ConditionDraft = { ...newCondition(name, weekly), when, limit, from: 22, to: 6, only: of.only === 'journal' ? ['evening'] : ['one', 'two'] }
            const { rule } = readDraft({ on: true, weekly, all: [condition] }, 'boolean')
            expect(problemOf('boolean', rule!), `${name} ${when} ${limit} ${weekly}`).toBeNull()
          }
        }
      }
    }
  })
})

describe('a condition as the form first shows it', () => {
  it('begins with the number of its source, and asks less of the phone and more of everything else', () => {
    expect(newCondition('screen_minutes', false)).toEqual({ of: 'screen_minutes', limit: 'most', amount: '120', when: 'day', from: 6, to: 12, within: 60, only: [] })
    expect(newCondition('unlocks', false).limit).toBe('most')
    expect(newCondition('coding_minutes', false)).toMatchObject({ limit: 'least', amount: '120' })
    expect(newCondition('sleep_hours', false).amount).toBe('7')
  })

  it('begins with five days where it counts days of a week', () => {
    expect(newCondition('food_logged', true).amount).toBe('5')
    expect(newCondition('food_logged', false).amount).toBe('1')
  })

  it('moved to another source begins again, and keeps its hours where the new source has them', () => {
    const hours = { ...newCondition('screen_minutes', false), when: 'hours' as const, from: 20, to: 23, amount: '15', only: ['com.app'] }
    expect(withSource(hours, 'coding_minutes', false)).toEqual({ of: 'coding_minutes', limit: 'least', amount: '120', when: 'hours', from: 20, to: 23, within: 60, only: [] })
    expect(withSource(hours, 'sleep_hours', false).when).toBe('day')
    expect(withSource({ ...hours, when: 'bedtime' }, 'unlocks', false).when).toBe('day')
  })
})

describe('the form of a rule', () => {
  it('reads back every beginning of a rule as it was written', () => {
    for (const preset of HABIT_RULE_PRESETS) expect(readDraft(draftOf(preset.rule, 'boolean'), 'boolean'), preset.id).toEqual({ rule: normalRule(preset.rule), problems: [] })
  })

  it('reads back hours, a choice, a week, fractions and several conditions', () => {
    const rules: HabitRule[] = [
      { weekly: false, all: [{ of: 'screen_minutes', from: 22, to: 6, only: ['com.b', 'com.a'], most: 12.5 }] },
      { weekly: false, all: [{ of: 'screen_minutes', near: 'waking', within: 35, most: 0 }] },
      { weekly: true, all: [{ of: 'coding_minutes', only: ['baseline'], least: 600 }, { of: 'workouts', from: 5, to: 24, least: 3 }, { of: 'energy_on_target', least: 4 }] },
      { weekly: false, all: [{ of: 'sleep_hours', least: 7.25 }, { of: 'journal', only: ['evening', 'morning'], least: 1 }, { of: 'food_logged', least: 1 }] }
    ]
    for (const rule of rules) expect(readDraft(draftOf(rule, 'boolean'), 'boolean')).toEqual({ rule: normalRule(rule), problems: [] })
  })

  it('opens a habit from before rules with the rule its automatic keeping means', () => {
    expect(readDraft(draftOf(ruleOfAuto({ type: 'workout' }), 'boolean'), 'boolean').rule).toEqual({ weekly: false, all: [{ of: 'workouts', least: 1 }] })
    expect(readDraft(draftOf(ruleOfAuto({ type: 'sleep', hours: 7.5 }), 'boolean'), 'boolean').rule).toEqual({ weekly: false, all: [{ of: 'sleep_hours', least: 7.5 }] })
    expect(readDraft(draftOf(ruleOfAuto({ type: 'journal', kind: 'three_good_things' }), 'boolean'), 'boolean').rule).toEqual({ weekly: false, all: [{ of: 'journal', only: ['three_good_things'], least: 1 }] })
  })

  it('is no rule while the habit is ticked by hand, with a first condition waiting', () => {
    const draft = draftOf(null, 'boolean')
    expect(draft).toMatchObject({ on: false, weekly: false, all: [{ of: 'workouts' }] })
    expect(readDraft(draft, 'boolean')).toEqual({ rule: null, problems: [] })
    expect(draftOf(null, 'limit').all[0]!.of).toBe('screen_minutes')
  })

  it('has one condition without a threshold for a habit with an amount', () => {
    const draft = { on: true, weekly: false, all: [newCondition('screen_minutes', false), newCondition('unlocks', false)] }
    expect(readDraft(draft, 'limit')).toEqual({ rule: { weekly: false, all: [{ of: 'screen_minutes' }] }, problems: [] })
    expect(readDraft(draftOf({ weekly: true, all: [{ of: 'steps', from: 6, to: 22 }] }, 'quantity'), 'quantity').rule).toEqual({ weekly: true, all: [{ of: 'steps', from: 6, to: 22 }] })
  })

  it('reads a number typed with a comma, and says at its field when it is no number', () => {
    const typed = (amount: string) => readDraft({ on: true, weekly: false, all: [{ ...newCondition('sleep_hours', false), amount }] }, 'boolean')
    expect(typed('7,5').rule).toEqual({ weekly: false, all: [{ of: 'sleep_hours', least: 7.5 }] })
    expect(typed('dużo').problems).toEqual([{ name: 'rule.all.0.amount', key: 'habits.rule.problems.number' }])
    expect(typed('').problems).toEqual([{ name: 'rule.all.0.amount', key: 'habits.rule.problems.number' }])
  })

  it('leaves out what the chosen source and time do not go with', () => {
    const near = { ...newCondition('screen_minutes', false), when: 'bedtime' as const, only: ['com.app'], within: 45, amount: '10' }
    expect(readDraft({ on: true, weekly: false, all: [near] }, 'boolean').rule).toEqual({ weekly: false, all: [{ of: 'screen_minutes', near: 'bedtime', within: 45, most: 10 }] })
    const day = { ...newCondition('steps', false), only: ['left over'], from: 1, to: 2 }
    expect(readDraft({ on: true, weekly: false, all: [day] }, 'boolean').rule).toEqual({ weekly: false, all: [{ of: 'steps', least: 8000 }] })
  })
})

describe('a draft fitted to the kind of the habit', () => {
  it('keeps one condition for an amount and swaps a source the kind is not counted by', () => {
    const draft = { on: true, weekly: false, all: [newCondition('workouts', false), newCondition('steps', false)] }
    expect(fittedDraft(draft, 'boolean')).toEqual(draft)
    expect(fittedDraft(draft, 'limit').all.map(condition => condition.of)).toEqual(['screen_minutes'])
    expect(fittedDraft(draft, 'quantity').all.map(condition => condition.of)).toEqual(['workouts'])
  })

  it('takes back "at most" and hours that the source does not have', () => {
    const odd = { ...newCondition('steps', false), limit: 'most' as const, when: 'bedtime' as const }
    expect(fittedDraft({ on: true, weekly: false, all: [odd] }, 'boolean').all[0]).toMatchObject({ limit: 'least', when: 'day' })
  })

  it('can be about a week when every condition adds up and none is next to sleep', () => {
    expect(canBeWeekly([newCondition('workouts', false), newCondition('screen_minutes', false)])).toBe(true)
    expect(canBeWeekly([newCondition('workouts', false), newCondition('sleep_hours', false)])).toBe(false)
    expect(canBeWeekly([{ ...newCondition('screen_minutes', false), when: 'waking' }])).toBe(false)
  })
})

describe('what the rules refuse, said in the form', () => {
  const said = (kind: HabitKind, rule: HabitRule) => fieldProblem(problemOf(kind, rule)!, rule)

  it('is said at the number that is too big or too small, with the most it can be', () => {
    expect(said('boolean', { weekly: false, all: [{ of: 'workouts', least: 1 }, { of: 'screen_minutes', most: 2000 }] })).toEqual({ name: amountField(1), key: 'habits.rule.problems.most', named: { max: '1440' } })
    expect(said('boolean', { weekly: true, all: [{ of: 'screen_minutes', least: 20_000 }] })).toEqual({ name: 'rule.all.0.amount', key: 'habits.rule.problems.least', named: { max: '10080' } })
    expect(said('boolean', { weekly: false, all: [{ of: 'steps', least: 0 }] })).toEqual({ name: 'rule.all.0.amount', key: 'habits.rule.problems.least', named: { max: '60000' } })
  })

  it('asks for days where the source counts days', () => {
    expect(said('boolean', { weekly: true, all: [{ of: 'food_logged', least: 8 }] })).toEqual({ name: 'rule.all.0.amount', key: 'habits.rule.problems.days', named: { max: '7' } })
    expect(said('boolean', { weekly: true, all: [{ of: 'food_logged', least: 2.5 }] })).toEqual({ name: 'rule.all.0.amount', key: 'habits.rule.problems.days', named: { max: '7' } })
  })

  it('is one sentence under the rule for anything the form never offers', () => {
    expect(said('boolean', { weekly: true, all: [{ of: 'sleep_hours', least: 7 }] })).toEqual({ name: 'rule', key: 'habits.rule.problems.other' })
    expect(said('limit', { weekly: false, all: [{ of: 'steps' }] })).toEqual({ name: 'rule', key: 'habits.rule.problems.other' })
    expect(said('quantity', { weekly: false, all: [{ of: 'steps' }, { of: 'workouts' }] })).toEqual({ name: 'rule', key: 'habits.rule.problems.other' })
  })
})

describe('the days a rule was tried on, as bars', () => {
  const day = (value: number | null, status: HabitTry['days'][number]['status'], known = value !== null): HabitTry['days'][number] => ({ date: '2026-12-01', value, parts: [{ value, final: true }], status, known })

  it('stand as high as their number, under a top that has room for what is asked', () => {
    expect(tryChart([day(60, 'done'), day(180, 'missed'), day(0, 'done')], 120)).toEqual({
      bars: [
        { date: '2026-12-01', known: true, kept: true, share: 1 / 3 },
        { date: '2026-12-01', known: true, kept: false, share: 1 },
        { date: '2026-12-01', known: true, kept: true, share: 0 }
      ],
      line: 2 / 3
    })
    expect(tryChart([day(30, null)], 120)).toEqual({ bars: [{ date: '2026-12-01', known: true, kept: false, share: 0.25 }], line: 1 })
  })

  it('have no height on a day with nothing to go by', () => {
    expect(tryChart([day(null, null), day(45, 'done')], 30).bars.map(bar => [bar.known, bar.share])).toEqual([[false, 0], [true, 1]])
  })

  it('go to the top when kept and part of the way when not, where the conditions have no one number', () => {
    expect(tryChart([day(null, 'done', true), day(null, null, true), day(null, null, false)], null)).toEqual({
      bars: [
        { date: '2026-12-01', known: true, kept: true, share: 1 },
        { date: '2026-12-01', known: true, kept: false, share: 0.4 },
        { date: '2026-12-01', known: false, kept: false, share: 0 }
      ],
      line: null
    })
  })

  it('have no line without days or numbers', () => {
    expect(tryChart([], 0)).toEqual({ bars: [], line: null })
  })
})
