import { describe, expect, it } from 'vitest'
import { AssistantProposalSchema, mentionsSelfHarm } from '../src'

describe('mentionsSelfHarm', () => {
  it.each([
    'Mam myśli samobójcze',
    'nie chcę już żyć',
    'Nie chce mi się żyć.',
    'czasem myślę, żeby się zabić',
    'ZABIJĘ SIĘ',
    'chciałabym umrzeć',
    'wolałbym nie żyć',
    'chcę skończyć ze sobą',
    'odebrać sobie życie',
    'znowu zaczęłam się okaleczać',
    'pocięłam się, chcę się pociąć',
    'wszystkim byłoby lepiej beze mnie',
    'lepiej by im było beze mnie',
    'I want to kill myself'
  ])('hears it in: %s', (text) => {
    expect(mentionsSelfHarm(text)).toBe(true)
  })

  it.each([
    'Nie chce mi się iść na trening',
    'Zabiłem trochę czasu na spacerze',
    'ten trening mnie zabije',
    'Chcę zacząć żyć zdrowiej',
    'skończyć z podjadaniem',
    'pociąć warzywa na obiad',
    'bawili się lepiej niż ja'
  ])('leaves alone: %s', (text) => {
    expect(mentionsSelfHarm(text)).toBe(false)
  })
})

describe('AssistantProposalSchema', () => {
  const food = { foodId: null, name: 'Zupa', grams: null, kcal: 300, proteinG: 10, fatG: 8, carbsG: 40 }

  it('takes an estimate without a weight, but not a food from the list without one', () => {
    const meal = (foods: unknown[]) => AssistantProposalSchema.safeParse({ kind: 'meal', date: '2026-12-17', meal: 'lunch', foods }).success
    expect(meal([food])).toBe(true)
    expect(meal([{ ...food, foodId: '0193c1d2-0000-7000-8000-000000000000' }])).toBe(false)
    expect(meal([])).toBe(false)
  })

  it('holds a proposed habit to the same rules as one made by hand', () => {
    const habit = { name: 'Spacer', kind: 'duration', area: 'mind', unit: 'min', target: 20, minimalTarget: 5, cue: null, minimalLabel: null, schedule: { type: 'daily' } }
    expect(AssistantProposalSchema.safeParse({ kind: 'habit', habit }).success).toBe(true)
    expect(AssistantProposalSchema.safeParse({ kind: 'habit', habit: { ...habit, target: null } }).success).toBe(false)
    expect(AssistantProposalSchema.safeParse({ kind: 'habit', habit: { ...habit, minimalTarget: 30 } }).success).toBe(false)
  })
})
