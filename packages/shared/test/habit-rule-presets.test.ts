import { describe, expect, it } from 'vitest'
import { HABIT_RULE_PRESETS } from '../src/content/habit-rule-presets'
import { type RulePart, normalRule, sourceOf } from '../src/domain/habit-rules'
import { HabitInputSchema } from '../src/schemas/habits'

describe('the beginnings of rules', () => {
  it('have ids of their own and a name each', () => {
    const ids = HABIT_RULE_PRESETS.map((preset) => preset.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const preset of HABIT_RULE_PRESETS) expect(preset.name.pl.trim(), preset.id).not.toBe('')
  })

  it('each make a yes/no habit the server takes, with the week kept once a week', () => {
    for (const preset of HABIT_RULE_PRESETS) {
      const habit = {
        name: preset.name.pl,
        kind: 'boolean' as const,
        area: 'mind' as const,
        unit: null,
        target: null,
        minimalTarget: null,
        cue: null,
        minimalLabel: null,
        schedule: preset.rule.weekly ? { type: 'timesPerWeek' as const, times: 1 } : { type: 'daily' as const },
        templateId: null,
        rule: preset.rule,
        effectiveFrom: '2026-12-23'
      }
      const parsed = HabitInputSchema.safeParse(habit)
      expect(parsed.success ? [] : parsed.error.issues, preset.id).toEqual([])
    }
  })

  it('are written the way a saved rule is, so the form shows one as chosen when the rule is still it', () => {
    for (const preset of HABIT_RULE_PRESETS) expect(normalRule(preset.rule), preset.id).toEqual(preset.rule)
  })

  it('begin somewhere in every part of the app a rule can count', () => {
    const parts = new Set(HABIT_RULE_PRESETS.flatMap((preset) => preset.rule.all.map((condition) => sourceOf(condition.of)?.part)))
    expect([...parts].sort()).toEqual((['coding', 'food', 'journal', 'screen', 'sleep', 'steps', 'training'] satisfies RulePart[]).sort())
  })

  it('say what is counted and promise nothing', () => {
    const promises = /lepsz|zdrow|schud|wylecz|gwarant|pomaga|dzięki|więcej energii|skuteczn/i
    for (const preset of HABIT_RULE_PRESETS) expect(preset.name.pl, preset.id).not.toMatch(promises)
  })
})
