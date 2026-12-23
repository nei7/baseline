/**
 * What the activity ledger adds up to: achievements, the challenges of a week, and the year at a
 * glance. All of it is read from facts already recorded, so it can be worked out again at any
 * time and nothing has to be counted twice.
 */
import { type LocalDate, addDays, diffDays, startOfIsoWeek } from '../dates'
import type { ActivityType, Area } from './xp'

/** A fact of the ledger, as far as these rules care. */
export interface LedgerEntry {
  type: string
  subject: string
  date: LocalDate
}

// ---- achievements -----------------------------------------------------------------------------

export const ACHIEVEMENTS = ['active_days', 'comeback', 'workouts', 'food_days', 'checkins', 'journal_days', 'habit_days', 'tasks'] as const
export type AchievementKey = (typeof ACHIEVEMENTS)[number]

interface AchievementRule {
  /** The area it belongs to; null for the ones about showing up at all. */
  area: Area | null
  /** The counts it is given for, rising. */
  tiers: readonly number[]
}

/** All for showing up. None asks for a weight on the bar, a number on the scale or an unbroken run. */
export const ACHIEVEMENT_RULES: Record<AchievementKey, AchievementRule> = {
  active_days: { area: null, tiers: [7, 30, 100, 365] },
  /** Back after a week or more without a single entry. Coming back is the hard part. */
  comeback: { area: null, tiers: [1, 3, 5] },
  workouts: { area: 'strength', tiers: [1, 10, 50, 100, 250] },
  food_days: { area: 'nutrition', tiers: [1, 7, 30, 100] },
  checkins: { area: 'mind', tiers: [1, 7, 30, 100] },
  journal_days: { area: 'mind', tiers: [1, 10, 50, 100] },
  /** Days one and the same habit was kept, in all; a missed day takes nothing away. */
  habit_days: { area: null, tiers: [7, 30, 66, 100] },
  tasks: { area: 'organisation', tiers: [1, 25, 100, 500] }
}

export interface Achievement {
  key: AchievementKey
  area: Area | null
  value: number
  tiers: { count: number, reachedOn: LocalDate | null }[]
}

const COMEBACK_GAP_DAYS = 8

/** The day each count was reached, from the days the thing happened on, oldest first. */
const achievement = (key: AchievementKey, dates: readonly LocalDate[]): Achievement => ({
  key,
  area: ACHIEVEMENT_RULES[key].area,
  value: dates.length,
  tiers: ACHIEVEMENT_RULES[key].tiers.map((count) => ({ count, reachedOn: dates[count - 1] ?? null }))
})

/** What is in the ledger without being a day of doing something. */
const NOT_SHOWING_UP: ReadonlySet<string> = new Set<ActivityType>(['profile_completed', 'challenge_done', 'aim_day', 'aim_week'])

