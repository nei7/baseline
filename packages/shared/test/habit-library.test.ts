import { describe, expect, it } from 'vitest'
import { HABIT_FORMATION_SOURCES, HABIT_LIBRARY, HABIT_LIBRARY_VERIFIED_ON, HABIT_TOPICS, findHabitTemplate } from '../src/content/habit-library'
import { isLocalDate } from '../src/dates'
import { AREAS } from '../src/domain/xp'
import { HabitInputSchema, habitTargetProblem } from '../src/schemas/habits'

describe('habit library', () => {
  it('has unique ids', () => {
    const ids = HABIT_LIBRARY.map((template) => template.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('makes a valid habit out of every entry', () => {
    for (const template of HABIT_LIBRARY) {
      const habit = {
        name: template.name.pl,
        kind: template.kind,
        area: template.area,
        unit: template.unit?.pl ?? null,
        target: template.target,
        minimalTarget: template.minimalTarget,
        cue: template.cueExample.pl,
        minimalLabel: template.minimalLabel.pl,
        schedule: template.schedule,
        auto: template.auto ?? null,
        templateId: template.id,
        effectiveFrom: '2026-12-16'
      }
      expect(habitTargetProblem(habit), template.id).toBeNull()
      expect(HabitInputSchema.safeParse(habit).success, template.id).toBe(true)
      expect(AREAS, template.id).toContain(template.area)
      expect(HABIT_TOPICS, template.id).toContain(template.topic)
      // An amount needs a unit; a yes/no habit has none.
      expect(template.unit === null, template.id).toBe(template.kind === 'boolean')
    }
  })

  it('has at least one entry in every topic shelf', () => {
    for (const topic of HABIT_TOPICS) {
      expect(HABIT_LIBRARY.some((template) => template.topic === topic), topic).toBe(true)
    }
  })

  it('says for every entry how to do it, why it is there, what the research does not show, and where to read it', () => {
    for (const template of HABIT_LIBRARY) {
      expect(template.how.pl.length, template.id).toBeGreaterThan(40)
      expect(template.why.pl.length, template.id).toBeGreaterThan(40)
      expect(template.caveat.pl.length, template.id).toBeGreaterThan(40)
      expect(['A', 'B', 'C'], template.id).toContain(template.evidence)
      expect(template.sources.length, template.id).toBeGreaterThan(0)
      for (const source of [...template.sources]) {
        expect(source.url, template.id).toMatch(/^https:\/\//)
        // Authors and a year, so the work can be found without the link.
        expect(source.citation, template.id).toMatch(/\(\d{4}\)/)
      }
    }
  })

  it('never promises an outcome', () => {
    const promises = /wylecz|gwarant|na pewno|zawsze pomaga|pozbędziesz/i
    for (const template of HABIT_LIBRARY) {
      expect(`${template.how.pl} ${template.why.pl} ${template.caveat.pl}`, template.id).not.toMatch(promises)
    }
  })

  it('records when its sources were checked', () => {
    expect(isLocalDate(HABIT_LIBRARY_VERIFIED_ON)).toBe(true)
    expect(HABIT_FORMATION_SOURCES.length).toBeGreaterThan(0)
  })

  it('finds an entry by id and nothing for an unknown one', () => {
    expect(findHabitTemplate('walk')?.name.pl).toBe('Spacer')
    expect(findHabitTemplate('nope')).toBeUndefined()
    expect(findHabitTemplate(null)).toBeUndefined()
  })
})
