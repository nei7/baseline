import { describe, expect, it } from 'vitest'
import { HABIT_SOURCES, MAX_RULE_CONDITIONS, autoOfRule, isAtMost, looksBack, mostOf, normalRule, overMidnight, ruleOfAuto, ruleProblem, sameRule, sourceOf } from '../src/domain/habit-rules'
import { habitWaits } from '../src/domain/notices'
import { type HabitAuto, type HabitCondition, HabitInputSchema, type HabitKind, type HabitRule, type HabitSchedule } from '../src/schemas/habits'

const daily: HabitSchedule = { type: 'daily' }
const onceAWeek: HabitSchedule = { type: 'timesPerWeek', times: 1 }

const rule = (all: HabitCondition[], weekly = false): HabitRule => ({ weekly, all })

/** What is wrong with a rule of a habit of a kind, as the path of the problem; null when nothing is. */
const wrong = (kind: HabitKind, all: HabitCondition[], more: { weekly?: boolean, schedule?: HabitSchedule, minimalTarget?: number | null } = {}): string | null =>
  ruleProblem({ kind, rule: rule(all, more.weekly ?? false), schedule: more.schedule ?? (more.weekly ? onceAWeek : daily), minimalTarget: more.minimalTarget ?? null })?.path ?? null

describe('the sources of a rule', () => {
  it('have a number to ask for unless they are yes or no', () => {
    for (const [name, source] of Object.entries(HABIT_SOURCES)) {
      expect(source.amount === null, name).toBe(source.unit === 'yes')
      if (source.amount) {
        expect(source.amount.min, name).toBeLessThan(source.amount.max)
        expect(source.amount.start, name).toBeGreaterThanOrEqual(source.amount.min)
        expect(source.amount.start, name).toBeLessThanOrEqual(source.amount.max)
      }
    }
  })

  it('never ask for less food, and never grade the body', () => {
    // Energy is a source only as "within the target". At most is for the phone and for coding.
    expect(Object.keys(HABIT_SOURCES).filter((name) => HABIT_SOURCES[name as keyof typeof HABIT_SOURCES].most)).toEqual(['screen_minutes', 'unlocks', 'coding_minutes'])
    expect(Object.keys(HABIT_SOURCES).filter((name) => /kcal|energy|weight|score|recovery|stress/.test(name))).toEqual(['energy_on_target'])
    expect(HABIT_SOURCES.energy_on_target.unit).toBe('yes')
  })

  it('are found by name, and nothing else is', () => {
    expect(sourceOf('steps')).toBe(HABIT_SOURCES.steps)
    expect(sourceOf('toString')).toBeNull()
    expect(sourceOf('heart_rate')).toBeNull()
  })

  it('can ask for seven times as much over a week', () => {
    expect(mostOf(HABIT_SOURCES.screen_minutes, false)).toBe(1440)
    expect(mostOf(HABIT_SOURCES.screen_minutes, true)).toBe(1440 * 7)
    expect(mostOf(HABIT_SOURCES.food_logged, false)).toBe(1)
    expect(mostOf(HABIT_SOURCES.food_logged, true)).toBe(7)
  })
})

