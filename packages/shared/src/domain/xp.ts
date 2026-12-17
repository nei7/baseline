/**
 * Experience points. XP rewards showing up, not results: finishing a workout earns the same
 * whether it was a record day or a bad one. Each module adds its events to ACTIVITY_RULES as it
 * is built; the ledger (activity_events) and the level curve stay the same.
 */

export const AREAS = ['strength', 'nutrition', 'mind', 'organisation'] as const
export type Area = (typeof AREAS)[number]

export interface ActivityRule {
  /** null: the area comes with the event (a habit belongs to the area the person chose for it). */
  area: Area | null
  xp: number
  /** How many times a day this event earns XP. Further ones are still recorded, with 0 XP. */
  dailyCap: number | null
}

export const ACTIVITY_RULES = {
  /** Onboarding finished: the very first points, so the ledger is never empty. */
  profile_completed: { area: 'organisation', xp: 20, dailyCap: 1 },
  /**
   * A habit kept on a day, by the full or the minimal version alike: on a hard day the small
   * version is the achievement. The cap keeps a long list of trivial habits from being a way to
   * farm points.
   */
  habit_kept: { area: null, xp: 10, dailyCap: 10 },
  /** The daily check-in. */
  checkin_done: { area: 'mind', xp: 5, dailyCap: 1 },
  /** A workout finished with at least one set done: a record day and a tired one earn the same. */
  workout_completed: { area: 'strength', xp: 30, dailyCap: 1 },
  /** Stepping on the scale. Small on purpose: the number on it earns nothing. */
  weight_logged: { area: 'strength', xp: 5, dailyCap: 1 },
  /** A journal entry, of any kind and any length. One a day earns points; writing more is its own reward. */
  journal_entry: { area: 'mind', xp: 10, dailyCap: 1 },
  /** A questionnaire filled in. The points are for answering, never for the score. */
  questionnaire_done: { area: 'mind', xp: 10, dailyCap: 2 },
  /** The safety plan written down for the first time. */
  safety_plan_written: { area: 'mind', xp: 20, dailyCap: 1 },
  /** A day with something in the meal diary. For writing it down, whatever was eaten and however much. */
  food_logged: { area: 'nutrition', xp: 10, dailyCap: 1 },
  /** A task ticked off, big or small. The cap keeps splitting a chore into ten from being a way to farm points. */
  task_done: { area: 'organisation', xp: 5, dailyCap: 6 },
  /** A challenge of the week reached. A week without one costs nothing. */
  challenge_done: { area: null, xp: 25, dailyCap: null }
} as const satisfies Record<string, ActivityRule>

export type ActivityType = keyof typeof ACTIVITY_RULES
export const ACTIVITY_TYPES = Object.keys(ACTIVITY_RULES) as ActivityType[]

/**
 * Total XP needed to reach a level: 0, 100, 300, 600, 1000, ... (100 times the triangular
 * numbers). Early levels come within days, later ones take weeks, and no level is ever lost.
 */
export function xpForLevel(level: number): number {
  if (!Number.isInteger(level) || level < 1) throw new RangeError(`Level must be a positive integer, got ${level}`)
  return (100 * (level - 1) * level) / 2
}

export function levelForXp(xp: number): number {
  if (!(xp >= 0)) return 1
  // Inverse of xpForLevel, then corrected for floating point at the exact thresholds.
  let level = Math.floor((1 + Math.sqrt(1 + (8 * xp) / 100)) / 2)
  while (xpForLevel(level + 1) <= xp) level++
  while (level > 1 && xpForLevel(level) > xp) level--
  return level
}

export interface LevelProgress {
  level: number
  xp: number
  /** XP earned since the current level started. */
  intoLevel: number
  /** XP between the current level and the next one. */
  levelSpan: number
  /** 0..1 */
  fraction: number
}

export function levelProgress(xp: number): LevelProgress {
  const total = Math.max(0, Math.floor(xp))
  const level = levelForXp(total)
  const floor = xpForLevel(level)
  const levelSpan = xpForLevel(level + 1) - floor
  const intoLevel = total - floor
  return { level, xp: total, intoLevel, levelSpan, fraction: intoLevel / levelSpan }
}
