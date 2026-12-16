import { describe, expect, it } from 'vitest'
import {
  FREQUENCY_ANSWERS_PL,
  GAD7,
  JOURNAL_KINDS,
  JOURNAL_TEMPLATES,
  JournalEntryInputSchema,
  PHQ9,
  QUESTIONNAIRES,
  SAFETY_PLAN_CONTACT_SECTIONS,
  SAFETY_PLAN_LINE_SECTIONS,
  SAFETY_PLAN_ORDER,
  SafetyPlanInputSchema,
  answersFit,
  findJournalTemplate,
  isDue,
  nextDue,
  scoreAnswers,
  severityOf
} from '../src'

const all = (questionnaire: typeof PHQ9, answer: number) => questionnaire.items.map(() => answer)

describe('the questionnaires as published', () => {
  it('have the number of items their names say, and four answers', () => {
    expect(PHQ9.items).toHaveLength(9)
    expect(GAD7.items).toHaveLength(7)
    expect(FREQUENCY_ANSWERS_PL).toEqual(['Wcale nie dokuczały', 'Kilka dni', 'Więcej niż połowę dni', 'Niemal codziennie'])
    expect(PHQ9.maxScore).toBe(27)
    expect(GAD7.maxScore).toBe(21)
  })

  it('keep the official wording of the items that matter most', () => {
    // Checked against the "Polish for Poland" files of phqscreeners.com. Never reword these.
    expect(PHQ9.lead).toBe('Jak często w ciągu ostatnich 2 tygodni dokuczały Panu/Pani następujące problemy?')
    expect(PHQ9.items[0]).toBe('Niewielkie zainteresowanie lub odczuwanie przyjemności z wykonywania czynności')
    expect(PHQ9.items[8]).toBe('Myśli, że lepiej byłoby umrzeć, albo chęć zrobienia sobie jakiejś krzywdy')
    expect(PHQ9.selfHarmItem).toBe(8)
    expect(PHQ9.difficulty?.answers).toEqual(['W ogóle nie utrudniły', 'Trochę utrudniły', 'Bardzo utrudniły', 'Niezmiernie utrudniły'])
    expect(GAD7.lead).toBe('Jak często w ciągu ostatnich 2 tygodni dokuczały Panu(i) następujące problemy?')
    expect(GAD7.items[6]).toBe('Obawiał(a) się Pan(i), tak jakby miało się stać coś strasznego')
    expect(GAD7.selfHarmItem).toBeNull()
  })

  it('come with their sources', () => {
    for (const questionnaire of Object.values(QUESTIONNAIRES)) {
      expect(questionnaire.sources.length, questionnaire.id).toBeGreaterThanOrEqual(2)
      for (const source of questionnaire.sources) expect(source.url, questionnaire.id).toMatch(/^https:\/\/(doi\.org|www\.phqscreeners\.com)\//)
    }
  })
})

describe('scoring', () => {
  it.each([
    [0, 'minimal'],
    [4, 'minimal'],
    [5, 'mild'],
    [9, 'mild'],
    [10, 'moderate'],
    [14, 'moderate'],
    [15, 'moderately_severe'],
    [19, 'moderately_severe'],
    [20, 'severe'],
    [27, 'severe']
  ])('PHQ-9: a score of %s is %s', (score, severity) => {
    expect(severityOf(PHQ9, score)).toBe(severity)
  })

  it.each([
    [0, 'minimal'],
    [4, 'minimal'],
    [5, 'mild'],
    [9, 'mild'],
    [10, 'moderate'],
    [14, 'moderate'],
    [15, 'severe'],
    [21, 'severe']
  ])('GAD-7: a score of %s is %s', (score, severity) => {
    expect(severityOf(GAD7, score)).toBe(severity)
  })

  it('adds the answers up', () => {
    // The example of the authors' manual: three items at 1, two at 2 and three at 3 make 16.
    expect(scoreAnswers(PHQ9, [1, 1, 1, 2, 2, 3, 3, 3, 0])).toEqual({ score: 16, severity: 'moderately_severe', followUp: true, selfHarm: false })
    expect(scoreAnswers(PHQ9, all(PHQ9, 0))).toEqual({ score: 0, severity: 'minimal', followUp: false, selfHarm: false })
    expect(scoreAnswers(GAD7, all(GAD7, 3))).toEqual({ score: 21, severity: 'severe', followUp: true, selfHarm: false })
    expect(scoreAnswers(GAD7, [2, 2, 1, 1, 1, 1, 1])).toMatchObject({ score: 9, followUp: false })
    expect(scoreAnswers(GAD7, [2, 2, 2, 1, 1, 1, 1])).toMatchObject({ score: 10, followUp: true })
  })

  it('flags thoughts of death or self-harm whenever they are there, whatever the score', () => {
    const lowScore = [0, 0, 0, 0, 0, 0, 0, 0, 1]
    expect(scoreAnswers(PHQ9, lowScore)).toEqual({ score: 1, severity: 'minimal', followUp: false, selfHarm: true })
    expect(scoreAnswers(PHQ9, [3, 3, 3, 3, 3, 3, 3, 3, 0]).selfHarm).toBe(false)
  })

  it('refuses answers that do not fit the questionnaire', () => {
    expect(answersFit(PHQ9, all(PHQ9, 1))).toBe(true)
    expect(answersFit(PHQ9, all(GAD7, 1))).toBe(false)
    expect(answersFit(GAD7, [0, 1, 2, 3, 4, 0, 0])).toBe(false)
    expect(answersFit(GAD7, [0, 1, 2, 3, 1.5, 0, 0])).toBe(false)
    expect(() => scoreAnswers(GAD7, [1, 2])).toThrow(RangeError)
  })
})

describe('coming back to a questionnaire', () => {
  it('is worth it two weeks after the last time, and at once when there was no last time', () => {
    expect(nextDue(PHQ9, null)).toBeNull()
    expect(nextDue(PHQ9, '2026-12-01')).toBe('2026-12-15')
    expect(isDue(PHQ9, null, '2026-12-16')).toBe(true)
    expect(isDue(PHQ9, '2026-12-01', '2026-12-14')).toBe(false)
    expect(isDue(PHQ9, '2026-12-01', '2026-12-15')).toBe(true)
  })
})

describe('journal templates', () => {
  it('cover every kind of entry once, with questions under unique keys', () => {
    expect(JOURNAL_TEMPLATES.map((template) => template.kind)).toEqual([...JOURNAL_KINDS])
    for (const template of JOURNAL_TEMPLATES) {
      expect(template.name.pl, template.kind).not.toBe('')
      expect(template.lead.pl, template.kind).not.toBe('')
      const keys = template.prompts.map((prompt) => prompt.key)
      expect(new Set(keys).size, template.kind).toBe(keys.length)
      for (const prompt of template.prompts) expect(prompt.key, template.kind).toMatch(/^[a-z_]{1,40}$/)
    }
    expect(findJournalTemplate('free')?.prompts).toEqual([])
    expect(findJournalTemplate('three_good_things')?.prompts).toHaveLength(3)
    expect(findJournalTemplate('nope')).toBeUndefined()
  })

  it('make an entry out of free text, answers, or both, but not out of nothing', () => {
    const entry = { date: '2026-12-16', kind: 'three_good_things', title: null, body: '', answers: {} }
    expect(JournalEntryInputSchema.safeParse(entry).success).toBe(false)
    expect(JournalEntryInputSchema.safeParse({ ...entry, body: '   ', answers: { first: ' ' } }).success).toBe(false)
    expect(JournalEntryInputSchema.safeParse({ ...entry, answers: { first: 'Spacer z psem, bo wyszło słońce' } }).success).toBe(true)
    expect(JournalEntryInputSchema.safeParse({ ...entry, kind: 'free', body: 'Dziś było lepiej.' }).success).toBe(true)
    expect(JournalEntryInputSchema.safeParse({ ...entry, kind: 'diary', body: 'x' }).success).toBe(false)
  })
})

describe('the safety plan', () => {
  it('lists every section once, in the order it is read', () => {
    expect([...SAFETY_PLAN_LINE_SECTIONS, ...SAFETY_PLAN_CONTACT_SECTIONS].sort()).toEqual([...SAFETY_PLAN_ORDER].sort())
    expect(Object.keys(SafetyPlanInputSchema.shape).sort()).toEqual([...SAFETY_PLAN_ORDER].sort())
    // From what a person can do alone, through other people, to professionals.
    expect(SAFETY_PLAN_ORDER.indexOf('coping')).toBeLessThan(SAFETY_PLAN_ORDER.indexOf('supporters'))
    expect(SAFETY_PLAN_ORDER.indexOf('supporters')).toBeLessThan(SAFETY_PLAN_ORDER.indexOf('professionals'))
  })

  it('accepts an empty plan and a filled one, and trims what is typed', () => {
    const empty = { warningSigns: [], coping: [], distractions: [], supporters: [], professionals: [], safePlace: [], reasons: [] }
    expect(SafetyPlanInputSchema.safeParse(empty).success).toBe(true)
    const parsed = SafetyPlanInputSchema.parse({ ...empty, coping: ['  spacer wokół bloku '], supporters: [{ name: ' Ola ', phone: null }] })
    expect(parsed.coping).toEqual(['spacer wokół bloku'])
    expect(parsed.supporters).toEqual([{ name: 'Ola', phone: null }])
    expect(SafetyPlanInputSchema.safeParse({ ...empty, coping: [''] }).success).toBe(false)
  })
})