/** Every achievement with how far it is. `entries` in any order. */
export function achievementsOf(entries: readonly LedgerEntry[]): Achievement[] {
  // Filling in the profile and reaching a challenge are not days of doing something. Nor is an aim that
  // was met: a night a strap measured may meet one on a day the person never opened the app.
  const facts = entries.filter((entry) => !NOT_SHOWING_UP.has(entry.type)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const of = (type: ActivityType) => facts.filter((fact) => fact.type === type).map((fact) => fact.date)
  const active = [...new Set(facts.map((fact) => fact.date))]
  const comebacks = active.filter((date, index) => index > 0 && diffDays(active[index - 1]!, date) >= COMEBACK_GAP_DAYS)

  // The subject of a kept habit is `habitId:day`. The habit that got furthest counts.
  const perHabit = new Map<string, LocalDate[]>()
  for (const fact of facts) {
    if (fact.type !== 'habit_kept') continue
    const habit = fact.subject.split(':')[0]!
    perHabit.set(habit, [...(perHabit.get(habit) ?? []), fact.date])
  }
  const furthest = [...perHabit.values()].reduce<LocalDate[]>((best, dates) => (dates.length > best.length ? dates : best), [])

  return [
    achievement('active_days', active),
    achievement('comeback', comebacks),
    achievement('workouts', of('workout_completed')),
    achievement('food_days', of('food_logged')),
    achievement('checkins', of('checkin_done')),
    achievement('journal_days', of('journal_entry')),
    achievement('habit_days', furthest),
    achievement('tasks', of('task_done'))
  ]
}

// ---- the challenges of a week -----------------------------------------------------------------

export const CHALLENGES = ['workouts', 'food_days', 'checkins', 'journal_days', 'habits', 'tasks'] as const
export type ChallengeKey = (typeof CHALLENGES)[number]

interface ChallengeRule {
  type: ActivityType
  area: Area
  /** What to ask of somebody who has not done it yet. */
  start: number
  /** Never asks for more than this, however good the weeks before were. */
  most: number
}

export const CHALLENGE_RULES: Record<ChallengeKey, ChallengeRule> = {
  workouts: { type: 'workout_completed', area: 'strength', start: 2, most: 4 },
  food_days: { type: 'food_logged', area: 'nutrition', start: 3, most: 6 },
  checkins: { type: 'checkin_done', area: 'mind', start: 3, most: 6 },
  journal_days: { type: 'journal_entry', area: 'mind', start: 2, most: 5 },
  habits: { type: 'habit_kept', area: 'organisation', start: 5, most: 30 },
  tasks: { type: 'task_done', area: 'organisation', start: 3, most: 15 }
}

export const CHALLENGES_PER_WEEK = 3
const WEEKS_BEFORE = 4

export interface ChallengeTarget {
  key: ChallengeKey
  target: number
}

/**
 * Three challenges for the week that starts on `monday`, from the four weeks before it: a little
 * more than the person's own average, never more than a set most. What they already do comes
 * first and takes turns from week to week; a person who is just starting gets the small ones. A
 * hard month makes the next challenges smaller by itself.
 */
export function challengesFor(monday: LocalDate, entries: readonly LedgerEntry[]): ChallengeTarget[] {
  const from = addDays(monday, -7 * WEEKS_BEFORE)
  const before = entries.filter((entry) => entry.date >= from && entry.date < monday)
  const first = before.reduce<LocalDate | null>((earliest, entry) => (earliest === null || entry.date < earliest ? entry.date : earliest), null)
  const weeks = first === null ? WEEKS_BEFORE : Math.min(WEEKS_BEFORE, Math.ceil(diffDays(first, monday) / 7))

  const counted = CHALLENGES.map((key) => {
    const { type, start, most } = CHALLENGE_RULES[key]
    const average = before.filter((entry) => entry.type === type).length / weeks
    return { key, known: average > 0, target: average > 0 ? Math.min(most, Math.max(1, Math.round(average) + 1)) : start }
  })
  const turn = Math.abs(Math.round(diffDays('2024-01-01', monday) / 7))
  const known = counted.filter((challenge) => challenge.known)
  const turned = known.map((_, index) => known[(index + turn) % known.length]!)
  const easy = (['checkins', 'habits', 'tasks'] as const).map((key) => counted.find((challenge) => challenge.key === key)!).filter((challenge) => !challenge.known)
  return [...turned, ...easy].slice(0, CHALLENGES_PER_WEEK).map(({ key, target }) => ({ key, target }))
}

/** How far a challenge of the week that starts on `monday` is. */
export function challengeProgress(key: ChallengeKey, monday: LocalDate, entries: readonly LedgerEntry[]): number {
  const sunday = addDays(monday, 6)
  return entries.filter((entry) => entry.type === CHALLENGE_RULES[key].type && entry.date >= monday && entry.date <= sunday).length
}

// ---- the year at a glance ---------------------------------------------------------------------

/** The Monday the map of the last year begins on: 53 whole weeks up to the week of `today`. */
export const yearStart = (today: LocalDate): LocalDate => addDays(startOfIsoWeek(today), -7 * 52)

/** Points a day needs for each step of the map, so a quiet day still shows. */
export const DAY_STEPS = [1, 16, 41, 71] as const

/** 0 for a day without points, 1 to 4 for the steps above. */
export const dayStep = (xp: number): number => DAY_STEPS.filter((least) => xp >= least).length
