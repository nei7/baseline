/** The drawings the guides and the map of muscles name are files of the app, and the app carries no others. */
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { EXERCISE_GUIDES, MUSCLES, MUSCLE_PARTS, MUSCLE_SIDES, PART_SIDES, exerciseFilmSearch, exerciseGuide } from '@baseline/shared'
import { describe, expect, it } from 'vitest'

const guides = Object.entries(EXERCISE_GUIDES)

describe('the body', () => {
  it('has a drawing of every muscle from every side it is seen from, and no other', () => {
    const named = [...MUSCLES.flatMap(muscle => MUSCLE_SIDES[muscle].map(side => `${muscle}-${side}.webp`)), ...MUSCLE_PARTS.flatMap(part => PART_SIDES[part].map(side => `${part}-${side}.webp`)), 'body-front.webp', 'body-back.webp', 'LICENSE.txt']
    expect(readdirSync(resolve(import.meta.dirname, '../../public/muscles')).sort()).toEqual(named.sort())
    for (const muscle of MUSCLES) expect(MUSCLE_SIDES[muscle].length, muscle).toBeGreaterThan(0)
    for (const part of MUSCLE_PARTS) expect(PART_SIDES[part].length, part).toBeGreaterThan(0)
  })
})

describe('guides of exercises', () => {
  it('name exactly the drawings there are', () => {
    const named = new Set(guides.flatMap(([, guide]) => guide.pictures.map(name => `${name}.webp`)))
    expect(readdirSync(resolve(import.meta.dirname, '../../public/exercises')).sort()).toEqual([...named].sort())
  })

  it('have a few steps each, written as sentences', () => {
    for (const [key, guide] of guides) {
      expect(guide.steps.pl.length, key).toBeGreaterThanOrEqual(3)
      expect(new Set(guide.steps.pl).size, key).toBe(guide.steps.pl.length)
      for (const step of guide.steps.pl) expect(step, key).toMatch(/^[A-ZŁŚŻŹĆ].*\.$/)
    }
  })

  it('are found by the key of the catalogue only', () => {
    expect(exerciseGuide('Plank')?.pictures).toEqual(['plank-1'])
    expect(exerciseGuide('constructor')).toBeNull()
    expect(exerciseGuide(null)).toBeNull()
  })

  it('lead to a search for a film by the English name', () => {
    expect(exerciseFilmSearch('Clean & Jerk')).toBe('https://www.youtube.com/results?search_query=Clean%20%26%20Jerk%20exercise%20technique')
  })
})
