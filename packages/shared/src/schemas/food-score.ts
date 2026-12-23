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

/**
 * The score of a dish, counted from what goes into it (apps/api/src/nutrition/dish-score.ts). It is
 * that of the dish as a whole, not the middle of the scores of its ingredients.
 */
export const DishScoreSchema = FoodScoreSchema.extend({
  /** The ingredients without which it would score lower, and those without which it would score higher: the strongest first, by their names in the recipe. */
  raisedBy: z.array(z.string()),
  loweredBy: z.array(z.string()),
  /** Ingredients it was counted without, because too little is known of them. Then `basis` is `estimated`. */
  leftOut: z.array(z.string())
}).meta({ id: 'DishScore' })
export type DishScore = z.infer<typeof DishScoreSchema>
