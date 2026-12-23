import { describe, expect, it } from 'vitest'
import { EXERCISE_GUIDES } from '../src/content/exercise-guides'
import { GUIDES_IN_WORDS } from '../src/content/exercise-guides-more'

describe('guides of exercises in words', () => {
  it('are served as they are written, so no exercise has a guide in both files', () => {
    expect(Object.keys(GUIDES_IN_WORDS).length).toBeGreaterThan(100)
    for (const [key, steps] of Object.entries(GUIDES_IN_WORDS)) expect(EXERCISE_GUIDES[key], key).toEqual({ pictures: [], steps: { pl: steps } })
  })

  it('say what to do, not what it gives', () => {
    // The words a promise of results is made of. A guide names the muscle to feel, never what the exercise does for it.
    const promise = /\b(buduj|wzmacnia|wzmocni|spala|odchudza|wyszczupla|leczy|zapobiega|rehabilit|najlepsze ćwiczenie)/i
    for (const [key, guide] of Object.entries(EXERCISE_GUIDES)) for (const step of guide.steps.pl) expect(step, key).not.toMatch(promise)
  })

  it('give no sets, reps or kilograms', () => {
    const dose = /\d+\s*(powt|seri|kg\b|kilogram)/i
    for (const [key, guide] of Object.entries(EXERCISE_GUIDES)) for (const step of guide.steps.pl) expect(step, key).not.toMatch(dose)
  })
})
