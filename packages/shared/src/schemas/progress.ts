/** Levels and experience points, overall and for each of the four areas. */
import { z } from 'zod'
import { GOAL_KINDS } from '../domain/goals'
import { ACHIEVEMENTS, CHALLENGES } from '../domain/milestones'
import { AREAS } from '../domain/xp'
import { IdSchema, LocalDateSchema } from './common'

export const AreaSchema = z.enum(AREAS)

export const LevelProgressSchema = z
  .object({
    level: z.number().int(),
    xp: z.number().int(),
    /** XP earned since the current level started. */
    intoLevel: z.number().int(),
    /** XP between the current level and the next one. */
    levelSpan: z.number().int(),
    /** 0..1 */
    fraction: z.number()
  })
  .meta({ id: 'LevelProgress' })

export const ProgressSchema = z
  .object({
    overall: LevelProgressSchema,
    areas: z.object({
      strength: LevelProgressSchema,
      nutrition: LevelProgressSchema,
      mind: LevelProgressSchema,
      organisation: LevelProgressSchema
    })
  })
  .meta({ id: 'Progress' })
export type Progress = z.infer<typeof ProgressSchema>

// ---- milestones, challenges and the year -------------------------------------------------------

export const AchievementSchema = z
  .object({
    key: z.enum(ACHIEVEMENTS),
    area: AreaSchema.nullable(),
    /** How many so far. */
    value: z.number().int(),
    tiers: z.array(z.object({ count: z.number().int(), reachedOn: LocalDateSchema.nullable() }))
  })
  .meta({ id: 'Achievement' })

export const ChallengeSchema = z
  .object({ key: z.enum(CHALLENGES), area: AreaSchema, target: z.number().int(), done: z.number().int() })
  .meta({ id: 'Challenge' })
export type Challenge = z.infer<typeof ChallengeSchema>

// ---- goals ------------------------------------------------------------------------------------

export const GoalInputSchema = z
  .object({
    kind: z.enum(GOAL_KINDS),
    /** The lift, for a goal of that kind; its estimated one-rep max is what counts. */
    exerciseId: IdSchema.nullable(),
    targetKg: z.number().min(1).max(500),
    /** The person's today: where the goal starts from when it is new. */
    date: LocalDateSchema
  })
  .refine((goal) => (goal.kind === 'lift') === (goal.exerciseId !== null), { path: ['exerciseId'], message: 'A lift names its exercise, a weight none' })
  .meta({ id: 'GoalInput' })
export type GoalInput = z.infer<typeof GoalInputSchema>

export const GoalSchema = z
  .object({
    id: IdSchema,
    kind: z.enum(GOAL_KINDS),
    exerciseId: IdSchema.nullable(),
    /** The name of the exercise; null for a weight. */
    exerciseName: z.string().nullable(),
    startKg: z.number(),
    startDate: LocalDateSchema,
    targetKg: z.number(),
    /** The trend of the weight, or the best estimated one-rep max of the last weeks. */
    currentKg: z.number(),
    fraction: z.number(),
    reached: z.boolean(),
    /** The change per week over the last weeks; null when there is too little to say. */
    perWeekKg: z.number().nullable(),
    /** The day it comes to that pace; null when the pace does not lead there. */
    forecast: LocalDateSchema.nullable()
  })
  .meta({ id: 'Goal' })
export type ProgressGoal = z.infer<typeof GoalSchema>

/** Everything the progress screen shows in one answer. */
export const ProgressOverviewSchema = z
  .object({
    progress: ProgressSchema,
    /** Days of the last 53 weeks that earned points; the others had none. */
    days: z.array(z.object({ date: LocalDateSchema, xp: z.number().int() })),
    achievements: z.array(AchievementSchema),
    /** The challenges of this week. */
    challenges: z.array(ChallengeSchema),
    goals: z.array(GoalSchema)
  })
  .meta({ id: 'ProgressOverview' })
export type ProgressOverview = z.infer<typeof ProgressOverviewSchema>

export const HealthSchema = z
  .object({
    status: z.enum(['ok', 'degraded']),
    version: z.string(),
    database: z.enum(['ok', 'down'])
  })
  .meta({ id: 'Health' })
export type Health = z.infer<typeof HealthSchema>
