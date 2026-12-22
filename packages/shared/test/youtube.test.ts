import { describe, expect, it } from 'vitest'
import { ExerciseInputSchema, youtubeLink } from '../src'

const FILM = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'

describe('a link to a film on YouTube', () => {
  it('is kept in one form, whatever people paste', () => {
    for (const pasted of [FILM, 'http://youtube.com/watch?v=dQw4w9WgXcQ', '  youtu.be/dQw4w9WgXcQ?si=abc123 ', 'https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ&list=PL1', 'https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share', 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'https://youtube.com/live/dQw4w9WgXcQ']) {
      expect(youtubeLink(pasted), pasted).toBe(FILM)
    }
  })

  it('keeps the moment it starts at', () => {
    expect(youtubeLink('https://youtu.be/dQw4w9WgXcQ?t=95')).toBe(`${FILM}&t=95s`)
    expect(youtubeLink(`${FILM}&t=1m35s`)).toBe(`${FILM}&t=95s`)
    expect(youtubeLink('https://www.youtube.com/embed/dQw4w9WgXcQ?start=95')).toBe(`${FILM}&t=95s`)
    expect(youtubeLink(`${FILM}&t=soon`)).toBe(FILM)
    expect(youtubeLink(`${FILM}&t=95s`)).toBe(`${FILM}&t=95s`)
  })

  it('is nothing else: not another site, a channel, a search, or a script', () => {
    for (const other of ['', 'przysiad', 'https://vimeo.com/76979871', 'https://www.youtube.com/@kanal', 'https://www.youtube.com/results?search_query=przysiad', 'https://youtube.com.example.org/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://www.youtube.com/watch?v=short', 'https://youtu.be/']) {
      expect(youtubeLink(other), other).toBeNull()
    }
  })

  it('is the only film an exercise may have', () => {
    const exercise = { name: 'Wyciskanie', equipment: 'machine', tracking: 'weight_reps', primaryMuscles: ['chest'], secondaryMuscles: [] }
    expect(ExerciseInputSchema.safeParse(exercise).success).toBe(true)
    expect(ExerciseInputSchema.safeParse({ ...exercise, filmUrl: FILM }).success).toBe(true)
    // An app has to send it in the form it is kept in.
    for (const filmUrl of ['https://youtu.be/dQw4w9WgXcQ', 'https://example.org/film', 'javascript:alert(1)']) expect(ExerciseInputSchema.safeParse({ ...exercise, filmUrl }).success, filmUrl).toBe(false)
  })
})
