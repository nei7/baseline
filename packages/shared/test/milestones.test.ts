import { describe, expect, it } from 'vitest'
import { type LedgerEntry, achievementsOf, addDays, challengeProgress, challengesFor, dayStep, forecast, goalFraction, goalReached, lowestWeightFor, pacePerWeek, yearStart } from '../src'

const MONDAY = '2026-12-14'
const days = (type: string, from: string, count: number, step = 1): LedgerEntry[] => Array.from({ length: count }, (_, index) => ({ type, subject: `x${index}`, date: addDays(from, index * step) }))
const get = (entries: LedgerEntry[], key: string) => achievementsOf(entries).find((one) => one.key === key)!

describe('achievementsOf', () => {
  it('gives each tier the day its count was reached, whatever the order of the facts', () => {
    const workouts = get(days('workout_completed', '2026-10-01', 12).reverse(), 'workouts')
    expect(workouts).toMatchObject({ area: 'strength', value: 12 })
    expect(workouts.tiers.slice(0, 3)).toEqual([{ count: 1, reachedOn: '2026-10-01' }, { count: 10, reachedOn: '2026-10-10' }, { count: 50, reachedOn: null }])
  })

  it('counts days with anything in them once, and not the day of filling in the profile', () => {
    const entries = [{ type: 'profile_completed', subject: 'me', date: '2026-10-01' }, ...days('checkin_done', '2026-10-02', 3), ...days('task_done', '2026-10-02', 3)]
    expect(get(entries, 'active_days').value).toBe(3)
  })

  it('does not take an aim that was met for a day of showing up', () => {
    // A night a strap measured may meet an aim on a day the person never opened the app.
    const entries = [...days('checkin_done', '2026-10-01', 2), ...days('aim_day', '2026-10-03', 10), ...days('aim_week', '2026-10-20', 1), ...days('checkin_done', '2026-10-05', 1)]
    expect(get(entries, 'active_days').value).toBe(3)
    expect(get(entries, 'comeback').value).toBe(0)
    expect(get([...entries, ...days('checkin_done', '2026-10-25', 1)], 'comeback').value).toBe(1)
  })

  it('welcomes back after a week away, not after a few days', () => {
    expect(get([...days('checkin_done', '2026-10-01', 2), ...days('checkin_done', '2026-10-09', 1)], 'comeback').value).toBe(0)
    const back = get([...days('checkin_done', '2026-10-01', 2), ...days('checkin_done', '2026-10-10', 1), ...days('checkin_done', '2026-11-01', 1)], 'comeback')
    expect(back).toMatchObject({ value: 2, tiers: [{ count: 1, reachedOn: '2026-10-10' }, {}, {}] })
  })

  it('counts the days of the habit that got furthest, with gaps and all', () => {
    const kept = (habit: string, count: number) => days('habit_kept', '2026-10-01', count, 2).map((entry) => ({ ...entry, subject: `${habit}:${entry.date}` }))
    expect(get([...kept('a', 8), ...kept('b', 5)], 'habit_days')).toMatchObject({ value: 8, tiers: [{ count: 7, reachedOn: '2026-10-13' }, {}, {}, {}] })
  })
})

describe('challengesFor', () => {
  it('starts small with somebody new', () => {
    expect(challengesFor(MONDAY, [])).toEqual([{ key: 'checkins', target: 3 }, { key: 'habits', target: 5 }, { key: 'tasks', target: 3 }])
  })

  it('asks for a little more than the average of the weeks before, up to a most', () => {
    const four = days('workout_completed', addDays(MONDAY, -28), 8, 3)
    expect(challengesFor(MONDAY, four)).toContainEqual({ key: 'workouts', target: 3 })
    const daily = days('checkin_done', addDays(MONDAY, -28), 28)
    expect(challengesFor(MONDAY, daily)).toContainEqual({ key: 'checkins', target: 6 })
  })

  it('counts only the weeks since the person began', () => {
    // Three check-ins in the one week there has been: an average of three, not of three quarters.
    expect(challengesFor(MONDAY, days('checkin_done', addDays(MONDAY, -6), 3))).toContainEqual({ key: 'checkins', target: 4 })
  })

  it('takes turns among what the person does, and never offers the same twice', () => {
    const entries = ['workout_completed', 'food_logged', 'checkin_done', 'journal_entry', 'task_done'].flatMap((type) => days(type, addDays(MONDAY, -20), 10))
    const weeks = [0, 7, 14].map((later) => challengesFor(addDays(MONDAY, later), entries.map((entry) => ({ ...entry, date: addDays(entry.date, later) }))).map((one) => one.key))
    expect(new Set(weeks.map(String)).size).toBe(3)
    for (const week of weeks) expect(new Set(week).size).toBe(3)
  })

  it('looks at nothing of the week itself', () => {
    expect(challengesFor(MONDAY, days('workout_completed', MONDAY, 5))).toEqual(challengesFor(MONDAY, []))
    expect(challengeProgress('workouts', MONDAY, days('workout_completed', addDays(MONDAY, -2), 12))).toBe(7)
  })
})

describe('the year', () => {
  it('begins on a Monday 52 weeks back and shows a quiet day too', () => {
    expect(yearStart('2026-12-17')).toBe('2025-12-15')
    expect([0, 5, 15, 16, 40, 41, 70, 71, 300].map(dayStep)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4])
  })
})

describe('goals', () => {
  it('measures the way to the target in either direction', () => {
    expect(goalFraction(90, 80, 85)).toBe(0.5)
    expect(goalFraction(90, 80, 92)).toBe(0)
    expect(goalFraction(100, 120, 125)).toBe(1)
    expect(goalReached(90, 80, 80)).toBe(true)
    expect(goalReached(100, 120, 119.9)).toBe(false)
  })

  it('names a day only when the pace leads there within two years', () => {
    expect(forecast(85, 80, -0.5, '2026-12-17')).toBe('2027-02-25')
    expect(forecast(85, 80, 0.5, '2026-12-17')).toBeNull()
    expect(forecast(85, 80, 0, '2026-12-17')).toBeNull()
    expect(forecast(85, 80, -0.01, '2026-12-17')).toBeNull()
    expect(forecast(80, 80, -0.5, '2026-12-17')).toBeNull()
  })

  it('finds the pace of a series once it is long enough', () => {
    const rising = [0, 7, 14, 21].map((day, index) => ({ date: addDays('2026-11-01', day), value: 100 + index * 2 }))
    expect(pacePerWeek(rising)).toBeCloseTo(2)
    expect(pacePerWeek(rising.slice(0, 3))).toBeNull()
    expect(pacePerWeek([0, 2, 4, 6].map((day) => ({ date: addDays('2026-11-01', day), value: 100 })))).toBeNull()
  })

  it('knows the lightest target for a height', () => {
    // 18.5 × 1.8² = 59.94
    expect(lowestWeightFor(180)).toBe(60)
  })
})
