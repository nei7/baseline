import { describe, expect, it } from 'vitest'
import { JOURNAL_KINDS, JOURNAL_TEMPLATES, JournalEntryInputSchema, findJournalTemplate } from '../src'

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
