import type { StepDay, Tracker, WorkoutExercise } from '@baseline/shared'
import { describe, expect, it } from 'vitest'
import { choicesFor, minuteText, namesOf, setMinutes, stepLines } from '../../app/utils/signals'

const tracker = (id: string, more: Partial<Tracker> = {}): Tracker =>
  ({ id, name: id.toUpperCase(), hasKey: false, nights: 0, lastNight: null, syncedAt: null, main: false, measures: [], mainFor: [], joinedTo: null, ...more })
const day = (date: string, sources: Record<string, number>): StepDay =>
  ({ date, total: 0, steps: [], trackers: [], sources: Object.entries(sources).map(([id, total]) => ({ tracker: id, total })) })

describe('a moment of the day', () => {
  it('is written as on a clock, up to the end of the day', () => {
    expect([0, 425, 1440].map(minuteText)).toEqual(['00:00', '07:05', '24:00'])
  })
})

describe('which tracker counts', () => {
  const strap = tracker('strap', { measures: ['sleep', 'steps', 'heart'], mainFor: ['sleep', 'heart'] })
  const phone = tracker('phone', { measures: ['steps'], mainFor: ['steps'] })
  const old = tracker('old', { measures: ['heart'], joinedTo: 'strap' })
  const keyed = tracker('keyed', { hasKey: true })
  const ids = (trackers: Tracker[]) => trackers.map(({ id }) => id)

  it('is chosen among those that measure the same', () => {
    const all = [strap, old, phone, keyed]
    // One with a key is there to send nights, also before the first of them.
    expect(ids(choicesFor(all, 'sleep'))).toEqual(['strap', 'keyed'])
    expect(ids(choicesFor(all, 'steps'))).toEqual(['strap', 'phone'])
    expect(ids(choicesFor(all, 'heart'))).toEqual(['strap'])
  })

  it('also counts for what one joined to it measured', () => {
    expect(ids(choicesFor([tracker('new', { measures: ['sleep'] }), { ...old, joinedTo: 'new' }], 'heart'))).toEqual(['new'])
  })

  it('is named once, in the order of the list', () => {
    expect(namesOf([strap, phone], ['phone', null, 'strap', 'phone'])).toEqual(['STRAP', 'PHONE'])
  })
})

describe('the steps of many days', () => {
  const strap = tracker('strap', { mainFor: ['steps'] })
  const phone = tracker('phone')
  const days = [day('2026-12-17', { phone: 4000 }), day('2026-12-18', { strap: 6000, phone: 4500 })]

  it('have a line for each tracker, and never their sum', () => {
    const lines = stepLines(days, [strap, phone])
    expect(lines.map(({ label, dashed, points }) => [label, dashed, points.map(({ value }) => value)])).toEqual([['STRAP', false, [6000]], ['PHONE', true, [4000, 4500]]])
  })

  it('have one line for trackers joined together, with the first of them on a day both counted', () => {
    const lines = stepLines(days, [strap, { ...phone, joinedTo: 'strap' }])
    expect(lines.map(({ points }) => points.map(({ value }) => value))).toEqual([[4000, 6000]])
  })
})

describe('the sets of a workout', () => {
  it('are told in minutes since it began, without those never done', () => {
    const set = (completedAt: string | null) => ({ completedAt })
    const exercises = [{ sets: [set('2026-12-18T10:12:30.000Z'), set(null)] }, { sets: [set('2026-12-18T10:05:00.000Z')] }] as unknown as WorkoutExercise[]
    expect(setMinutes(exercises, '2026-12-18T10:00:00.000Z')).toEqual([5, 12.5])
  })
})