describe('ruleProblem', () => {
  it('lets a habit go without a rule', () => {
    expect(ruleProblem({ kind: 'boolean', rule: null, schedule: daily, minimalTarget: null })).toBeNull()
    expect(ruleProblem({ kind: 'limit', schedule: daily, minimalTarget: null })).toBeNull()
  })

  it('takes the rules the form can make', () => {
    expect(wrong('boolean', [{ of: 'workouts', least: 1 }])).toBeNull()
    expect(wrong('boolean', [{ of: 'screen_minutes', most: 120 }])).toBeNull()
    expect(wrong('boolean', [{ of: 'screen_minutes', from: 22, to: 6, most: 15 }])).toBeNull()
    expect(wrong('boolean', [{ of: 'screen_minutes', only: ['com.example.feed'], most: 30 }])).toBeNull()
    expect(wrong('boolean', [{ of: 'screen_minutes', near: 'bedtime', within: 60, most: 5 }])).toBeNull()
    expect(wrong('boolean', [{ of: 'coding_minutes', from: 6, to: 12, least: 60 }, { of: 'unlocks', from: 6, to: 12, most: 10 }])).toBeNull()
    expect(wrong('boolean', [{ of: 'journal', only: ['evening'], least: 1 }])).toBeNull()
    expect(wrong('boolean', [{ of: 'food_logged', least: 1 }])).toBeNull()
    expect(wrong('limit', [{ of: 'screen_minutes' }])).toBeNull()
    expect(wrong('duration', [{ of: 'focus_minutes' }])).toBeNull()
    expect(wrong('quantity', [{ of: 'steps', from: 6, to: 12 }])).toBeNull()
    expect(wrong('boolean', [{ of: 'workouts', least: 3 }], { weekly: true })).toBeNull()
    expect(wrong('boolean', [{ of: 'food_logged', least: 5 }], { weekly: true })).toBeNull()
    expect(wrong('quantity', [{ of: 'energy_on_target' }], { weekly: true })).toBeNull()
    expect(wrong('limit', [{ of: 'screen_minutes' }], { weekly: true })).toBeNull()
  })

  it('knows only the sources of the table', () => {
    expect(wrong('boolean', [{ of: 'heart_rate', least: 1 }])).toBe('rule.all.0.of')
    expect(wrong('boolean', [{ of: 'workouts', least: 1 }, { of: 'constructor', least: 1 }])).toBe('rule.all.1.of')
  })

  it('wants hours in pairs, different, and only where a source has hours', () => {
    expect(wrong('boolean', [{ of: 'steps', from: 6, least: 1000 }])).toBe('rule.all.0.from')
    expect(wrong('boolean', [{ of: 'steps', to: 6, least: 1000 }])).toBe('rule.all.0.from')
    expect(wrong('boolean', [{ of: 'steps', from: 6, to: 6, least: 1000 }])).toBe('rule.all.0.to')
    expect(wrong('boolean', [{ of: 'sleep_hours', from: 6, to: 12, least: 7 }])).toBe('rule.all.0.from')
    expect(wrong('boolean', [{ of: 'protein', from: 6, to: 12, least: 100 }])).toBe('rule.all.0.from')
  })

  it('lets `only` pick only what a source has, once each', () => {
    expect(wrong('boolean', [{ of: 'steps', only: ['a'], least: 1000 }])).toBe('rule.all.0.only')
    expect(wrong('boolean', [{ of: 'journal', only: ['a diary'], least: 1 }])).toBe('rule.all.0.only')
    expect(wrong('boolean', [{ of: 'coding_minutes', only: ['a', 'a'], least: 10 }])).toBe('rule.all.0.only')
  })

  it('counts next to sleep only the phone, one day at a time, without hours or apps', () => {
    expect(wrong('boolean', [{ of: 'coding_minutes', near: 'bedtime', within: 60, most: 5 }])).toBe('rule.all.0.near')
    expect(wrong('boolean', [{ of: 'screen_minutes', near: 'bedtime', most: 5 }])).toBe('rule.all.0.near')
    expect(wrong('boolean', [{ of: 'screen_minutes', within: 60, most: 5 }])).toBe('rule.all.0.near')
    expect(wrong('boolean', [{ of: 'screen_minutes', near: 'noon', within: 60, most: 5 }])).toBe('rule.all.0.near')
    expect(wrong('boolean', [{ of: 'screen_minutes', near: 'waking', within: 2, most: 5 }])).toBe('rule.all.0.within')
    expect(wrong('boolean', [{ of: 'screen_minutes', near: 'waking', within: 30, from: 6, to: 8, most: 5 }])).toBe('rule.all.0.near')
    expect(wrong('boolean', [{ of: 'screen_minutes', near: 'waking', within: 30, only: ['a'], most: 5 }])).toBe('rule.all.0.near')
    expect(wrong('boolean', [{ of: 'screen_minutes', near: 'waking', within: 30, most: 5 }], { weekly: true })).toBe('rule.all.0.near')
  })

  it('wants one threshold in each condition of a yes/no habit', () => {
    expect(wrong('boolean', [{ of: 'steps' }])).toBe('rule.all.0.least')
    expect(wrong('boolean', [{ of: 'screen_minutes', least: 10, most: 120 }])).toBe('rule.all.0.least')
    expect(wrong('boolean', [{ of: 'steps', least: 0 }])).toBe('rule.all.0.least')
    expect(wrong('boolean', [{ of: 'steps', least: 60_001 }])).toBe('rule.all.0.least')
    expect(wrong('boolean', [{ of: 'steps', least: 60_001 }], { weekly: true })).toBeNull()
    expect(wrong('boolean', [{ of: 'screen_minutes', most: 1441 }])).toBe('rule.all.0.most')
    expect(wrong('boolean', [{ of: 'food_logged', least: 2 }])).toBe('rule.all.0.least')
    expect(wrong('boolean', [{ of: 'food_logged', least: 2.5 }], { weekly: true })).toBe('rule.all.0.least')
  })

  it('asks for at most only where less is the point', () => {
    for (const of of ['workouts', 'workout_minutes', 'sleep_hours', 'journal', 'steps', 'focus_minutes', 'protein', 'energy_on_target', 'food_logged']) {
      expect(wrong('boolean', [{ of, most: 1 }]), of).toBe('rule.all.0.most')
    }
    expect(wrong('limit', [{ of: 'steps' }])).toBe('rule.all.0.of')
    expect(wrong('limit', [{ of: 'protein' }])).toBe('rule.all.0.of')
  })

  it('counts a habit with an amount by one condition, with the target as its threshold', () => {
    expect(wrong('quantity', [{ of: 'steps' }, { of: 'workouts' }])).toBe('rule.all')
    expect(wrong('quantity', [{ of: 'steps', least: 8000 }])).toBe('rule.all.0.least')
    expect(wrong('limit', [{ of: 'screen_minutes', most: 120 }])).toBe('rule.all.0.least')
    // Yes or no has nothing to count in one day.
    expect(wrong('quantity', [{ of: 'food_logged' }])).toBe('rule.all.0.of')
  })

  it('keeps a rule over a week once a week, of sources that add up, without a minimal target', () => {
    expect(wrong('boolean', [{ of: 'workouts', least: 3 }], { weekly: true, schedule: daily })).toBe('schedule')
    expect(wrong('boolean', [{ of: 'workouts', least: 3 }], { weekly: true, schedule: { type: 'timesPerWeek', times: 3 } })).toBe('schedule')
    expect(wrong('boolean', [{ of: 'sleep_hours', least: 49 }], { weekly: true })).toBe('rule.all.0.of')
    expect(wrong('quantity', [{ of: 'protein' }], { weekly: true })).toBe('rule.all.0.of')
    expect(wrong('duration', [{ of: 'coding_minutes' }], { weekly: true, minimalTarget: 60 })).toBe('minimalTarget')
  })

  it('is what the contract checks a habit with', () => {
    const habit = { name: 'Telefon', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: daily, templateId: null, effectiveFrom: '2026-12-23' }
    expect(HabitInputSchema.safeParse({ ...habit, rule: rule([{ of: 'screen_minutes', most: 120 }]) }).success).toBe(true)
    expect(HabitInputSchema.safeParse({ ...habit, rule: null }).success).toBe(true)
    expect(HabitInputSchema.safeParse(habit).success).toBe(true)
    const refused = HabitInputSchema.safeParse({ ...habit, rule: rule([{ of: 'steps', most: 100 }]) })
    expect(refused.success).toBe(false)
    expect(refused.error?.issues[0]?.path).toEqual(['rule', 'all', '0', 'most'])
    expect(HabitInputSchema.safeParse({ ...habit, rule: rule(Array.from({ length: MAX_RULE_CONDITIONS + 1 }, () => ({ of: 'workouts', least: 1 }))) }).success).toBe(false)
    expect(HabitInputSchema.safeParse({ ...habit, rule: rule([]) }).success).toBe(false)
  })

  it('leaves a habit sent without a rule, by an app from before rules, with `rule` not set', () => {
    const sent = HabitInputSchema.parse({ name: 'Sen', kind: 'boolean', area: 'mind', unit: null, target: null, minimalTarget: null, cue: null, minimalLabel: null, schedule: daily, templateId: null, auto: { type: 'sleep', hours: 7 }, effectiveFrom: '2026-12-23' })
    expect(sent.rule).toBeUndefined()
    expect(sent.auto).toEqual({ type: 'sleep', hours: 7 })
  })
})

