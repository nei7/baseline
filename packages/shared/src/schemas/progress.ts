/** Levels and experience points, overall and for each of the four areas. */
import { z } from 'zod'
import { AREAS } from '../domain/xp'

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

export const HealthSchema = z
  .object({
    status: z.enum(['ok', 'degraded']),
    version: z.string(),
    database: z.enum(['ok', 'down'])
  })
  .meta({ id: 'Health' })
export type Health = z.infer<typeof HealthSchema>
