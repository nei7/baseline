/** The score of a food as the server counts it: domain/food-score.ts says what it is. */
import { z } from 'zod'
import { SCORE_BASES, SCORE_REASONS } from '../domain/food-score'

export const FoodScoreSchema = z
  .object({
    /** From 1 to 100, more is better. */
    value: z.number().int().min(1).max(100),
    /** What raised it and what lowered it the most, the strongest first. Empty for one that comes from products called alike. */
    raises: z.array(z.enum(SCORE_REASONS)),
    lowers: z.array(z.enum(SCORE_REASONS)),
    /** Ingredients by which it counts as ultra-processed, as the list has them. */
    industrial: z.array(z.string()),
    basis: z.enum(SCORE_BASES)
  })
  .meta({ id: 'FoodScore' })
export type FoodScore = z.infer<typeof FoodScoreSchema>