describe('rules and what came before them', () => {
  const before: HabitAuto[] = [{ type: 'workout' }, { type: 'sleep', hours: 7.5 }, { type: 'journal', kind: null }, { type: 'journal', kind: 'three_good_things' }]

  it('says the three old ways as rules, and reads them back', () => {
    for (const auto of before) {
      const asRule = ruleOfAuto(auto)
      expect(asRule, auto.type).not.toBeNull()
      expect(ruleProblem({ kind: 'boolean', rule: asRule, schedule: daily, minimalTarget: null }), auto.type).toBeNull()
      expect(autoOfRule('boolean', asRule), auto.type).toEqual(auto)
    }
    expect(ruleOfAuto(null)).toBeNull()
    expect(autoOfRule('boolean', null)).toBeNull()
  })

  it('has no old way of saying anything more', () => {
    expect(autoOfRule('boolean', rule([{ of: 'workouts', least: 2 }]))).toBeNull()
    expect(autoOfRule('boolean', rule([{ of: 'workouts', from: 6, to: 9, least: 1 }]))).toBeNull()
    expect(autoOfRule('boolean', rule([{ of: 'workouts', least: 1 }], true))).toBeNull()
    expect(autoOfRule('boolean', rule([{ of: 'workouts', least: 1 }, { of: 'sleep_hours', least: 7 }]))).toBeNull()
    expect(autoOfRule('boolean', rule([{ of: 'journal', only: ['morning', 'evening'], least: 1 }]))).toBeNull()
    expect(autoOfRule('boolean', rule([{ of: 'journal', least: 2 }]))).toBeNull()
    expect(autoOfRule('boolean', rule([{ of: 'screen_minutes', most: 120 }]))).toBeNull()
    expect(autoOfRule('quantity', rule([{ of: 'workouts' }]))).toBeNull()
  })

  it('writes a rule one way, so that the same rule compares equal', () => {
    const a = rule([{ least: 1, only: ['evening', 'morning'], of: 'journal' }])
    const b = rule([{ of: 'journal', only: ['morning', 'evening', 'morning'], least: 1 }])
    expect(sameRule(a, b)).toBe(true)
    expect(JSON.stringify(normalRule(a))).toBe('{"weekly":false,"all":[{"of":"journal","only":["evening","morning"],"least":1}]}')
    expect(sameRule(a, rule([{ of: 'journal', least: 1 }]))).toBe(false)
    expect(sameRule(a, null)).toBe(false)
    expect(sameRule(null, undefined)).toBe(true)
    expect(sameRule(rule([{ of: 'workouts', least: 1 }]), rule([{ of: 'workouts', least: 1 }], true))).toBe(false)
  })
})

describe('at most', () => {
  it('is a limit with a rule, or a condition that says at most', () => {
    expect(isAtMost({ kind: 'limit', rule: rule([{ of: 'screen_minutes' }]) })).toBe(true)
    expect(isAtMost({ kind: 'boolean', rule: rule([{ of: 'coding_minutes', least: 60 }, { of: 'unlocks', most: 10 }]) })).toBe(true)
    expect(isAtMost({ kind: 'boolean', rule: rule([{ of: 'workouts', least: 1 }]) })).toBe(false)
    // A limit the person counts by hand is logged by hand.
    expect(isAtMost({ kind: 'limit', rule: null })).toBe(false)
    expect(isAtMost({ kind: 'limit' })).toBe(false)
  })

  it('never waits to be ticked off', () => {
    const item = (kind: HabitKind, habitRule: HabitRule | null) => ({
      due: true,
      log: null,
      stats: { consistency: null, kept: 0, expected: 0, streak: 0, streakUnit: 'days' as const, keptThisWeek: 0 },
      habit: { schedule: daily, archivedAt: null, kind, rule: habitRule }
    })
    expect(habitWaits(item('limit', rule([{ of: 'screen_minutes' }])))).toBe(false)
    expect(habitWaits(item('boolean', rule([{ of: 'screen_minutes', most: 120 }])))).toBe(false)
    expect(habitWaits(item('boolean', rule([{ of: 'steps', least: 8000 }])))).toBe(true)
    expect(habitWaits(item('limit', null))).toBe(true)
  })
})

describe('the day before', () => {
  it('matters to a window over midnight and to the evening before a night', () => {
    expect(overMidnight({ of: 'screen_minutes', from: 22, to: 6, most: 15 })).toBe(true)
    expect(overMidnight({ of: 'screen_minutes', from: 6, to: 22, most: 15 })).toBe(false)
    expect(overMidnight({ of: 'screen_minutes', most: 15 })).toBe(false)
    expect(looksBack(rule([{ of: 'steps', least: 1 }, { of: 'screen_minutes', from: 22, to: 6, most: 15 }]))).toBe(true)
    expect(looksBack(rule([{ of: 'screen_minutes', near: 'bedtime', within: 60, most: 5 }]))).toBe(true)
    expect(looksBack(rule([{ of: 'screen_minutes', near: 'waking', within: 30, most: 5 }]))).toBe(false)
    expect(looksBack(rule([{ of: 'screen_minutes', from: 6, to: 24, most: 5 }]))).toBe(false)
  })
})
